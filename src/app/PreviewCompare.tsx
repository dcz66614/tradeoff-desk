// P013 取舍台 Tradeoff Desk — 预览对照条（T010，SPEC 1.0.0）
//
// 来源：PROJECT_BOOK.md §7.3。点击“预览这组取舍”后，原表结果与所选路线
// 上下对照：被放宽的条件以删除线标出并注明“本次不参与筛选”，格子原状态
// 不改写；某候选因取消未知条件而进入按表满足时，明确写出“该条件原先未知，
// 本次取消要求，事实仍未核实”。
//
// 本组件只读：只消费 T005 的 Analysis 与 T006 的 selection，不计算、不改
// 数据、不碰条件模式。路线内部的保留/取消/按表满足/待核实分项仍由 T008
// 的 RouteCard 呈现，本组件只补“原表 vs 路线”的对照，不重复那份清单。
import type {
  Analysis,
  CaseDocument,
  Selection,
} from "../domain/types.js";
import { findRoute } from "../state/selectors.js";

export interface PreviewCompareProps {
  doc: CaseDocument;
  analysis: Analysis;
  selection: Selection;
}

const STATUS_LABEL: Record<string, string> = {
  satisfied: "按表满足",
  needs_check: "待核实",
  excluded: "已排除",
};

function conditionLabel(doc: CaseDocument, id: string): string {
  return doc.conditions.find((c) => c.id === id)?.label ?? id;
}

function optionLabel(doc: CaseDocument, id: string): string {
  return doc.options.find((o) => o.id === id)?.label ?? id;
}

export function PreviewCompare({
  doc,
  analysis,
  selection,
}: PreviewCompareProps) {
  if (selection === null) return null;
  const route = findRoute(
    analysis,
    selection.frontier,
    selection.relaxedConditionIds,
  );
  if (route === undefined) return null;

  const relaxed = route.relaxedConditionIds;
  const baselineById = new Map(
    analysis.baseline.map((item) => [item.optionId, item.status]),
  );
  const routeStatus = (optionId: string): string => {
    if (route.satisfiedOptionIds.includes(optionId)) return "satisfied";
    if (route.pendingOptions.some((p) => p.optionId === optionId))
      return "needs_check";
    return "excluded";
  };
  const cellState = (optionId: string, conditionId: string) =>
    doc.cells.find(
      (c) => c.optionId === optionId && c.conditionId === conditionId,
    )?.state;

  return (
    <section className="preview-compare" aria-label="预览对照">
      <h2>预览对照</h2>
      <p>
        原表结果与所选路线对照。被放宽的条件本次不参与筛选，格子原状态不变。
      </p>
      <p className="preview-compare__relaxed">
        本次不参与筛选：
        {relaxed.length === 0 ? (
          "（无，当前路线无需先放宽）"
        ) : (
          relaxed.map((id, i) => (
            <span key={id}>
              {i > 0 ? "、" : ""}
              <s>{conditionLabel(doc, id)}</s>
            </span>
          ))
        )}
      </p>
      <ul className="preview-compare__list">
        {doc.options.map((option) => {
          const before = baselineById.get(option.id) ?? "excluded";
          const after = routeStatus(option.id);
          const unknownRelaxed = relaxed.filter(
            (id) => cellState(option.id, id) === "unknown",
          );
          const becameSatisfiedViaUnknown =
            after === "satisfied" &&
            before !== "satisfied" &&
            unknownRelaxed.length > 0;
          return (
            <li key={option.id}>
              {optionLabel(doc, option.id)}：{STATUS_LABEL[before]} →{" "}
              {STATUS_LABEL[after]}
              {becameSatisfiedViaUnknown &&
                "（该条件原先未知，本次取消要求，事实仍未核实）"}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
