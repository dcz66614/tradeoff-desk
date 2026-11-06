// P013 verify 门禁（T001，实施计划第 8 节）。
// 按顺序执行 typecheck → unit → oracle → build，任何一步非零立即停止。
import { spawnSync } from "node:child_process";

const STEPS = [
  ["npm", "run", "typecheck"],
  ["npm", "test"],
  ["npm", "run", "test:oracle"],
  ["npm", "run", "build"],
];

for (const step of STEPS) {
  console.log(`verify: $ ${step.join(" ")}`);
  const result = spawnSync(step[0], step.slice(1), { stdio: "inherit" });
  const code = result.status ?? 1;
  if (code !== 0) {
    console.error(`verify: FAILED at "${step.join(" ")}" (exit ${code})`);
    process.exit(code);
  }
  console.log(`verify: ok "${step.join(" ")}"`);
}
console.log("verify: ALL STEPS PASSED");
