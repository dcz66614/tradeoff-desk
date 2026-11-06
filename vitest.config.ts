import { defineConfig } from "vitest/config";

// T001：单元测试运行在 Node 环境。
// T007：组件测试到来，include 扩展到 .tsx（任务卡指定的测试文件为
// tests/unit/input-components.test.tsx；不改该模式则该文件无法运行，
// 即使显式传路径也会被 include 滤掉）。仍不引入 jsdom：组件测试用
// react-dom/server 的 renderToStaticMarkup 与直接调用纯组件函数，
// 不新增依赖、不改 package.json。
export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.{ts,tsx}"],
  },
});
