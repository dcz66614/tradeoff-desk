// P013 T004 — 已知排除组测试。
//
// 对照 tests/fixtures/TD01–TD10 的全部 22 个 analysis 子例：
// computeExclusionGroups 的输出必须与 expected.exclusionGroups 精确一致；
// 另对每个组独立重算不变量（非空、覆盖全部候选、逐项见证正确），
// 不依赖生产代码自身的断言。样例 B 不得输出排除组；
// TD07-32-groups 必须恰为 32 组。
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { computeExclusionGroups } from "../../src/core/exclusions.js";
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

/** 从原始输入直接查格子状态（不调用任何生产代码）。 */
function stateOf(doc: CaseDocument, optionId: string, conditionId: string): string {
  const cell = doc.cells.find(
    (c) => c.optionId === optionId && c.conditionId === conditionId,
  );
  return cell ? cell.state : "missing";
}

describe("computeExclusionGroups matches gold fixtures", () => {
  it("loads 22 analysis subcases from TD01–TD10 and TD16", () => {
    expect(SUBCASES).toHaveLength(22);
  });

  for (const sub of SUBCASES) {
    it(`${sub.id}: exclusion groups equal expected`, () => {
      const result = computeExclusionGroups(sub.input);
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.value).toEqual(sub.expected.exclusionGroups);
    });
  }

  it("TD01 sample A: exactly the two groups {C1,C2,C3} and {C1,C2,C4}", () => {
    const result = computeExclusionGroups(sampleCaseA);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.map((g) => g.conditionIds)).toEqual([
      ["C1", "C2", "C3"],
      ["C1", "C2", "C4"],
    ]);
    const first = result.value[0];
    expect(first.witnesses).toEqual([
      { removedConditionId: "C1", survivingOptionIds: ["C"] },
      { removedConditionId: "C2", survivingOptionIds: ["B"] },
      { removedConditionId: "C3", survivingOptionIds: ["A"] },
    ]);
  });

  it("TD02 sample B: no exclusion groups (B has no fail at all)", () => {
    const result = computeExclusionGroups(sampleCaseB);
    expect(result).toEqual({ ok: true, value: [] });
  });

  it("TD09 reordered input yields the same groups as TD01", () => {
    const td01 = SUBCASES.find((s) => s.id === "TD01-01")!;
    const td09 = SUBCASES.find((s) => s.id === "TD09-01")!;
    expect(computeExclusionGroups(td09.input)).toEqual(
      computeExclusionGroups(td01.input),
    );
  });
});

describe("exclusion group invariants (recomputed from raw input)", () => {
  for (const sub of SUBCASES) {
    it(`${sub.id}: every group is non-empty, covers all options, witnesses are exact`, () => {
      const result = computeExclusionGroups(sub.input);
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      const doc = sub.input;
      const optionIds = doc.options.map((o) => o.id);

      for (const group of result.value) {
        // 非空。
        expect(group.conditionIds.length).toBeGreaterThan(0);
        // 每个候选在组中至少有一个 fail（unknown 不算 fail）。
        for (const o of optionIds) {
          expect(
            group.conditionIds.some((c) => stateOf(doc, o, c) === "fail"),
          ).toBe(true);
        }
        // 见证覆盖组内每个条件；删去 k 后幸存者恰为在 K\{k} 中无 fail 的候选，
        // 且至少有一名幸存者（否则该组不是包含极小）。
        expect(
          group.witnesses.map((w) => w.removedConditionId),
        ).toEqual([...group.conditionIds].sort());
        for (const w of group.witnesses) {
          const rest = group.conditionIds.filter((c) => c !== w.removedConditionId);
          const expectedSurvivors = optionIds.filter(
            (o) => !rest.some((c) => stateOf(doc, o, c) === "fail"),
          );
          expect(w.survivingOptionIds).toEqual(expectedSurvivors);
          expect(w.survivingOptionIds.length).toBeGreaterThan(0);
        }
      }

      // 组按（条数，ID 字典序）排列。
      const keys = result.value.map((g) => g.conditionIds);
      for (let i = 1; i < keys.length; i++) {
        const prev = keys[i - 1];
        const cur = keys[i];
        const cmp =
          prev.length !== cur.length
            ? prev.length - cur.length
            : prev.join(",") < cur.join(",")
              ? -1
              : prev.join(",") > cur.join(",")
                ? 1
                : 0;
        expect(cmp).toBeLessThanOrEqual(0);
      }
    });
  }

  it("TD03 singleton group {C1}: removing C1 leaves every option surviving", () => {
    const td03 = SUBCASES.find((s) => s.id === "TD03-01")!;
    const result = computeExclusionGroups(td03.input);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toHaveLength(1);
    expect(result.value[0].conditionIds).toEqual(["C1"]);
    expect(result.value[0].witnesses).toEqual([
      {
        removedConditionId: "C1",
        survivingOptionIds: td03.input.options.map((o) => o.id).sort(),
      },
    ]);
  });

  it("TD05 all-unknown: no exclusion groups (unknown is never a fail)", () => {
    const td05 = SUBCASES.find((s) => s.id === "TD05-01")!;
    expect(computeExclusionGroups(td05.input)).toEqual({ ok: true, value: [] });
  });
});

describe("TD07-32-groups", () => {
  it("has exactly 32 groups, each of size 5, one condition from each pair", () => {
    const sub = SUBCASES.find((s) => s.id === "TD07-32-groups")!;
    const result = computeExclusionGroups(sub.input);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toHaveLength(32);
    const pairs = [
      ["C1", "C2"],
      ["C3", "C4"],
      ["C5", "C6"],
      ["C7", "C8"],
      ["C9", "C10"],
    ];
    for (const group of result.value) {
      expect(group.conditionIds).toHaveLength(5);
      for (const pair of pairs) {
        expect(group.conditionIds.filter((c) => pair.includes(c))).toHaveLength(1);
      }
    }
    expect(
      result.value.some(
        (g) =>
          JSON.stringify(g.conditionIds) ===
          JSON.stringify(["C1", "C3", "C5", "C7", "C9"]),
      ),
    ).toBe(true);
  });
});

describe("computeExclusionGroups purity", () => {
  it("does not modify its input", () => {
    const before = JSON.stringify(sampleCaseA);
    computeExclusionGroups(sampleCaseA);
    expect(JSON.stringify(sampleCaseA)).toBe(before);
  });

  it("is deterministic: repeated calls agree", () => {
    const first = computeExclusionGroups(sampleCaseA);
    const second = computeExclusionGroups(sampleCaseA);
    expect(first).toEqual(second);
  });
});
