# 独立复现指南（P013 取舍台）

面向独立复核者：只凭本文件与仓库内容，能从零安装、运行每个门禁、
复现样例结果，并定位全部证据。

## 0. 本仓库不是 Git 仓库

本项目不使用 Git：基线是文件 + SHA-256（见 `evidence/T001/` 至
`evidence/T010/` 各任务的 `TXXX-files.sha256` 清单），没有 BASE_COMMIT、
没有分支。`scripts/review-pack.mjs` 的 `--commit` 参数因此接受一个
**声明的基线标签**（例如 `T010-dry-run`），脚本在输出中如实记录
“无 Git 仓库，文件取自工作树，每文件 SHA-256 见清单”，并额外计算
整树指纹（见 §6）。不要把该标签当作 Git 提交。

## 1. 环境

- OS：Linux（实测 Ubuntu 系内核，见 `ENVIRONMENT.md`）
- CPU / 内存：见 `ENVIRONMENT.md`（VM 实测 4 核可见、7.7 GiB）
- Node：v24.22.1（`.node-version` 锁定；`engines` 同值）
- npm：10.9.4
- 首次安装需联网（registry.npmjs.org）；安装完成后产品本地运行不再联网。
- Windows：**未测试**。跨平台脚本均为 Node，不使用 Bash 续行；
  PowerShell 请把同一命令写成一行。

## 2. 安装

```bash
npm ci
```

应退出 0。`npm ci` 要求 `package-lock.json` 与 `package.json` 一致；
不要用 `npm install` 代替验收安装。

## 3. 门禁命令与预期结果

按下表顺序执行（`npm run verify` 本身按此顺序跑前四项，首错即停）：

| 命令 | 成功条件 | 当前状态（T010 结束时） |
|---|---|---|
| `npm run typecheck` | `tsc -b` 退出 0，无类型错误 | 通过 |
| `npm test` | 全部实际单元测试通过，无 pending 占位 | 通过（496/496，14 文件） |
| `npm run test:oracle` | 5,832 配置 + 250 固定 seed 对照通过 | **明确失败（占位，负责人 T011）** |
| `npm run build` | 真实构建成功，生成 `dist/` | 通过（16 模块） |
| `npm run test:e2e` | 浏览器交互门禁通过 | 通过（32/32，桌面 + 窄屏） |
| `npm run test:perf` | 5 预热 + 30 正式，P95 ≤ 200ms | **明确失败（占位，负责人 T011）** |
| `npm run verify` | typecheck、unit、oracle、build 全通过 | **在 test:oracle 一步停止，属预期** |
| `npm run review-pack` | 生成审查包（见 §6） | 已实现；需带 `--commit` 与 `--output` 参数 |

`verify` 不含 E2E 与性能：不要用“verify 过了”省略它们。

## 4. 启动与复现样例

```bash
npm run build
npm run serve
```

打开 http://127.0.0.1:4173 。服务只绑 127.0.0.1，不提供业务 API。

复现样例 A（项目书 §11.1–11.2，与 `tests/fixtures/TD01/input.json`
一致）：点“载入示例 A（虚构）”，再点“看条件结果”，应看到：

- 按表满足（0）、待核实（0）、已排除（3）
- 已知排除组（共 2 组）：{无需参与者登录、三十分钟内、每人有实操}、
  {无需参与者登录、三十分钟内、可导出个人作品}
- 尚有可能的路线（共 2 条）：放宽 {三十分钟内}、{每人有实操、可导出个人作品}
- 按当前填写状态满足剩余条件的路线（共 2 条）：放宽 {三十分钟内、可导出个人作品}、
  {每人有实操、可导出个人作品}

样例 B（`tests/fixtures/TD02/input.json`）：结对练习 × 三十分钟内由
不满足改为未知；可能前沿含一条“无需先放宽”的空移除路线。

### 端口占用

若 4173 已被占用，`npm run serve` 与 `npm run test:e2e`（其 webServer
同样用 4173，`reuseExistingServer: false`）都会明确失败，不静默复用
可能过期的构建。处理：先停掉占用 4173 的旧服务（例如之前手动启动的
`node scripts/serve.mjs`），再重跑。不要改端口绕过——门禁默认端口
就是 4173。

### 停止服务

在启动终端按 `Ctrl+C`。E2E 自带的 webServer 由 Playwright 在测试结束
后自动停掉。

## 5. TD01–TD16 金标准

冻结夹具在 `tests/fixtures/TD01/` 至 `tests/fixtures/TD16/`，每组含
`input.json` 与 `expected.json`；`tests/fixtures/README.md` 说明
各组覆盖点；`tests/fixtures/property/` 含 250 个固定 seed 与 5,832
配置的穷举定义（oracle 用，T011）。单元测试逐组对照，见
`tests/unit/`（`fixtures-contract.test.ts` 校验夹具本身的结构与哈希）。

独立审者签署状态见 `GOLDEN_REVIEW.md`（T002 遗留：独立手算签署仍待补；
夹具驱动对照不能替代它）。

## 6. 审查包（review-pack）试运行

```bash
node scripts/review-pack.mjs --commit T010-dry-run --output ../evidence/T010/review-dry-run
```

- `--commit` 是声明的基线标签（本仓库无 Git，见 §0）。
- `--output` 必须在仓库外；上例输出到工作区根目录下的
  `evidence/T010/review-dry-run/`。
- 输出：`SOURCE_MANIFEST.csv`（路径、字节数、SHA-256、基线标签、分批
  编号）、分批 `REVIEW_PACK_XX.md`（文本文件全文；二进制文件只列哈希，
  不贴全文）、`REVIEW_INDEX.md` 草稿（基线标签、Git 状态说明、覆盖总数、
  每批清单）。脚本生成后会自校验每文件 SHA-256 与清单一致。
- 受控文件范围：`src/`、`tests/`、`scripts/`、`docs/` 与根目录的规格与
  配置文件；排除 `node_modules/`、`dist/`、`evidence/`、`logs/`、
  `*.tsbuildinfo` 与 Playwright 输出目录。

## 7. 证据定位

| 证据 | 位置 |
|---|---|
| 各任务验收日志与文件基线 | `evidence/T001/` 至 `evidence/T010/`（`TXXX-files.sha256`） |
| E2E 三种宽度截图 | `evidence/T010/screenshots/`（`width-1280x800.png`、`width-1024.png`、`width-390.png`、`sticky-header-scrolled.png`） |
| 纯键盘操作录屏 | `evidence/T010/video/`（`*.webm`） |
| E2E 下载产物对照 | `evidence/T010/downloads/`（`analysis-a.json`、`analysis-a.md`、`case-a.json`） |
| Playwright 浏览器安装记录 | `evidence/T010/playwright-install.log`（chromium-1254，匹配 @playwright/test 1.65.0） |
| review-pack 试运行输出 | `evidence/T010/review-dry-run/` |
| 任务交接 | `handoffs/P013-T001.md` 至 `handoffs/P013-T010.md` |
| 规格（冻结，SHA 见 `SPEC_MANIFEST.json`） | 根目录 `PROJECT_BOOK.md`、`IMPLEMENTATION_PLAN.md`、`IDEATION_REPORT.md` 与两个 `.docx` |

注意：`width-*.png` 是全页拼接截图；粘性顶栏在拼接时会出现在错误
位置（已知拼接 artifact），真实行为见 `sticky-header-scrolled.png`
（滚动后顶栏仍在视口顶部，boundingBox y=0）与键盘录屏。

## 8. 已知未完成项（T010 结束时）

- `test:oracle` / `test:perf`（T011）：占位，`npm run verify` 在此停止属预期。
- 真人实验（T012）：未开展；用户价值未测。
- FINDING-T010-01：空态提示句在页面出现两次（InputSection 空态段与
  AnalyzeBar 的禁用提示各写一份），属 T007 的文案重复，待所属模块修；
  E2E 暂用 `.first()` 断言，不掩盖该重复。
- Windows 未测试；`GOLDEN_REVIEW.md` 独立审者签署待补；T003 的
  ID_PATTERN 勘误（`{0, 31}` → `{0,31}`，见 `docs/CONTRACT_CHANGELOG.md`）
  待 T013 签署。
