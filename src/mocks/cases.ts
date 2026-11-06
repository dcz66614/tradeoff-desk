// P013 取舍台 — 模拟数据（T002 提供，供 T007/T008 静态组件与 T006 使用）。
//
// sampleCaseA / sampleCaseB 与 tests/fixtures/TD01、TD02 的 input.json
// 内容一致（项目书 §11.1–11.2 的样例 A/B）；expected 分析见
// tests/fixtures/TD01/expected.json。mocks 不引用生产 analyzeCase——
// 生产引擎在 T002 时尚不存在；sessions.ts 中的 analyzedSession.analysis
// 是人工推导值，与 TD01 expected 相同，由契约测试逐字段比对。
import type { CaseDocument } from "../domain/types.js";

/** 样例 A：3 候选 × 4 条件（C1 locked，其余 negotiable）。 */
export const sampleCaseA: CaseDocument = {
  schemaVersion: "1.0.0",
  title: "工作坊形式选择",
  conditions: [
    { id: "C1", label: "无需参与者登录", mode: "locked" },
    { id: "C2", label: "三十分钟内", mode: "negotiable" },
    { id: "C3", label: "每人有实操", mode: "negotiable" },
    { id: "C4", label: "可导出个人作品", mode: "negotiable" },
  ],
  options: [
    { id: "A", label: "屏幕演示" },
    { id: "B", label: "结对练习" },
    { id: "C", label: "账号制实验" },
  ],
  cells: [
    { optionId: "A", conditionId: "C1", state: "pass", note: "" },
    { optionId: "A", conditionId: "C2", state: "pass", note: "" },
    { optionId: "A", conditionId: "C3", state: "fail", note: "" },
    { optionId: "A", conditionId: "C4", state: "fail", note: "" },
    { optionId: "B", conditionId: "C1", state: "pass", note: "" },
    { optionId: "B", conditionId: "C2", state: "fail", note: "" },
    { optionId: "B", conditionId: "C3", state: "pass", note: "" },
    { optionId: "B", conditionId: "C4", state: "unknown", note: "未查" },
    { optionId: "C", conditionId: "C1", state: "fail", note: "" },
    { optionId: "C", conditionId: "C2", state: "pass", note: "" },
    { optionId: "C", conditionId: "C3", state: "pass", note: "" },
    { optionId: "C", conditionId: "C4", state: "pass", note: "" },
  ],
};

/** 样例 B：与样例 A 相同，仅 B 的 C2 由 fail 改为 unknown。 */
export const sampleCaseB: CaseDocument = {
  schemaVersion: "1.0.0",
  title: "工作坊形式选择",
  conditions: sampleCaseA.conditions,
  options: sampleCaseA.options,
  cells: sampleCaseA.cells.map((cell) =>
    cell.optionId === "B" && cell.conditionId === "C2"
      ? { ...cell, state: "unknown" as const }
      : cell,
  ),
};
