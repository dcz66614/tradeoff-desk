// P013 取舍台 Tradeoff Desk — 独立 oracle（T011，SPEC 1.0.0）。
//
// 来源：PROJECT_BOOK.md §8.6、IMPLEMENTATION_PLAN.md §7.1、§19。
// 本文件是按定义从头实现的参考推导，与生产实现无任何共享代码：
//   - 不导入 src/core/ 下的任何模块（不复用位运算、极小化或 analyzeCase
//     的任何内部辅助函数）；只导入 src/domain/types.ts 的类型（无运行时值）。
//   - 排除组：用普通数组枚举全部条件子集，逐个按定义检验“每个候选在 K 中
//     至少有一个 fail”；包含极小性按定义检验——不存在真子集也是排除组。
//     单元素删除检验与定义等价，理由是命中谓词关于 K 单调：若真子集 K'
//     是排除组，则任一满足 K' ⊆ K'' ⊂ K 的 K''（特别是由此可得的某个单
//     元素删除子集）也是排除组；反之单元素删除全不满足则无真子集满足。
//   - 两类前沿：按 §8.6 的行级推导。对每一行，possible 所需移除集合等于
//     该行全部可协商 fail（有不可协商 fail 则该行无路线）；confirmed 所
//     需移除集合等于该行全部可协商 fail 或 unknown（有不可协商 fail 或
//     unknown 则该行无路线）。分别对两类行集合去重，再删除严格超集，
//     得到各自前沿。路线名单（D(S)/P(S)）由矩阵直接重算，不复用前沿推导。
//   - 顺序规范：全部列表按 ID 纯字符串比较排序（"C10" < "C9"），与契约一致。
// 本 oracle 只用于对照检验，不参与产品运行。

import type {
  Analysis,
  CandidateStatus,
  CaseDocument,
  ExclusionGroup,
  Route,
} from "../../src/domain/types.js";

/** 纯字符串比较（JS 默认字符串 < 按 UTF-16 代码单元比较；ASCII ID 与规范一致）。 */
export function compareIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function sortIds(ids: string[]): string[] {
  return [...ids].sort(compareIds);
}

/** 集合按（条数，ID 字典序）排序：只表示展示顺序，不表示推荐顺序。 */
export function compareIdSets(a: string[], b: string[]): number {
  if (a.length !== b.length) return a.length - b.length;
  for (let i = 0; i < a.length; i++) {
    const c = compareIds(a[i], b[i]);
    if (c !== 0) return c;
  }
  return 0;
}

type RowView = {
  optionId: string;
  /** 该行 fail 的条件 ID（按 ID 排序）。 */
  fails: string[];
  /** 该行 unknown 的条件 ID（按 ID 排序）。 */
  unknowns: string[];
};

function rowViews(doc: CaseDocument): RowView[] {
  const cellState = new Map<string, string>();
  for (const cell of doc.cells) {
    cellState.set(`${cell.optionId}\x00${cell.conditionId}`, cell.state);
  }
  return doc.options.map((o) => {
    const fails: string[] = [];
    const unknowns: string[] = [];
    for (const c of doc.conditions) {
      const state = cellState.get(`${o.id}\x00${c.id}`);
      if (state === "fail") fails.push(c.id);
      else if (state === "unknown") unknowns.push(c.id);
    }
    return { optionId: o.id, fails: sortIds(fails), unknowns: sortIds(unknowns) };
  });
}

function conditionMode(doc: CaseDocument): Map<string, "locked" | "negotiable"> {
  return new Map(doc.conditions.map((c) => [c.id, c.mode]));
}

/** 在保留条件 retained 下重算某行的三态分类。 */
export function classifyRowRetained(
  row: RowView,
  retained: Set<string>,
): { status: "satisfied" | "needs_check" | "excluded"; failed: string[]; unknown: string[] } {
  const failed = row.fails.filter((c) => retained.has(c));
  const unknown = row.unknowns.filter((c) => retained.has(c));
  if (failed.length > 0) return { status: "excluded", failed, unknown };
  if (unknown.length > 0) return { status: "needs_check", failed, unknown };
  return { status: "satisfied", failed, unknown };
}

/** 基线：保留全部条件。 */
export function oracleBaseline(doc: CaseDocument): CandidateStatus[] {
  const all = new Set(doc.conditions.map((c) => c.id));
  return rowViews(doc)
    .map((row) => {
      const r = classifyRowRetained(row, all);
      return {
        optionId: row.optionId,
        status: r.status,
        failedConditionIds: r.failed,
        unknownConditionIds: r.unknown,
      };
    })
    .sort((a, b) => compareIds(a.optionId, b.optionId));
}

/** 枚举全部非空条件子集（普通数组递归，与位运算无关）。 */
export function allNonEmptySubsets(ids: string[]): string[][] {
  const out: string[][] = [];
  const rec = (index: number, current: string[]): void => {
    if (index === ids.length) {
      if (current.length > 0) out.push([...current]);
      return;
    }
    rec(index + 1, current);
    current.push(ids[index]);
    rec(index + 1, current);
    current.pop();
  };
  rec(0, []);
  return out;
}

/** K 是排除组当且仅当每个候选在 K 中至少有一个 fail。 */
function isExclusionGroup(rows: RowView[], k: string[]): boolean {
  const kSet = new Set(k);
  return rows.every((row) => row.fails.some((c) => kSet.has(c)));
}

/** 全部包含极小排除组及其见证（见证 = 删去 k 后不再被 K\{k} 排除的全部候选）。 */
export function oracleExclusionGroups(doc: CaseDocument): ExclusionGroup[] {
  const rows = rowViews(doc);
  const ids = doc.conditions.map((c) => c.id);
  const groups: ExclusionGroup[] = [];
  for (const k of allNonEmptySubsets(ids)) {
    if (!isExclusionGroup(rows, k)) continue;
    // 包含极小：删任一元素后不再是排除组（单调性保证等价于“无真子集是排除组”，见文件头）。
    const minimal = k.every((removed) =>
      !isExclusionGroup(rows, k.filter((c) => c !== removed)),
    );
    if (!minimal) continue;
    const witnesses = k.map((removed) => {
      const rest = new Set(k.filter((c) => c !== removed));
      const surviving = rows
        .filter((row) => !row.fails.some((c) => rest.has(c)))
        .map((row) => row.optionId);
      return { removedConditionId: removed, survivingOptionIds: sortIds(surviving) };
    });
    witnesses.sort((a, b) => compareIds(a.removedConditionId, b.removedConditionId));
    groups.push({ conditionIds: sortIds(k), witnesses });
  }
  groups.sort((a, b) => compareIdSets(a.conditionIds, b.conditionIds));
  return groups;
}

/** 对给定放宽集合 S，计算 D(S)（保留条件全 pass）与 P(S)（保留条件无 fail）。 */
export function retainedSets(
  doc: CaseDocument,
  relaxedIds: string[],
): { satisfied: string[]; pending: { optionId: string; unknownConditionIds: string[] }[] } {
  const relaxed = new Set(relaxedIds);
  const retained = new Set(doc.conditions.map((c) => c.id).filter((c) => !relaxed.has(c)));
  const satisfied: string[] = [];
  const pending: { optionId: string; unknownConditionIds: string[] }[] = [];
  for (const row of rowViews(doc)) {
    const r = classifyRowRetained(row, retained);
    if (r.status === "satisfied") satisfied.push(row.optionId);
    else if (r.status === "needs_check") {
      pending.push({ optionId: row.optionId, unknownConditionIds: r.unknown });
    }
  }
  return {
    satisfied: sortIds(satisfied),
    pending: pending.sort((a, b) => compareIds(a.optionId, b.optionId)),
  };
}

function buildRoute(doc: CaseDocument, relaxedIds: string[]): Route {
  const { satisfied, pending } = retainedSets(doc, relaxedIds);
  return { relaxedConditionIds: sortIds(relaxedIds), satisfiedOptionIds: satisfied, pendingOptions: pending };
}

/**
 * 行级推导两类前沿（§8.6）。
 * possible：每行所需移除 = 该行全部可协商 fail；有不可协商 fail 则该行无路线。
 * confirmed：每行所需移除 = 该行全部可协商 fail 或 unknown；有不可协商
 * fail 或 unknown 则该行无路线。去重后删除严格超集，即为包含极小前沿。
 */
export function oracleFrontiers(doc: CaseDocument): {
  possibleFrontier: Route[];
  confirmedFrontier: Route[];
} {
  const modes = conditionMode(doc);
  const rows = rowViews(doc);
  const dedupeAndMinimize = (sets: string[][]): string[][] => {
    const seen = new Map<string, string[]>();
    for (const s of sets) seen.set(sortIds(s).join("\x00"), sortIds(s));
    const unique = [...seen.values()];
    return unique.filter(
      (s) => !unique.some((t) => t !== s && t.length < s.length && t.every((c) => s.includes(c))),
    );
  };
  const possibleSets: string[][] = [];
  const confirmedSets: string[][] = [];
  for (const row of rows) {
    const negotiableFails = row.fails.filter((c) => modes.get(c) === "negotiable");
    const lockedFail = row.fails.some((c) => modes.get(c) === "locked");
    if (!lockedFail) possibleSets.push(negotiableFails);
    const negotiableFailOrUnknown = [
      ...row.fails.filter((c) => modes.get(c) === "negotiable"),
      ...row.unknowns.filter((c) => modes.get(c) === "negotiable"),
    ];
    const lockedBlocking = [...row.fails, ...row.unknowns].some(
      (c) => modes.get(c) === "locked",
    );
    if (!lockedBlocking) confirmedSets.push(negotiableFailOrUnknown);
  }
  const toRoutes = (sets: string[][]): Route[] =>
    dedupeAndMinimize(sets)
      .map((s) => buildRoute(doc, s))
      .sort((a, b) => compareIdSets(a.relaxedConditionIds, b.relaxedConditionIds));
  return { possibleFrontier: toRoutes(possibleSets), confirmedFrontier: toRoutes(confirmedSets) };
}

/** 完整独立分析（与生产 analyzeCase 同形状，仅供对照）。 */
export function oracleAnalyze(doc: CaseDocument): Analysis {
  const { possibleFrontier, confirmedFrontier } = oracleFrontiers(doc);
  return {
    definitionVersion: "1.0.0",
    baseline: oracleBaseline(doc),
    exclusionGroups: oracleExclusionGroups(doc),
    possibleFrontier,
    confirmedFrontier,
  };
}

/** 规范化：全部列表按契约顺序重排后深拷贝；只忽略纯展示顺序。 */
export function normalizeAnalysis(a: Analysis): Analysis {
  const sortRoutes = (routes: Route[]): Route[] =>
    routes
      .map((r) => ({
        relaxedConditionIds: sortIds(r.relaxedConditionIds),
        satisfiedOptionIds: sortIds(r.satisfiedOptionIds),
        pendingOptions: r.pendingOptions
          .map((p) => ({ optionId: p.optionId, unknownConditionIds: sortIds(p.unknownConditionIds) }))
          .sort((x, y) => compareIds(x.optionId, y.optionId)),
      }))
      .sort((x, y) => compareIdSets(x.relaxedConditionIds, y.relaxedConditionIds));
  return {
    definitionVersion: a.definitionVersion,
    baseline: a.baseline
      .map((b) => ({
        optionId: b.optionId,
        status: b.status,
        failedConditionIds: sortIds(b.failedConditionIds),
        unknownConditionIds: sortIds(b.unknownConditionIds),
      }))
      .sort((x, y) => compareIds(x.optionId, y.optionId)),
    exclusionGroups: a.exclusionGroups
      .map((g) => ({
        conditionIds: sortIds(g.conditionIds),
        witnesses: g.witnesses
          .map((w) => ({
            removedConditionId: w.removedConditionId,
            survivingOptionIds: sortIds(w.survivingOptionIds),
          }))
          .sort((x, y) => compareIds(x.removedConditionId, y.removedConditionId)),
      }))
      .sort((x, y) => compareIdSets(x.conditionIds, y.conditionIds)),
    possibleFrontier: sortRoutes(a.possibleFrontier),
    confirmedFrontier: sortRoutes(a.confirmedFrontier),
  };
}

/** 规范化后精确相等（JSON 逐字节比较）。 */
export function analysesEqual(a: Analysis, b: Analysis): boolean {
  return JSON.stringify(normalizeAnalysis(a)) === JSON.stringify(normalizeAnalysis(b));
}
