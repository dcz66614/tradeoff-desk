# P013 取舍台依赖清单（T001，2026-11-06）

本清单由 T001 安装时的实际 lockfile 与已安装包生成；冻结时由 T010 重新核对。
源码采用 MIT（见 LICENSE）。以下全部为直接依赖；传递依赖许可证分布见末尾。

## 运行时依赖（进入生产构建）

| 包 | 锁定版本 | 许可证 | 用途 |
|---|---|---|---|
| react | 19.3.1 | MIT | 界面 |
| react-dom | 19.3.1 | MIT | 界面渲染 |

## 开发依赖（不进入生产构建）

| 包 | 锁定版本 | 许可证 | 用途 |
|---|---|---|---|
| @playwright/test | 1.65.0 | Apache-2.0 | 浏览器 E2E 门禁（T010） |
| @types/node | 24.19.2 | MIT | Node 类型 |
| @types/react | 19.3.0 | MIT | React 类型 |
| @types/react-dom | 19.3.0 | MIT | React DOM 类型 |
| @vitejs/plugin-react | 6.2.1 | MIT | Vite React 插件 |
| typescript | 7.0.2 | Apache-2.0 | 类型检查 |
| vite | 8.3.6 | MIT | 构建与开发服务 |
| vitest | 5.1.0 | MIT | 单元测试与 oracle 运行器 |

## 传递依赖许可证分布（本机已安装 51 个包）

- MIT：39
- Apache-2.0：7
- MPL-2.0：3（lightningcss 及其两个 Linux 原生包，Vite 的 CSS 引擎）
- ISC：1
- BSD-3-Clause：1

无 GPL/AGPL/LGPL 类 copyleft 许可证。lockfile 共 94 条（含未在本平台安装的可选平台包，如 macOS/Windows 原生包）。

## 不包含的东西（按规格禁止）

- 无账号、遥测、云存储、模型 SDK。
- 无运行时 CDN、无运行时下载字体（基础样式只用系统字体栈）。
- 无业务判断模块（T002–T009 才实现）。

## 版本冻结说明

- 全部直接依赖在 package.json 中写死精确版本，package-lock.json（lockfileVersion 3）锁定传递依赖。
- 验收后升级须重新记录版本和相关证据（项目书 §10 R10–R12）。
- Playwright 浏览器：本机缓存有 chromium-1248 / chromium_headless_shell-1248 / ffmpeg-1013（此前其他项目安装），与 @playwright/test 1.65.0 的匹配浏览器尚未安装——T010 安装匹配版本后再跑 test:e2e。
