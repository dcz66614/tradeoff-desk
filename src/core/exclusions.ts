// P013 取舍台 Tradeoff Desk — 已知排除组（T004，SPEC 1.0.0）
//
// 来源：PROJECT_BOOK.md 第 8 节、IMPLEMENTATION_PLAN.md §7.1–§7.2、
// docs/CONTRACT_CHANGELOG.md 冻结约定（见证定义、集合顺序规范）。
//
// 非空 K 为已知排除组，当且仅当每个当前候选在 K 中至少有一个 fail；
// 输出全部包含极小 K。见证：对每个 k ∈ K，删去 k 后不再被 K\{k}
// 已知排除的全部候选（只表示“不再被这个组已知排除”，不是已核实可行）。
// unknown 不能作 fail 使用。实现枚举全部条件子集（≤ 1,024 个），
// 用单元素删除检验包含极小性：若某真子集是排除组，则删一个不在该
// 子集中的元素后仍是排除组，故单元素删除检验已充分。
// 本模块不做两类前沿（T005）、不修改输入。

import type {
  CaseDocument,
  ExclusionGroup,
  Result,
} from "../domain/types.js";
import {
  compareIdSets,
  createCaseIndex,
  idsOfMask,
  type CaseIndex,
} from "./classify.js";

/** 掩码 K 是否为已知排除组：每个候选在 K 中至少有一个 fail。 */
function isExclusionGroup(index: CaseIndex, mask: number): boolean {
  for (const optionId of index.optionIds) {
    if ((index.failMask.get(optionId)! & mask) === 0) return false;
  }
  return true;
}

/**
 * 计算全部包含极小已知排除组及逐项见证。
 * 顺序规范：组按（条数，ID 字典序）排列；组内 conditionIds、
 * witnesses（按 removedConditionId）与 survivingOptionIds
 * 均按 ID 字典序排列。
 */
export function computeExclusionGroups(
  doc: Readonly<CaseDocument>,
): Result<ExclusionGroup[]> {
  const indexed = createCaseIndex(doc);
  if (!indexed.ok) return indexed;
  const index = indexed.value;
  const n = index.conditionIds.length;

  const groups: ExclusionGroup[] = [];
  for (let mask = 1; mask < 1 << n; mask++) {
    if (!isExclusionGroup(index, mask)) continue;
    // 包含极小性：删任一元素后不再是排除组。
    let minimal = true;
    for (let i = 0; i < n; i++) {
      if (!(mask & (1 << i))) continue;
      if (isExclusionGroup(index, mask & ~(1 << i))) {
        minimal = false;
        break;
      }
    }
    if (!minimal) continue;

    const conditionIds = idsOfMask(index, mask);
    const witnesses = conditionIds.map((removedConditionId) => {
      const rest = mask & ~(1 << index.conditionIndex.get(removedConditionId)!);
      const survivingOptionIds = index.optionIds.filter(
        (optionId) => (index.failMask.get(optionId)! & rest) === 0,
      );
      return { removedConditionId, survivingOptionIds };
    });
    groups.push({ conditionIds, witnesses });
  }

  groups.sort((a, b) => compareIdSets(a.conditionIds, b.conditionIds));
  return { ok: true, value: groups };
}
