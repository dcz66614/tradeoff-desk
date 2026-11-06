// P013 取舍台 Tradeoff Desk — 独立 oracle 对照（T011，SPEC 1.0.0）。
//
// 对照内容（实施计划 §19）：
//   1. 250 个固定种子按冻结生成器重新生成，与 manifest.json 的 SHA-256
//      逐文件比对（含组合哈希与生成器自身哈希）。
//   2. 5,832 个穷举配置（2 候选 × 3 条件全部三态矩阵 × 8 种模式组合），
//      生产 analyzeCase（黑盒调用，不读其实现）与独立 oracle 逐项比较。
//   3. 250 个固定种子：生产与 oracle 逐项比较。
//   4. 22 个金标准 analysis 子例：生产与 oracle 分别与 expected.json 比较。
//   5. 性质：换序不改语义；重复候选不改集合但增加名单；unknown 改 pass
//      不改变 possible 前沿且不减少任一固定合法 S 的按表满足候选；
//      locked 条件绝不进入任何路线的放宽集合。
// 比较一律忽略纯展示顺序后规范化精确相等；只记录通过数量不够，差异要
// 保存输入与首批反例。发现不一致时本测试失败，由原模块新会话修复，
// 本任务不改生产代码。
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { analyzeCase } from "../../src/core/analyze.js";
import type { Analysis, CaseDocument } from "../../src/domain/types.js";
import { generatePerf12x10, generateSeed } from "../fixtures/property/generate.mjs";
import {
  analysesEqual,
  normalizeAnalysis,
  oracleAnalyze,
  retainedSets,
} from "./oracle.js";

const DIR = dirname(fileURLToPath(import.meta.url));
const ROOT = join(DIR, "..", "..");
const FIXTURES = join(ROOT, "tests", "fixtures");
const EVIDENCE_DIR = join(ROOT, "evidence", "T011", "oracle");

const STATES = ["pass", "fail", "unknown"] as const;

function sha256Text(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

/** 按冻结定义枚举 5,832 个配置：格子按方案主序、条件次序排成 6 位三进制数。 */
export function enumerateExhaustive(): CaseDocument[] {
  const docs: CaseDocument[] = [];
  for (let mask = 0; mask < 8; mask++) {
    const conditions = [1, 2, 3].map((j) => ({
      id: `C${j}`,
      label: `条件${j}`,
      mode: ((mask >> (j - 1)) & 1) === 1 ? ("locked" as const) : ("negotiable" as const),
    }));
    for (let n = 0; n < 729; n++) {
      let rest = n;
      const states: string[] = [];
      for (let i = 0; i < 6; i++) {
        states.push(STATES[rest % 3]);
        rest = Math.floor(rest / 3);
      }
      const options = [1, 2].map((i) => ({ id: `O${i}`, label: `候选${i}` }));
      const cells: CaseDocument["cells"] = [];
      let k = 0;
      for (const o of options) {
        for (const c of conditions) {
          cells.push({
            optionId: o.id,
            conditionId: c.id,
            state: states[k++] as (typeof STATES)[number],
            note: "",
          });
        }
      }
      docs.push({
        schemaVersion: "1.0.0",
        title: `穷举 mask=${mask} n=${n}`,
        conditions,
        options,
        cells,
      });
    }
  }
  return docs;
}

function writeReport(report: Record<string, unknown>): void {
  mkdirSync(EVIDENCE_DIR, { recursive: true });
  writeFileSync(
    join(EVIDENCE_DIR, "oracle-report.json"),
    JSON.stringify(report, null, 2) + "\n",
    "utf8",
  );
}

const report: Record<string, unknown> = {
  task: "T011",
  specVersion: "1.0.0",
  generatedAt: new Date().toISOString(),
  node: process.version,
};

describe("T011 independent oracle", () => {
  it("250 fixed seeds regenerate identically to the frozen manifest", () => {
    const manifest = JSON.parse(
      readFileSync(join(FIXTURES, "property", "manifest.json"), "utf8"),
    ) as {
      generatorSha256: string;
      seeds: { seed: number; file: string; sha256: string }[];
      combinedSha256: string;
      performance: { file: string; sha256: string };
    };
    const mismatches: string[] = [];
    for (const entry of manifest.seeds) {
      const text = JSON.stringify(generateSeed(entry.seed), null, 2) + "\n";
      if (sha256Text(text) !== entry.sha256) mismatches.push(entry.file);
      const onDisk = readFileSync(join(FIXTURES, "property", entry.file), "utf8");
      if (onDisk !== text) mismatches.push(`${entry.file} (on-disk differs from regenerated)`);
    }
    const perfText = JSON.stringify(generatePerf12x10(), null, 2) + "\n";
    if (sha256Text(perfText) !== manifest.performance.sha256) {
      mismatches.push(manifest.performance.file);
    }
    const generatorText = readFileSync(join(FIXTURES, "property", "generate.mjs"), "utf8");
    if (sha256Text(generatorText) !== manifest.generatorSha256) {
      mismatches.push("generate.mjs (generator changed)");
    }
    const combined = sha256Text(manifest.seeds.map((s) => s.sha256).join(""));
    expect(combined).toBe(manifest.combinedSha256);
    expect(mismatches).toEqual([]);
    report.seeds = {
      checked: manifest.seeds.length,
      perFileSha256: "all match",
      combinedSha256: combined.slice(0, 16) + "…",
      performanceSample: "match",
      generatorSha256: "match",
    };
  });

  it("22 gold analysis subcases: production and oracle both match expected", () => {
    const checked: string[] = [];
    const diffs: { subcase: string; side: string; detail: string }[] = [];
    for (const td of ["TD01", "TD02", "TD03", "TD04", "TD05", "TD06", "TD07", "TD08", "TD09", "TD10", "TD16"]) {
      const manifest = JSON.parse(
        readFileSync(join(FIXTURES, td, "manifest.json"), "utf8"),
      ) as { subcases: { id: string; kind: string; input: string; expected: string }[] };
      for (const sub of manifest.subcases) {
        if (sub.kind !== "analysis") continue;
        const input = JSON.parse(
          readFileSync(join(FIXTURES, td, sub.input), "utf8"),
        ) as CaseDocument;
        const expected = JSON.parse(
          readFileSync(join(FIXTURES, td, sub.expected), "utf8"),
        ) as Analysis;
        const produced = analyzeCase(input);
        const oracled = oracleAnalyze(input);
        if (!analysesEqual(produced, expected)) {
          diffs.push({ subcase: sub.id, side: "production", detail: "production != expected" });
        }
        if (!analysesEqual(oracled, expected)) {
          diffs.push({ subcase: sub.id, side: "oracle", detail: "oracle != expected" });
        }
        checked.push(sub.id);
      }
    }
    report.goldSubcases = { checked: checked.length, diffs };
    expect(checked).toHaveLength(22);
    expect(diffs).toEqual([]);
  });

  it("5,832 exhaustive configs: production == oracle", { timeout: 300_000 }, () => {
    const docs = enumerateExhaustive();
    expect(docs).toHaveLength(5832);
    const diffs: { index: number; title: string; firstDifference: string }[] = [];
    for (let i = 0; i < docs.length; i++) {
      const produced = normalizeAnalysis(analyzeCase(docs[i]));
      const oracled = normalizeAnalysis(oracleAnalyze(docs[i]));
      const a = JSON.stringify(produced);
      const b = JSON.stringify(oracled);
      if (a !== b) {
        let firstDifference = "";
        for (let k = 0; k < Math.max(a.length, b.length); k++) {
          if (a[k] !== b[k]) {
            firstDifference = `offset ${k}: prod=…${a.slice(Math.max(0, k - 40), k + 80)}… oracle=…${b.slice(Math.max(0, k - 40), k + 80)}…`;
            break;
          }
        }
        diffs.push({ index: i, title: docs[i].title, firstDifference });
        if (diffs.length >= 10) break;
      }
    }
    report.exhaustive = { total: docs.length, mismatches: diffs.length, firstDiffs: diffs };
    expect(diffs).toEqual([]);
  });

  it("250 fixed seeds: production == oracle", { timeout: 300_000 }, () => {
    const diffs: { seed: number; firstDifference: string }[] = [];
    for (let seed = 1; seed <= 250; seed++) {
      const doc = generateSeed(seed) as CaseDocument;
      const a = JSON.stringify(normalizeAnalysis(analyzeCase(doc)));
      const b = JSON.stringify(normalizeAnalysis(oracleAnalyze(doc)));
      if (a !== b) {
        diffs.push({ seed, firstDifference: `prod ${a.slice(0, 200)} vs oracle ${b.slice(0, 200)}` });
        if (diffs.length >= 10) break;
      }
    }
    report.fixedSeeds = { total: 250, mismatches: diffs.length, firstDiffs: diffs };
    expect(diffs).toEqual([]);
  });

  it("properties: permutation, duplicate rows, unknown->pass, locked never relaxed", { timeout: 300_000 }, () => {
    const docs = enumerateExhaustive();
    const violations: string[] = [];
    const reverseDoc = (doc: CaseDocument): CaseDocument => ({
      ...doc,
      conditions: [...doc.conditions].reverse(),
      options: [...doc.options].reverse(),
      cells: [...doc.cells].reverse(),
    });
    for (let i = 0; i < docs.length; i++) {
      const doc = docs[i];
      const base = normalizeAnalysis(analyzeCase(doc));
      // 1. 换序不改语义。
      const permuted = normalizeAnalysis(analyzeCase(reverseDoc(doc)));
      if (JSON.stringify(base) !== JSON.stringify(permuted)) {
        violations.push(`${doc.title}: permutation changed analysis`);
      }
      // 2. 重复候选：集合不变（前沿放宽集合与排除组条件集合相同）。
      const dup: CaseDocument = {
        ...doc,
        options: [...doc.options, { id: "O3", label: "候选3" }],
        cells: [
          ...doc.cells,
          ...doc.cells
            .filter((c) => c.optionId === "O1")
            .map((c) => ({ ...c, optionId: "O3" })),
        ],
      };
      const dupAnalysis = normalizeAnalysis(analyzeCase(dup));
      const frontierSets = (a: Analysis): string =>
        JSON.stringify([
          a.possibleFrontier.map((r) => r.relaxedConditionIds),
          a.confirmedFrontier.map((r) => r.relaxedConditionIds),
        ]);
      const possibleSets = (a: Analysis): string =>
        JSON.stringify(a.possibleFrontier.map((r) => r.relaxedConditionIds));
      const groupSets = (a: Analysis): string =>
        JSON.stringify(a.exclusionGroups.map((g) => g.conditionIds));
      if (frontierSets(base) !== frontierSets(dupAnalysis) || groupSets(base) !== groupSets(dupAnalysis)) {
        violations.push(`${doc.title}: duplicate row changed sets`);
      }
      // 3. unknown 改 pass：possible 前沿不变；任一固定合法 S 的 D(S) 不减少。
      const lockedIds = new Set(
        doc.conditions.filter((c) => c.mode === "locked").map((c) => c.id),
      );
      for (const frontier of [base.possibleFrontier, base.confirmedFrontier]) {
        for (const route of frontier) {
          if (route.relaxedConditionIds.some((c) => lockedIds.has(c))) {
            violations.push(`${doc.title}: locked condition relaxed in ${route.relaxedConditionIds}`);
          }
        }
      }
      const unknownCells = doc.cells.filter((c) => c.state === "unknown");
      for (const cell of unknownCells) {
        const flipped: CaseDocument = {
          ...doc,
          cells: doc.cells.map((c) =>
            c.optionId === cell.optionId && c.conditionId === cell.conditionId
              ? { ...c, state: "pass" as const }
              : c,
          ),
        };
        const flippedAnalysis = normalizeAnalysis(analyzeCase(flipped));
        if (possibleSets(base) !== possibleSets(flippedAnalysis)) {
          // possible 前沿必须完全相同。
          violations.push(`${doc.title}: unknown->pass changed possible frontier at ${cell.optionId}/${cell.conditionId}`);
        }
        const allSets = new Set<string>();
        for (const f of [base.possibleFrontier, base.confirmedFrontier, flippedAnalysis.possibleFrontier, flippedAnalysis.confirmedFrontier]) {
          for (const r of f) allSets.add(r.relaxedConditionIds.join(" "));
        }
        for (const key of allSets) {
          const s = key === "" ? [] : key.split(" ");
          const before = retainedSets(doc, s).satisfied;
          const after = retainedSets(flipped, s).satisfied;
          if (!before.every((id) => after.includes(id))) {
            violations.push(`${doc.title}: unknown->pass reduced D(S) for S=[${s}]`);
          }
        }
      }
      if (violations.length >= 10) break;
    }
    report.properties = { configs: docs.length, violations: violations.slice(0, 10) };
    expect(violations).toEqual([]);
  });

  it("writes the oracle report", () => {
    writeReport(report);
    const files = readdirSync(EVIDENCE_DIR);
    expect(files).toContain("oracle-report.json");
    const saved = JSON.parse(readFileSync(join(EVIDENCE_DIR, "oracle-report.json"), "utf8"));
    expect(saved.exhaustive.total).toBe(5832);
    expect(saved.fixedSeeds.total).toBe(250);
    expect(saved.goldSubcases.checked).toBe(22);
  });
});
