// P013 取舍台 Tradeoff Desk — 完整分析（T005，SPEC 1.0.0）
//
// 来源：PROJECT_BOOK.md 第 8、12 节、IMPLEMENTATION_PLAN.md §6–§7、
// docs/CONTRACT_CHANGELOG.md 冻结约定。
//
// analyzeCase 组合已验收模块，返回冻结的 Analysis 结构：
// 基线（T004 classifyRetained，全保留条件）、全部已知排除组及逐项
// 见证（T004 computeExclusionGroups）、两类完整前沿
// （本任务 computeFrontiers）。一次计算输出完整集合，无截断；
// 所有集合解释来自同一当前矩阵。
//
// analyzeCase 只接收已通过 validateCase 的不可变快照，是同步纯函数，
// 不发网络请求、不修改输入。冻结签名返回 Analysis 而非 Result：
// 若输入在结构上根本无法建索引（缺格、悬空 ID、重复格等，
// 正常流程下 validateCase 已拦截），抛出 Error，消息形如
// `[错误码] 路径：中文信息`；调用方不得把这类编程期错误
// 当作用户输入错误展示。本模块不做校验（T003）、不做会话（T006）、
// 不引入权重、最佳路线、数值阈值求解或 Worker。

import type {
  Analysis,
  AnalyzeCase,
  CaseDocument,
} from "../domain/types.js";
import { classifyRetained, createCaseIndex } from "./classify.js";
import { computeExclusionGroups } from "./exclusions.js";
import { computeFrontiers } from "./frontiers.js";

/** 结构性失败转异常：只用于“本应已验证”的输入，消息带稳定错误码与路径。 */
function throwStructuralFailure(
  result: { ok: false; error: { code: string; path: string; message: string } },
): never {
  throw new Error(
    `[${result.error.code}] ${result.error.path}：${result.error.message}`,
  );
}

/**
 * 冻结 API：对已验证的案例文档计算完整分析。
 * definitionVersion 恒为 "1.0.0"；基线按 optionId 字典序；
 * 排除组按（条数，ID 字典序）；两类前沿按（放宽条数，ID 字典序）。
 */
export const analyzeCase: AnalyzeCase = (doc: Readonly<CaseDocument>) => {
  const indexed = createCaseIndex(doc);
  if (!indexed.ok) throwStructuralFailure(indexed);
  const index = indexed.value;
  const n = index.conditionIds.length;
  const allMask = (1 << n) - 1;

  const baseline = classifyRetained(index, allMask);

  const groups = computeExclusionGroups(doc);
  if (!groups.ok) throwStructuralFailure(groups);

  const { possibleFrontier, confirmedFrontier } = computeFrontiers(index);

  const analysis: Analysis = {
    definitionVersion: "1.0.0",
    baseline,
    exclusionGroups: groups.value,
    possibleFrontier,
    confirmedFrontier,
  };
  return analysis;
};
