import { defineConfig, devices } from "@playwright/test";

// T001：只注册配置与两个视口项目；测试用例由 T010 编写。
// T010：接通真实 E2E。测试对静态生产构建执行：webServer 先构建再用
// scripts/serve.mjs 在 127.0.0.1:4173 提供 dist；不测开发服务器。
// reuseExistingServer 为 false：若 4173 已被旧服务占用，测试明确失败，
// 不静默复用可能过期的构建（见 HOW_TO_REPRODUCE.md 端口占用一节）。
export default defineConfig({
  reporter: [["list"]],
  testDir: "./tests/e2e",
  timeout: 30_000,
  use: {
    baseURL: "http://127.0.0.1:4173",
    trace: "on-first-retry",
    acceptDownloads: true,
  },
  webServer: {
    command: "npm run build && node scripts/serve.mjs --host 127.0.0.1 --port 4173 --root dist",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: false,
    timeout: 120_000,
  },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 720 } },
    },
    {
      name: "narrow",
      use: { ...devices["Desktop Chrome"], viewport: { width: 390, height: 844 } },
    },
  ],
});
