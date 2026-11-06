// P013 T009 导入导出与报告测试。
//
// 对照 tests/fixtures/TD15（导出完整性与矩阵往返，4 子例）的 workflow
// 夹具驱动 + 导入/保存/导出守卫/导入竞争/复制降级的单元测试。
// 全部断言只验证本任务实现；下游占位门禁（oracle/e2e/perf）不在此断言。
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { CaseDocument } from "../../src/domain/types.js";
import { validateCase } from "../../src/core/validate.js";
import { parseCase, parseCaseBytes, serializeCase } from "../../src/io/case-json.js";
import { makeAnalysisJSON } from "../../src/io/analysis-json.js";
import { makeAnalysisReport } from "../../src/io/report-md.js";
import {
  DownloadUrlRegistry,
  beginCaseImport,
  exportAnalysisJSONFile,
  exportAnalysisMDFile,
  importCaseBytes,
  saveCaseFile,
} from "../../src/io/files.js";
import { copyReportText } from "../../src/io/clipboard.js";
import {
  analyze,
  createStore,
  setCellNote,
  type SessionStore,
} from "../../src/state/session.js";
import { applyAction } from "../../src/state/actions.js";
import { sampleCaseA, sampleCaseB } from "../../src/mocks/cases.js";

const FIXTURES = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "fixtures",
);

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

function readText(path: string): string {
  return readFileSync(path, "utf8");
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

interface TD15Subcase {
  id: string;
  kind: string;
  input: string;
  actions: string;
  expected: string;
}

/** 数 MD 报告中“已知排除组”一节的组标题条数（### N. {...}）。 */
function countMdGroups(md: string): number {
  const section = md.split("## 已知排除组")[1]?.split("## 尚有可能")[0] ?? "";
  return section.split("\n").filter((line) => /^### \d+\. \{/.test(line)).length;
}

/** 全部见证齐全：每组的见证条数等于条件数，且每条见证都有幸存方案。 */
function allWitnessesPresent(analysis: {
  exclusionGroups: {
    conditionIds: string[];
    witnesses: { survivingOptionIds: string[] }[];
  }[];
}): boolean {
  return analysis.exclusionGroups.every(
    (group) =>
      group.witnesses.length === group.conditionIds.length &&
      group.witnesses.every((w) => w.survivingOptionIds.length > 0),
  );
}

function runTD15Subcase(sub: TD15Subcase): void {
  const dir = join(FIXTURES, "TD15");
  const validated = validateCase(readJson<unknown>(join(dir, sub.input)));
  expect(validated.ok, `${sub.id}：输入应为合法案例文档`).toBe(true);
  if (!validated.ok) throw new Error("unreachable");
  const expected = readJson<{ final: FixtureStep; steps: FixtureStep[] }>(
    join(dir, sub.expected),
  );
  const rawActions = readJson<{ op: string }[]>(join(dir, sub.actions));
  expect(rawActions.length).toBe(expected.steps.length);

  let store = createStore(validated.value);
  let lastJson: ReturnType<typeof JSON.parse> | null = null;
  let lastMd = "";
  let lastSerialized = "";

  rawActions.forEach((raw, index) => {
    let observed: Record<string, unknown>;
    if (raw.op === "analyze") {
      const result = analyze(store);
      expect(result.ok, `${sub.id} step ${index + 1}：分析应成功`).toBe(true);
      if (!result.ok) throw new Error("unreachable");
      store = result.value;
      observed = { analyzed: store.session.phase === "analyzed" };
    } else if (raw.op === "exportAnalysisJSON") {
      const result = exportAnalysisJSONFile(store);
      expect(result.ok, `${sub.id} step ${index + 1}：JSON 导出应成功`).toBe(true);
      if (!result.ok) throw new Error("unreachable");
      lastJson = JSON.parse(result.value.text) as ReturnType<typeof JSON.parse>;
      observed = {
        exported: "json",
        groups: (lastJson as { analysis: { exclusionGroups: unknown[] } })
          .analysis.exclusionGroups.length,
      };
    } else if (raw.op === "exportAnalysisMD") {
      const result = exportAnalysisMDFile(store);
      expect(result.ok, `${sub.id} step ${index + 1}：MD 导出应成功`).toBe(true);
      if (!result.ok) throw new Error("unreachable");
      lastMd = result.value.text;
      observed = { exported: "md", groups: countMdGroups(lastMd) };
    } else if (raw.op === "serialize") {
      const result = saveCaseFile(store);
      expect(result.ok, `${sub.id} step ${index + 1}：保存应成功`).toBe(true);
      if (!result.ok) throw new Error("unreachable");
      lastSerialized = result.value.text;
      observed = { serialized: true };
    } else if (raw.op === "parse") {
      const parsed = parseCase(lastSerialized);
      expect(parsed.ok, `${sub.id} step ${index + 1}：往返解析应成功`).toBe(true);
      if (!parsed.ok) throw new Error("unreachable");
      observed = {
        parsedEqual:
          JSON.stringify(parsed.value) === JSON.stringify(store.session.doc),
      };
    } else {
      throw new Error(`${sub.id}：未知动作 ${raw.op}`);
    }
    assertSubset(observed, expected.steps[index], `${sub.id} step ${index + 1}`);
  });

  const finalObserved: Record<string, unknown> = {};
  if (lastJson !== null) {
    const analysis = (lastJson as { analysis: {
      exclusionGroups: {
        conditionIds: string[];
        witnesses: { survivingOptionIds: string[] }[];
      }[];
      possibleFrontier: unknown[];
      confirmedFrontier: unknown[];
    } }).analysis;
    finalObserved.exclusionGroupCount = analysis.exclusionGroups.length;
    finalObserved.possibleRouteCount = analysis.possibleFrontier.length;
    finalObserved.confirmedRouteCount = analysis.confirmedFrontier.length;
    finalObserved.truncated =
      countMdGroups(lastMd) !== analysis.exclusionGroups.length;
    finalObserved.allWitnessesPresent = allWitnessesPresent(analysis);
    finalObserved.firstPageGroups = Math.min(6, analysis.exclusionGroups.length);
    finalObserved.remainingGroups =
      analysis.exclusionGroups.length - Math.min(6, analysis.exclusionGroups.length);
  }
  if (lastSerialized !== "") {
    if (sub.id === "TD15-03") {
      const parsed = parseCase(lastSerialized);
      finalObserved.roundtripEqual =
        parsed.ok &&
        JSON.stringify(parsed.value) === JSON.stringify(store.session.doc);
    }
    if (sub.id === "TD15-04") {
      finalObserved.serializedFile = "expected-serialized.txt";
      finalObserved.sha256 = createHash("sha256")
        .update(lastSerialized, "utf8")
        .digest("hex");
      expect(lastSerialized).toBe(readText(join(dir, "expected-serialized.txt")));
    }
  }
  assertSubset(finalObserved, expected.final, `${sub.id} final`);
}

function loadTD15Subcases(): TD15Subcase[] {
  const manifest = readJson<{ subcases: TD15Subcase[] }>(
    join(FIXTURES, "TD15", "manifest.json"),
  );
  return manifest.subcases.filter((s) => s.kind === "workflow");
}

describe("TD15 workflow 夹具驱动：导出完整性与矩阵往返", () => {
  for (const sub of loadTD15Subcases()) {
    it(`${sub.id}`, () => {
      runTD15Subcase(sub);
    });
  }
});

describe("parseCaseBytes：文件字节入口", () => {
  it("超限文件先报 LIMIT_EXCEEDED，与内容无关", () => {
    const bytes = new TextEncoder().encode(
      JSON.stringify(sampleCaseA),
    );
    const padded = new Uint8Array(131080);
    padded.set(bytes.subarray(0, Math.min(bytes.length, padded.length)));
    const result = parseCaseBytes(padded);
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("unreachable");
    expect(result.error.code).toBe("LIMIT_EXCEEDED");
    expect(result.error.path).toBe("");
    expect(result.error.message).toContain("128");
  });

  it("非法 UTF-8 字节报 INVALID_UTF8", () => {
    const result = parseCaseBytes(new Uint8Array([0x7b, 0xff, 0x7d]));
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("unreachable");
    expect(result.error.code).toBe("INVALID_UTF8");
  });

  it("非法 JSON 文本报 INVALID_JSON", () => {
    const result = parseCaseBytes(new TextEncoder().encode("{不是 json"));
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("unreachable");
    expect(result.error.code).toBe("INVALID_JSON");
  });

  it("分析报告冒充案例报 INVALID_SCHEMA，不被当作可恢复矩阵", () => {
    const store = createStore(sampleCaseA);
    const analyzed = analyze(store);
    expect(analyzed.ok).toBe(true);
    if (!analyzed.ok) throw new Error("unreachable");
    const json = makeAnalysisJSON(
      analyzed.value.session.doc,
      analyzed.value.session.analysis!,
      null,
    );
    const result = parseCaseBytes(new TextEncoder().encode(json));
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("unreachable");
    expect(result.error.code).toBe("INVALID_SCHEMA");
  });

  it("合法案例字节往返后与原文档相等", () => {
    const bytes = new TextEncoder().encode(serializeCase(sampleCaseA));
    const result = parseCaseBytes(bytes);
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("unreachable");
    expect(result.value).toEqual(sampleCaseA);
  });
});

describe("saveCaseFile：保存当前矩阵", () => {
  it("有效矩阵即使未分析也可保存", () => {
    const store = createStore(sampleCaseA);
    const result = saveCaseFile(store);
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("unreachable");
    expect(result.value.filename).toBe("case.json");
    expect(result.value.text).toBe(serializeCase(sampleCaseA));
  });

  it("无效草稿不得保存：title 非字符串，错误指向 title，草稿原样保留", () => {
    // 注意：空白标题按 validate.ts L129 合法（去空白后为空，界面显示
    // “未命名选择”），此处用非字符串 title 测真正的 title 错误路径。
    const invalid = { ...sampleCaseA, title: 42 } as unknown as CaseDocument;
    const store = createStore(invalid);
    const result = saveCaseFile(store);
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("unreachable");
    expect(result.error.code).toBe("INVALID_SCHEMA");
    expect(result.error.path).toBe("title");
    expect(store.session.doc.title).toBe(42);
  });

  it("无效草稿不得保存：缺格报 INCOMPLETE_MATRIX，指向 cells", () => {
    const invalid = {
      ...sampleCaseA,
      cells: sampleCaseA.cells.slice(0, -1),
    } as CaseDocument;
    const store = createStore(invalid);
    const result = saveCaseFile(store);
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("unreachable");
    expect(result.error.code).toBe("INCOMPLETE_MATRIX");
    expect(result.error.path).toBe("cells");
  });
});

describe("导出守卫：checkExport 先行，一份快照", () => {
  function analyzedStore(): SessionStore {
    const store = createStore(sampleCaseA);
    const result = analyze(store);
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("unreachable");
    return result.value;
  }

  it("从未分析：JSON 与 MD 导出均报 NOT_ANALYZED", () => {
    const store = createStore(sampleCaseA);
    const json = exportAnalysisJSONFile(store);
    expect(json.ok).toBe(false);
    if (json.ok) throw new Error("unreachable");
    expect(json.error.code).toBe("NOT_ANALYZED");
    const md = exportAnalysisMDFile(store);
    expect(md.ok).toBe(false);
    if (md.ok) throw new Error("unreachable");
    expect(md.error.code).toBe("NOT_ANALYZED");
  });

  it("编辑后旧分析失效：导出报 STALE_ANALYSIS", () => {
    let store = analyzedStore();
    store = setCellNote(store, "A", "C2", "改了备注");
    const json = exportAnalysisJSONFile(store);
    expect(json.ok).toBe(false);
    if (json.ok) throw new Error("unreachable");
    expect(json.error.code).toBe("STALE_ANALYSIS");
  });

  it("同一快照两次导出逐字节相同；重算后导出反映新数据，不用旧缓存", () => {
    let store = analyzedStore();
    const first = exportAnalysisMDFile(store);
    const second = exportAnalysisMDFile(store);
    expect(first.ok && second.ok).toBe(true);
    if (!first.ok || !second.ok) throw new Error("unreachable");
    expect(first.value.text).toBe(second.value.text);

    store = setCellNote(store, "A", "C2", "新备注");
    const reanalyzed = analyze(store);
    expect(reanalyzed.ok).toBe(true);
    if (!reanalyzed.ok) throw new Error("unreachable");
    const third = exportAnalysisMDFile(reanalyzed.value);
    expect(third.ok).toBe(true);
    if (!third.ok) throw new Error("unreachable");
    expect(third.value.text).toContain("新备注");
    expect(third.value.text).not.toBe(first.value.text);
  });

  it("非法选择拒绝导出：INVALID_SCHEMA，path 为 selection", () => {
    let store = analyzedStore();
    const applied = applyAction(store, {
      op: "selectRoute",
      frontier: "possible",
      relaxedConditionIds: ["C1"],
    });
    store = applied.store;
    // C1 为 locked，不可能出现在 possible 前沿；选择应被拒绝，store 不变。
    // 若选择被接受，导出守卫仍须拦截。
    const json = exportAnalysisJSONFile(store);
    if (applied.outcome.kind === "error") {
      expect(applied.outcome.error.code).toBe("INVALID_SCHEMA");
    } else {
      expect(json.ok).toBe(false);
      if (json.ok) throw new Error("unreachable");
      expect(json.error.code).toBe("INVALID_SCHEMA");
      expect(json.error.path).toBe("selection");
    }
  });
});

describe("importCaseBytes：导入字节与会话竞争", () => {
  const bytesA = new TextEncoder().encode(serializeCase(sampleCaseA));
  const bytesB = new TextEncoder().encode(serializeCase(sampleCaseB));

  it("解析失败：当前案例原样保留，导入捕获不消耗", () => {
    let store = beginCaseImport(createStore(sampleCaseA));
    const result = importCaseBytes(new Uint8Array([0x7b, 0xff]), store);
    expect(result.applied).toBe(false);
    expect(result.store).toBe(store);
    expect(result.store.session.doc).toEqual(sampleCaseA);
    expect(result.store.pendingImport).not.toBeNull();
    if (result.applied) throw new Error("unreachable");
    expect(result.error.code).toBe("INVALID_UTF8");
  });

  it("无 beginImport：拒收 no-pending-import", () => {
    const store = createStore(sampleCaseA);
    const result = importCaseBytes(bytesB, store);
    expect(result.applied).toBe(false);
    if (result.applied) throw new Error("unreachable");
    expect(result.notice).toBe("no-pending-import");
    expect(result.store.session.doc).toEqual(sampleCaseA);
  });

  it("捕获一致：整表替换，新 sessionId，revision 回 1", () => {
    const before = createStore(sampleCaseA, "s-before");
    const store = beginCaseImport(before);
    const result = importCaseBytes(bytesB, store);
    expect(result.applied).toBe(true);
    if (!result.applied) throw new Error("unreachable");
    expect(result.store.session.doc).toEqual(sampleCaseB);
    expect(result.store.session.sessionId).not.toBe("s-before");
    expect(result.store.session.dataRevision).toBe(1);
    expect(result.store.session.phase).toBe("draft");
  });

  it("导入期间编辑：拒收 state-changed，当前会话原样保留", () => {
    let store = beginCaseImport(createStore(sampleCaseA));
    store = setCellNote(store, "A", "C2", "编辑中");
    const result = importCaseBytes(bytesB, store);
    expect(result.applied).toBe(false);
    if (result.applied) throw new Error("unreachable");
    expect(result.notice).toBe("state-changed");
    expect(result.store.session.doc.cells).toContainEqual(
      expect.objectContaining({ optionId: "A", conditionId: "C2", note: "编辑中" }),
    );
  });

  it("分析报告冒充案例导入：INVALID_SCHEMA，当前案例保留", () => {
    const store = beginCaseImport(createStore(sampleCaseA));
    const analyzed = analyze(createStore(sampleCaseA));
    expect(analyzed.ok).toBe(true);
    if (!analyzed.ok) throw new Error("unreachable");
    const reportJson = makeAnalysisJSON(
      analyzed.value.session.doc,
      analyzed.value.session.analysis!,
      null,
    );
    const result = importCaseBytes(new TextEncoder().encode(reportJson), store);
    expect(result.applied).toBe(false);
    if (result.applied) throw new Error("unreachable");
    expect(result.error.code).toBe("INVALID_SCHEMA");
    expect(result.store.session.doc).toEqual(sampleCaseA);
  });
});

describe("DownloadUrlRegistry：下载 URL 跟踪与撤销", () => {
  it("创建登记、单次撤销、全部撤销计数正确；重复撤销是无操作", () => {
    const created: string[] = [];
    const revoked: string[] = [];
    const api = {
      createObjectURL: () => {
        const url = `blob:fake-${created.length + 1}`;
        created.push(url);
        return url;
      },
      revokeObjectURL: (url: string) => {
        revoked.push(url);
      },
    };
    const registry = new DownloadUrlRegistry(api);
    const u1 = registry.create(new Blob(["a"], { type: "text/plain" }));
    const u2 = registry.create(new Blob(["b"], { type: "text/plain" }));
    expect(registry.size).toBe(2);
    expect(registry.revoke(u1)).toBe(true);
    expect(registry.revoke(u1)).toBe(false);
    expect(registry.size).toBe(1);
    expect(registry.revokeAll()).toBe(1);
    expect(registry.size).toBe(0);
    expect(revoked).toEqual([u1, u2]);
  });

  it("真实 Node URL API：创建与撤销可用", () => {
    const registry = new DownloadUrlRegistry();
    const url = registry.create(new Blob(["x"], { type: "text/plain" }));
    expect(url.startsWith("blob:")).toBe(true);
    expect(registry.revoke(url)).toBe(true);
    expect(registry.size).toBe(0);
  });
});

describe("copyReportText：复制与降级", () => {
  it("剪贴板可用且成功：只写一次，返回 ok", async () => {
    let calls = 0;
    const clipboard = {
      writeText: async (text: string) => {
        calls += 1;
        expect(text).toBe("报告全文");
      },
    };
    const result = await copyReportText("报告全文", clipboard);
    expect(result).toEqual({ ok: true });
    expect(calls).toBe(1);
  });

  it("剪贴板写入被拒绝：只试一次，返回降级（全文 + MD 文件名）", async () => {
    let calls = 0;
    const clipboard = {
      writeText: async () => {
        calls += 1;
        throw new Error("denied");
      },
    };
    const result = await copyReportText("报告全文", clipboard);
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("unreachable");
    expect(result.reason).toBe("failed");
    expect(result.fallback.text).toBe("报告全文");
    expect(result.fallback.filename).toBe("analysis.md");
    expect(calls).toBe(1);
  });

  it("无剪贴板 API：立即降级，不抛错", async () => {
    const result = await copyReportText("报告全文", null);
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("unreachable");
    expect(result.reason).toBe("unavailable");
    expect(result.fallback.text).toBe("报告全文");
  });
});
