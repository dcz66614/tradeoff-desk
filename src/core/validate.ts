// P013 取舍台 — 输入校验（T003，SPEC 1.0.0）。
//
// 来源：PROJECT_BOOK.md 第 9 节、IMPLEMENTATION_PLAN.md 第 6 节。
// 错误码分工与 path 约定见 docs/CONTRACT_CHANGELOG.md §冻结约定 2。
// 校验是确定性的：按固定顺序返回第一个错误；错误不产生半份有效案例，
// 不静默截断，不把缺格补成 pass。合法输入返回规范化后的 CaseDocument
// （见 src/core/normalize.ts）。
import {
  CELL_STATES,
  ID_PATTERN,
  MAX_CONDITION_LABEL_LENGTH,
  MAX_CONDITIONS,
  MAX_NOTE_LENGTH,
  MAX_OPTION_LABEL_LENGTH,
  MAX_OPTIONS,
  MAX_TITLE_LENGTH,
  SCHEMA_VERSION,
} from "../domain/schema.js";
import type {
  CaseDocument,
  Cell,
  CellState,
  Condition,
  ErrorCode,
  Option,
  Result,
} from "../domain/types.js";
import { normalizeCase, normalizeNote } from "./normalize.js";

const ROOT_KEYS = new Set([
  "schemaVersion",
  "title",
  "conditions",
  "options",
  "cells",
]);
const CONDITION_KEYS = new Set(["id", "label", "mode"]);
const OPTION_KEYS = new Set(["id", "label"]);
const CELL_KEYS = new Set(["optionId", "conditionId", "state", "note"]);

function fail(
  code: ErrorCode,
  path: string,
  message: string,
): Result<CaseDocument> {
  return { ok: false, error: { code, path, message } };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * 是否含有不成对的代理项：高代理项后必须跟低代理项，低代理项前必须有
 * 高代理项。JSON 转义 "\ud800" 会在字符串中留下这种值，必须拒绝。
 */
function hasLoneSurrogate(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = value.charCodeAt(i + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return true;
      i++;
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      return true;
    }
  }
  return false;
}

function isCellState(value: string): value is CellState {
  return (CELL_STATES as readonly string[]).includes(value);
}

function checkExtraKeys(
  item: Record<string, unknown>,
  allowed: ReadonlySet<string>,
  base: string,
): Result<CaseDocument> | null {
  for (const key of Object.keys(item)) {
    if (!allowed.has(key)) {
      return fail(
        "INVALID_SCHEMA",
        `${base}.${key}`,
        `${base} 不允许的额外字段 "${key}"。`,
      );
    }
  }
  return null;
}

/**
 * 校验原始输入，返回规范化后的 CaseDocument。
 * raw 可以是 JSON 解析后的值，也可以是应用内草稿对象。
 */
export function validateCase(raw: unknown): Result<CaseDocument> {
  if (!isRecord(raw)) {
    return fail(
      "INVALID_SCHEMA",
      "",
      "输入必须是包含 schemaVersion、title、conditions、options、cells 的对象。",
    );
  }

  // schemaVersion：必须为字符串 "1.0.0"。
  const schemaVersion = raw["schemaVersion"];
  if (typeof schemaVersion !== "string" || hasLoneSurrogate(schemaVersion)) {
    return fail(
      "INVALID_SCHEMA",
      "schemaVersion",
      'schemaVersion 必须是字符串 "1.0.0"。',
    );
  }
  if (schemaVersion !== SCHEMA_VERSION) {
    return fail(
      "INVALID_SCHEMA",
      "schemaVersion",
      `schemaVersion 必须是 "1.0.0"，当前为 "${schemaVersion}"。`,
    );
  }

  // 根额外字段：path 就是字段名本身（例如 "comment"）。
  for (const key of Object.keys(raw)) {
    if (!ROOT_KEYS.has(key)) {
      return fail("INVALID_SCHEMA", key, `不允许的额外字段 "${key}"。`);
    }
  }

  // title：字符串；去首尾空白后可为空（界面显示“未命名选择”）；上限 80。
  const titleRaw = raw["title"];
  if (typeof titleRaw !== "string") {
    return fail("INVALID_SCHEMA", "title", "title 必须是字符串。");
  }
  if (hasLoneSurrogate(titleRaw)) {
    return fail(
      "INVALID_SCHEMA",
      "title",
      "title 含有不成对的代理项（无效 Unicode）。",
    );
  }
  const title = titleRaw.trim();
  if (title.length > MAX_TITLE_LENGTH) {
    return fail(
      "INVALID_SCHEMA",
      "title",
      `title 长度 ${title.length} 超过上限 ${MAX_TITLE_LENGTH}。`,
    );
  }

  // conditions：1–10 条；逐项校验 ID、标签、模式。
  const conditionsRaw = raw["conditions"];
  if (!Array.isArray(conditionsRaw)) {
    return fail("INVALID_SCHEMA", "conditions", "conditions 必须是数组。");
  }
  if (conditionsRaw.length === 0) {
    return fail(
      "NO_CONDITIONS",
      "conditions",
      "conditions 不能为空，至少需要 1 条条件。",
    );
  }
  if (conditionsRaw.length > MAX_CONDITIONS) {
    return fail(
      "LIMIT_EXCEEDED",
      "conditions",
      `条件数量 ${conditionsRaw.length} 超过上限 ${MAX_CONDITIONS}。`,
    );
  }
  const conditions: Condition[] = [];
  const conditionIds = new Set<string>();
  const conditionLabels = new Set<string>();
  for (let i = 0; i < conditionsRaw.length; i++) {
    const base = `conditions[${i}]`;
    const item = conditionsRaw[i];
    if (!isRecord(item)) {
      return fail("INVALID_SCHEMA", base, `${base} 必须是对象。`);
    }
    const extra = checkExtraKeys(item, CONDITION_KEYS, base);
    if (extra !== null) return extra;
    const id = item["id"];
    if (typeof id !== "string") {
      return fail("INVALID_SCHEMA", `${base}.id`, `${base}.id 必须是字符串。`);
    }
    if (hasLoneSurrogate(id)) {
      return fail(
        "INVALID_SCHEMA",
        `${base}.id`,
        `${base}.id 含有不成对的代理项（无效 Unicode）。`,
      );
    }
    if (!ID_PATTERN.test(id)) {
      return fail(
        "INVALID_SCHEMA",
        `${base}.id`,
        `条件 ID "${id}" 格式无效：须以字母开头，后跟至多 31 个字母、数字、下划线或连字符。`,
      );
    }
    if (conditionIds.has(id)) {
      return fail("DUPLICATE_ID", `${base}.id`, `条件 ID "${id}" 重复。`);
    }
    conditionIds.add(id);
    const labelRaw = item["label"];
    if (typeof labelRaw !== "string") {
      return fail(
        "INVALID_SCHEMA",
        `${base}.label`,
        `${base}.label 必须是字符串。`,
      );
    }
    if (hasLoneSurrogate(labelRaw)) {
      return fail(
        "INVALID_SCHEMA",
        `${base}.label`,
        `${base}.label 含有不成对的代理项（无效 Unicode）。`,
      );
    }
    const label = labelRaw.trim();
    if (label.length === 0) {
      return fail(
        "INVALID_SCHEMA",
        `${base}.label`,
        `${base}.label 去首尾空白后不能为空。`,
      );
    }
    if (label.length > MAX_CONDITION_LABEL_LENGTH) {
      return fail(
        "INVALID_SCHEMA",
        `${base}.label`,
        `${base}.label 长度 ${label.length} 超过上限 ${MAX_CONDITION_LABEL_LENGTH}。`,
      );
    }
    if (conditionLabels.has(label)) {
      return fail(
        "INVALID_SCHEMA",
        `${base}.label`,
        `条件名称 "${label}" 重复。`,
      );
    }
    conditionLabels.add(label);
    const mode = item["mode"];
    if (typeof mode !== "string") {
      return fail(
        "INVALID_SCHEMA",
        `${base}.mode`,
        `${base}.mode 必须是字符串。`,
      );
    }
    if (hasLoneSurrogate(mode)) {
      return fail(
        "INVALID_SCHEMA",
        `${base}.mode`,
        `${base}.mode 含有不成对的代理项（无效 Unicode）。`,
      );
    }
    if (mode !== "locked" && mode !== "negotiable") {
      return fail(
        "INVALID_SCHEMA",
        `${base}.mode`,
        `条件模式 "${mode}" 无效，必须是 "locked" 或 "negotiable"。`,
      );
    }
    conditions.push({ id, label, mode });
  }

  // options：1–12 个；逐项校验 ID、标签。
  const optionsRaw = raw["options"];
  if (!Array.isArray(optionsRaw)) {
    return fail("INVALID_SCHEMA", "options", "options 必须是数组。");
  }
  if (optionsRaw.length === 0) {
    return fail(
      "NO_OPTIONS",
      "options",
      "options 不能为空，至少需要 1 个方案。",
    );
  }
  if (optionsRaw.length > MAX_OPTIONS) {
    return fail(
      "LIMIT_EXCEEDED",
      "options",
      `方案数量 ${optionsRaw.length} 超过上限 ${MAX_OPTIONS}。`,
    );
  }
  const options: Option[] = [];
  const optionIds = new Set<string>();
  const optionLabels = new Set<string>();
  for (let i = 0; i < optionsRaw.length; i++) {
    const base = `options[${i}]`;
    const item = optionsRaw[i];
    if (!isRecord(item)) {
      return fail("INVALID_SCHEMA", base, `${base} 必须是对象。`);
    }
    const extra = checkExtraKeys(item, OPTION_KEYS, base);
    if (extra !== null) return extra;
    const id = item["id"];
    if (typeof id !== "string") {
      return fail("INVALID_SCHEMA", `${base}.id`, `${base}.id 必须是字符串。`);
    }
    if (hasLoneSurrogate(id)) {
      return fail(
        "INVALID_SCHEMA",
        `${base}.id`,
        `${base}.id 含有不成对的代理项（无效 Unicode）。`,
      );
    }
    if (!ID_PATTERN.test(id)) {
      return fail(
        "INVALID_SCHEMA",
        `${base}.id`,
        `方案 ID "${id}" 格式无效：须以字母开头，后跟至多 31 个字母、数字、下划线或连字符。`,
      );
    }
    if (optionIds.has(id)) {
      return fail("DUPLICATE_ID", `${base}.id`, `方案 ID "${id}" 重复。`);
    }
    optionIds.add(id);
    const labelRaw = item["label"];
    if (typeof labelRaw !== "string") {
      return fail(
        "INVALID_SCHEMA",
        `${base}.label`,
        `${base}.label 必须是字符串。`,
      );
    }
    if (hasLoneSurrogate(labelRaw)) {
      return fail(
        "INVALID_SCHEMA",
        `${base}.label`,
        `${base}.label 含有不成对的代理项（无效 Unicode）。`,
      );
    }
    const label = labelRaw.trim();
    if (label.length === 0) {
      return fail(
        "INVALID_SCHEMA",
        `${base}.label`,
        `${base}.label 去首尾空白后不能为空。`,
      );
    }
    if (label.length > MAX_OPTION_LABEL_LENGTH) {
      return fail(
        "INVALID_SCHEMA",
        `${base}.label`,
        `${base}.label 长度 ${label.length} 超过上限 ${MAX_OPTION_LABEL_LENGTH}。`,
      );
    }
    if (optionLabels.has(label)) {
      return fail(
        "INVALID_SCHEMA",
        `${base}.label`,
        `方案名称 "${label}" 重复。`,
      );
    }
    optionLabels.add(label);
    options.push({ id, label });
  }

  // cells：逐格校验引用、状态、备注；重复格指向第二次出现的位置。
  const cellsRaw = raw["cells"];
  if (!Array.isArray(cellsRaw)) {
    return fail("INVALID_SCHEMA", "cells", "cells 必须是数组。");
  }
  const cells: Cell[] = [];
  const seenCells = new Set<string>();
  for (let i = 0; i < cellsRaw.length; i++) {
    const base = `cells[${i}]`;
    const item = cellsRaw[i];
    if (!isRecord(item)) {
      return fail("INVALID_SCHEMA", base, `${base} 必须是对象。`);
    }
    const extra = checkExtraKeys(item, CELL_KEYS, base);
    if (extra !== null) return extra;
    const optionId = item["optionId"];
    if (typeof optionId !== "string") {
      return fail(
        "INVALID_SCHEMA",
        `${base}.optionId`,
        `${base}.optionId 必须是字符串。`,
      );
    }
    if (hasLoneSurrogate(optionId)) {
      return fail(
        "INVALID_SCHEMA",
        `${base}.optionId`,
        `${base}.optionId 含有不成对的代理项（无效 Unicode）。`,
      );
    }
    if (!optionIds.has(optionId)) {
      return fail(
        "INVALID_SCHEMA",
        `${base}.optionId`,
        `格子引用的方案 ID "${optionId}" 不存在。`,
      );
    }
    const conditionId = item["conditionId"];
    if (typeof conditionId !== "string") {
      return fail(
        "INVALID_SCHEMA",
        `${base}.conditionId`,
        `${base}.conditionId 必须是字符串。`,
      );
    }
    if (hasLoneSurrogate(conditionId)) {
      return fail(
        "INVALID_SCHEMA",
        `${base}.conditionId`,
        `${base}.conditionId 含有不成对的代理项（无效 Unicode）。`,
      );
    }
    if (!conditionIds.has(conditionId)) {
      return fail(
        "INVALID_SCHEMA",
        `${base}.conditionId`,
        `格子引用的条件 ID "${conditionId}" 不存在。`,
      );
    }
    const state = item["state"];
    if (typeof state !== "string") {
      return fail(
        "INVALID_SCHEMA",
        `${base}.state`,
        `${base}.state 必须是字符串。`,
      );
    }
    if (hasLoneSurrogate(state)) {
      return fail(
        "INVALID_SCHEMA",
        `${base}.state`,
        `${base}.state 含有不成对的代理项（无效 Unicode）。`,
      );
    }
    if (!isCellState(state)) {
      return fail(
        "INVALID_SCHEMA",
        `${base}.state`,
        `格子状态 "${state}" 无效，必须是 "pass"、"fail" 或 "unknown"。`,
      );
    }
    const noteRaw = item["note"];
    if (typeof noteRaw !== "string") {
      return fail(
        "INVALID_SCHEMA",
        `${base}.note`,
        `${base}.note 必须是字符串。`,
      );
    }
    if (hasLoneSurrogate(noteRaw)) {
      return fail(
        "INVALID_SCHEMA",
        `${base}.note`,
        `${base}.note 含有不成对的代理项（无效 Unicode）。`,
      );
    }
    const note = normalizeNote(noteRaw);
    if (note.length > MAX_NOTE_LENGTH) {
      return fail(
        "INVALID_SCHEMA",
        `${base}.note`,
        `${base}.note 长度 ${note.length} 超过上限 ${MAX_NOTE_LENGTH}。`,
      );
    }
    const cellKey = `${optionId}\u0000${conditionId}`;
    if (seenCells.has(cellKey)) {
      return fail(
        "DUPLICATE_ID",
        base,
        `格子（方案 ${optionId}，条件 ${conditionId}）重复出现。`,
      );
    }
    seenCells.add(cellKey);
    cells.push({ optionId, conditionId, state, note });
  }

  // 完整矩阵：每个方案与条件组合恰好有一格；缺格不补成 pass。
  const missing: string[] = [];
  for (const option of options) {
    for (const condition of conditions) {
      if (!seenCells.has(`${option.id}\u0000${condition.id}`)) {
        missing.push(`方案 ${option.id} 与条件 ${condition.id}`);
      }
    }
  }
  if (missing.length > 0) {
    return fail(
      "INCOMPLETE_MATRIX",
      "cells",
      `缺少格子：${missing.join("；")} 的组合没有格子。`,
    );
  }

  return {
    ok: true,
    value: normalizeCase({
      schemaVersion: SCHEMA_VERSION,
      title,
      conditions,
      options,
      cells,
    }),
  };
}
