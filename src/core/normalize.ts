// P013 取舍台 — 输入规范化（T003，SPEC 1.0.0）。
//
// 来源：PROJECT_BOOK.md 第 9 节、IMPLEMENTATION_PLAN.md 第 6 节。
// 规范化只做三件事：标签/标题去首尾空白；备注 CRLF/CR 转 LF；
// 集合按 ID 字典序排列。不做 Unicode 归一化、繁简转换或语义改写。
// 本模块不校验：调用方须先用 validateCase 校验；normalizeCase 假定
// 输入已满足契约（除空白、换行与顺序外）。
import type { CaseDocument } from "../domain/types.js";

/** 备注规范化：CRLF / CR 一律转为 LF；其余原文保留。 */
export function normalizeNote(note: string): string {
  return note.replace(/\r\n?/g, "\n");
}

/** 纯字符串比较的字典序（C10 < C9，与契约测试的顺序规范一致）。 */
function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * 规范化已验证的案例文档；不修改输入，返回新对象。
 * 固定键顺序：schemaVersion、title、conditions、options、cells。
 */
export function normalizeCase(doc: CaseDocument): CaseDocument {
  return {
    schemaVersion: doc.schemaVersion,
    title: doc.title.trim(),
    conditions: doc.conditions
      .map((condition) => ({
        id: condition.id,
        label: condition.label.trim(),
        mode: condition.mode,
      }))
      .sort((a, b) => compareStrings(a.id, b.id)),
    options: doc.options
      .map((option) => ({ id: option.id, label: option.label.trim() }))
      .sort((a, b) => compareStrings(a.id, b.id)),
    cells: doc.cells
      .map((cell) => ({
        optionId: cell.optionId,
        conditionId: cell.conditionId,
        state: cell.state,
        note: normalizeNote(cell.note),
      }))
      .sort(
        (a, b) =>
          compareStrings(a.optionId, b.optionId) ||
          compareStrings(a.conditionId, b.conditionId),
      ),
  };
}
