// P013 取舍台 Tradeoff Desk — 结果段纯辅助函数（T008，SPEC 1.0.0）
//
// 来源：PROJECT_BOOK.md §5、§7、§11、IMPLEMENTATION_PLAN.md §16。
// 只含纯函数，不含 JSX；组件与测试共用。
// 展示顺序约定：Analysis 的两类前沿已由引擎按（放宽条数，ID 字典序）
// 排好，本模块不重排、不按任何“推荐度”再排序。

import type {
  Analysis,
  CandidateStatus,
  CaseDocument,
  CellState,
  Condition,
  Option,
  Route,
} from "../../domain/types.js";

/** 基线三类状态的展示元数据：文字与符号，颜色只作辅助。 */
export const BASELINE_STATUS_META = {
  satisfied: { label: "按表满足", symbol: "✓" },
  needs_check: { label: "待核实", symbol: "？" },
  excluded: { label: "已排除", symbol: "✕" },
} as const satisfies Record<CandidateStatus["status"], { label: string; symbol: string }>;

/** 两类前沿的展示元数据：标题与副文案取自项目书 §7.1。 */
export const FRONTIER_META = {
  possible: {
    title: "尚有可能的路线",
    subtitle: "消除已知不满足项；可能仍有未知，也可能已按表满足。",
  },
  confirmed: {
    title: "按当前填写状态满足剩余条件的路线",
    subtitle: "至少有一个候选在保留条件上全部为满足。",
  },
} as const satisfies Record<
  "possible" | "confirmed",
  { title: string; subtitle: string }
>;

/** 展开其余条目的按钮文案（项目书 §7.3）。 */
export function expandLabel(remaining: number): string {
  return `展开其余 ${remaining} 条`;
}

export function optionLabel(doc: CaseDocument, optionId: string): string {
  return doc.options.find((o) => o.id === optionId)?.label ?? optionId;
}

export function conditionLabel(doc: CaseDocument, conditionId: string): string {
  return doc.conditions.find((c) => c.id === conditionId)?.label ?? conditionId;
}

export function conditionOf(
  doc: CaseDocument,
  conditionId: string,
): Condition | undefined {
  return doc.conditions.find((c) => c.id === conditionId);
}

export function optionOf(doc: CaseDocument, optionId: string): Option | undefined {
  return doc.options.find((o) => o.id === optionId);
}

/** 取某格的原始状态；矩阵缺格时返回 undefined（调用方不得静默默认）。 */
export function cellStateOf(
  doc: CaseDocument,
  optionId: string,
  conditionId: string,
): CellState | undefined {
  return doc.cells.find(
    (cell) => cell.optionId === optionId && cell.conditionId === conditionId,
  )?.state;
}

/** 把基线按三类互斥分组；顺序与 Analysis.baseline 一致。 */
export function groupBaseline(analysis: Analysis): {
  satisfied: CandidateStatus[];
  needsCheck: CandidateStatus[];
  excluded: CandidateStatus[];
} {
  const satisfied: CandidateStatus[] = [];
  const needsCheck: CandidateStatus[] = [];
  const excluded: CandidateStatus[] = [];
  for (const status of analysis.baseline) {
    if (status.status === "satisfied") satisfied.push(status);
    else if (status.status === "needs_check") needsCheck.push(status);
    else excluded.push(status);
  }
  return { satisfied, needsCheck, excluded };
}

/** 路线放宽的条件中，是否含有不可协商条件（合法路线永远不应出现）。 */
export function routeHasLocked(doc: CaseDocument, route: Route): boolean {
  return route.relaxedConditionIds.some(
    (id) => conditionOf(doc, id)?.mode === "locked",
  );
}

/** 路线保留的条件（原表条件减去放宽集合），保持原表顺序。 */
export function retainedConditionIds(
  doc: CaseDocument,
  route: Route,
): string[] {
  const relaxed = new Set(route.relaxedConditionIds);
  return doc.conditions.filter((c) => !relaxed.has(c.id)).map((c) => c.id);
}

export interface RelaxedCellStates {
  conditionId: string;
  /** 该条件被取消前不满足的候选。 */
  failOptionIds: string[];
  /** 该条件被取消前未知的候选。 */
  unknownOptionIds: string[];
}

/**
 * 每条被取消条件的原始格子状态：只列 fail / unknown（pass 的格子
 * 与“原先不满足或未知”无关，不列入）。调用方不得把“取消”写成核实。
 */
export function relaxedCellStates(
  doc: CaseDocument,
  route: Route,
): RelaxedCellStates[] {
  return route.relaxedConditionIds.map((conditionId) => {
    const failOptionIds: string[] = [];
    const unknownOptionIds: string[] = [];
    for (const option of doc.options) {
      const state = cellStateOf(doc, option.id, conditionId);
      if (state === "fail") failOptionIds.push(option.id);
      else if (state === "unknown") unknownOptionIds.push(option.id);
    }
    return { conditionId, failOptionIds, unknownOptionIds };
  });
}

/** 路线是否涉及取消 unknown 格子（涉及则须显示“取消不代表核实”）。 */
export function routeRelaxesUnknown(
  doc: CaseDocument,
  route: Route,
): boolean {
  return relaxedCellStates(doc, route).some(
    (entry) => entry.unknownOptionIds.length > 0,
  );
}

/**
 * 参与已知排除组的不可协商条件（按原表顺序去重）。两类前沿都为空时
 * 用于解释“锁定条件排除全部”，不生成违规放宽路线。
 */
export function lockedConditionsInExclusions(
  doc: CaseDocument,
  analysis: Analysis,
): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const group of analysis.exclusionGroups) {
    for (const id of group.conditionIds) {
      if (conditionOf(doc, id)?.mode === "locked" && !seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    }
  }
  return out;
}

/** 用顿号连接标签；空列表返回“（无）”，不输出空字符串。 */
export function joinLabels(labels: string[]): string {
  return labels.length === 0 ? "（无）" : labels.join("、");
}
