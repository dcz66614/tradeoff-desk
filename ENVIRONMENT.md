# P013 取舍台环境记录（T001，2026-11-06）

## 本机（首个必测环境）

- OS：Linux htch-runtime 7.0.0-43-generic x86_64（Ubuntu 系内核）
- CPU：AMD EPYC 9D25 126-Core Processor（本机可见 4 核）
- 内存：7.7 GiB（检查时可用约 1.0 GiB；VM 内存较满，见备注）
- 磁盘：/home/hatch 150G，可用 145G
- Node：v24.22.1（`.node-version` 锁定 24.22.1）
- npm：10.9.4（`engines` 锁定 node 24.22.1 / npm 10.9.4）
- 包管理器：npm；安装源 https://registry.npmjs.org/
- Git：本工作区不是 Git 仓库，无 BASE_COMMIT；基线为文件 + SHA-256（见交接文件）。

## 工具链版本（2026-11-06 于 npm registry 核查，均为 latest 稳定版）

| 工具 | 锁定版本 | 核查 |
|---|---|---|
| Node | 24.22.1（LTS） | VM 实装 `node --version` |
| React / React DOM | 19.3.1 | npm view react / react-dom，latest |
| TypeScript | 7.0.2 | npm view typescript，latest（仍提供 `bin/tsc`）；5.x 最新为 5.9.3，未采用 |
| Vite | 8.3.6 | npm view vite，latest；engines 要求 Node ^20.19 或 >=22.12，Node 24 满足 |
| @vitejs/plugin-react | 6.2.1 | peer vite ^8.0.0，与 Vite 8.3.6 匹配 |
| Vitest | 5.1.0 | npm view vitest，latest；peer vite ^6.4 / ^7 / ^8 |
| @playwright/test | 1.65.0 | npm view @playwright/test，latest |
| @types/react / @types/react-dom | 19.3.0 | 与 React 19.3.1 对应 |
| @types/node | 24.19.2 | 24.x 最新 |

核查 URL 与日期：以上版本均于 2026-11-06 在 https://registry.npmjs.org/ 用 `npm view <包> version` 核查；
TypeScript 7.0.2 的 dist-tags（latest 7.0.2、rc 7.0.1-rc、5.x 最新 5.9.3）同日核查。
TypeScript 7.0.2 已在 VM 实装验证：`npm run typecheck`（`tsc -b`）与 `npm run build`
（`tsc -b && vite build`）均退出 0。首次构建曾因缺 `src/vite-env.d.ts` 报
TS2882（CSS 副作用导入无声明），补齐标准 Vite 模板文件后通过；非版本不兼容。

## 安装

- 首次安装：`npm install`，25 秒，49 个包，退出 0（日志 `evidence/T001/npm-install.log`）。
- 验收安装：`npm ci`，退出 0（日志 `evidence/T001/npm-ci.log`）。
- lockfile：package-lock.json，lockfileVersion 3，94 条；node_modules 本机安装 51 个包，132 MB。
- 首次安装需联网（registry.npmjs.org）；安装完成后产品本地运行不再联网。

## 门禁注册状态（T001 结束时）

| 命令 | 状态 | 说明 |
|---|---|---|
| node --version / npm --version | 通过 | v24.22.1 / 10.9.4 |
| npm ci | 通过 | 退出 0 |
| npm run typecheck | 通过 | `tsc -b` 退出 0 |
| npm run build | 通过 | 16 模块，dist 构建成功，237ms |
| npm test | 明确失败（退出 1） | 占位测试 PENDING，待 T003–T009 真实测试接替；T010 结束时 496/496 通过 |
| npm run test:oracle | 明确失败（退出 1） | 占位，负责人 T011 |
| npm run test:e2e | 明确失败（退出 1） | 占位，负责人 T010；T010 结束时 32/32 通过（桌面 + 窄屏） |
| npm run test:perf | 明确失败（退出 1） | 占位，负责人 T011 |
| npm run verify | 明确失败（退出 1） | 在 `npm test` 一步停止，符合第 8 节顺序规则；T010 结束时在 test:oracle 一步停止，属预期 |
| npm run review-pack | 明确失败（退出 1） | 占位，负责人 T010；T010 已实现真实脚本（见下） |
| node scripts/serve.mjs | 通过 | 只绑 127.0.0.1；GET/HEAD 200，POST 405，穿越请求不出 dist |

全部验收日志见 `evidence/T001/`；逐条结果见 `handoffs/P013-T001.md`。

## T010 更新（2026-11-06，集成时核对）

- Playwright 浏览器已安装：`npx playwright install chromium` 退出 0，
  下载 chromium-1254 与 chromium_headless_shell-1254（匹配
  @playwright/test 1.65.0），日志 `evidence/T010/playwright-install.log`。
  缓存中旧版 chromium-1248 仍在，未使用。
- `test:e2e` 已接通真实套件：`tests/e2e/`（app.spec.ts、widths.spec.ts、
  keyboard.spec.ts），对静态生产构建执行（webServer 先构建再提供 dist，
  端口 4173，`reuseExistingServer: false`）；32/32 通过。
- `review-pack` 已实现为真实脚本（`scripts/review-pack.mjs`），见
  HOW_TO_REPRODUCE.md §6；本仓库无 Git，`--commit` 为声明的基线标签。
- `package.json` 描述由“骨架”改为“已集成”；`test:e2e` 脚本由占位改为
  `playwright test`；其余脚本未动。
- 构建仍为 16 模块；`dist/` 内容未变（入口 + 本地 assets，无外部引用）。
- 内存状况与 T001 记录时相同（VM 较满），安装、构建与 E2E 均一次成功，
  未见内存相关失败。

## Windows

**Windows NOT_TESTED**：本机为 Linux，未在 Windows 上运行任何命令，不伪造 Windows 日志。
跨平台脚本均为 Node（serve/run-gate/verify/pending-gate/review-pack），不使用 Bash 续行；
PowerShell 使用同一命令写成一行。Windows 实测留待后续任务。

## 备注

- VM 内存较满（检查时仅约 380 MiB 空闲），但安装与构建均一次成功，未见内存相关失败。
- Playwright 浏览器缓存：chromium-1248、chromium_headless_shell-1248、ffmpeg-1013
  （此前其他项目安装）；T010 已安装匹配浏览器 chromium-1254 与
  chromium_headless_shell-1254（见上节 T010 更新）。
- 静态启动截图：本任务无浏览器可用，未截图；serve 已用 curl 全面验证
  （GET/HEAD/POST/穿越/缺失），浏览器加载证据由 T010 补。
- 规格文件（PROJECT_BOOK.md 等 5 个）SHA-256 与 SPEC_MANIFEST.json 一致，未改动。
