// P013 取舍台 Tradeoff Desk — oracle 门禁的独立 Vitest 配置（T011）。
//
// 主配置 vitest.config.ts 的 include 只覆盖 tests/unit；oracle 对照体量大
// （5,832 穷举 + 250 种子 + 性质检查），不应混进 `npm test` 的单元门禁，
// 故用独立配置运行：`vitest run --config tests/oracle/vitest.oracle.config.ts`。
// root 指回工作区根目录，include 只收 tests/oracle 下的测试。
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  root: fileURLToPath(new URL("../..", import.meta.url)),
  test: {
    environment: "node",
    include: ["tests/oracle/**/*.test.ts"],
    testTimeout: 300_000,
  },
});
