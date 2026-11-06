# P013 取舍台 Tradeoff Desk — 独立验证协议（T011，SPEC 1.0.0）

本文记录 T011 独立验证的方法、范围与证据定位。验证分四部分：独立 oracle
对照、性能门禁、本地隐私核验、金标准人工签署。全部命令在 Muse 实际 VM
（Linux，Node v24.22.1，见 ENVIRONMENT.md）上真实运行；结果见
`evidence/T011/`。

## 1 独立 oracle 对照

### 1.1 独立性

oracle 实现在 `tests/oracle/oracle.ts`，按 PROJECT_BOOK.md §8.6 与
IMPLEMENTATION_PLAN.md §7.1 的定义从头编写，与生产实现无任何共享代码：

- 不导入 `src/core/` 下的任何模块；不复用位运算、极小化或 `analyzeCase`
  的任何内部辅助函数；只导入 `src/domain/types.ts` 的类型（无运行时值）。
- 排除组：用普通数组枚举全部条件子集，逐个按定义检验“每个候选在 K 中
  至少有一个 fail”；包含极小性按定义检验（单元素删除检验与定义等价，
  理由是命中谓词关于 K 单调，见 `oracle.ts` 文件头）。
- 两类前沿：按 §8.6 的行级推导。对每一行，possible 所需移除集合等于
  该行全部可协商 fail（有不可协商 fail 则该行无路线）；confirmed 所需
  移除集合等于该行全部可协商 fail 或 unknown（有不可协商 fail 或
  unknown 则该行无路线）。分别去重、删除严格超集。路线名单
  （D(S)/P(S)）由矩阵直接重算。
- 顺序规范：全部列表按 ID 纯字符串比较排序（`"C10" < "C9"`），与契约一致。

生产 `analyzeCase` 在对照中只作黑盒调用（`tests/oracle/oracle.test.ts`
从 `src/core/analyze.js` 导入并调用，不读其实现）。

### 1.2 对照范围

| 对照 | 规模 | 比较方式 |
|---|---|---|
| 250 个固定种子重新生成 | 250 文件 + 性能样本 | 按冻结生成器重新生成，与 `tests/fixtures/property/manifest.json` 的 SHA-256 逐文件比对（含组合哈希与生成器自身哈希） |
| 5,832 个穷举配置 | 2 候选 × 3 条件全部 3^6 三态矩阵 × 8 种 locked/negotiable 模式 | 生产与 oracle 逐项比较 |
| 250 个固定种子 | 2..12 候选 × 1..10 条件 | 生产与 oracle 逐项比较 |
| 22 个金标准 analysis 子例 | TD01–TD10、TD16 的全部 analysis 子例 | 生产与 oracle 分别与 `expected.json` 比较 |
| 性质 | 全部 5,832 配置 | 换序不改语义；重复候选不改集合；unknown 改 pass 不改变 possible 前沿且不减少任一固定合法 S 的按表满足候选 D(S)；locked 条件绝不进入任何路线的放宽集合 |

比较一律忽略纯展示顺序后规范化精确相等（`normalizeAnalysis` 后 JSON
逐字节比较）。只记录通过数量不够：差异保存输入与首批反例（报告中
`firstDiffs` / `violations` 字段，本次均为 `[]`）。

### 1.3 运行

```bash
npm run test:oracle   # vitest run --config tests/oracle/vitest.oracle.config.ts
```

主配置 `vitest.config.ts` 的 include 只覆盖 `tests/unit`；oracle 对照
体量大，不应混进 `npm test` 的单元门禁，故用 `tests/oracle/` 下的独立
配置运行。报告：`evidence/T011/oracle/oracle-report.json`。

### 1.4 结果（2026-11-06）

- 250 个固定种子：逐文件 SHA-256 全部一致，组合哈希一致，生成器未变。
- 22 个金标准子例：生产与 oracle 均与 expected 一致，0 处差异。
- 5,832 穷举配置：生产与 oracle 0 处差异。
- 250 固定种子：生产与 oracle 0 处差异。
- 性质检查：5,832 配置 0 处违反。

## 2 性能门禁

### 2.1 方法

运行器 `tests/perf/run-perf.mjs`，在新构建的生产 dist 上测量，经本地
静态服务（`scripts/serve.mjs`，127.0.0.1:4173）提供；不测开发服务器。
三个样本各做 5 次预热、30 次正式，分别报告 P95，不合并样本稀释慢路径：

| 样本 | 内容 |
|---|---|
| sampleA | 常规样例 A（3 候选 × 4 条件），经“载入示例”按钮载入 |
| perf12x10 | 固定 12×10 满尺寸样本（`tests/fixtures/property/perf-12x10.json`），经 UI 导入 |
| td07-32 | TD07-32-groups 多解释路径（`tests/fixtures/TD07/input-32-groups.json`），经 UI 导入 |

计时窗口：同一 `evaluate` 调用内记录 `performance.now()` 后立即同步
点击“看条件结果”（按钮处理函数随即开始），到结果段出现（标题“读懂
结果”可见）后的下一次 `requestAnimationFrame`；包含校验、计算与首屏
更新。每次迭代用全新页面（状态干净），预热与正式同一流程。

P95 取 30 次排序后第 29 个（0 起下标 28），每样本均要求 ≤ 200ms；
不删除慢样本，不用懒计算。全部 30 个原始值与环境信息写入
`evidence/T011/perf/perf-results.json`；任一样本 P95 超标即退出 1。

### 2.2 结果（2026-11-06，最终 run-gate 运行）

| 样本 | P95 | 最小 | 最大 | 结论 |
|---|---|---|---|---|
| sampleA | 58.80 ms | 25.10 ms | 74.60 ms | PASS |
| perf12x10 | 101.00 ms | 38.40 ms | 130.50 ms | PASS |
| td07-32 | 90.50 ms | 41.20 ms | 92.00 ms | PASS |

另一次完整运行（同日稍早，同一脚本）：sampleA 52.10 ms、perf12x10
66.80 ms、td07-32 82.70 ms。两次运行均远低于 200 ms 门槛；运行间
差异属本 VM 环境抖动，如实记录，不挑选较优一次。

环境：Linux，Node v24.22.1，4 核，7.7 GiB 内存（详见结果文件
`environment` 一节）。数值是本 VM 的实测结果，不是其他环境的跑分。

## 3 本地隐私核验

测试 `tests/e2e/privacy.spec.ts`（桌面 + 窄屏两个项目，共 8 项），对静态
生产构建执行：

1. 完整流程（打开、载入样例 A、分析、导出 JSON、导出 MD、保存矩阵）中，
   除本地静态资源（`http://127.0.0.1:4173/`）外无任何外部网络请求。
2. 不使用 `localStorage`、`sessionStorage`、`IndexedDB`，不注册
   Service Worker。
3. 刷新后内容丢失（无自动恢复）；清空后回到空表且无残留，刷新后仍为空。

结果（2026-11-06）：8/8 通过。日志：`evidence/T011/test-e2e/`。

## 4 金标准人工签署

`GOLDEN_REVIEW.md` 的独立审者签署由本任务完成：审者（T011 执行者，
独立会话）逐组按定义手算核对 22 个 analysis 子例的失败集、排除组与
两类前沿（不依赖生产引擎输出），核对记录与签署见该文件末尾“独立签署
（T011 手算核对）”一节。另有两道程序交叉核对：T002 枚举器 22/22 一致；
本任务的新独立 oracle 与 22 个 expected 全部一致。

## 5 证据定位

| 证据 | 位置 |
|---|---|
| oracle 对照报告 | `evidence/T011/oracle/oracle-report.json` |
| oracle 门禁日志 | `evidence/T011/test-oracle/`（run-gate） |
| 性能原始值 | `evidence/T011/perf/perf-results.json` |
| 性能门禁日志 | `evidence/T011/test-perf/`（run-gate） |
| 隐私与 E2E 日志 | `evidence/T011/test-e2e/`（run-gate） |
| verify 门禁日志 | `evidence/T011/verify/`（run-gate） |
| 本任务交接 | `handoffs/P013-T011.md` |

## 6 限制

- Windows NOT_TESTED：全部命令均在 Linux VM 运行，未在 Windows 运行。
- 性能数值只针对本 VM 与本构建；换环境须重测，不得沿用。
- 本任务不改生产算法、金标准 expected、性能阈值与公共类型；发现
  不一致时记录最小反例，由原模块新会话修复（本次对照 0 处差异，
  无发现项）。
