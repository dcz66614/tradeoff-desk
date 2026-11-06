// P013 取舍台 Tradeoff Desk — 冻结契约常量（T002，SPEC 1.0.0）
//
// 来源：PROJECT_BOOK.md 第 9 节、IMPLEMENTATION_PLAN.md 第 6 节。
// 本文件只含常量，不含业务判断。常量冻结为 1.0.0；改动必须走
// docs/CONTRACT_CHANGELOG.md 的契约变更记录并经独立复核。

/** 输入文档的 schema 版本。未知 schema 一律拒绝（INVALID_SCHEMA）。 */
export const SCHEMA_VERSION = "1.0.0" as const;

/** 分析定义版本。Analysis.definitionVersion 恒为此值。 */
export const DEFINITION_VERSION = "1.0.0" as const;

/** 方案数量上限与下限。 */
export const MAX_OPTIONS = 12;
export const MIN_OPTIONS = 1;

/** 条件数量上限与下限。 */
export const MAX_CONDITIONS = 10;
export const MIN_CONDITIONS = 1;

/** 长度上限，单位均为 UTF-16 代码单元（String.length 的计数方式）。 */
export const MAX_TITLE_LENGTH = 80;
export const MAX_OPTION_LABEL_LENGTH = 60;
export const MAX_CONDITION_LABEL_LENGTH = 80;
export const MAX_NOTE_LENGTH = 200;

/** 导入文件大小上限：128 KiB，按原始字节计，与内容是否合法无关。 */
export const MAX_FILE_BYTES = 128 * 1024;

/**
 * ID 格式：字母开头，后跟至多 31 个字母、数字、下划线或连字符。
 * 同类 ID 唯一；标签去首尾空白后非空、同类唯一，比较区分大小写。
 */
export const ID_PATTERN = /^[A-Za-z][A-Za-z0-9_-]{0,31}$/;

export const CELL_STATES = ["pass", "fail", "unknown"] as const;
export const CONDITION_MODES = ["locked", "negotiable"] as const;

export const ERROR_CODES = [
  "INVALID_JSON",
  "INVALID_UTF8",
  "INVALID_SCHEMA",
  "DUPLICATE_ID",
  "INCOMPLETE_MATRIX",
  "LIMIT_EXCEEDED",
  "NO_OPTIONS",
  "NO_CONDITIONS",
  "LOCKED_RELAXATION",
  "STALE_ANALYSIS",
  "NOT_ANALYZED",
] as const;

// ---------------------------------------------------------------------------
// 错误码分工（冻结约定，T003 校验实现必须遵守；见 docs/CONTRACT_CHANGELOG.md）
// ---------------------------------------------------------------------------
//
// - INVALID_JSON：文本不是合法 JSON（path 为 ""，指整个输入）。
// - INVALID_UTF8：原始字节不是合法 UTF-8（path 为 ""，指整个文件）。
// - INVALID_SCHEMA：结构、枚举、ID 格式、字段长度、标签唯一性、悬空 ID、
//   额外字段、未知 schema、不成对 surrogate 等 schema 层违规；path 指具体字段。
// - DUPLICATE_ID：同类 ID 重复，或同一 (optionId, conditionId) 格子重复出现；
//   path 指第二个（重复的）出现位置。
// - INCOMPLETE_MATRIX：有方案与条件组合缺少格子；path 为 "cells"。
// - LIMIT_EXCEEDED：数量上限（方案 > 12、条件 > 10）或文件字节 > 128 KiB；
//   path 指超限的集合字段（"options"/"conditions"），文件超限时 path 为 ""。
// - NO_OPTIONS / NO_CONDITIONS：方案或条件为空；path 为 "options"/"conditions"。
// - LOCKED_RELAXATION：放宽集合包含 locked 条件；path 指该条件。
// - STALE_ANALYSIS：导出时 analysisRevision 不等于 dataRevision。
// - NOT_ANALYZED：导出时尚未计算。
//
// 字段长度超限（标题/标签/备注）属于 INVALID_SCHEMA，不是 LIMIT_EXCEEDED。
// 所有错误提供稳定 code、具体 path 与可读中文信息；path 为 "" 表示整个输入/文件。
