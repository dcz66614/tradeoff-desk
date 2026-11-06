# P013 取舍台 — 契约变更日志（T002 建立，SPEC 1.0.0）

类型冻结为 1.0.0。任何改动必须在此登记：日期、改动内容、理由、影响的
任务、独立复核人。不得静默修改契约；不得为迁就实现而更改数学定义。

## 1.0.0 — 2026-11-06（T002 冻结）

冻结文件：

- `src/domain/types.ts`：全部类型（CellState、ConditionMode、Condition、
  Option、Cell、CaseDocument、ErrorCode、Result、CandidateStatus、
  ExclusionGroup、Route、Analysis、Selection、Session）与 8 个公开 API
  的签名（validateCase、analyzeCase、classifyOptions、previewRoute、
  serializeCase、parseCase、makeAnalysisReport、makeAnalysisJSON）。
- `src/domain/schema.ts`：版本与上限常量（SCHEMA_VERSION /
  DEFINITION_VERSION = "1.0.0"；方案 1–12；条件 1–10；标题 80、方案名 60、
  条件名 80、备注 200 个 UTF-16 代码单元；文件 ≤ 128 KiB；ID 格式
  `^[A-Za-z][A-Za-z0-9_-]{0,31}$`）。
- `tests/fixtures/TD01–TD16`：16 组金标准（manifest + README + 输入/预期）。
- `tests/fixtures/property/`：250 个固定种子（generate.mjs，mulberry32）、
  5,832 穷举配置的定义、12×10 固定性能样本。
- `src/mocks/`：样例 A/B 与草稿/已分析会话模拟数据。

### 冻结约定（实现任务必须遵守）

1. **集合顺序规范**：基线按 optionId 排序；排除组按（条数，ID 字典序）
   排序；两类前沿按（放宽条数，ID 字典序）排序；组内 conditionIds、
   failed/unknown 列表、见证（按 removedConditionId）与
   survivingOptionIds、satisfiedOptionIds、pendingOptions 均按 ID 字典序
   排序。**字典序指纯字符串比较**（JS 默认 `<` / Python `sorted`）：
   例如 C10 < C9。契约测试强制检查此顺序。
2. **错误码分工**：
   - INVALID_JSON：文本不是合法 JSON；INVALID_UTF8：原始字节不是合法
     UTF-8；两者 path 为 ""（指整个输入/文件）。
   - INVALID_SCHEMA：结构、枚举、ID 格式、字段长度、标签唯一性、悬空 ID、
     额外字段、未知 schema、不成对 surrogate；path 指具体字段。
   - DUPLICATE_ID：同类 ID 重复，或同一 (optionId, conditionId) 格子重复
     出现；path 指第二个（重复的）出现位置。
   - INCOMPLETE_MATRIX：有方案与条件组合缺少格子；path 为 "cells"。
   - LIMIT_EXCEEDED：数量上限（方案 > 12、条件 > 10）或文件字节 > 128 KiB；
     path 指超限的集合字段，文件超限时 path 为 ""。
   - NO_OPTIONS / NO_CONDITIONS：方案或条件为空。
   - LOCKED_RELAXATION：放宽集合包含 locked 条件；path 指该条件。
   - STALE_ANALYSIS：导出时 analysisRevision 不等于 dataRevision。
   - NOT_ANALYZED：导出时尚未计算。
   - 字段长度超限（标题/标签/备注）属于 INVALID_SCHEMA，不是 LIMIT_EXCEEDED。
3. **错误信息**：所有错误提供稳定 code、具体 path 与可读中文信息。
   validation 夹具的 `messageContains` 列出消息必须包含的子串
   （通常为所涉 ID 或上限数字）；T003 的文案必须包含这些子串。
4. **序列化**：固定键顺序（schemaVersion、title、conditions、options、
   cells）；条件与方案按 ID 排序；cells 按 optionId、conditionId 排序；
   两空格缩进；UTF-8、LF、末尾换行。
5. **pending 的定义**：路线 pendingOptions = P(S) \ D(S)，其 unknown
   列表只含保留条件中的 unknown——被放宽的条件的 unknown 不计入。
   （TD02 的 {C3,C4} 路线：B 待核实 C2，正是此规则的用例。）
6. **见证的定义**：排除组 K 的见证是“删去 k 后不再被 K\{k} 已知排除”
   的全部候选，不是“已核实可行”。
7. **夹具禁令**：夹具文件不得引用生产 analyzeCase；expected 值由人工
   推导，不由生产引擎生成；validation 夹具不得被要求先通过校验；
   非法 UTF-8 不得预先解码成修复后的文本。
8. **修订规则**：发现契约冲突时，提交契约变更说明，不自行扩充产品功能；
   修订不能为迁就实现而更改数学定义；修订后须重新独立核对全部受影响
   的金标准并更新本日志。

## 变更记录

### 2026-11-06（T003 执行中发现，契约勘误，非语义变更）

- 改动：`src/domain/schema.ts` 的 `ID_PATTERN` 由
  `/^[A-Za-z][A-Za-z0-9_-]{0, 31}$/` 改为 `/^[A-Za-z][A-Za-z0-9_-]{0,31}$/`（删去量词中逗号后的一个空格）。
- 理由：带空格的 `{0, 31}` 在 JavaScript 正则中不是合法量词，被按字面
  字符处理，导致该常量只接受形如 `C1{0, 31}` 的字符串，拒绝一切真实
  ID（`C1`、`A`、`O13` 均返回 false）。T003 的 24 个 validation 夹具因此
  全部在 `conditions[0].id` 处误报。冻结规格文本三处均写无空格形式：
  PROJECT_BOOK.md 第 9 节、IMPLEMENTATION_PLAN.md §6.1、本日志 §1.0.0。
  本次改动只让常量与已冻结的规格文本一致，不改变任何语义、数学定义
  或上限。
- 影响的任务：T003（校验）与一切使用 ID_PATTERN 的下游任务（T004–T009）。
- 复核：改动后重新运行 T002 契约测试（14/14）与 T003 全部测试
  （validation + normalization），并以 `node` 直接验证新常量：
  `C1`、`A`、`O13`、`A` + 31 个字符均通过；`1A`、空串、含空格 ID、
  33 字符 ID 均拒绝。独立复核人：待 T013 审查时签署。
- 附：本条目由 T003 按本日志 §8 修订规则登记；T002 冻结时未测到，
  因其契约测试未直接断言 ID_PATTERN 的行为。
