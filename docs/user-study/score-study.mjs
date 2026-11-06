// P013 取舍台 用户价值探索实验：计分脚本（T012，v1.0.0）
//
// 用法：node docs/user-study/score-study.mjs [observations.csv 路径]
// 默认读同目录的 observations.csv。只读、不改任何文件；结果打印到 stdout，
// 主持人人工核对后再写入 results.json。
//
// 规则来源：PROTOCOL.md §6–§7、TASKS.md。每题 9 个评分项；每人每方法 2 题，
// 分母 18 项。0 名参与者时输出 USER_VALUE_NOT_MEASURED，退出码 0
//（未测是预期状态，不是错误）。
//
// 注意：本脚本不产生人体验证，只复算已记录的数据。模型模拟、合成日志
// 不得作为输入；输入 CSV 必须来自真实记录表。

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = dirname(fileURLToPath(import.meta.url));
const csvPath = process.argv[2] ?? join(dir, "observations.csv");

function parseCsv(text) {
  const rows = [];
  let cur = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      cur.push(field);
      field = "";
    } else if (ch === "\n") {
      cur.push(field);
      field = "";
      rows.push(cur);
      cur = [];
    } else if (ch === "\r") {
      // 忽略
    } else {
      field += ch;
    }
  }
  if (field !== "" || cur.length > 0) {
    cur.push(field);
    rows.push(cur);
  }
  return rows.filter((r) => r.length > 1 || r[0] !== "");
}

function median(xs) {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[m] : (s[m - 1] + s[m]) / 2;
}

const raw = readFileSync(csvPath, "utf8");
const rows = parseCsv(raw);
const header = rows[0];
const idx = Object.fromEntries(header.map((h, i) => [h, i]));
const required = [
  "participant_id",
  "task_id",
  "method",
  "total_seconds",
  "score",
  "relaxation_as_verified",
  "locked_violations",
  "reuse_willingness",
];
for (const col of required) {
  if (!(col in idx)) {
    console.error(`缺少列：${col}`);
    process.exit(2);
  }
}

const data = rows.slice(1).map((r) => ({
  participant: r[idx.participant_id],
  task: r[idx.task_id],
  method: r[idx.method],
  seconds: Number(r[idx.total_seconds]),
  score: Number(r[idx.score]),
  relaxationAsVerified: r[idx.relaxation_as_verified] === "是",
  lockedViolations: Number(r[idx.locked_violations] ?? 0),
  reuse: r[idx.reuse_willingness],
}));

const problems = [];
for (const [i, d] of data.entries()) {
  if (!["A", "B"].includes(d.method)) problems.push(`行 ${i + 2}：method 非法 ${d.method}`);
  if (!["1A", "1B", "2A", "2B"].includes(d.task)) problems.push(`行 ${i + 2}：task_id 非法 ${d.task}`);
  if (!(d.score >= 0 && d.score <= 9)) problems.push(`行 ${i + 2}：score 超出 0–9：${d.score}`);
  if (!(d.seconds > 0)) problems.push(`行 ${i + 2}：total_seconds 非正数`);
}
if (problems.length > 0) {
  for (const p of problems) console.error(p);
  process.exit(2);
}

const formal = data.filter((d) => d.participant.startsWith("P"));
const walkthrough = data.filter((d) => d.participant.startsWith("W"));
const participants = [...new Set(formal.map((d) => d.participant))].sort();

if (participants.length === 0) {
  console.log("USER_VALUE_NOT_MEASURED");
  console.log(`正式参与者：0 人；走查参与者：${[...new Set(walkthrough.map((d) => d.participant))].length} 人；记录行数：${data.length}`);
  console.log("无数据可计分。门槛判定：未测（四项均为 null）。");
  process.exit(0);
}

const ITEMS_PER_METHOD = 18; // 每人每方法 2 题 × 9 项
const correctness = {};
for (const p of participants) {
  correctness[p] = {};
  for (const m of ["A", "B"]) {
    const rowsFor = formal.filter((d) => d.participant === p && d.method === m);
    const scored = rowsFor.reduce((s, d) => s + d.score, 0);
    correctness[p][m] =
      rowsFor.length === 2 ? scored / ITEMS_PER_METHOD : null; // 题数不足不算正确率
  }
}
const atOrAbove = participants.filter(
  (p) => correctness[p].A !== null && correctness[p].B !== null && correctness[p].B >= correctness[p].A,
);
const errors = {
  A: formal.filter((d) => d.method === "A").reduce((s, d) => s + (9 - d.score), 0),
  B: formal.filter((d) => d.method === "B").reduce((s, d) => s + (9 - d.score), 0),
};
const med = {
  A: median(formal.filter((d) => d.method === "A").map((d) => d.seconds)),
  B: median(formal.filter((d) => d.method === "B").map((d) => d.seconds)),
};
// 再用意愿只取该参与者 B 方法题目的回答（每题问的是“这个方法”）；
// 2 道 B 题 1:1 平时记“不确定”，不计入愿意人数。
const reusePer = {};
for (const p of participants) {
  const answers = formal
    .filter((d) => d.participant === p && d.method === "B")
    .map((d) => d.reuse);
  const yes = answers.filter((a) => a === "愿意").length;
  const no = answers.filter((a) => a === "不愿意").length;
  reusePer[p] = yes > no ? "愿意" : no > yes ? "不愿意" : "不确定";
}
const reuseYes = Object.values(reusePer).filter((v) => v === "愿意").length;
const rav = {
  A: formal.filter((d) => d.method === "A" && d.relaxationAsVerified).length,
  B: formal.filter((d) => d.method === "B" && d.relaxationAsVerified).length,
};
const lockedTotal = formal.reduce((s, d) => s + d.lockedViolations, 0);

const thresholds = {
  at_least_6_of_8_at_or_above_baseline: participants.length === 8 ? atOrAbove.length >= 6 : null,
  errors_reduced_with_b: errors.B < errors.A,
  median_time_not_increased_with_b: med.B !== null && med.A !== null ? med.B <= med.A : null,
  at_least_5_of_8_reuse_b: participants.length === 8 ? reuseYes >= 5 : null,
};
const allMet = Object.values(thresholds).every((v) => v === true);

console.log(`正式参与者：${participants.length} 人（${participants.join("、")}）；走查：${[...new Set(walkthrough.map((d) => d.participant))].length} 人（不计入阈值）`);
console.log("每人正确率（B vs A）：");
for (const p of participants) {
  const a = correctness[p].A === null ? "题数不足" : `${(correctness[p].A * 100).toFixed(1)}%`;
  const b = correctness[p].B === null ? "题数不足" : `${(correctness[p].B * 100).toFixed(1)}%`;
  console.log(`  ${p}：B ${b} / A ${a}`);
}
console.log(`不低于本人基线的人数：${atOrAbove.length}/${participants.length}（门槛：8 人时 ≥6）`);
console.log(`错误总数：A ${errors.A} 项，B ${errors.B} 项（B 须少于 A）`);
console.log(`总耗时中位数：A ${med.A} 秒，B ${med.B} 秒（B 不得增加）`);
console.log(`愿意再用 B：${reuseYes}/${participants.length} 人（门槛：8 人时 ≥5）`);
console.log(`误认放宽等于核实：A 方法 ${rav.A} 人次，B 方法 ${rav.B} 人次`);
console.log(`违规放宽 locked 总次数：${lockedTotal}`);
console.log(`门槛判定：${JSON.stringify(thresholds)}`);
console.log(allMet ? "结论：四项门槛全部满足，可继续扩展。" : "结论：门槛未全部满足，记 PRODUCT_VALUE_FAIL，暂停扩展（见 PROTOCOL.md §7）。");
