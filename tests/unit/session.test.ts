// P013 T006 — 会话状态测试。
//
// 对照 tests/fixtures/TD13（编辑使旧分析与所选路线失效，9 子例）与
// TD14（导入期间编辑或清空，4 子例）的 workflow 夹具驱动：
// 每步按夹具 actions 执行，逐字段比对 expected（expected 只断言
// 它关心的字段子集，未断言的字段不比较）；另加构造、编辑、
// 幂等、清空、导入竞争与输入不可变的直接单测。
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { validateCase } from "../../src/core/validate.js";
import type {
  CaseDocument,
  Session,
} from "../../src/domain/types.js";
import {
  analyzedSession,
  draftSession,
  sampleCaseA,
} from "../../src/mocks/index.js";
import { analyzeCase } from "../../src/core/analyze.js";
import type { SessionAction } from "../../src/state/actions.js";
import { applyAction } from "../../src/state/actions.js";
import {
  addCondition,
  addOption,
  analyze,
  beginImport,
  clearStore,
  completeImport,
  createEmptyStore,
  createStore,
  removeCondition,
  removeOption,
  selectRoute,
  setCell,
  setCellNote,
  setConditionLabel,
  setConditionMode,
  setOptionLabel,
  setTitle,
  storeFromSession,
} from "../../src/state/session.js";
import type { SessionStore } from "../../src/state/session.js";
import { checkExport } from "../../src/state/selectors.js";

const FIXTURES = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "fixtures",
);

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

function isEmptyDoc(doc: CaseDocument): boolean {
  return (
    doc.title === "" &&
    doc.conditions.length === 0 &&
    doc.options.length === 0 &&
    doc.cells.length === 0
  );
}

/** 递归子集断言：expected 的每个字段都必须在 observed 中精确一致。 */
function assertSubset(
  observed: unknown,
  expected: unknown,
  where: string,
): void {
  if (
    expected !== null &&
    typeof expected === "object" &&
    !Array.isArray(expected)
  ) {
    expect(observed, where).not.toBeNull();
    expect(typeof observed, where).toBe("object");
    for (const [key, value] of Object.entries(
      expected as Record<string, unknown>,
    )) {
      assertSubset(
        (observed as Record<string, unknown>)[key],
        value,
        `${where}.${key}`,
      );
    }
    return;
  }
  expect(observed, where).toEqual(expected);
}

interface FixtureStep {
  [key: string]: unknown;
}

interface WorkflowSubcase {
  id: string;
  kind: string;
  input: string;
  actions: string;
  expected: string;
}

interface WorkflowContext {
  initialSessionId: string;
  lastImport: { applied: boolean; notice?: string } | null;
  docBeforeImport: CaseDocument | null;
}

/** 把 Store + 本次 outcome 投影为夹具 expected 可比对的观测对象。 */
function project(
  store: SessionStore,
  outcome: ReturnType<typeof applyAction>["outcome"],
  ctx: WorkflowContext,
): Record<string, unknown> {
  const { session } = store;
  const observed: Record<string, unknown> = {
    phase: session.phase,
    dataRevision: session.dataRevision,
    analysisRevision: session.analysisRevision,
    analysis: session.analysis === null ? null : "present",
    selection: session.selection,
    importPending: store.pendingImport !== null,
    cleared: isEmptyDoc(session.doc),
    sessionIdChanged: session.sessionId !== ctx.initialSessionId,
    doc: session.doc,
  };
  if (ctx.lastImport !== null) {
    observed.importApplied = ctx.lastImport.applied;
    if (ctx.lastImport.notice !== undefined) {
      observed.notice = ctx.lastImport.notice;
    }
  }
  if (ctx.docBeforeImport !== null) {
    observed.docUnchanged =
      JSON.stringify(session.doc) === JSON.stringify(ctx.docBeforeImport);
  }
  if (outcome.kind === "error") {
    observed.error = {
      code: outcome.error.code,
      path: outcome.error.path,
      message: outcome.error.message,
    };
  }
  return observed;
}

/** 驱动一个 workflow 子例：逐动作执行，逐字段比对 steps 与 final。 */
function runWorkflowSubcase(group: "TD13" | "TD14", sub: WorkflowSubcase): void {
  const dir = join(FIXTURES, group);
  const initial = readJson<Session>(join(dir, sub.input));
  const rawActions = readJson<Record<string, unknown>[]>(
    join(dir, sub.actions),
  );
  const expected = readJson<{ final: FixtureStep; steps: FixtureStep[] }>(
    join(dir, sub.expected),
  );
  expect(rawActions.length).toBe(expected.steps.length);

  let store = storeFromSession(initial);
  const ctx: WorkflowContext = {
    initialSessionId: initial.sessionId,
    lastImport: null,
    docBeforeImport: null,
  };
  let pendingFile: string | null = null;

  rawActions.forEach((raw, index) => {
    let action: SessionAction;
    if (raw.op === "beginImport") {
      pendingFile = raw.file as string;
      action = { op: "beginImport", file: pendingFile };
    } else if (raw.op === "completeImport") {
      ctx.docBeforeImport = store.session.doc;
      expect(
        pendingFile,
        `${sub.id} step ${index + 1}: completeImport 前必须有 beginImport`,
      ).not.toBeNull();
      const parsed = readJson<unknown>(join(dir, pendingFile as string));
      const validated = validateCase(parsed);
      expect(
        validated.ok,
        `${sub.id}: 导入文件 ${pendingFile} 应为合法案例文档`,
      ).toBe(true);
      if (!validated.ok) throw new Error("unreachable");
      action = { op: "completeImport", doc: validated.value };
    } else {
      action = raw as unknown as SessionAction;
    }
    const result = applyAction(store, action);
    store = result.store;
    if (result.outcome.kind === "import") {
      ctx.lastImport = {
        applied: result.outcome.applied,
        notice: result.outcome.notice,
      };
    }
    assertSubset(
      project(store, result.outcome, ctx),
      expected.steps[index],
      `${sub.id} step ${index + 1}`,
    );
  });

  assertSubset(project(store, { kind: "ok" }, ctx), expected.final, `${sub.id} final`);
}

function loadWorkflowSubcases(group: "TD13" | "TD14"): WorkflowSubcase[] {
  const manifest = readJson<{ subcases: WorkflowSubcase[] }>(
    join(FIXTURES, group, "manifest.json"),
  );
  return manifest.subcases.filter((s) => s.kind === "workflow");
}

describe("TD13/TD14 workflow 夹具驱动", () => {
  for (const group of ["TD13", "TD14"] as const) {
    for (const sub of loadWorkflowSubcases(group)) {
      it(`${sub.id}：${group === "TD13" ? "编辑失效" : "导入竞争"}`, () => {
        runWorkflowSubcase(group, sub);
      });
    }
  }
});

describe("构造与恢复", () => {
  it("createStore：draft、revision 从 1 开始、从未分析、无待导入", () => {
    const store = createStore(sampleCaseA, "s-test");
    expect(store.session.sessionId).toBe("s-test");
    expect(store.session.dataRevision).toBe(1);
    expect(store.session.phase).toBe("draft");
    expect(store.session.analysis).toBeNull();
    expect(store.session.analysisRevision).toBeNull();
    expect(store.session.selection).toBeNull();
    expect(store.analyzedOnce).toBe(false);
    expect(store.pendingImport).toBeNull();
  });

  it("createEmptyStore：空文档、draft、revision 1", () => {
    const store = createEmptyStore("s-empty");
    expect(isEmptyDoc(store.session.doc)).toBe(true);
    expect(store.session.phase).toBe("draft");
    expect(store.session.dataRevision).toBe(1);
  });

  it("storeFromSession：带分析的会话推导 analyzedOnce=true，草稿为 false", () => {
    expect(storeFromSession(analyzedSession).analyzedOnce).toBe(true);
    expect(storeFromSession(draftSession).analyzedOnce).toBe(false);
    expect(storeFromSession(draftSession).pendingImport).toBeNull();
  });

  it("newSessionId 每次不同", () => {
    const a = createEmptyStore();
    const b = createEmptyStore();
    expect(a.session.sessionId).not.toBe(b.session.sessionId);
  });
});

describe("编辑使旧结果失效：每类实际输入变化", () => {
  const edits: {
    name: string;
    run: (store: SessionStore) => SessionStore;
  }[] = [
    { name: "改格子", run: (s) => setCell(s, "B", "C4", "pass") },
    { name: "改备注", run: (s) => setCellNote(s, "B", "C4", "已核实") },
    { name: "改方案标签", run: (s) => setOptionLabel(s, "A", "屏幕演示（新）") },
    { name: "改条件标签", run: (s) => setConditionLabel(s, "C2", "三十分钟") },
    { name: "改条件模式", run: (s) => setConditionMode(s, "C2", "locked") },
    { name: "改标题", run: (s) => setTitle(s, "工作坊形式选择（新）") },
    {
      name: "新增方案",
      run: (s) => addOption(s, { id: "D", label: "分组讨论" }),
    },
    { name: "删除方案", run: (s) => removeOption(s, "C") },
    {
      name: "新增条件",
      run: (s) =>
        addCondition(s, { id: "C5", label: "可录制", mode: "negotiable" }),
    },
    { name: "删除条件", run: (s) => removeCondition(s, "C4") },
  ];

  for (const edit of edits) {
    it(`${edit.name}：revision+1、回 draft、分析/版本号/选择全清、analyzedOnce 保留`, () => {
      const before = storeFromSession(analyzedSession);
      const after = edit.run(before);
      expect(after).not.toBe(before);
      expect(after.session.phase).toBe("draft");
      expect(after.session.dataRevision).toBe(2);
      expect(after.session.analysis).toBeNull();
      expect(after.session.analysisRevision).toBeNull();
      expect(after.session.selection).toBeNull();
      expect(after.session.sessionId).toBe(before.session.sessionId);
      expect(after.analyzedOnce).toBe(true);
      // 原会话 untouched（输入不可变）。
      expect(before.session.phase).toBe("analyzed");
      expect(before.session.dataRevision).toBe(1);
    });
  }

  it("改备注也使报告过期：导出报 STALE_ANALYSIS（完成定义）", () => {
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
});

describe("幂等与无变化", () => {
  it("同值更新返回同一引用：改格子/备注/标签/模式/标题", () => {
    const base = storeFromSession(analyzedSession);
    expect(setCell(base, "B", "C4", "unknown")).toBe(base);
    expect(setCellNote(base, "B", "C4", "未查")).toBe(base);
    expect(setOptionLabel(base, "A", "屏幕演示")).toBe(base);
    expect(setConditionLabel(base, "C2", "三十分钟内")).toBe(base);
    expect(setConditionMode(base, "C2", "negotiable")).toBe(base);
    expect(setTitle(base, "工作坊形式选择")).toBe(base);
  });

  it("备注 CRLF 规范化后与原值相同视为同值更新", () => {
    const base = storeFromSession(analyzedSession);
    // B–C4 备注为“未查”，写入带 CRLF 的等价文本应规范化为同一值。
    const withCrlf = setCellNote(base, "B", "C4", "未查\r\n");
    expect(withCrlf).not.toBe(base);
    expect(withCrlf.session.doc.cells[7].note).toBe("未查\n");
    // 再写一次规范化后的值：幂等。
    expect(setCellNote(withCrlf, "B", "C4", "未查\n")).toBe(withCrlf);
  });

  it("不存在的目标 / 重复新增 ID：不改状态，返回同一引用", () => {
    const base = storeFromSession(analyzedSession);
    expect(setCell(base, "Z", "C4", "pass")).toBe(base);
    expect(setCell(base, "B", "C9", "pass")).toBe(base);
    expect(setCellNote(base, "Z", "C4", "x")).toBe(base);
    expect(setOptionLabel(base, "Z", "x")).toBe(base);
    expect(setConditionMode(base, "C9", "locked")).toBe(base);
    expect(removeOption(base, "Z")).toBe(base);
    expect(removeCondition(base, "C9")).toBe(base);
    expect(addOption(base, { id: "A", label: "重复" })).toBe(base);
    expect(
      addCondition(base, { id: "C1", label: "重复", mode: "locked" }),
    ).toBe(base);
  });

  it("再次选择同一路线：幂等，返回同一引用", () => {
    const base = storeFromSession(analyzedSession);
    const result = selectRoute(base, {
      frontier: "possible",
      relaxedConditionIds: ["C2"],
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value).toBe(base);
  });

  it("已是最新分析时再次分析：幂等，不重算", () => {
    const base = storeFromSession(analyzedSession);
    const result = analyze(base);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value).toBe(base);
  });
});

describe("新增/删除保持矩阵完整", () => {
  it("新增方案：每条条件补一个 unknown 格子，备注为空", () => {
    const store = addOption(storeFromSession(draftSession), {
      id: "D",
      label: "分组讨论",
    });
    expect(store.session.doc.options).toHaveLength(4);
    expect(store.session.doc.cells).toHaveLength(16);
    const added = store.session.doc.cells.filter((c) => c.optionId === "D");
    expect(added).toHaveLength(4);
    expect(added.every((c) => c.state === "unknown" && c.note === "")).toBe(true);
  });

  it("新增条件：每个方案补一个 unknown 格子", () => {
    const store = addCondition(storeFromSession(draftSession), {
      id: "C5",
      label: "可录制",
      mode: "negotiable",
    });
    expect(store.session.doc.conditions).toHaveLength(5);
    expect(store.session.doc.cells).toHaveLength(15);
    const added = store.session.doc.cells.filter((c) => c.conditionId === "C5");
    expect(added).toHaveLength(3);
    expect(added.every((c) => c.state === "unknown")).toBe(true);
  });

  it("删除方案/条件：对应格子一并删除，其余格子不动", () => {
    const afterOption = removeOption(storeFromSession(draftSession), "B");
    expect(afterOption.session.doc.options.map((o) => o.id)).toEqual(["A", "C"]);
    expect(afterOption.session.doc.cells).toHaveLength(8);
    expect(
      afterOption.session.doc.cells.some((c) => c.optionId === "B"),
    ).toBe(false);

    const afterCondition = removeCondition(storeFromSession(draftSession), "C4");
    expect(afterCondition.session.doc.conditions.map((c) => c.id)).toEqual([
      "C1",
      "C2",
      "C3",
    ]);
    expect(afterCondition.session.doc.cells).toHaveLength(9);
    expect(
      afterCondition.session.doc.cells.some((c) => c.conditionId === "C4"),
    ).toBe(false);
  });
});

describe("分析", () => {
  it("草稿分析：与 analyzeCase 一致，phase 变 analyzed，版本号对齐", () => {
    const result = analyze(storeFromSession(draftSession));
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("unreachable");
    expect(result.value.session.phase).toBe("analyzed");
    expect(result.value.session.analysis).toEqual(analyzeCase(sampleCaseA));
    expect(result.value.session.analysisRevision).toBe(
      result.value.session.dataRevision,
    );
    expect(result.value.session.selection).toBeNull();
    expect(result.value.analyzedOnce).toBe(true);
  });

  it("空文档不能分析：无条件报 NO_CONDITIONS，状态不变", () => {
    const store = createEmptyStore();
    const result = analyze(store);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("NO_CONDITIONS");
      expect(result.error.path).toBe("conditions");
    }
  });

  it("有条件无方案：报 NO_OPTIONS", () => {
    const doc: CaseDocument = {
      schemaVersion: "1.0.0",
      title: "只有条件",
      conditions: [{ id: "C1", label: "条件", mode: "locked" }],
      options: [],
      cells: [],
    };
    const result = analyze(createStore(doc));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("NO_OPTIONS");
  });

  it("编辑后重新分析：得到新分析，版本号跟上新 revision", () => {
    const edited = setCell(storeFromSession(analyzedSession), "B", "C4", "pass");
    const result = analyze(edited);
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("unreachable");
    expect(result.value.session.dataRevision).toBe(2);
    expect(result.value.session.analysisRevision).toBe(2);
    expect(result.value.session.analysis).toEqual(
      analyzeCase(result.value.session.doc),
    );
  });

  // FIX-T013-01 回归：分析前先调 validateCase（实施计划 §6.1）。
  // 以下三例 validateCase 均报 INVALID_SCHEMA，analyze 必须同样拒绝，
  // 且不生成分析、不改变会话状态（phase 仍为 draft、analysis 仍为 null）。
  it("FIX-T013-01：清空候选标签的草稿不能分析，报 INVALID_SCHEMA", () => {
    const doc: CaseDocument = {
      ...sampleCaseA,
      options: sampleCaseA.options.map((o, i) =>
        i === 0 ? { ...o, label: "" } : o,
      ),
    };
    const store = createStore(doc);
    const result = analyze(store);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("INVALID_SCHEMA");
      expect(result.error.path).toBe("options[0].label");
    }
    expect(store.session.phase).toBe("draft");
    expect(store.session.analysis).toBeNull();
  });

  it("FIX-T013-01：重名候选标签的草稿不能分析，报 INVALID_SCHEMA", () => {
    const doc: CaseDocument = {
      ...sampleCaseA,
      options: sampleCaseA.options.map((o, i) =>
        i === 1 ? { ...o, label: sampleCaseA.options[0].label } : o,
      ),
    };
    const store = createStore(doc);
    const result = analyze(store);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("INVALID_SCHEMA");
      expect(result.error.path).toBe("options[1].label");
    }
    expect(store.session.phase).toBe("draft");
    expect(store.session.analysis).toBeNull();
  });

  it("FIX-T013-01：空白条件标签的草稿不能分析，报 INVALID_SCHEMA", () => {
    const doc: CaseDocument = {
      ...sampleCaseA,
      conditions: sampleCaseA.conditions.map((c, i) =>
        i === 0 ? { ...c, label: "   " } : c,
      ),
    };
    const store = createStore(doc);
    const result = analyze(store);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("INVALID_SCHEMA");
      expect(result.error.path).toBe("conditions[0].label");
    }
    expect(store.session.phase).toBe("draft");
    expect(store.session.analysis).toBeNull();
  });
});

describe("选择路线", () => {
  it("草稿（从未分析）选择路线：NOT_ANALYZED，状态不变", () => {
    const base = storeFromSession(draftSession);
    const result = selectRoute(base, {
      frontier: "possible",
      relaxedConditionIds: ["C2"],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("NOT_ANALYZED");
  });

  it("分析后被编辑失效再选择：STALE_ANALYSIS", () => {
    const edited = setCell(storeFromSession(analyzedSession), "B", "C4", "pass");
    const result = selectRoute(edited, {
      frontier: "possible",
      relaxedConditionIds: ["C2"],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("STALE_ANALYSIS");
  });

  it("切换路线只更新 selection：revision 不变，分析保持", () => {
    const base = storeFromSession(analyzedSession);
    const result = selectRoute(base, {
      frontier: "confirmed",
      relaxedConditionIds: ["C2", "C4"],
    });
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("unreachable");
    expect(result.value.session.selection).toEqual({
      frontier: "confirmed",
      relaxedConditionIds: ["C2", "C4"],
    });
    expect(result.value.session.dataRevision).toBe(1);
    expect(result.value.session.analysis).toBe(base.session.analysis);
  });
});

describe("清空与导入", () => {
  it("清空：新 sessionId、空文档、revision 回 1、analyzedOnce 复位", () => {
    const before = storeFromSession(analyzedSession);
    const cleared = clearStore(before);
    expect(cleared.session.sessionId).not.toBe(before.session.sessionId);
    expect(isEmptyDoc(cleared.session.doc)).toBe(true);
    expect(cleared.session.dataRevision).toBe(1);
    expect(cleared.session.phase).toBe("draft");
    expect(cleared.session.analysis).toBeNull();
    expect(cleared.analyzedOnce).toBe(false);
  });

  it("清空不取消进行中的导入（TD14-02：clear 后 importPending 仍为 true）", () => {
    const started = beginImport(storeFromSession(analyzedSession));
    const cleared = clearStore(started);
    expect(cleared.pendingImport).toEqual({
      sessionId: analyzedSession.sessionId,
      dataRevision: 1,
    });
  });

  it("无进行中的导入时 completeImport：拒收，notice 为 no-pending-import，同一引用", () => {
    const base = storeFromSession(analyzedSession);
    const result = completeImport(base, sampleCaseA);
    expect(result.applied).toBe(false);
    if (!result.applied) {
      expect(result.notice).toBe("no-pending-import");
      expect(result.store).toBe(base);
    }
  });

  it("导入期间编辑：completeImport 拒收，文档与 revision 保持编辑后的状态", () => {
    const started = beginImport(storeFromSession(analyzedSession));
    const edited = setCell(started, "B", "C4", "pass");
    const result = completeImport(edited, sampleCaseA);
    expect(result.applied).toBe(false);
    if (!result.applied) {
      expect(result.notice).toBe("state-changed");
      expect(result.store.session.doc).toEqual(edited.session.doc);
      expect(result.store.session.dataRevision).toBe(2);
      expect(result.store.pendingImport).toBeNull();
    }
  });

  it("无编辑时导入成功：新 sessionId、revision 1、draft、旧分析清除", () => {
    const started = beginImport(storeFromSession(analyzedSession));
    const result = completeImport(started, sampleCaseA);
    expect(result.applied).toBe(true);
    if (result.applied) {
      expect(result.store.session.sessionId).not.toBe(
        analyzedSession.sessionId,
      );
      expect(result.store.session.dataRevision).toBe(1);
      expect(result.store.session.phase).toBe("draft");
      expect(result.store.session.analysis).toBeNull();
      expect(result.store.session.selection).toBeNull();
      expect(result.store.pendingImport).toBeNull();
    }
  });

  it("beginImport 两次：后一次取代前一次（同一会话则快照相同）", () => {
    const once = beginImport(storeFromSession(draftSession));
    const twice = beginImport(once);
    expect(twice.pendingImport).toEqual({
      sessionId: draftSession.sessionId,
      dataRevision: 1,
    });
  });
});

describe("输入不可变", () => {
  function deepFreeze<T>(value: T): T {
    if (value !== null && typeof value === "object") {
      for (const child of Object.values(value as Record<string, unknown>)) {
        deepFreeze(child);
      }
      Object.freeze(value);
    }
    return value;
  }

  it("深冻结的会话经过全部操作不抛错、原对象不变", () => {
    const frozen = deepFreeze(
      JSON.parse(JSON.stringify(analyzedSession)) as Session,
    );
    const store = storeFromSession(frozen);
    expect(() => {
      setCell(store, "B", "C4", "pass");
      setCellNote(store, "B", "C4", "x");
      setOptionLabel(store, "A", "y");
      setConditionMode(store, "C2", "locked");
      setTitle(store, "t");
      addOption(store, { id: "D", label: "d" });
      removeOption(store, "C");
      addCondition(store, { id: "C5", label: "c", mode: "locked" });
      removeCondition(store, "C4");
      analyze(store);
      selectRoute(store, {
        frontier: "possible",
        relaxedConditionIds: ["C2"],
      });
      checkExport(store);
      clearStore(store);
      beginImport(store);
      completeImport(store, sampleCaseA);
    }).not.toThrow();
    expect(frozen.phase).toBe("analyzed");
    expect(frozen.doc.cells[7].state).toBe("unknown");
  });
});

describe("applyAction 分发", () => {
  it("失败的操作不改状态：非法选择返回 error outcome，Store 同一引用", () => {
    const base = storeFromSession(analyzedSession);
    const result = applyAction(base, {
      op: "selectRoute",
      frontier: "possible",
      relaxedConditionIds: ["C2", "C4"],
    });
    expect(result.store).toBe(base);
    expect(result.outcome).toEqual({
      kind: "error",
      error: expect.objectContaining({
        code: "INVALID_SCHEMA",
        path: "selection",
      }),
    });
  });

  it("空文档 analyze 经分发返回 error outcome", () => {
    const base = createEmptyStore();
    const result = applyAction(base, { op: "analyze" });
    expect(result.store).toBe(base);
    expect(result.outcome.kind).toBe("error");
    if (result.outcome.kind === "error") {
      expect(result.outcome.error.code).toBe("NO_CONDITIONS");
    }
  });

  it("loadExample：整表替换，新 sessionId，revision 1", () => {
    const base = storeFromSession(analyzedSession);
    const result = applyAction(base, { op: "loadExample", doc: sampleCaseA });
    expect(result.outcome).toEqual({ kind: "ok" });
    expect(result.store.session.sessionId).not.toBe(base.session.sessionId);
    expect(result.store.session.dataRevision).toBe(1);
    expect(result.store.session.doc).toEqual(sampleCaseA);
    expect(result.store.session.phase).toBe("draft");
  });
});
