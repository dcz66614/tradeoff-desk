// P013 取舍台 Tradeoff Desk — 输入界面纯辅助函数（T007，SPEC 1.0.0）
//
// 来源：PROJECT_BOOK.md 第 7、9 节、IMPLEMENTATION_PLAN.md §6、§15。
// 只含无副作用的纯函数：格子状态元数据、新 ID 分配、新增名称校验、
// 新增动作构造、格子查找。组件与测试共用；不碰会话、不发网络请求。
//
// 说明：
// - 新增方案/条件的 ID 由界面按“同类最小空闲序号”分配（方案 O1–O12、
//   条件 C1–C10），只保证格式合法与同类唯一；规范未规定界面 ID 的
//   生成方式，本文件把该决定固定下来。
// - 新增名称的校验口径与 T003 校验一致：去首尾空白后非空、不超长、
//   同类唯一且区分大小写。标签按原文保存（不做 trim），与 T006 的
//   “标题与标签按原文保存”决定一致；trim 只用于校验判断。

import type { CaseDocument, Cell, CellState } from "../../domain/types.js";
import type { SessionAction } from "../../state/actions.js";
import {
  MAX_CONDITIONS,
  MAX_CONDITION_LABEL_LENGTH,
  MAX_OPTIONS,
  MAX_OPTION_LABEL_LENGTH,
} from "../../domain/schema.js";

/** 格子三态的文字与图形提示：文字为主，图形只作辅助，绝不只靠颜色。 */
export const CELL_STATE_META: Record<
  CellState,
  { label: string; symbol: string }
> = {
  unknown: { label: "未知", symbol: "？" },
  pass: { label: "满足", symbol: "✓" },
  fail: { label: "不满足", symbol: "✕" },
};

/** 下一个空闲方案 ID（O1–O12）；已达上限返回 null。 */
export function nextOptionId(doc: CaseDocument): string | null {
  for (let n = 1; n <= MAX_OPTIONS; n += 1) {
    const id = `O${n}`;
    if (!doc.options.some((o) => o.id === id)) return id;
  }
  return null;
}

/** 下一个空闲条件 ID（C1–C10）；已达上限返回 null。 */
export function nextConditionId(doc: CaseDocument): string | null {
  for (let n = 1; n <= MAX_CONDITIONS; n += 1) {
    const id = `C${n}`;
    if (!doc.conditions.some((c) => c.id === id)) return id;
  }
  return null;
}

/**
 * 新增名称校验（与 T003 校验同一口径）。
 * 长度按 trim 后的 UTF-16 代码单元计；重复比较区分大小写。
 * 通过返回 null，否则返回可直接展示的可读提示。
 */
export function validateNewLabel(
  label: string,
  existingLabels: string[],
  maxLength: number,
): string | null {
  const trimmed = label.trim();
  if (trimmed.length === 0) return "名称不能为空。";
  if (trimmed.length > maxLength) return `名称最多 ${maxLength} 字。`;
  if (existingLabels.some((l) => l.trim() === trimmed)) {
    return "名称与已有项目重复。";
  }
  return null;
}

export type AddOptionResult = { action: SessionAction } | { error: string };

/**
 * 构造“新增方案”动作：校验通过且未达上限时返回 addOption
 * （新格子由会话层默认补 unknown，矩阵保持完整）；否则返回错误提示。
 * 标签按原文保存，不做 trim（与 T006 的逐字保存决定一致）。
 */
export function buildAddOption(
  doc: CaseDocument,
  draftLabel: string,
): AddOptionResult {
  const error = validateNewLabel(
    draftLabel,
    doc.options.map((o) => o.label),
    MAX_OPTION_LABEL_LENGTH,
  );
  if (error !== null) return { error };
  const id = nextOptionId(doc);
  if (id === null) return { error: `方案已达上限 ${MAX_OPTIONS} 个。` };
  return { action: { op: "addOption", option: { id, label: draftLabel } } };
}

export type AddConditionResult = { action: SessionAction } | { error: string };

/**
 * 构造“新增条件”动作：新增条件默认不可协商（locked），新格子由会话层
 * 默认补 unknown；校验失败或已达上限时返回错误提示。
 */
export function buildAddCondition(
  doc: CaseDocument,
  draftLabel: string,
): AddConditionResult {
  const error = validateNewLabel(
    draftLabel,
    doc.conditions.map((c) => c.label),
    MAX_CONDITION_LABEL_LENGTH,
  );
  if (error !== null) return { error };
  const id = nextConditionId(doc);
  if (id === null) return { error: `条件已达上限 ${MAX_CONDITIONS} 条。` };
  return {
    action: {
      op: "addCondition",
      condition: { id, label: draftLabel, mode: "locked" },
    },
  };
}

/** 在文档中查找指定格子；缺格返回 undefined（调用方应显式处理，不静默默认）。 */
export function findCell(
  doc: CaseDocument,
  optionId: string,
  conditionId: string,
): Cell | undefined {
  return doc.cells.find(
    (c) => c.optionId === optionId && c.conditionId === conditionId,
  );
}
