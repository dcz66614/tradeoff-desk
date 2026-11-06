// P013 取舍台 Tradeoff Desk — 已知排除组与逐项删除见证（T008，SPEC 1.0.0）
//
// 来源：PROJECT_BOOK.md §5、§7.1、§7.3、IMPLEMENTATION_PLAN.md §16。
// 全部排除组先显示 6 组，随后提供“展开其余 N 条”；计算必须完成全部
// 集合后才显示，未显示条目仍计入总数并完整导出（T009 的导出含全部组）。
// 见证只表示“去掉该条件后不再被这组已知排除”，绝不能写成已核实可行。

import { useState } from "react";
import type { Analysis, CaseDocument } from "../../domain/types.js";
import {
  conditionLabel,
  expandLabel,
  joinLabels,
  optionLabel,
} from "./results-helpers.js";

export interface ExclusionGroupsProps {
  doc: CaseDocument;
  analysis: Analysis;
  /** 初始即展开全部（测试用；产品默认只显示前 6 组）。 */
  initialExpanded?: boolean;
}

const FIRST_SHOWN = 6;

export function ExclusionGroups({
  doc,
  analysis,
  initialExpanded = false,
}: ExclusionGroupsProps) {
  const [expanded, setExpanded] = useState(initialExpanded);
  const groups = analysis.exclusionGroups;
  const shown = expanded ? groups : groups.slice(0, FIRST_SHOWN);
  const remaining = groups.length - shown.length;
  return (
    <section className="results-exclusions" aria-label="已知排除组">
      <h3 className="results-exclusions__title">
        已知排除组（共 {groups.length} 组）
      </h3>
      <p className="results-exclusions__note">
        见证只表示去掉该条件后不再被这组排除，不代表已核实可行。
      </p>
      {groups.length === 0 ? (
        <p className="results-exclusions__empty">没有已知排除组。</p>
      ) : (
        <>
          <ol className="results-exclusions__list">
            {shown.map((group, index) => (
              <li key={group.conditionIds.join("+")} className="results-exclusions__item">
                <p className="results-exclusions__group">
                  排除组 {index + 1}：
                  {joinLabels(
                    group.conditionIds.map((id) => {
                      const mode =
                        doc.conditions.find((c) => c.id === id)?.mode ===
                        "locked"
                          ? "（不可协商）"
                          : "";
                      return `${conditionLabel(doc, id)}${mode}`;
                    }),
                  )}
                </p>
                <ul className="results-exclusions__witnesses">
                  {group.witnesses.map((witness) => (
                    <li key={witness.removedConditionId}>
                      去掉「{conditionLabel(doc, witness.removedConditionId)}
                      」后，
                      {joinLabels(
                        witness.survivingOptionIds.map((id) =>
                          optionLabel(doc, id),
                        ),
                      )}
                      不再被这组已知排除。
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
          {remaining > 0 && (
            <button
              type="button"
              className="results__expand"
              onClick={() => setExpanded(true)}
            >
              {expandLabel(remaining)}
            </button>
          )}
        </>
      )}
    </section>
  );
}
