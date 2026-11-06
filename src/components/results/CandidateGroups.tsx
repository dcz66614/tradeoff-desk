// P013 取舍台 Tradeoff Desk — 三类候选分组（T008，SPEC 1.0.0）
//
// 来源：PROJECT_BOOK.md §5、§7.1、IMPLEMENTATION_PLAN.md §16。
// 三个互斥分组及数量；点开失败或未知原因可定位相应条件（定位动作由
// 调用方接线，本组件只触发 onLocateCondition，不自行改数据）。

import type { Analysis, CaseDocument } from "../../domain/types.js";
import {
  BASELINE_STATUS_META,
  conditionLabel,
  groupBaseline,
  optionLabel,
} from "./results-helpers.js";

export interface CandidateGroupsProps {
  doc: CaseDocument;
  analysis: Analysis;
  /** 点击某条失败/未知原因时定位对应条件（App 层接线，T010）。 */
  onLocateCondition?: (conditionId: string) => void;
}

export function CandidateGroups({
  doc,
  analysis,
  onLocateCondition,
}: CandidateGroupsProps) {
  const { satisfied, needsCheck, excluded } = groupBaseline(analysis);
  const groups = [
    { status: "satisfied" as const, items: satisfied },
    { status: "needs_check" as const, items: needsCheck },
    { status: "excluded" as const, items: excluded },
  ];
  return (
    <div className="results-groups">
      {groups.map(({ status, items }) => {
        const meta = BASELINE_STATUS_META[status];
        return (
          <section
            key={status}
            className={`results-group results-group--${status}`}
            aria-label={`${meta.label}（${items.length}）`}
          >
            <h3 className="results-group__title">
              <span className="results-group__symbol" aria-hidden="true">
                {meta.symbol}
              </span>{" "}
              {meta.label}（{items.length}）
            </h3>
            {items.length === 0 ? (
              <p className="results-group__empty">（无）</p>
            ) : (
              <ul className="results-group__list">
                {items.map((item) => (
                  <li key={item.optionId} className="results-group__item">
                    <span className="results-group__option">
                      {optionLabel(doc, item.optionId)}
                    </span>
                    {status === "satisfied" ? (
                      <span className="results-group__reason">
                        没有不满足或未知的条件。
                      </span>
                    ) : (
                      <span className="results-group__reasons">
                        {item.failedConditionIds.length > 0 && (
                          <span className="results-group__reason">
                            不满足：
                            {item.failedConditionIds.map((id) => (
                              <button
                                key={id}
                                type="button"
                                className="results-group__locate"
                                aria-label={`定位条件「${conditionLabel(doc, id)}」`}
                                onClick={() => onLocateCondition?.(id)}
                              >
                                {conditionLabel(doc, id)}
                              </button>
                            ))}
                          </span>
                        )}
                        {item.unknownConditionIds.length > 0 && (
                          <span className="results-group__reason">
                            待核实：
                            {item.unknownConditionIds.map((id) => (
                              <button
                                key={id}
                                type="button"
                                className="results-group__locate"
                                aria-label={`定位条件「${conditionLabel(doc, id)}」`}
                                onClick={() => onLocateCondition?.(id)}
                              >
                                {conditionLabel(doc, id)}
                              </button>
                            ))}
                          </span>
                        )}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
