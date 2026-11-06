# P013-T013-REVIEW 交接：两项 P1 修复的独立复核

- 任务：T013-复核（按 reviews/BLOCKERS.md 复核标准，复核 FIX-T013-01 与 FIX-T013-02）
- 日期：2026-11-06（UTC）
- 工作区：`~/workspace/p013-tradeoff-desk/`（非 Git 仓库；基线为文件 + SHA-256）
- 执行方式：本地工具直接做，未调用任何外部模型；未走桥接 Codex exec 路径。
- 结论：**两项 P1 复核均通过，T013 可标记完成。**

## 1 复核范围

- 评审依据：`reviews/BLOCKERS.md`（BLOCKER-1、BLOCKER-2 的复核标准与“解除阻断的条件”）、`reviews/CODE_REVIEW.md`（FINDING-T013-01/-02）。
- 修复交接：`handoffs/P013-FIX-T013-01.md`、`handoffs/P013-FIX-T013-02.md`（仅作待核对的陈述，结论以本复核实测为准）。
- 复核改动的文件：仅评审文件——`reviews/CODE_REVIEW.md`（新增“复核记录”一节）、`reviews/BLOCKERS.md`（阻断状态与复核结果）；未改任何生产代码、测试期望值、用户数据、历史日志或冻结契约。
- 证据目录：`evidence/T013-REVIEW/`（7 份日志 + 干跑包的 oracle 一节摘录 `review-pack-22-oracle-section.md` 与 `review-pack-manifest.csv` 副本）。干跑包原目录 `/tmp/t013-review-check/` 为临时目录，VM 重启会清空，关键摘录已复制进证据目录。

## 2 BLOCKER-1（FINDING-T013-01：分析不校验草稿）复核

### 2.1 源码核对（读代码，非仅跑测试）

- `src/state/session.ts` 的 `analyze()`：在 NO_CONDITIONS / NO_OPTIONS 检查之后、调 `analyzeCase` 之前先调 `validateCase`；失败返回其错误（code + path + 中文信息），不计算、不生成分析、不改变会话状态；函数头注释已登记该门禁与依据（§6.1、FIX-T013-01）。
- 幂等早返路径未动：已是最新分析的 Store 直接返回同一引用——其分析必定是在有效文档上算出的（任何编辑都会清除分析回 draft），早返不绕过门禁。

### 2.2 三例回归逐个重跑

命令：`npx vitest run tests/unit/session.test.ts -t "FIX-T013-01" --reporter=verbose`，退出 0，**3 passed**（53 skipped）。三例测试断言文本已逐行读过，确为拒绝断言：

| 例 | 结果 | code | path | 状态 |
|---|---|---|---|---|
| 清空候选标签 | 拒绝 | INVALID_SCHEMA | `options[0].label` | draft、analysis null |
| 重名候选标签 | 拒绝 | INVALID_SCHEMA | `options[1].label` | draft、analysis null |
| 空白条件标签 | 拒绝 | INVALID_SCHEMA | `conditions[0].label` | draft、analysis null |

### 2.3 验收命令（全部真实运行，日志在 evidence/T013-REVIEW/）

| 命令 | 退出码 | 结果 | 日志 |
|---|---|---|---|
| `npx vitest run tests/unit/session.test.ts` | 0 | **56/56 通过**（53 旧 + 3 新） | session-test.log |
| `npm run verify` | 0 | **ALL STEPS PASSED**（单元测试 499/499，oracle 6/6） | verify.log |
| `npm run test:e2e` | 0 | **42/42 通过**（33.0s） | test-e2e.log |
| `npm run test:perf` | 0 | **全部 PASS**：sampleA p95=41.30ms，perf12x10 p95=138.80ms，td07-32 p95=92.70ms（门限 200ms） | test-perf.log |

### 2.4 冻结契约与核心算法未动

| 文件 | 对照基准 | 结果 |
|---|---|---|
| `src/core/analyze.ts` | T005 交接记录 `74fc4d24…` | 一致 |
| `src/core/frontiers.ts` | T005 交接记录 `7c521805…` | 一致 |
| `src/core/classify.ts` | T004 基线 `b23613af…` | 一致 |
| `src/domain/types.ts` | T002 基线 `f8f9d420…` | 一致 |
| `src/domain/schema.ts` | T002 基线 `370eefe5…` → 当前 `794a1c4c…` | 仅有已签署的 ID_PATTERN 勘误一处字符改动（`{0, 31}` → `{0,31}`，T013 已签署） |

### 2.5 诚实记录

- BLOCKERS.md 建议的“标签编辑框加就近提示”未做（属 T007 UI 文件，不在 FIX-T013-01 范围）；当前行为为按钮仍可点，点后 `analyze` 返回校验错误、App 以通知条展示。该项为体验改进，非阻断，不影响复核结论。

## 3 BLOCKER-2（FINDING-T013-02：oracle.ts 含字面 NUL）复核

### 3.1 NUL 字节核对

- `tests/oracle/oracle.ts`：字面 NUL 字节计数为 **0**；3 处 `"\x00"` 转义存在（行 58、64、194）；文件 11,605 字节，SHA-256 `b839ad1af07912e0994400a884d25d0325979effa508baf32537611957344a4c`，与 FIX-T013-02 交接记录一致。
- 全仓扫描（Python 逐文件读，排除 node_modules/dist）：含 NUL 的文件仅为真正二进制文件（2 docx + 1 zip + PNG 截图 + webm 录屏），无任何源文件/文本文件含 NUL。（注：`grep $'\x00'` 在本环境下行为不可靠，改用 Python 逐字节扫描为准。）

### 3.2 验收命令（全部真实运行，日志在 evidence/T013-REVIEW/）

| 命令 | 退出码 | 结果 | 日志 |
|---|---|---|---|
| `npm run test:oracle` | 0 | **6/6 通过**（对照仍 0 差异，语义不变） | test-oracle.log |
| `npm run verify` | 0 | **ALL STEPS PASSED** | verify.log |
| `node scripts/review-pack.mjs --commit T013-REVIEW --output /tmp/t013-review-check` | 0 | **通过**：565 文件（文本 560、二进制 5），3,118,783 字节，23 批，整树指纹 `450da457…`，自校验通过 | review-pack.log |

### 3.3 干跑包内 oracle.ts 核查（核心验收点）

- `REVIEW_PACK_22.md` 中 `## tests/oracle/oracle.ts` 一节存在（10,074 字符），**无“二进制文件”标注**；含 `cellState.set` 行与 `sortIds(s).join` 行；源文件全文（276 行）逐字在包内（逐字节比对一致）。该包内唯一的“二进制文件”出现是第 7 行包头说明行。
- `SOURCE_MANIFEST.csv` 第 545 行：`tests/oracle/oracle.ts`，11,605 字节，哈希 `b839ad1a…`，计入 REVIEW_PACK_22。
- 5 个二进制文件逐一核对均为真正二进制（PROJECT_BOOK.docx、IMPLEMENTATION_PLAN.docx、P013_SPEC_BUNDLE.zip、`tests/e2e/fixtures/invalid-utf8.bin`、`tests/fixtures/TD12/input-01.bin`）。另两处初查疑似（`tests/e2e/fixtures/corrupt.json`、`tests/fixtures/TD12/expected-17.json`，均为有效 UTF-8、无 NUL）经核对实为全文入包的文本文件，系正则窗口误判，已排除。

## 4 复核结论

- **BLOCKER-1：通过。** 三例均被拒绝且错误含具体 path；`npm run verify`、`npm run test:e2e`、`npm run test:perf` 修复后实测全部通过；冻结契约与核心算法未动（除已签署的 ID_PATTERN 勘误外）。
- **BLOCKER-2：通过。** oracle.ts 无字面 NUL，3 处转义语义不变；`npm run test:oracle` 6/6（对照 0 差异）；独立 review-pack 干跑确认 oracle.ts 计为文本且全文在包内；`npm run verify` 通过。
- **T013 可标记完成。** 9 项 P2 保持非阻断登记状态，不阻断 T014 前进。
- 下一步：T014 冻结打包与归档。

## 5 复核未做之事

- 未改任何生产代码、测试期望值、用户数据、历史日志或冻结契约。
- 未重做 GOLDEN_REVIEW 的逐组手算（T013 已复核签署记录，无问题）。
- 未处理 9 项 P2（非阻断，登记在 BLOCKERS.md）。
