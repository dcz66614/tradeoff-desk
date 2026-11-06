// P013 取舍台 Tradeoff Desk — 分析 JSON 导出（T009，SPEC 1.0.0）
//
// 来源：PROJECT_BOOK.md 第 9 节、IMPLEMENTATION_PLAN.md §6。
// 分析 JSON 只导出、不作为可恢复矩阵导入：parseCase 不接受它（根键
// reportSchemaVersion 等会在校验层以 INVALID_SCHEMA 被拒绝），
// 导入文件中的计算结果一律不被信任。
// 本文件是纯函数：输入同一份不可变快照，输出逐字节确定的文本。
// 报告格式版本 reportSchemaVersion：规格只命名了该键，未冻结取值；
// 本文件取与定义版本一致的 "1.0.0"（见本文件常量注释）。

import { DEFINITION_VERSION } from "../domain/schema.js";
import type {
  Analysis,
  CaseDocument,
  MakeAnalysisJSON,
  Selection,
} from "../domain/types.js";
import { serializeCase } from "./case-json.js";

/** 分析报告的格式版本。规格只命名了该键，未冻结取值；与定义版本同为 1.0.0。 */
export const REPORT_SCHEMA_VERSION = "1.0.0" as const;

/**
 * 冻结 API：生成分析 JSON。
 * 根对象固定键顺序 reportSchemaVersion、definitionVersion、case、
 * analysis、selection；case 为规范顺序的案例对象（与 serializeCase
 * 同一顺序）；analysis 按 definitionVersion、baseline、
 * exclusionGroups、possibleFrontier、confirmedFrontier 的固定顺序
 * 重建；两空格缩进、LF、末尾换行。全部结果无截断。
 */
export const makeAnalysisJSON: MakeAnalysisJSON = (
  doc: Readonly<CaseDocument>,
  analysis: Analysis,
  selection: Selection,
): string => {
  const root = {
    reportSchemaVersion: REPORT_SCHEMA_VERSION,
    definitionVersion: DEFINITION_VERSION,
    case: JSON.parse(serializeCase(doc)) as unknown,
    analysis: {
      definitionVersion: analysis.definitionVersion,
      baseline: analysis.baseline,
      exclusionGroups: analysis.exclusionGroups,
      possibleFrontier: analysis.possibleFrontier,
      confirmedFrontier: analysis.confirmedFrontier,
    },
    selection,
  };
  return `${JSON.stringify(root, null, 2)}\n`;
};
