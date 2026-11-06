// P013 T006 — 过期分析与导出守卫测试。
//
// 覆盖 IMPLEMENTATION_PLAN.md §6.3 的导出规则：同一 sessionId 且
// analysisRevision 等于 dataRevision 才能导出；未计算报 NOT_ANALYZED，
// 已失效报 STALE_ANALYSIS；selection 必须属于其标注前沿，否则
// INVALID_SCHEMA。另测选择器（isAnalyzed / isStale / selectionIsValid /
// findRoute）与导出快照的深拷贝隔离。
import { describe, expect, it } from "vitest";
import { analyzeCase } from "../../src/core/analyze.js";
import {
  analyzedSession,
  draftSession,
  sampleCaseA,
} from "../../src/mocks/index.js";
import {
  analyze,
  setCell,
  setCellNote,
  storeFromSession,
} from "../../src/state/session.js";
import {
  checkExport,
  findRoute,
  isAnalyzed,
  isStale,
  selectionIsValid,
  wasAnalyzed,
} from "../../src/state/selectors.js";

describe("导出守卫 checkExport", () => {
  it("从未分析的草稿：NOT_ANALYZED（path analysis）", () => {
    const result = checkExport(storeFromSession(draftSession));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("NOT_ANALYZED");
      expect(result.error.path).toBe("analysis");
    }
  });

  it("已分析且版本一致：通过，快照与当前会话逐字段一致", () => {
    const result = checkExport(storeFromSession(analyzedSession));
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("unreachable");
    expect(result.value.sessionId).toBe(analyzedSession.sessionId);
    expect(result.value.dataRevision).toBe(1);
    expect(result.value.doc).toEqual(sampleCaseA);
    expect(result.value.analysis).toEqual(analyzedSession.analysis);
    expect(result.value.selection).toEqual({
      frontier: "possible",
      relaxedConditionIds: ["C2"],
    });
  });

  it("编辑后导出：STALE_ANALYSIS（path analysis）", () => {
    const edited = setCell(storeFromSession(analyzedSession), "B", "C4", "pass");
    const result = checkExport(edited);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("STALE_ANALYSIS");
      expect(result.error.path).toBe("analysis");
    }
  });

  it("只改备注也过期：STALE_ANALYSIS", () => {
    const edited = setCellNote(
      storeFromSession(analyzedSession),
      "B",
      "C4",
      "已核实",
    );
    const result = checkExport(edited);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("STALE_ANALYSIS");
  });

  it("编辑后重新分析：导出恢复通过，快照为新版本号", () => {
    const edited = setCell(storeFromSession(analyzedSession), "B", "C4", "pass");
    const reanalyzed = analyze(edited);
    expect(reanalyzed.ok).toBe(true);
    if (!reanalyzed.ok) throw new Error("unreachable");
    const result = checkExport(reanalyzed.value);
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("unreachable");
    expect(result.value.dataRevision).toBe(2);
    expect(result.value.analysis).toEqual(
      analyzeCase(result.value.doc),
    );
    expect(result.value.selection).toBeNull();
  });

  it("版本号对不上（防御分支）：STALE_ANALYSIS", () => {
    const tampered = storeFromSession({
      ...analyzedSession,
      analysisRevision: 99,
    });
    const result = checkExport(tampered);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("STALE_ANALYSIS");
  });

  it("选择不在其标注前沿：INVALID_SCHEMA（path selection），即使分析有效", () => {
    const tampered = storeFromSession({
      ...analyzedSession,
      selection: { frontier: "possible", relaxedConditionIds: ["C2", "C4"] },
    });
    const result = checkExport(tampered);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("INVALID_SCHEMA");
      expect(result.error.path).toBe("selection");
    }
  });

  it("未选择路线时导出通过：selection 为 null", () => {
    const store = storeFromSession({ ...analyzedSession, selection: null });
    const result = checkExport(store);
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("unreachable");
    expect(result.value.selection).toBeNull();
  });

  it("导出快照是深拷贝：改动快照不影响会话", () => {
    const store = storeFromSession(analyzedSession);
    const result = checkExport(store);
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("unreachable");
    result.value.doc.title = "被改动的快照标题";
    result.value.doc.cells[0].state = "fail";
    result.value.analysis.baseline[0].status = "satisfied";
    expect(store.session.doc.title).toBe("工作坊形式选择");
    expect(store.session.doc.cells[0].state).toBe("pass");
    expect(store.session.analysis?.baseline[0].status).toBe("excluded");
  });
});

describe("选择器", () => {
  it("isAnalyzed / wasAnalyzed / isStale 三态区分", () => {
    const draft = storeFromSession(draftSession);
    expect(isAnalyzed(draft)).toBe(false);
    expect(wasAnalyzed(draft)).toBe(false);
    expect(isStale(draft)).toBe(false);

    const analyzed = storeFromSession(analyzedSession);
    expect(isAnalyzed(analyzed)).toBe(true);
    expect(wasAnalyzed(analyzed)).toBe(true);
    expect(isStale(analyzed)).toBe(false);

    const edited = setCell(analyzed, "B", "C4", "pass");
    expect(isAnalyzed(edited)).toBe(false);
    expect(wasAnalyzed(edited)).toBe(true);
    expect(isStale(edited)).toBe(true);
  });

  it("findRoute：按集合相等匹配，顺序无关；找不到返回 undefined", () => {
    const analysis = analyzedSession.analysis;
    expect(
      findRoute(analysis, "possible", ["C2"])?.satisfiedOptionIds,
    ).toEqual([]);
    expect(
      findRoute(analysis, "confirmed", ["C4", "C2"])?.satisfiedOptionIds,
    ).toEqual(["B"]);
    expect(findRoute(analysis, "possible", ["C2", "C4"])).toBeUndefined();
    expect(findRoute(analysis, "confirmed", ["C2"])).toBeUndefined();
  });

  it("selectionIsValid：未选择为真；合法选择为真；非法选择为假；过期为假", () => {
    expect(selectionIsValid(storeFromSession(draftSession))).toBe(true);
    expect(selectionIsValid(storeFromSession(analyzedSession))).toBe(true);
    expect(
      selectionIsValid(
        storeFromSession({
          ...analyzedSession,
          selection: { frontier: "possible", relaxedConditionIds: ["C2", "C4"] },
        }),
      ),
    ).toBe(false);
    const edited = setCell(storeFromSession(analyzedSession), "B", "C4", "pass");
    expect(selectionIsValid(edited)).toBe(true); // 编辑已清选择，未选择视为合法
  });
});
