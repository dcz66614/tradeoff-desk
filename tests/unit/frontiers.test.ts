// P013 T005 — 两类前沿与路线预览测试。
//
// 对照 tests/fixtures/TD01–TD10 与 TD16 的全部 22 个 analysis 子例：
// computeFrontiers 的两类前沿必须与 expected 精确一致；
// 另测边界（空数组与空移除路线之别、possible 空路线不压掉 confirmed、
// locked 从不进入移除集合、all-pass 只需空移除、全部放宽保留条件为零、
// 不同条数但互不包含的极小路线都保留）、previewRoute 的错误约定、
// 输入不可变与确定性。本测试不验证基线与排除组（T004 已验收），
// 不调用 analyzeCase 的完整 Analysis（见 analysis.test.ts）。
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { analyzeCase } from "../../src/core/analyze.js";
import { createCaseIndex } from "../../src/core/classify.js";
import {
  computeFrontiers,
  previewRoute,
} from "../../src/core/frontiers.js";
import type { Analysis, CaseDocument } from "../../src/domain/types.js";
import { sampleCaseA, sampleCaseB } from "../../src/mocks/index.js";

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

function frontiersOf(input: CaseDocument) {
  const indexed = createCaseIndex(input);
  expect(indexed.ok).toBe(true);
  if (!indexed.ok) throw new Error("fixture input should index");
  return computeFrontiers(indexed.value);
}

/** 递归冻结：输入对象在计算中不得被改动（严格模式下改动会抛错）。 */
function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null) {
    for (const v of Object.values(value)) deepFreeze(v);
    Object.freeze(value);
  }
  return value;
}

describe("computeFrontiers matches gold frontiers", () => {
  it("loads 22 analysis subcases from TD01–TD10 and TD16", () => {
    expect(SUBCASES).toHaveLength(22);
  });

  for (const sub of SUBCASES) {
    it(`${sub.id}: possibleFrontier equals expected`, () => {
      expect(frontiersOf(sub.input).possibleFrontier).toEqual(
        sub.expected.possibleFrontier,
      );
    });
    it(`${sub.id}: confirmedFrontier equals expected`, () => {
      expect(frontiersOf(sub.input).confirmedFrontier).toEqual(
        sub.expected.confirmedFrontier,
      );
    });
  }
});

describe("frontier boundary semantics", () => {
  it("TD02: empty-relaxation possible route does not suppress confirmed routes", () => {
    const sub = BY_ID.get("TD02-01");
    expect(sub).toBeDefined();
    const f = frontiersOf(sub!.input);
    expect(f.possibleFrontier).toHaveLength(1);
    expect(f.possibleFrontier[0].relaxedConditionIds).toEqual([]);
    expect(f.confirmedFrontier).toHaveLength(2);
    expect(f.confirmedFrontier.map((r) => r.relaxedConditionIds)).toEqual([
      ["C2", "C4"],
      ["C3", "C4"],
    ]);
  });

  it("[] is not an empty-relaxation route: TD05 possible has one [] route, confirmed is []", () => {
    const f = frontiersOf(BY_ID.get("TD05-01")!.input);
    expect(f.possibleFrontier).toHaveLength(1);
    expect(f.possibleFrontier[0].relaxedConditionIds).toEqual([]);
    expect(f.possibleFrontier[0].satisfiedOptionIds).toEqual([]);
    expect(f.possibleFrontier[0].pendingOptions).toHaveLength(3);
    expect(f.confirmedFrontier).toEqual([]);
  });

  it("TD03: locked condition never enters a relaxed set; no routes at all", () => {
    const f = frontiersOf(BY_ID.get("TD03-01")!.input);
    expect(f.possibleFrontier).toEqual([]);
    expect(f.confirmedFrontier).toEqual([]);
    const analysis = analyzeCase(BY_ID.get("TD03-01")!.input);
    expect(analysis.exclusionGroups).toHaveLength(1);
    expect(analysis.exclusionGroups[0].conditionIds).toEqual(["C1"]);
  });

  it("TD04 all-pass: each frontier holds exactly the empty-relaxation route", () => {
    const f = frontiersOf(BY_ID.get("TD04-01")!.input);
    expect(f.possibleFrontier).toEqual([
      {
        relaxedConditionIds: [],
        satisfiedOptionIds: ["A", "B", "C"],
        pendingOptions: [],
      },
    ]);
    expect(f.confirmedFrontier).toEqual(f.possibleFrontier);
  });

  it("TD06-01: relaxing all negotiable unknowns leaves zero retained conditions", () => {
    const f = frontiersOf(BY_ID.get("TD06-01")!.input);
    expect(f.confirmedFrontier).toEqual([
      {
        relaxedConditionIds: ["C1", "C2", "C3", "C4"],
        satisfiedOptionIds: ["A", "B", "C"],
        pendingOptions: [],
      },
    ]);
    // 全放宽后保留条件数为零：路线中无任何 pending，未知不再阻断。
    expect(f.confirmedFrontier[0].pendingOptions).toEqual([]);
  });

  it("TD07-32-groups: all five incomparable minimal routes are kept in each frontier", () => {
    const f = frontiersOf(BY_ID.get("TD07-32-groups")!.input);
    expect(f.possibleFrontier).toHaveLength(5);
    expect(f.confirmedFrontier).toHaveLength(5);
    expect(f.possibleFrontier).toEqual(f.confirmedFrontier);
    expect(f.possibleFrontier.map((r) => r.relaxedConditionIds)).toEqual([
      ["C1", "C2"],
      ["C10", "C9"],
      ["C3", "C4"],
      ["C5", "C6"],
      ["C7", "C8"],
    ]);
  });

  it("TD07-01/02: minimal sets of different sizes are all kept (no shortest-only filter)", () => {
    // TD07-01：排除组 {C1}（大小 1）与 {C2,C3}（大小 2）同为包含极小，
    // C1 locked 使两类前沿为空——“不同大小”体现在排除组上。
    const g01 = analyzeCase(BY_ID.get("TD07-01")!.input);
    expect(g01.exclusionGroups.map((g) => g.conditionIds)).toEqual([
      ["C1"],
      ["C2", "C3"],
    ]);
    expect(g01.possibleFrontier).toEqual([]);
    expect(g01.confirmedFrontier).toEqual([]);
    // TD07-02：路线 {C2}（大小 1）与 {C3,C4,C5}（大小 3）同为包含极小。
    const f02 = frontiersOf(BY_ID.get("TD07-02")!.input);
    expect(f02.possibleFrontier.map((r) => r.relaxedConditionIds)).toEqual([
      ["C2"],
      ["C3", "C4", "C5"],
    ]);
    expect(f02.confirmedFrontier.map((r) => r.relaxedConditionIds)).toEqual([
      ["C2"],
      ["C3", "C4", "C5"],
    ]);
  });

  it("routes are sorted by (relaxed count, ID lexicographic) in every subcase", () => {
    const compare = (a: string[], b: string[]): number => {
      if (a.length !== b.length) return a.length - b.length;
      const aj = a.join(",");
      const bj = b.join(",");
      return aj < bj ? -1 : aj > bj ? 1 : 0;
    };
    for (const sub of SUBCASES) {
      const f = frontiersOf(sub.input);
      for (const frontier of [f.possibleFrontier, f.confirmedFrontier]) {
        const keys = frontier.map((r) => r.relaxedConditionIds);
        const sorted = [...keys].sort(compare);
        expect(keys).toEqual(sorted);
      }
    }
  });

  it("pending unknowns are recomputed on retained conditions only", () => {
    // 样例 A 放宽 [C2]：B 的 C4 仍为未知（保留），C2 已取消不再出现。
    const route = previewRoute(sampleCaseA, ["C2"]);
    expect(route).toEqual({
      ok: true,
      value: {
        relaxedConditionIds: ["C2"],
        satisfiedOptionIds: [],
        pendingOptions: [{ optionId: "B", unknownConditionIds: ["C4"] }],
      },
    });
    // 放宽 [C2, C4]：B 按剩余 C1/C3 满足；C4 是取消要求，事实仍未知，
    // 但不再列为剩余阻断。
    const route2 = previewRoute(sampleCaseA, ["C2", "C4"]);
    expect(route2).toEqual({
      ok: true,
      value: {
        relaxedConditionIds: ["C2", "C4"],
        satisfiedOptionIds: ["B"],
        pendingOptions: [],
      },
    });
  });
});

describe("previewRoute", () => {
  it("sample A [] route equals the baseline split", () => {
    expect(previewRoute(sampleCaseA, [])).toEqual({
      ok: true,
      value: {
        relaxedConditionIds: [],
        satisfiedOptionIds: [],
        pendingOptions: [],
      },
    });
  });

  it("sample B [] route has B pending on C2/C4", () => {
    expect(previewRoute(sampleCaseB, [])).toEqual({
      ok: true,
      value: {
        relaxedConditionIds: [],
        satisfiedOptionIds: [],
        pendingOptions: [
          { optionId: "B", unknownConditionIds: ["C2", "C4"] },
        ],
      },
    });
  });

  it("previewRoute agrees with analyzeCase routes for the same relaxed set", () => {
    const analysis = analyzeCase(sampleCaseA);
    for (const route of [
      ...analysis.possibleFrontier,
      ...analysis.confirmedFrontier,
    ]) {
      expect(previewRoute(sampleCaseA, route.relaxedConditionIds)).toEqual({
        ok: true,
        value: route,
      });
    }
  });

  it("relaxing a locked condition returns LOCKED_RELAXATION with conditions.<id> path", () => {
    expect(previewRoute(sampleCaseA, ["C1"])).toEqual({
      ok: false,
      error: {
        code: "LOCKED_RELAXATION",
        path: "conditions.C1",
        message: "条件 C1 不可协商，不能放宽。",
      },
    });
    // 混合集合中只要含 locked 即拒绝，且先于放宽生效。
    expect(previewRoute(sampleCaseA, ["C2", "C1"]).ok).toBe(false);
  });

  it("unknown condition ID returns INVALID_SCHEMA with relaxedIds path", () => {
    const r = previewRoute(sampleCaseA, ["C9"]);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error.code).toBe("INVALID_SCHEMA");
    expect(r.error.path).toBe("relaxedIds");
    expect(r.error.message).toContain("C9");
  });

  it("duplicate ID returns INVALID_SCHEMA with relaxedIds path", () => {
    const r = previewRoute(sampleCaseA, ["C2", "C2"]);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error.code).toBe("INVALID_SCHEMA");
    expect(r.error.path).toBe("relaxedIds");
  });

  it("non-array relaxedIds returns INVALID_SCHEMA", () => {
    // @ts-expect-error deliberate misuse: runtime guard must reject.
    const r = previewRoute(sampleCaseA, "C2");
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error.code).toBe("INVALID_SCHEMA");
    expect(r.error.path).toBe("relaxedIds");
  });

  it("non-string member returns INVALID_SCHEMA", () => {
    // @ts-expect-error deliberate misuse: runtime guard must reject.
    const r = previewRoute(sampleCaseA, ["C2", 3]);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error.code).toBe("INVALID_SCHEMA");
    expect(r.error.path).toBe("relaxedIds");
  });

  it("previewRoute does not modify the input document", () => {
    const before = JSON.stringify(sampleCaseA);
    previewRoute(sampleCaseA, ["C2", "C4"]);
    previewRoute(sampleCaseA, ["C1"]);
    expect(JSON.stringify(sampleCaseA)).toBe(before);
  });

  it("previewRoute is deterministic", () => {
    const a = previewRoute(sampleCaseA, ["C3", "C4"]);
    const b = previewRoute(sampleCaseA, ["C3", "C4"]);
    expect(a).toEqual(b);
  });
});

describe("frontier immutability and determinism", () => {
  it("computeFrontiers does not modify a deep-frozen input", () => {
    const frozen = deepFreeze(
      JSON.parse(JSON.stringify(sampleCaseA)) as CaseDocument,
    );
    const before = JSON.stringify(frozen);
    const f = frontiersOf(frozen);
    expect(f.possibleFrontier).toHaveLength(2);
    expect(JSON.stringify(frozen)).toBe(before);
  });

  it("computeFrontiers is deterministic across runs", () => {
    const a = frontiersOf(sampleCaseA);
    const b = frontiersOf(sampleCaseA);
    expect(a).toEqual(b);
  });
});
