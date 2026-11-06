// P013 取舍台 Tradeoff Desk — 单条取舍路线卡片（T008，SPEC 1.0.0）
//
// 来源：PROJECT_BOOK.md §7.3、§11.3、IMPLEMENTATION_PLAN.md §16。
// 一条路线同时显示保留要求、取消要求、每个被取消格子原先 fail /
// unknown、按表满足名单和剩余待核实格子。选择路线不改数据（选择动作
// 由调用方经 T006 selectRoute 接线）。路线含 locked 条件时是无效
// 路线：显示错误，不提供预览按钮。
// 文案禁区：不写“最佳”“最低代价”“事实已验证”“现实无解”等结论。

import type {
  CaseDocument,
  Route,
  Selection,
} from "../../domain/types.js";
import {
  conditionLabel,
  joinLabels,
  optionLabel,
  relaxedCellStates,
  retainedConditionIds,
  routeHasLocked,
  routeRelaxesUnknown,
} from "./results-helpers.js";

export interface RouteCardProps {
  doc: CaseDocument;
  route: Route;
  frontier: "possible" | "confirmed";
  /** 当前会话的选择；与本路线集合相等时显示为已选。 */
  selection: Selection;
  /** 点击“预览这组取舍”时回调（App 层经 selectRoute 接线，T010）。 */
  onPreview?: (selection: NonNullable<Selection>) => void;
}

function sameRelaxed(a: string[], b: string[]): boolean {
  const sortedA = [...a].sort();
  const sortedB = [...b].sort();
  return (
    sortedA.length === sortedB.length &&
    sortedA.every((id, i) => id === sortedB[i])
  );
}

export function RouteCard({
  doc,
  route,
  frontier,
  selection,
  onPreview,
}: RouteCardProps) {
  const invalid = routeHasLocked(doc, route);
  const isSelected =
    selection !== null &&
    selection.frontier === frontier &&
    sameRelaxed(selection.relaxedConditionIds, route.relaxedConditionIds);
  const retained = retainedConditionIds(doc, route);
  const relaxedStates = relaxedCellStates(doc, route);
  const relaxesUnknown = routeRelaxesUnknown(doc, route);
  const relaxedLabels = route.relaxedConditionIds.map((id) =>
    conditionLabel(doc, id),
  );
  const retainedLabels = retained.map((id) => conditionLabel(doc, id));

  return (
    <article
      className={`results-route${isSelected ? " results-route--selected" : ""}`}
      aria-label={
        route.relaxedConditionIds.length === 0
          ? "无需先放宽"
          : `放宽 ${route.relaxedConditionIds.length} 条：${relaxedLabels.join("、")}`
      }
    >
      <h4 className="results-route__title">
        {route.relaxedConditionIds.length === 0
          ? "无需先放宽"
          : `放宽 ${route.relaxedConditionIds.length} 条：${relaxedLabels.join("、")}`}
      </h4>
      {invalid ? (
        <p className="results-route__error" role="alert">
          无效路线：放宽集合包含不可协商条件，不能预览。
        </p>
      ) : (
        <>
          {retained.length === 0 ? (
            <p className="results-route__zero-retained">
              保留条件0条，当前没有剩余检查条件。
            </p>
          ) : (
            <p className="results-route__retained">
              继续保留（{retained.length} 条）：
              {retainedLabels.join("、")}
            </p>
          )}
          {route.relaxedConditionIds.length > 0 && (
            <div className="results-route__relaxed">
              <p className="results-route__relaxed-title">取消的要求：</p>
              <ul className="results-route__relaxed-list">
                {relaxedStates.map((entry) => (
                  <li key={entry.conditionId}>
                    「{conditionLabel(doc, entry.conditionId)}」——原先不满足：
                    {joinLabels(
                      entry.failOptionIds.map((id) => optionLabel(doc, id)),
                    )}
                    ；原先未知：
                    {joinLabels(
                      entry.unknownOptionIds.map((id) => optionLabel(doc, id)),
                    )}
                    。
                  </li>
                ))}
              </ul>
              {relaxesUnknown && (
                <p className="results-route__unknown-note">
                  取消要求并不代表核实该事实。
                </p>
              )}
            </div>
          )}
          <p className="results-route__satisfied">
            按表满足：
            {joinLabels(
              route.satisfiedOptionIds.map((id) => optionLabel(doc, id)),
            )}
          </p>
          <div className="results-route__pending">
            <p className="results-route__pending-title">待核实：</p>
            {route.pendingOptions.length === 0 ? (
              <p className="results-route__pending-empty">（无）</p>
            ) : (
              <ul className="results-route__pending-list">
                {route.pendingOptions.map((pending) => (
                  <li key={pending.optionId}>
                    {optionLabel(doc, pending.optionId)}
                    （还未知：
                    {joinLabels(
                      pending.unknownConditionIds.map((id) =>
                        conditionLabel(doc, id),
                      ),
                    )}
                    ）
                  </li>
                ))}
              </ul>
            )}
          </div>
          {isSelected ? (
            <p className="results-route__selected" role="status">
              已选这条路线。选择路线不改数据；编辑输入后选择随旧结果一同失效。
            </p>
          ) : (
            <button
              type="button"
              className="results-route__preview"
              onClick={() =>
                onPreview?.({
                  frontier,
                  relaxedConditionIds: [...route.relaxedConditionIds],
                })
              }
            >
              预览这组取舍
            </button>
          )}
        </>
      )}
    </article>
  );
}
