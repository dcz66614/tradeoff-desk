// P013 T004 — 候选分类测试。
//
// 对照 tests/fixtures/TD01–TD10 的全部 22 个 analysis 子例：
// classifyOptions(doc, []) 的基线必须与 expected.baseline 精确一致；
// 另测放宽集合（合法 / locked / 未知 / 重复）、输入不可变与确定性。
// 本测试不调用 analyzeCase（T005 尚未实现），不验证两类前沿。
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { classifyOptions } from "../../src/core/classify.js";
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

describe("classifyOptions matches gold baselines", () => {
  it("loads 22 analysis subcases from TD01–TD10 and TD16", () => {
    expect(SUBCASES).toHaveLength(22);
  });

  for (const sub of SUBCASES) {
    it(`${sub.id}: baseline equals expected`, () => {
      const result = classifyOptions(sub.input, []);
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.value).toEqual(sub.expected.baseline);
    });
  }

  it("TD01 sample A: baseline is all-excluded with exact fail/unknown lists", () => {
    const result = classifyOptions(sampleCaseA, []);
    expect(result).toEqual({
      ok: true,
      value: [
        {
          optionId: "A",
          status: "excluded",
          failedConditionIds: ["C3", "C4"],
          unknownConditionIds: [],
        },
        {
          optionId: "B",
          status: "excluded",
          failedConditionIds: ["C2"],
          unknownConditionIds: ["C4"],
        },
        {
          optionId: "C",
          status: "excluded",
          failedConditionIds: ["C1"],
          unknownConditionIds: [],
        },
      ],
    });
  });

  it("TD02 sample B: B is needs_check (C2 unknown is not a fail)", () => {
    const result = classifyOptions(sampleCaseB, []);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const b = result.value.find((s) => s.optionId === "B");
    expect(b).toEqual({
      optionId: "B",
      status: "needs_check",
      failedConditionIds: [],
      unknownConditionIds: ["C2", "C4"],
    });
  });

  it("TD09 reordered input yields the same baseline as TD01", () => {
    const td01 = SUBCASES.find((s) => s.id === "TD01-01")!;
    const td09 = SUBCASES.find((s) => s.id === "TD09-01")!;
    const a = classifyOptions(td01.input, []);
    const b = classifyOptions(td09.input, []);
    expect(a).toEqual(b);
    expect(a.ok && a.value).toEqual(td01.expected.baseline);
  });
});

describe("classifyOptions with relaxedIds", () => {
  it('sample A relaxed ["C2"]: B becomes needs_check on C4', () => {
    const result = classifyOptions(sampleCaseA, ["C2"]);
    expect(result).toEqual({
      ok: true,
      value: [
        {
          optionId: "A",
          status: "excluded",
          failedConditionIds: ["C3", "C4"],
          unknownConditionIds: [],
        },
        {
          optionId: "B",
          status: "needs_check",
          failedConditionIds: [],
          unknownConditionIds: ["C4"],
        },
        {
          optionId: "C",
          status: "excluded",
          failedConditionIds: ["C1"],
          unknownConditionIds: [],
        },
      ],
    });
  });

  it('sample A relaxed ["C3", "C4"]: A is satisfied', () => {
    const result = classifyOptions(sampleCaseA, ["C3", "C4"]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.find((s) => s.optionId === "A")).toEqual({
      optionId: "A",
      status: "satisfied",
      failedConditionIds: [],
      unknownConditionIds: [],
    });
    expect(result.value.find((s) => s.optionId === "B")?.status).toBe("excluded");
    expect(result.value.find((s) => s.optionId === "C")?.status).toBe("excluded");
  });

  it('sample A relaxed ["C2", "C3", "C4"]: B is satisfied, C stays excluded on locked C1', () => {
    const result = classifyOptions(sampleCaseA, ["C2", "C3", "C4"]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.find((s) => s.optionId === "A")?.status).toBe("satisfied");
    // C4 已放宽，其 unknown 不再计入保留条件：B 只剩保留条件 C1 且为 pass。
    expect(result.value.find((s) => s.optionId === "B")).toEqual({
      optionId: "B",
      status: "satisfied",
      failedConditionIds: [],
      unknownConditionIds: [],
    });
    expect(result.value.find((s) => s.optionId === "C")).toEqual({
      optionId: "C",
      status: "excluded",
      failedConditionIds: ["C1"],
      unknownConditionIds: [],
    });
  });

  it("relaxing a locked condition returns LOCKED_RELAXATION", () => {
    const result = classifyOptions(sampleCaseA, ["C1"]);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe("LOCKED_RELAXATION");
    expect(result.error.path).toBe("conditions.C1");
    expect(result.error.message).toContain("C1");
  });

  it("relaxing an unknown condition returns INVALID_SCHEMA", () => {
    const result = classifyOptions(sampleCaseA, ["C9"]);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe("INVALID_SCHEMA");
    expect(result.error.message).toContain("C9");
  });

  it("a duplicated relaxed id returns INVALID_SCHEMA", () => {
    const result = classifyOptions(sampleCaseA, ["C2", "C2"]);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe("INVALID_SCHEMA");
    expect(result.error.message).toContain("C2");
  });

  it("relaxed ids are order-independent", () => {
    const a = classifyOptions(sampleCaseA, ["C3", "C4"]);
    const b = classifyOptions(sampleCaseA, ["C4", "C3"]);
    expect(a).toEqual(b);
  });
});

describe("classifyOptions purity", () => {
  it("does not modify its input", () => {
    const before = JSON.stringify(sampleCaseA);
    classifyOptions(sampleCaseA, ["C2"]);
    classifyOptions(sampleCaseA, []);
    expect(JSON.stringify(sampleCaseA)).toBe(before);
  });

  it("is deterministic: repeated calls agree", () => {
    const first = classifyOptions(sampleCaseA, ["C2"]);
    const second = classifyOptions(sampleCaseA, ["C2"]);
    expect(first).toEqual(second);
  });

  it("baseline is sorted by optionId and lists are sorted", () => {
    for (const sub of SUBCASES) {
      const result = classifyOptions(sub.input, []);
      expect(result.ok).toBe(true);
      if (!result.ok) continue;
      const ids = result.value.map((s) => s.optionId);
      expect([...ids].sort()).toEqual(ids);
      for (const s of result.value) {
        expect([...s.failedConditionIds].sort()).toEqual(s.failedConditionIds);
        expect([...s.unknownConditionIds].sort()).toEqual(s.unknownConditionIds);
      }
    }
  });
});
