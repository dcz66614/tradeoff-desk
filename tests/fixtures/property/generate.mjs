// P013 T002 — 250 个固定种子的冻结生成器。
//
// 本文件就是生成规则：T011 用同一文件重新生成并比对 manifest.json 中的
// SHA-256，不得修改种子、采样顺序或采样方式。任何改动都必须走
// docs/CONTRACT_CHANGELOG.md 的契约变更记录并经独立复核。
//
// 生成规则（seed 为 1..250 的整数）：
//   1. 伪随机源为 mulberry32(seed)，与实现语言无关的 32 位确定性算法。
//   2. 采样顺序固定：先方案数 nOptions = 2 + floor(rand() * 11)（2..12），
//      再条件数 nConditions = 1 + floor(rand() * 10)（1..10），
//      再按 C1..Cn 顺序逐条抽条件模式（rand() < 0.25 为 locked，否则
//      negotiable），最后按方案主序、条件次序逐格抽状态
//      （floor(rand() * 3)，0=pass、1=fail、2=unknown）。
//   3. ID 与标签：方案 O1..On（标签“候选i”），条件 C1..Cm（标签“条件j”）。
//   4. 标题为“固定种子 {seed}”；全部备注为空字符串。
//   5. 输出文件 seed-001.json … seed-250.json（两空格缩进，LF，末尾换行）。
//
// 另含 12×10 固定性能样本（perf-12x10.json，见项目书 §12.2）：
//   行 r=0..11（方案 O1..O12），列 c=0..9（条件 C1..C10）；
//   状态索引 (7r + 3c + r*c) % 3，0=pass、1=fail、2=unknown；
//   列号 c % 3 == 0 的条件为 locked，其余为 negotiable。
//   该矩阵含全 pass 行，不能代表结果较多的路径，因此不得省略 TD07 的
//   32 组结果子例。
//
// 5,832 穷举配置的定义（由 T011 枚举，不在本目录落盘）：
//   2 候选 × 3 条件的全部 3^6 = 729 个三态矩阵，乘 8 种 locked/negotiable
//   模式组合（3 位掩码），共 729 × 8 = 5,832。
//   矩阵枚举：格子按方案主序、条件次序排成 6 位三进制数，从 0 到 728，
//   位值 0=pass、1=fail、2=unknown（最低位为第一个格子）；
//   模式掩码：3 位二进制，从 0 到 7，第 j 位为 1 表示第 j+1 条条件为
//   locked（位 0 对应 C1），其余为 negotiable。

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const DIR = dirname(fileURLToPath(import.meta.url));

export function mulberry32(seed) {
  let a = seed | 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const STATES = ["pass", "fail", "unknown"];

/** 按冻结规则生成第 seed 号固定种子输入（seed 为 1..250 的整数）。 */
export function generateSeed(seed) {
  const rand = mulberry32(seed);
  const nOptions = 2 + Math.floor(rand() * 11);
  const nConditions = 1 + Math.floor(rand() * 10);
  const conditions = [];
  for (let j = 0; j < nConditions; j++) {
    conditions.push({
      id: `C${j + 1}`,
      label: `条件${j + 1}`,
      mode: rand() < 0.25 ? "locked" : "negotiable",
    });
  }
  const options = [];
  for (let i = 0; i < nOptions; i++) {
    options.push({ id: `O${i + 1}`, label: `候选${i + 1}` });
  }
  const cells = [];
  for (const o of options) {
    for (const c of conditions) {
      cells.push({
        optionId: o.id,
        conditionId: c.id,
        state: STATES[Math.floor(rand() * 3)],
        note: "",
      });
    }
  }
  return {
    schemaVersion: "1.0.0",
    title: `固定种子 ${seed}`,
    conditions,
    options,
    cells,
  };
}

/** 12×10 固定性能样本（项目书 §12.2）。 */
export function generatePerf12x10() {
  const conditions = [];
  for (let c = 0; c < 10; c++) {
    conditions.push({
      id: `C${c + 1}`,
      label: `条件${c + 1}`,
      mode: c % 3 === 0 ? "locked" : "negotiable",
    });
  }
  const options = [];
  for (let r = 0; r < 12; r++) {
    options.push({ id: `O${r + 1}`, label: `候选${r + 1}` });
  }
  const cells = [];
  for (let r = 0; r < 12; r++) {
    for (let c = 0; c < 10; c++) {
      cells.push({
        optionId: `O${r + 1}`,
        conditionId: `C${c + 1}`,
        state: STATES[(7 * r + 3 * c + r * c) % 3],
        note: "",
      });
    }
  }
  return {
    schemaVersion: "1.0.0",
    title: "性能样本 12×10（固定）",
    conditions,
    options,
    cells,
  };
}

function sha256Text(text) {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function main() {
  mkdirSync(DIR, { recursive: true });
  const seeds = [];
  for (let seed = 1; seed <= 250; seed++) {
    const file = `seed-${String(seed).padStart(3, "0")}.json`;
    const text = JSON.stringify(generateSeed(seed), null, 2) + "\n";
    writeFileSync(join(DIR, file), text, "utf8");
    seeds.push({ seed, file, sha256: sha256Text(text) });
  }
  const perfText = JSON.stringify(generatePerf12x10(), null, 2) + "\n";
  writeFileSync(join(DIR, "perf-12x10.json"), perfText, "utf8");
  const generatorSha = sha256Text(
    readFileSync(join(DIR, "generate.mjs"), "utf8"),
  );
  const combinedSha = sha256Text(seeds.map((s) => s.sha256).join(""));
  const manifest = {
    generator: "generate.mjs",
    generatorSha256: generatorSha,
    seedCount: 250,
    seeds,
    combinedSha256: combinedSha,
    performance: { file: "perf-12x10.json", sha256: sha256Text(perfText) },
  };
  writeFileSync(
    join(DIR, "manifest.json"),
    JSON.stringify(manifest, null, 2) + "\n",
    "utf8",
  );
  console.log(
    `generated 250 seeds + perf-12x10.json; combined sha256 ${combinedSha}`,
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main();
}
