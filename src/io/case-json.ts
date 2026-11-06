// P013 取舍台 — Case JSON 导入与序列化（T003 创建；所有权完成后交给 T009）。
//
// 来源：PROJECT_BOOK.md 第 9 节、IMPLEMENTATION_PLAN.md 第 6 节。
// 本文件只处理 CaseDocument 的文本/字节形态，不接受分析报告，
// 不信任导入文件中的计算结果。校验规则在 src/core/validate.ts，
// T009 接管本文件时不得重写校验规则。
// 注意：parseCase(text) 无法检测已经丢失的原始字节错误——字符串解析
// 层收不到原始字节。文件读取层（T009 的导入入口）必须调用
// parseCaseBytes，先按字节检查上限与严格 UTF-8 解码，再解析文本。
import { MAX_FILE_BYTES } from "../domain/schema.js";
import type { CaseDocument, Result } from "../domain/types.js";
import { normalizeCase } from "../core/normalize.js";
import { validateCase } from "../core/validate.js";

function fail(
  code: "INVALID_JSON" | "INVALID_UTF8" | "LIMIT_EXCEEDED",
  path: string,
  message: string,
): Result<CaseDocument> {
  return { ok: false, error: { code, path, message } };
}

/**
 * 解析 Case JSON 文本；不接受分析报告。
 * 分析报告的根键不同（reportSchemaVersion 等），会在校验层以
 * INVALID_SCHEMA 被拒绝；本函数不做任何宽容处理。
 */
export function parseCase(text: string): Result<CaseDocument> {
  if (typeof text !== "string") {
    return fail("INVALID_JSON", "", "输入必须是 JSON 文本。");
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return fail("INVALID_JSON", "", "输入不是合法 JSON。");
  }
  return validateCase(raw);
}

/**
 * 按原始字节解析导入文件（T009 文件读取层必须调用本函数）：
 * 1. 字节数超过 128 KiB → LIMIT_EXCEEDED（path ""，与内容是否合法无关）；
 * 2. 按 UTF-8 严格解码，非法字节 → INVALID_UTF8（path ""）；
 * 3. 解码后的文本走 parseCase。
 */
export function parseCaseBytes(bytes: Uint8Array): Result<CaseDocument> {
  if (!(bytes instanceof Uint8Array)) {
    return fail("INVALID_JSON", "", "输入必须是原始字节。");
  }
  if (bytes.byteLength > MAX_FILE_BYTES) {
    return fail(
      "LIMIT_EXCEEDED",
      "",
      `文件大小 ${bytes.byteLength} 字节，超过 128 KiB 上限。`,
    );
  }
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return fail("INVALID_UTF8", "", "文件不是合法 UTF-8 编码。");
  }
  return parseCase(text);
}

/**
 * 序列化已验证的案例文档（只接收验证成功的数据，不再校验）：
 * 固定键顺序 schemaVersion、title、conditions、options、cells；
 * conditions / options 按 ID 排序；cells 按 (optionId, conditionId) 排序；
 * 两空格缩进，LF，末尾换行。
 */
export function serializeCase(doc: Readonly<CaseDocument>): string {
  const sorted = normalizeCase(doc);
  const ordered = {
    schemaVersion: sorted.schemaVersion,
    title: sorted.title,
    conditions: sorted.conditions.map((condition) => ({
      id: condition.id,
      label: condition.label,
      mode: condition.mode,
    })),
    options: sorted.options.map((option) => ({
      id: option.id,
      label: option.label,
    })),
    cells: sorted.cells.map((cell) => ({
      optionId: cell.optionId,
      conditionId: cell.conditionId,
      state: cell.state,
      note: cell.note,
    })),
  };
  return `${JSON.stringify(ordered, null, 2)}\n`;
}
