// P013 取舍台 Tradeoff Desk — 两类放宽前沿与路线预览（T005，SPEC 1.0.0）
//
// 来源：PROJECT_BOOK.md 第 8 节、IMPLEMENTATION_PLAN.md §6–§7、
// docs/CONTRACT_CHANGELOG.md 冻结约定。
//
// 精确语义（§7.1）：对可协商条件子集 S，保留条件为 C \ S。
//   D(S)：保留条件全部为 pass 的候选；
//   P(S)：保留条件没有 fail 的候选，包含 D(S)。
//   confirmedFrontier 是 D(S) 非空的全部包含极小 S；
//   possibleFrontier 是 P(S) 非空的全部包含极小 S。
// 两类分别极小化，绝不能合并后支配过滤：possible 的空移除路线
// 不得压掉 confirmed 路线（样例 B，TD02）；空数组表示没有路线，
// 含一个空移除集合的数组表示不放宽就已有相应候选。
//
// 本模块复用 T004 的位掩码索引（createCaseIndex / classifyRetained），
// 不另建映射。枚举全部可协商子集（≤ 2^10 = 1,024），逐个检验
// D(S)/P(S)，再用单元素删除检验包含极小性。单元素删除检验是充分的：
// P(S) 与 D(S) 都随 S 单调不减（放宽越多，保留条件越少，
// “无 fail / 全 pass”只会更容易成立），故若某真子集满足条件，
// 删一个不在该子集中的元素后仍满足；反之，若删任一元素后都不满足，
// 则无真子集满足。禁止专用求解器、Worker、模型调用与概率近似。
// 本模块不做校验（T003）、不做会话（T006）、不修改输入。

import type { PreviewRoute, Result, Route } from "../domain/types.js";
import {
  classifyRetained,
  compareIdSets,
  createCaseIndex,
  idsOfMask,
  type CaseIndex,
} from "./classify.js";

function failResult<T>(
  code: "INVALID_SCHEMA" | "LOCKED_RELAXATION",
  path: string,
  message: string,
): Result<T> {
  return { ok: false, error: { code, path, message } };
}

/**
 * 为给定保留条件掩码构造一条路线。
 * satisfiedOptionIds = D(S)（保留条件全 pass 的候选）；
 * pendingOptions = P(S) \ D(S)，每项的 unknownConditionIds 只针对
 * 保留条件重算——已取消条件的 unknown 不再列为剩余阻断。
 * 各列表均按 ID 字典序排列。
 */
export function buildRoute(index: CaseIndex, retainedMask: number): Route {
  const statuses = classifyRetained(index, retainedMask);
  const satisfiedOptionIds: string[] = [];
  const pendingOptions: Route["pendingOptions"] = [];
  for (const s of statuses) {
    if (s.status === "satisfied") {
      satisfiedOptionIds.push(s.optionId);
    } else if (s.status === "needs_check") {
      pendingOptions.push({
        optionId: s.optionId,
        unknownConditionIds: s.unknownConditionIds,
      });
    }
  }
  return {
    relaxedConditionIds: idsOfMask(
      index,
      ((1 << index.conditionIds.length) - 1) & ~retainedMask,
    ),
    satisfiedOptionIds,
    pendingOptions,
  };
}

/**
 * 计算两类完整前沿（只对合法放宽集合枚举：locked 条件从不进入
 * 移除集合）。返回的路线按（放宽条数，ID 字典序）排序；排序只是
 * 展示规则，不表示推荐顺序。
 */
export function computeFrontiers(index: CaseIndex): {
  possibleFrontier: Route[];
  confirmedFrontier: Route[];
} {
  const n = index.conditionIds.length;
  const allMask = (1 << n) - 1;
  let negotiableMask = 0;
  for (let i = 0; i < n; i++) {
    if (index.conditionMode.get(index.conditionIds[i]) === "negotiable") {
      negotiableMask |= 1 << i;
    }
  }

  // 对每个可协商子集 S，记录 P(S)/D(S) 是否非空。枚举按掩码整数
  // 递增，结果再按 compareIdSets 排序，故输出与枚举顺序无关。
  const hasPossible = new Map<number, boolean>();
  const hasConfirmed = new Map<number, boolean>();
  for (let sub = negotiableMask; ; sub = (sub - 1) & negotiableMask) {
    const statuses = classifyRetained(index, allMask & ~sub);
    hasPossible.set(
      sub,
      statuses.some((s) => s.status !== "excluded"),
    );
    hasConfirmed.set(
      sub,
      statuses.some((s) => s.status === "satisfied"),
    );
    if (sub === 0) break;
  }

  const minimalSubsets = (has: Map<number, boolean>): number[] => {
    const out: number[] = [];
    for (const [sub, ok] of has) {
      if (!ok) continue;
      // 包含极小性：删任一元素后都不再满足。
      let minimal = true;
      for (let i = 0; i < n; i++) {
        if (!(sub & (1 << i))) continue;
        if (has.get(sub & ~(1 << i))) {
          minimal = false;
          break;
        }
      }
      if (minimal) out.push(sub);
    }
    return out;
  };

  const toRoutes = (subs: number[]): Route[] =>
    subs
      .map((sub) => buildRoute(index, allMask & ~sub))
      .sort((a, b) => compareIdSets(a.relaxedConditionIds, b.relaxedConditionIds));

  return {
    possibleFrontier: toRoutes(minimalSubsets(hasPossible)),
    confirmedFrontier: toRoutes(minimalSubsets(hasConfirmed)),
  };
}

/**
 * 冻结 API：预览一条放宽路线。
 * 检查顺序与 classifyOptions 一致：relaxedIds 形状与重复 → 文档结构
 * → 未知 ID → locked 条件。
 * 放宽 locked 条件返回 LOCKED_RELAXATION，path 为 `conditions.<id>`；
 * 放宽集合含未知或重复 ID 返回 INVALID_SCHEMA，path 为 `relaxedIds`。
 * 预览不修改 mode、不删条件、不改变原矩阵；返回的路线与
 * analyzeCase 中同一 S 的路线一致。
 */
export const previewRoute: PreviewRoute = (doc, relaxedIds) => {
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
      return failResult(
        "INVALID_SCHEMA",
        "relaxedIds",
        `放宽集合引用了不存在的条件：${id}。`,
      );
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
  return { ok: true, value: buildRoute(index, allMask & ~relaxedMask) };
};
