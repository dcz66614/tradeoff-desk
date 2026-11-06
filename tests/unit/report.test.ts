// P013 T009 Markdown 报告与分析 JSON 内容测试。
//
// 对照 tests/fixtures/TD16（HTML 样字符串与中文输入）的 unit 夹具，
// 加报告结构、选择渲染、确定性与分析 JSON 结构的单元断言。
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { Analysis, CaseDocument } from "../../src/domain/types.js";
import { validateCase } from "../../src/core/validate.js";
import { analyzeCase } from "../../src/core/analyze.js";
import { parseCase, serializeCase } from "../../src/io/case-json.js";
import { makeAnalysisJSON } from "../../src/io/analysis-json.js";
import { escapeMdText, makeAnalysisReport } from "../../src/io/report-md.js";
import { analyze, createStore, selectRoute } from "../../src/state/session.js";
import { sampleCaseA } from "../../src/mocks/cases.js";

const FIXTURES = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "fixtures",
);

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

function loadValidDoc(path: string): CaseDocument {
  const result = validateCase(readJson<unknown>(path));
  expect(result.ok, `${path} 应为合法案例文档`).toBe(true);
  if (!result.ok) throw new Error("unreachable");
  return result.value;
}

function analyzeDoc(doc: CaseDocument): Analysis {
  return analyzeCase(doc);
}

describe("TD16-01：备注中的 HTML 标签只当纯文本", () => {
  const dir = join(FIXTURES, "TD16");
  const doc = loadValidDoc(join(dir, "input-01.json"));
  const expected = readJson<{
    assertions: { notePreserved: string; serializedContains: string };
  }>(join(dir, "expected-01.json"));
  const note = expected.assertions.notePreserved;

  it("Case JSON 序列化保留备注原文，不转义、不剥离", () => {
    const serialized = serializeCase(doc);
    expect(serialized).toContain(note);
    const parsed = parseCase(serialized);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) throw new Error("unreachable");
    const cell = parsed.value.cells.find(
      (c) => c.optionId === "B" && c.conditionId === "C4",
    );
    expect(cell?.note).toBe(note);
  });

  it("Markdown 报告转义标签：显示为文字，不含可执行 HTML", () => {
    const report = makeAnalysisReport(doc, analyzeDoc(doc), null);
    expect(report).toContain(
      "&lt;script&gt;alert(1)&lt;/script&gt;&lt;img src=x onerror=alert(2)&gt;",
    );
    expect(report).not.toContain("<script>alert(1)</script>");
    expect(report).not.toContain("<img src=x onerror=alert(2)>");
  });

  it("分析 JSON 保留备注原文（JSON 字符串是数据，不是标记）", () => {
    const json = makeAnalysisJSON(doc, analyzeDoc(doc), null);
    const parsed = JSON.parse(json) as {
      case: { cells: { optionId: string; conditionId: string; note: string }[] };
    };
    const cell = parsed.case.cells.find(
      (c) => c.optionId === "B" && c.conditionId === "C4",
    );
    expect(cell?.note).toBe(note);
  });

  it("escapeMdText：&、<、>、| 均转义", () => {
    expect(escapeMdText("a & b <c> d|e")).toBe("a &amp; b &lt;c&gt; d\\|e");
  });
});

describe("TD16-02：中文与代理对字符", () => {
  const dir = join(FIXTURES, "TD16");
  const doc = loadValidDoc(join(dir, "input-02.json"));
  const expected = readJson<{
    assertions: { noteUtf16Lengths: Record<string, number> };
  }>(join(dir, "expected-02.json"));

  it("备注 UTF-16 长度与夹具一致（代理对计 2 个单位）", () => {
    for (const [key, length] of Object.entries(expected.assertions.noteUtf16Lengths)) {
      const [optionId, conditionId] = key.split("/");
      const cell = doc.cells.find(
        (c) => c.optionId === optionId && c.conditionId === conditionId,
      );
      expect(cell, `${key} 格子应存在`).toBeDefined();
      expect(cell!.note.length, `${key} 备注 UTF-16 长度`).toBe(length);
    }
  });

  it("序列化往返后备注逐字相等（含代理对字符）", () => {
    const parsed = parseCase(serializeCase(doc));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) throw new Error("unreachable");
    expect(parsed.value.cells).toEqual(doc.cells);
    const a = doc.cells.find(
      (c) => c.optionId === "A" && c.conditionId === "C2",
    );
    expect(a?.note).toBe("问了主办方，待回复𠮷");
    const b = doc.cells.find(
      (c) => c.optionId === "B" && c.conditionId === "C2",
    );
    expect(b?.note).toBe("含素食😀");
  });

  it("报告含中文备注原文（转义后仍可读），不丢字符", () => {
    const report = makeAnalysisReport(doc, analyzeDoc(doc), null);
    expect(report).toContain("问了主办方，待回复𠮷");
    expect(report).toContain("含素食😀");
  });
});

describe("分析 JSON 结构", () => {
  const analysis = analyzeDoc(sampleCaseA);

  it("根对象固定键顺序，版本与选择原样呈现", () => {
    const json = makeAnalysisJSON(sampleCaseA, analysis, {
      frontier: "possible",
      relaxedConditionIds: ["C2"],
    });
    const parsed = JSON.parse(json) as Record<string, unknown>;
    expect(Object.keys(parsed)).toEqual([
      "reportSchemaVersion",
      "definitionVersion",
      "case",
      "analysis",
      "selection",
    ]);
    expect(parsed.reportSchemaVersion).toBe("1.0.0");
    expect(parsed.definitionVersion).toBe("1.0.0");
    expect(parsed.selection).toEqual({
      frontier: "possible",
      relaxedConditionIds: ["C2"],
    });
    const inner = parsed.analysis as Record<string, unknown>;
    expect(Object.keys(inner)).toEqual([
      "definitionVersion",
      "baseline",
      "exclusionGroups",
      "possibleFrontier",
      "confirmedFrontier",
    ]);
  });

  it("case 与 serializeCase 同序同值", () => {
    const json = makeAnalysisJSON(sampleCaseA, analysis, null);
    const parsed = JSON.parse(json) as { case: unknown };
    expect(parsed.case).toEqual(JSON.parse(serializeCase(sampleCaseA)));
  });

  it("含全部 32 组与 5+5 条路线（TD07-32-groups），无截断", () => {
    const doc = loadValidDoc(
      join(FIXTURES, "TD15", "input-02.json"),
    );
    const full = analyzeDoc(doc);
    expect(full.exclusionGroups).toHaveLength(32);
    expect(full.possibleFrontier).toHaveLength(5);
    expect(full.confirmedFrontier).toHaveLength(5);
    const json = makeAnalysisJSON(doc, full, null);
    const parsed = JSON.parse(json) as {
      analysis: {
        exclusionGroups: unknown[];
        possibleFrontier: unknown[];
        confirmedFrontier: unknown[];
      };
    };
    expect(parsed.analysis.exclusionGroups).toHaveLength(32);
    expect(parsed.analysis.possibleFrontier).toHaveLength(5);
    expect(parsed.analysis.confirmedFrontier).toHaveLength(5);
  });
});

describe("Markdown 报告结构（样例 A）", () => {
  const analysis = analyzeDoc(sampleCaseA);
  const report = makeAnalysisReport(sampleCaseA, analysis, null);

  it("含标题、版本、输入矩阵与条件类型", () => {
    expect(report).toContain("# 取舍台分析报告");
    expect(report).toContain("案例 schemaVersion：1.0.0");
    expect(report).toContain("定义版本：1.0.0");
    expect(report).toContain("C1 无需参与者登录（不可协商）");
    expect(report).toContain("C2 三十分钟内（可协商）");
    expect(report).toContain("C3 每人有实操（可协商）");
    expect(report).toContain("C4 可导出个人作品（可协商）");
    expect(report).toContain("| A 屏幕演示 | 满足 | 满足 | 不满足 | 不满足 |");
    expect(report).toContain("| B 结对练习 | 满足 | 不满足 | 满足 | 未知 |");
    expect(report).toContain("| C 账号制实验 | 不满足 | 满足 | 满足 | 满足 |");
  });

  it("含候选结果总数与每项失败/未知原因", () => {
    // 样例 A 三个候选全部已排除（B 既不满足 C2 又未知 C4，仍为已排除）。
    expect(report).toContain("候选结果（共 3 个：按表满足 0 个、待核实 0 个、已排除 3 个）");
    expect(report).toContain("A 屏幕演示：已排除；不满足：C3 每人有实操、C4 可导出个人作品");
    expect(report).toContain("B 结对练习：已排除；不满足：C2 三十分钟内；未知：C4 可导出个人作品");
    expect(report).toContain("C 账号制实验：已排除；不满足：C1 无需参与者登录");
  });

  it("含全部排除组与见证，无截断", () => {
    expect(report).toContain("已知排除组（共 2 组）");
    expect(report).toContain("1. {C1, C2, C3}");
    expect(report).toContain("2. {C1, C2, C4}");
    expect(report).toContain("去掉 C1 后");
    expect(report).toContain("去掉 C2 后");
  });

  it("含两类完整前沿", () => {
    expect(report).toContain("尚有可能的放宽路线（共 2 条）");
    expect(report).toContain("按表满足的放宽路线（共 2 条）");
    expect(report).toContain("1. 放宽 {C2}");
    expect(report).toContain("2. 放宽 {C3, C4}");
    expect(report).toContain("保留要求：");
    expect(report).toContain("按表满足：A 屏幕演示");
    expect(report).toContain("1. 放宽 {C2, C4}");
    expect(report).toContain("按表满足：B 结对练习");
  });

  it("未选择时明确写出未选择；剩余未知项列出全部未知格子", () => {
    expect(report).toContain("（未选择取舍路线）");
    expect(report).toContain("## 剩余未知项");
    // 样例 A 只有一个未知格子：B / C4。
    expect(report).toContain("B 结对练习 / C4 可导出个人作品");
    expect(report).toContain("全部未知格子：");
  });

  it("零保留条件时写出“保留条件 0 条”（合成全放宽路线）", () => {
    // 前沿的极小路线不会放宽全部条件；此处用合成 Analysis 直接测渲染分支。
    const synthetic: Analysis = {
      ...analysis,
      possibleFrontier: [
        {
          relaxedConditionIds: ["C1", "C2", "C3", "C4"],
          satisfiedOptionIds: ["A", "B", "C"],
          pendingOptions: [],
        },
      ],
    };
    const full = makeAnalysisReport(sampleCaseA, synthetic, {
      frontier: "possible",
      relaxedConditionIds: ["C1", "C2", "C3", "C4"],
    });
    expect(full).toContain("保留条件 0 条，当前没有剩余检查条件");
  });
});

describe("Markdown 报告：当前选择渲染", () => {
  it("所选路线在前沿中：渲染路线卡片", () => {
    const store = createStore(sampleCaseA);
    const analyzed = analyze(store);
    expect(analyzed.ok).toBe(true);
    if (!analyzed.ok) throw new Error("unreachable");
    const selected = selectRoute(analyzed.value, {
      frontier: "possible",
      relaxedConditionIds: ["C2"],
    });
    expect(selected.ok).toBe(true);
    if (!selected.ok) throw new Error("unreachable");
    const report = makeAnalysisReport(
      selected.value.session.doc,
      selected.value.session.analysis!,
      selected.value.session.selection,
    );
    expect(report).toContain("## 当前选择");
    expect(report).toContain("前沿：尚有可能；放宽：{C2}");
    expect(report).toContain("按表满足：无");
    expect(report).toContain("B 结对练习（未知：C4 可导出个人作品）");
  });

  it("所选路线不在其标注前沿中：不伪造路线，如实标注", () => {
    const analysis = analyzeDoc(sampleCaseA);
    const report = makeAnalysisReport(sampleCaseA, analysis, {
      frontier: "confirmed",
      relaxedConditionIds: ["C1"],
    });
    expect(report).toContain("前沿：按表满足；放宽：{C1}");
    expect(report).toContain("（该路线不在其标注的前沿中）");
  });
});

describe("报告确定性与换行", () => {
  it("同一快照两次生成逐字节相同；只含 LF；末尾换行", () => {
    const analysis = analyzeDoc(sampleCaseA);
    const json1 = makeAnalysisJSON(sampleCaseA, analysis, null);
    const json2 = makeAnalysisJSON(sampleCaseA, analysis, null);
    expect(json1).toBe(json2);
    expect(json1).not.toContain("\r");
    expect(json1.endsWith("\n")).toBe(true);

    const md1 = makeAnalysisReport(sampleCaseA, analysis, null);
    const md2 = makeAnalysisReport(sampleCaseA, analysis, null);
    expect(md1).toBe(md2);
    expect(md1).not.toContain("\r");
    expect(md1.endsWith("\n")).toBe(true);
  });

  it("32 组报告含全部 32 个组标题", () => {
    const doc = loadValidDoc(join(FIXTURES, "TD15", "input-02.json"));
    const full = analyzeDoc(doc);
    const report = makeAnalysisReport(doc, full, null);
    const headings = report
      .split("## 已知排除组")[1]
      .split("## 尚有可能")[0]
      .split("\n")
      .filter((line) => /^### \d+\. \{/.test(line));
    expect(headings).toHaveLength(32);
  });
});
