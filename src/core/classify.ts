// P013 取舍台 Tradeoff Desk — 候选分类（T004，SPEC 1.0.0）
//
// 来源：PROJECT_BOOK.md 第 8 节、IMPLEMENTATION_PLAN.md §6–§7、
// docs/CONTRACT_CHANGELOG.md 冻结约定。
//
// 本模块实现冻结 API classifyOptions，并提供位掩码索引
// （createCaseIndex / classifyRetained）供 T005 的 analyzeCase 复用，
// 避免两处各自建映射导致行为分叉。位映射按条件 ID 字典序建立，
// 不依赖数组当前位置就是业务 ID（任务卡要求）。
// 本模块不做两类前沿（T005）、不做校验（T003）、不修改输入。
// classifyOptions 只接收已验证数据；此处只做计算必需的结构完整性
// 防护（矩阵缺格、悬空 ID、重复格等），不重复 T003 的全部校验规则。

import type {
  CandidateStatus,
  CaseDocument,
  ClassifyOptions,
  ConditionMode,
  Result,
} from "../domain/types.js";

/**
 * 矩阵索引：条件按 ID 字典序映射到位，预计算每行 fail/unknown 掩码。
 * 条件数上限 10，全部子集不超过 1,024 个，掩码用 JS number 足够。
 */
export interface CaseIndex {
  /** 条件 ID，按字典序（纯字符串比较）排列；位位置即数组下标。 */
  conditionIds: string[];
  /** 方案 ID，按字典序排列。 */
  optionIds: string[];
  /** 条件 ID → 位位置。 */
  conditionIndex: ReadonlyMap<string, number>;
  /** 条件 ID → 模式。 */
  conditionMode: ReadonlyMap<string, ConditionMode>;
  /** 方案 ID → 该行 fail 条件位掩码。 */
  failMask: ReadonlyMap<string, number>;
  /** 方案 ID → 该行 unknown 条件位掩码。 */
  unknownMask: ReadonlyMap<string, number>;
}

function failResult<T>(
  code: "INVALID_SCHEMA" | "DUPLICATE_ID" | "INCOMPLETE_MATRIX" | "NO_OPTIONS" | "NO_CONDITIONS" | "LOCKED_RELAXATION",
  path: string,
  message: string,
): Result<T> {
  return { ok: false, error: { code, path, message } };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * 为已验证的 CaseDocument 建位掩码索引。
 * 防护性检查只覆盖计算必需的结构完整性（缺格、悬空 ID、重复格、
 * 重复 ID、空集合、非法状态/模式）；其余校验归 T003。
 */
export function createCaseIndex(
  doc: Readonly<CaseDocument>,
): Result<CaseIndex> {
  if (!isRecord(doc)) {
    return failResult("INVALID_SCHEMA", "", "输入不是合法的案例文档。");
  }
  const { conditions, options, cells } = doc;
  if (!Array.isArray(conditions) || !Array.isArray(options) || !Array.isArray(cells)) {
    return failResult("INVALID_SCHEMA", "", "案例文档缺少 conditions、options 或 cells。");
  }
  if (conditions.length === 0) {
    return failResult("NO_CONDITIONS", "conditions", "条件为空，至少需要 1 条条件。");
  }
  if (options.length === 0) {
    return failResult("NO_OPTIONS", "options", "方案为空，至少需要 1 个方案。");
  }

  const conditionIndex = new Map<string, number>();
  const conditionMode = new Map<string, ConditionMode>();
  for (const c of conditions) {
    if (!isRecord(c) || typeof c.id !== "string") {
      return failResult("INVALID_SCHEMA", "conditions", "条件缺少合法 ID。");
    }
    if (conditionIndex.has(c.id)) {
      return failResult("DUPLICATE_ID", "conditions", `条件 ID 重复：${c.id}。`);
    }
    if (c.mode !== "locked" && c.mode !== "negotiable") {
      return failResult("INVALID_SCHEMA", "conditions", `条件 ${c.id} 的模式非法。`);
    }
    conditionIndex.set(c.id, conditionIndex.size);
    conditionMode.set(c.id, c.mode);
  }
  // 位位置按 ID 字典序重排：不依赖数组当前位置就是业务 ID。
  const conditionIds = [...conditionIndex.keys()].sort();
  const reindexed = new Map<string, number>();
  conditionIds.forEach((id, i) => reindexed.set(id, i));

  const optionIds = new Set<string>();
  for (const o of options) {
    if (!isRecord(o) || typeof o.id !== "string") {
      return failResult("INVALID_SCHEMA", "options", "方案缺少合法 ID。");
    }
    if (optionIds.has(o.id)) {
      return failResult("DUPLICATE_ID", "options", `方案 ID 重复：${o.id}。`);
    }
    optionIds.add(o.id);
  }

  const failMask = new Map<string, number>();
  const unknownMask = new Map<string, number>();
  for (const o of optionIds) {
    failMask.set(o, 0);
    unknownMask.set(o, 0);
  }
  const seenCells = new Set<string>();
  for (const cell of cells) {
    if (!isRecord(cell) || typeof cell.optionId !== "string" || typeof cell.conditionId !== "string") {
      return failResult("INVALID_SCHEMA", "cells", "格子缺少合法的方案或条件 ID。");
    }
    if (!optionIds.has(cell.optionId) || !conditionIndex.has(cell.conditionId)) {
      return failResult("INVALID_SCHEMA", "cells", `格子引用了不存在的方案或条件：${cell.optionId} / ${cell.conditionId}。`);
    }
    const key = `${cell.optionId}\u0000${cell.conditionId}`;
    if (seenCells.has(key)) {
      return failResult("DUPLICATE_ID", "cells", `格子重复出现：${cell.optionId} / ${cell.conditionId}。`);
    }
    seenCells.add(key);
    if (cell.state !== "pass" && cell.state !== "fail" && cell.state !== "unknown") {
      return failResult("INVALID_SCHEMA", "cells", `格子 ${cell.optionId} / ${cell.conditionId} 的状态非法。`);
    }
    const bit = 1 << reindexed.get(cell.conditionId)!;
    if (cell.state === "fail") {
      failMask.set(cell.optionId, failMask.get(cell.optionId)! | bit);
    } else if (cell.state === "unknown") {
      unknownMask.set(cell.optionId, unknownMask.get(cell.optionId)! | bit);
    }
  }
  for (const o of optionIds) {
    for (const c of conditionIds) {
      if (!seenCells.has(`${o}\u0000${c}`)) {
        return failResult("INCOMPLETE_MATRIX", "cells", `矩阵缺格：方案 ${o} 缺少条件 ${c} 的格子。`);
      }
    }
  }

  return {
    ok: true,
    value: {
      conditionIds,
      optionIds: [...optionIds].sort(),
      conditionIndex: reindexed,
      conditionMode,
      failMask,
      unknownMask,
    },
  };
}

/** 掩码中置位的条件 ID（conditionIds 已按字典序排列，故结果亦然）。 */
export function idsOfMask(index: CaseIndex, mask: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < index.conditionIds.length; i++) {
    if (mask & (1 << i)) out.push(index.conditionIds[i]);
  }
  return out;
}

/** 集合按（条数，ID 字典序）比较；纯字符串比较，C10 < C9。 */
export function compareIdSets(a: string[], b: string[]): number {
  if (a.length !== b.length) return a.length - b.length;
  const aj = a.join(",");
  const bj = b.join(",");
  return aj < bj ? -1 : aj > bj ? 1 : 0;
}

/**
 * 在给定保留条件掩码下分类全部候选。
 * failed/unknown 列表只含保留条件；被放宽的条件既不算失败也不算未知。
 */
export function classifyRetained(
  index: CaseIndex,
  retainedMask: number,
): CandidateStatus[] {
  return index.optionIds.map((optionId) => {
    const failedConditionIds = idsOfMask(
      index,
      index.failMask.get(optionId)! & retainedMask,
    );
    const unknownConditionIds = idsOfMask(
      index,
      index.unknownMask.get(optionId)! & retainedMask,
    );
    return {
      optionId,
      status:
        failedConditionIds.length > 0
          ? "excluded"
          : unknownConditionIds.length > 0
            ? "needs_check"
            : "satisfied",
      failedConditionIds,
      unknownConditionIds,
    };
  });
}

/**
 * 冻结 API：按给定放宽集合分类候选。
 * 检查顺序：relaxedIds 形状与重复 → 文档结构 → 未知 ID → locked 条件。
 * 放宽 locked 条件返回 LOCKED_RELAXATION，path 指该条件
 *（`conditions.<id>`，与 T005 的 previewRoute 共用此约定）。
 */
export const classifyOptions: ClassifyOptions = (doc, relaxedIds) => {
  if (!Array.isArray(relaxedIds)) {
    return failResult("INVALID_SCHEMA", "relaxedIds", "放宽集合不是数组。");
  }
  const seen = new Set<string>();
  for (const id of relaxedIds) {
    if (typeof id !== "string") {
      return failResult("INVALID_SCHEMA", "relaxedIds", "放宽集合中存在非字符串 ID。");
    }
    if (seen.has(id)) {
      return failResult("INVALID_SCHEMA", "relaxedIds", `放宽集合中 ID 重复：${id}。`);
    }
    seen.add(id);
  }

  const indexed = createCaseIndex(doc);
  if (!indexed.ok) return indexed;
  const index = indexed.value;

  for (const id of relaxedIds) {
    if (!index.conditionIndex.has(id)) {
      return failResult("INVALID_SCHEMA", "relaxedIds", `放宽集合引用了不存在的条件：${id}。`);
    }
  }
  for (const id of relaxedIds) {
    if (index.conditionMode.get(id) === "locked") {
      return failResult(
        "LOCKED_RELAXATION",
        `conditions.${id}`,
        `条件 ${id} 不可协商，不能放宽。`,
      );
    }
  }

  let relaxedMask = 0;
  for (const id of relaxedIds) {
    relaxedMask |= 1 << index.conditionIndex.get(id)!;
  }
  const allMask = (1 << index.conditionIds.length) - 1;
  return { ok: true, value: classifyRetained(index, allMask & ~relaxedMask) };
};
