// P013 T005 — 完整分析测试。
//
// 对照 tests/fixtures/TD01–TD10 与 TD16 的全部 22 个 analysis 子例：
// analyzeCase(doc) 的完整 Analysis（基线、全部排除组与见证、两类完整
// 前沿）必须与 expected 逐字段精确一致；另测 definitionVersion、
// 输入不可变、确定性、无截断（TD07-32-groups 32 组）与无效输入的
// 抛错行为。validation / workflow 子例不喂给 analyzeCase，
// 不能假称全组通过。
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { analyzeCase } from "../../src/core/analyze.js";
import type { Analysis, CaseDocument } from "../../src/domain/types.js";
import {
  sampleAnalysisA,
  sampleCaseA,
} from "../../src/mocks/index.js";

const FIXTURES = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "fixtures",
);

interface AnalysisSubcase {
  id: string;
  input: CaseDocument;
  expected: Analysis;
}

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

/** 载入全部 analysis 子例（TD01–TD10 共 20 个 + TD16 的 2 个 = 22 个）。 */
function loadAnalysisSubcases(): AnalysisSubcase[] {
  const out: AnalysisSubcase[] = [];
  const groups = [...Array.from({ length: 10 }, (_, i) => i + 1), 16];
  for (const g of groups) {
    const group = `TD${String(g).padStart(2, "0")}`;
    const manifest = readJson<{
      subcases: {
        id: string;
        kind: string;
        input: string;
        expected: string;
      }[];
    }>(join(FIXTURES, group, "manifest.json"));
    for (const sub of manifest.subcases) {
      if (sub.kind !== "analysis") continue;
      out.push({
        id: sub.id,
        input: readJson<CaseDocument>(join(FIXTURES, group, sub.input)),
        expected: readJson<Analysis>(join(FIXTURES, group, sub.expected)),
      });
    }
  }
  return out;
}

const SUBCASES = loadAnalysisSubcases();
const BY_ID = new Map(SUBCASES.map((s) => [s.id, s]));

/** 递归冻结：输入对象在计算中不得被改动（严格模式下改动会抛错）。 */
function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null) {
    for (const v of Object.values(value)) deepFreeze(v);
    Object.freeze(value);
  }
  return value;
}

describe("analyzeCase matches gold analyses", () => {
  it("loads 22 analysis subcases from TD01–TD10 and TD16", () => {
    expect(SUBCASES).toHaveLength(22);
  });

  for (const sub of SUBCASES) {
    it(`${sub.id}: full Analysis equals expected`, () => {
      // TD16 的 expected 文件除 Analysis 字段外还带顶层 `assertions`
      //（备注原样保留、UTF-16 长度等，是 T003/T009 的断言，不属于
      // Analysis），比较前剥离该键；Analysis 五个字段必须逐字段一致。
      const { assertions: _assertions, ...analysisExpected } =
        sub.expected as Analysis & { assertions?: unknown };
      expect(analyzeCase(sub.input)).toEqual(analysisExpected);
    });
  }

  it("sample A analysis equals the hand-derived mock analysis", () => {
    expect(analyzeCase(sampleCaseA)).toEqual(sampleAnalysisA);
  });

  it("definitionVersion is 1.0.0 in every subcase", () => {
    for (const sub of SUBCASES) {
      expect(analyzeCase(sub.input).definitionVersion).toBe("1.0.0");
    }
  });
});

describe("analyzeCase completeness", () => {
  it("TD07-32-groups: no truncation — 32 exclusion groups, 5+5 frontier routes", () => {
    const analysis = analyzeCase(BY_ID.get("TD07-32-groups")!.input);
    expect(analysis.exclusionGroups).toHaveLength(32);
    expect(analysis.possibleFrontier).toHaveLength(5);
    expect(analysis.confirmedFrontier).toHaveLength(5);
    // 每个排除组都有逐项见证，见证候选真实存在。
    for (const g of analysis.exclusionGroups) {
      expect(g.witnesses.length).toBe(g.conditionIds.length);
      for (const w of g.witnesses) {
        expect(g.conditionIds).toContain(w.removedConditionId);
        expect(w.survivingOptionIds.length).toBeGreaterThan(0);
      }
    }
  });

  it("TD01 sample A exact results: 2 groups, 2+2 routes", () => {
    const analysis = analyzeCase(BY_ID.get("TD01-01")!.input);
    expect(analysis.exclusionGroups.map((g) => g.conditionIds)).toEqual([
      ["C1", "C2", "C3"],
      ["C1", "C2", "C4"],
    ]);
    expect(analysis.possibleFrontier.map((r) => r.relaxedConditionIds)).toEqual([
      ["C2"],
      ["C3", "C4"],
    ]);
    expect(analysis.confirmedFrontier.map((r) => r.relaxedConditionIds)).toEqual([
      ["C2", "C4"],
      ["C3", "C4"],
    ]);
  });
});

describe("analyzeCase purity", () => {
  it("does not modify the input document", () => {
    const input = JSON.parse(JSON.stringify(sampleCaseA)) as CaseDocument;
    const before = JSON.stringify(input);
    analyzeCase(input);
    expect(JSON.stringify(input)).toBe(before);
  });

  it("does not modify a deep-frozen input", () => {
    const frozen = deepFreeze(
      JSON.parse(JSON.stringify(sampleCaseA)) as CaseDocument,
    );
    const before = JSON.stringify(frozen);
    const analysis = analyzeCase(frozen);
    expect(analysis.possibleFrontier).toHaveLength(2);
    expect(JSON.stringify(frozen)).toBe(before);
  });

  it("is deterministic across runs", () => {
    expect(analyzeCase(sampleCaseA)).toEqual(analyzeCase(sampleCaseA));
  });

  it("returns fresh objects on each call (no shared mutable state)", () => {
    const a = analyzeCase(sampleCaseA);
    const b = analyzeCase(sampleCaseA);
    expect(a).toEqual(b);
    expect(a).not.toBe(b);
    expect(a.baseline).not.toBe(b.baseline);
    expect(a.possibleFrontier).not.toBe(b.possibleFrontier);
  });
});

describe("analyzeCase on invalid input", () => {
  it("throws with the structural error code for a missing cell", () => {
    const broken = JSON.parse(JSON.stringify(sampleCaseA)) as CaseDocument;
    broken.cells = broken.cells.filter(
      (c) => !(c.optionId === "A" && c.conditionId === "C1"),
    );
    expect(() => analyzeCase(broken)).toThrow("[INCOMPLETE_MATRIX]");
  });

  it("throws with the structural error code for a dangling cell reference", () => {
    const broken = JSON.parse(JSON.stringify(sampleCaseA)) as CaseDocument;
    broken.cells[0].conditionId = "C9";
    expect(() => analyzeCase(broken)).toThrow("[INVALID_SCHEMA]");
  });

  it("throws for an empty options list", () => {
    const broken = JSON.parse(JSON.stringify(sampleCaseA)) as CaseDocument;
    broken.options = [];
    broken.cells = [];
    expect(() => analyzeCase(broken)).toThrow("[NO_OPTIONS]");
  });
});
