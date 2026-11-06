# P013 取舍台 — 冻结夹具（T002，SPEC 1.0.0）

16 组金标准 TD01–TD16，每组含 README.md 与 manifest.json；manifest 列出
子例 ID、kind（analysis / validation / workflow），以及 input、actions、
expected 的相对路径；不适用的路径为 null。

## 约定

- analysis 输入为有效 CaseDocument；expected 给出基线、全部排除组与见证、
  两类完整路线；定义版本恒为 "1.0.0"。
- validation 输入为故意无效的原始字节或 raw JSON；expected 给出错误码、
  path 与保留当前输入的断言（preservesCurrent: true）。不得要求
  validation 夹具先通过校验；非法 UTF-8 不得预先解码成修复后的文本。
- workflow 使用有序 actions.json；expected 为 {final, steps}，steps 与
  actions 一一对应；"analysis": "present" 表示分析仍在（不重复内嵌）。
- 集合顺序规范（契约测试强制检查）：基线按 optionId 排序；排除组按
  （条数，ID 字典序）排序；两类前沿按（放宽条数，ID 字典序）排序；组内
  conditionIds、failed/unknown 列表、见证（按 removedConditionId）与
  survivingOptionIds、satisfiedOptionIds、pendingOptions 均按 ID 字典序排序。
- 错误码分工与 path 约定见 docs/CONTRACT_CHANGELOG.md。
- property/：250 个固定种子（generate.mjs，mulberry32）、5,832 配置的
  穷举定义与 12×10 固定性能样本。

## 推导与核对

- 全部 expected 值由 T002 作者人工推导（过程见各组 README 与
  GOLDEN_REVIEW.md），不由生产引擎生成。生产引擎在 T002 时尚不存在。
- evidence/T002/check_expected.mjs 是按实施计划 §7.1 从头实现的独立
  枚举器（不引用 src/ 代码），对全部 analysis 子例做交叉核对。
- 独立审者须在引擎接入前逐组手算关键集合，并在 GOLDEN_REVIEW.md 上签署。

## 运行

```bash
npm run typecheck
npx vitest run tests/unit/fixtures-contract.test.ts
```
