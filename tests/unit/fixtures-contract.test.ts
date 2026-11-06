// P013 T002 — 夹具契约测试。
//
// 只验证夹具自身与结构：TD01–TD16 都存在、manifest 的子例 ID 唯一、
// 路径可读取、按 kind 检查预期结构、集合顺序规范、property 种子哈希、
// mocks 与 TD01 金标准一致。
// 本测试不能冒称生产算法已正确：它不调用任何生产函数（生产引擎在 T002
// 时尚不存在）；analysis 预期值的正确性由 GOLDEN_REVIEW.md 的人工推导
// 与 evidence/T002/check_expected.mjs 的独立枚举器交叉核对。
import { createHash } from "node:crypto";
import {
  existsSync,
  readFileSync,
  readdirSync,
  statSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { ERROR_CODES } from "../../src/domain/schema.js";
import { analyzedSession, sampleCaseA } from "../../src/mocks/index.js";

const FIXTURES = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "fixtures",
);
const GROUPS = Array.from({ length: 16 }, (_, i) => `TD${String(i + 1).padStart(2, "0")}`);
const KINDS = new Set(["analysis", "validation", "workflow"]);

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, "utf8"));
}

function sha256File(path: string): string {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

/** 字符串数组是否按字典序（JS 默认字符串比较）升序。 */
function isSortedStrings(values: unknown[]): boolean {
  const arr = values as string[];
  return arr.every((v, i) => i === 0 || arr[i - 1] <= v);
}

/** 集合数组是否按（条数，ID 字典序）排序；key 取出每项的 ID 列表。 */
function isSortedSets<T>(items: T[], key: (item: T) => string[]): boolean {
  const keys = items.map((item) => key(item));
  return keys.every((k, i) => {
    if (i === 0) return true;
    const prev = keys[i - 1];
    if (prev.length !== k.length) return prev.length < k.length;
    return prev.join(",") <= k.join(",");
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

describe("fixtures exist and manifests are well-formed", () => {
  it("TD01–TD16 all exist with README.md and manifest.json", () => {
    for (const group of GROUPS) {
      const dir = join(FIXTURES, group);
      expect(existsSync(dir), `${group} directory exists`).toBe(true);
      expect(existsSync(join(dir, "README.md")), `${group}/README.md`).toBe(true);
      expect(existsSync(join(dir, "manifest.json")), `${group}/manifest.json`).toBe(true);
    }
    expect(existsSync(join(FIXTURES, "README.md")), "fixtures/README.md").toBe(true);
  });

  it("subcase ids are globally unique and kinds are valid", () => {
    const seen = new Set<string>();
    for (const group of GROUPS) {
      const manifest = readJson(join(FIXTURES, group, "manifest.json")) as {
        caseId: string;
        subcases: {
          id: string;
          kind: string;
          input: string | null;
          actions: string | null;
          expected: string | null;
        }[];
      };
      expect(manifest.caseId).toBe(group);
      expect(Array.isArray(manifest.subcases)).toBe(true);
      expect(manifest.subcases.length).toBeGreaterThan(0);
      for (const sub of manifest.subcases) {
        expect(KINDS.has(sub.kind), `${sub.id} kind`).toBe(true);
        expect(seen.has(sub.id), `${sub.id} is unique`).toBe(false);
        seen.add(sub.id);
        for (const field of ["input", "actions", "expected"] as const) {
          const rel = sub[field];
          if (rel !== null) {
            expect(
              existsSync(join(FIXTURES, group, rel)),
              `${sub.id} ${field} ${rel} is readable`,
            ).toBe(true);
          }
        }
        if (sub.kind === "workflow") {
          expect(sub.actions, `${sub.id} workflow has actions`).not.toBeNull();
        }
      }
    }
  });

  it("no fixture file references the production analyzeCase", () => {
    const walk = (dir: string): string[] =>
      readdirSync(dir).flatMap((entry) => {
        const path = join(dir, entry);
        return statSync(path).isDirectory() ? walk(path) : [path];
      });
    for (const file of walk(FIXTURES)) {
      const text = readFileSync(file, "utf8");
      expect(text.includes("analyzeCase"), `${file} must not reference analyzeCase`).toBe(
        false,
      );
    }
  });
});

describe("analysis fixtures", () => {
  it("expected analysis has the frozen structure and canonical ordering", () => {
    for (const group of GROUPS) {
      const manifest = readJson(join(FIXTURES, group, "manifest.json")) as {
        subcases: { id: string; kind: string; expected: string | null }[];
      };
      for (const sub of manifest.subcases) {
        if (sub.kind !== "analysis" || sub.expected === null) continue;
        const expected = readJson(
          join(FIXTURES, group, sub.expected),
        ) as Record<string, unknown>;
        expect(expected.definitionVersion, `${sub.id} definitionVersion`).toBe("1.0.0");
        for (const field of [
          "baseline",
          "exclusionGroups",
          "possibleFrontier",
          "confirmedFrontier",
        ]) {
          expect(Array.isArray(expected[field]), `${sub.id} ${field} is an array`).toBe(true);
        }
        const baseline = expected.baseline as Record<string, unknown>[];
        expect(
          isSortedStrings(baseline.map((b) => b.optionId)),
          `${sub.id} baseline sorted by optionId`,
        ).toBe(true);
        for (const entry of baseline) {
          expect(typeof entry.optionId).toBe("string");
          expect(["satisfied", "needs_check", "excluded"]).toContain(entry.status);
          expect(Array.isArray(entry.failedConditionIds)).toBe(true);
          expect(Array.isArray(entry.unknownConditionIds)).toBe(true);
          expect(
            isSortedStrings(entry.failedConditionIds as unknown[]),
            `${sub.id} failedConditionIds sorted`,
          ).toBe(true);
          expect(
            isSortedStrings(entry.unknownConditionIds as unknown[]),
            `${sub.id} unknownConditionIds sorted`,
          ).toBe(true);
        }
        const groups = expected.exclusionGroups as Record<string, unknown>[];
        expect(
          isSortedSets(groups, (g) => g.conditionIds as string[]),
          `${sub.id} exclusionGroups sorted by (size, lexicographic)`,
        ).toBe(true);
        for (const g of groups) {
          expect(isSortedStrings(g.conditionIds as unknown[])).toBe(true);
          const witnesses = g.witnesses as Record<string, unknown>[];
          expect(
            isSortedStrings(witnesses.map((w) => w.removedConditionId)),
            `${sub.id} witnesses sorted by removedConditionId`,
          ).toBe(true);
          for (const w of witnesses) {
            expect(
              isSortedStrings(w.survivingOptionIds as unknown[]),
              `${sub.id} survivingOptionIds sorted`,
            ).toBe(true);
          }
        }
        for (const field of ["possibleFrontier", "confirmedFrontier"]) {
          const routes = expected[field] as Record<string, unknown>[];
          expect(
            isSortedSets(routes, (r) => r.relaxedConditionIds as string[]),
            `${sub.id} ${field} sorted by (size, lexicographic)`,
          ).toBe(true);
          for (const r of routes) {
            expect(isSortedStrings(r.relaxedConditionIds as unknown[])).toBe(true);
            expect(isSortedStrings(r.satisfiedOptionIds as unknown[])).toBe(true);
            const pending = r.pendingOptions as Record<string, unknown>[];
            expect(
              isSortedStrings(pending.map((p) => p.optionId)),
              `${sub.id} pendingOptions sorted by optionId`,
            ).toBe(true);
            for (const p of pending) {
              expect(
                isSortedStrings(p.unknownConditionIds as unknown[]),
                `${sub.id} pending unknownConditionIds sorted`,
              ).toBe(true);
            }
          }
        }
      }
    }
  });

  it("TD09 expected is byte-identical to TD01 expected (order must not matter)", () => {
    const a = readFileSync(join(FIXTURES, "TD01", "expected.json"), "utf8");
    const b = readFileSync(join(FIXTURES, "TD09", "expected.json"), "utf8");
    expect(b).toBe(a);
  });

  it("TD07-32-groups has exactly 32 exclusion groups and 5+5 routes", () => {
    const expected = readJson(
      join(FIXTURES, "TD07", "expected-32-groups.json"),
    ) as { exclusionGroups: unknown[]; possibleFrontier: unknown[]; confirmedFrontier: unknown[] };
    expect(expected.exclusionGroups.length).toBe(32);
    expect(expected.possibleFrontier.length).toBe(5);
    expect(expected.confirmedFrontier.length).toBe(5);
  });
});

describe("validation fixtures", () => {
  it("expected validation has a frozen error code, a path, and preservesCurrent", () => {
    for (const group of GROUPS) {
      const manifest = readJson(join(FIXTURES, group, "manifest.json")) as {
        subcases: { id: string; kind: string; expected: string | null }[];
      };
      for (const sub of manifest.subcases) {
        if (sub.kind !== "validation" || sub.expected === null) continue;
        const expected = readJson(
          join(FIXTURES, group, sub.expected),
        ) as Record<string, unknown>;
        expect(
          (ERROR_CODES as readonly string[]).includes(expected.code as string),
          `${sub.id} code is a frozen ErrorCode`,
        ).toBe(true);
        expect(typeof expected.path).toBe("string");
        expect(expected.preservesCurrent, `${sub.id} preservesCurrent`).toBe(true);
      }
    }
  });

  it("TD12-01 is raw bytes containing invalid UTF-8, not repaired text", () => {
    const bytes = readFileSync(join(FIXTURES, "TD12", "input-01.bin"));
    expect(bytes.includes(0xff)).toBe(true);
    expect(bytes.includes(0xfe)).toBe(true);
  });

  it("TD12-15 keeps the lone-surrogate escape as raw text", () => {
    const text = readFileSync(join(FIXTURES, "TD12", "input-15.json"), "utf8");
    expect(text.includes("\\ud800")).toBe(true);
  });

  it("TD12-16 exceeds the 128 KiB file limit", () => {
    const bytes = readFileSync(join(FIXTURES, "TD12", "input-16.txt"));
    expect(bytes.length).toBeGreaterThan(128 * 1024);
    expect(bytes.length).toBe(131080);
  });
});

describe("workflow fixtures", () => {
  it("expected workflow has final state and one step per action", () => {
    for (const group of GROUPS) {
      const manifest = readJson(join(FIXTURES, group, "manifest.json")) as {
        subcases: {
          id: string;
          kind: string;
          actions: string | null;
          expected: string | null;
        }[];
      };
      for (const sub of manifest.subcases) {
        if (sub.kind !== "workflow" || sub.expected === null || sub.actions === null) continue;
        const actions = readJson(join(FIXTURES, group, sub.actions)) as unknown[];
        const expected = readJson(join(FIXTURES, group, sub.expected)) as Record<
          string,
          unknown
        >;
        expect(isRecord(expected.final), `${sub.id} expected.final is an object`).toBe(true);
        expect(Array.isArray(expected.steps), `${sub.id} expected.steps is an array`).toBe(true);
        expect(
          (expected.steps as unknown[]).length,
          `${sub.id} steps match actions`,
        ).toBe(actions.length);
        for (const step of expected.steps as unknown[]) {
          expect(isRecord(step), `${sub.id} each step is an object`).toBe(true);
        }
      }
    }
  });

  it("TD15-04 serialized text matches the recorded SHA-256", () => {
    const expected = readJson(join(FIXTURES, "TD15", "expected-04.json")) as {
      final: { serializedFile: string; sha256: string };
    };
    const text = readFileSync(
      join(FIXTURES, "TD15", expected.final.serializedFile),
    );
    expect(sha256File(join(FIXTURES, "TD15", expected.final.serializedFile))).toBe(
      expected.final.sha256,
    );
    expect(text.toString("utf8").endsWith("\n")).toBe(true);
  });
});

describe("property fixtures", () => {
  it("250 seeds exist and match the manifest hashes", () => {
    const manifest = readJson(join(FIXTURES, "property", "manifest.json")) as {
      generator: string;
      generatorSha256: string;
      seedCount: number;
      seeds: { seed: number; file: string; sha256: string }[];
      combinedSha256: string;
      performance: { file: string; sha256: string };
    };
    expect(manifest.generator).toBe("generate.mjs");
    expect(manifest.seedCount).toBe(250);
    expect(manifest.seeds.length).toBe(250);
    expect(
      sha256File(join(FIXTURES, "property", "generate.mjs")),
      "generator file hash matches manifest",
    ).toBe(manifest.generatorSha256);
    for (const entry of manifest.seeds) {
      const path = join(FIXTURES, "property", entry.file);
      expect(existsSync(path), `${entry.file} exists`).toBe(true);
      expect(sha256File(path), `${entry.file} hash`).toBe(entry.sha256);
    }
    const combined = createHash("sha256")
      .update(manifest.seeds.map((s) => s.sha256).join(""), "utf8")
      .digest("hex");
    expect(combined, "combined hash").toBe(manifest.combinedSha256);
    const perfPath = join(FIXTURES, "property", manifest.performance.file);
    expect(existsSync(perfPath), "perf-12x10.json exists").toBe(true);
    expect(sha256File(perfPath), "perf hash").toBe(manifest.performance.sha256);
    const perf = readJson(perfPath) as { options: unknown[]; conditions: unknown[]; cells: unknown[] };
    expect(perf.options.length).toBe(12);
    expect(perf.conditions.length).toBe(10);
    expect(perf.cells.length).toBe(120);
  });
});

describe("mocks agree with the golden fixtures", () => {
  it("sampleCaseA equals TD01 input and analyzedSession.analysis equals TD01 expected", () => {
    const td01Input = readJson(join(FIXTURES, "TD01", "input.json"));
    expect(sampleCaseA).toEqual(td01Input);
    const td01Expected = readJson(join(FIXTURES, "TD01", "expected.json"));
    expect(analyzedSession.analysis).toEqual(td01Expected);
  });
});
