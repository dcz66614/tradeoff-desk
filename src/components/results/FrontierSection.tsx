// P013 取舍台 Tradeoff Desk — 一类前沿的分区呈现（T008，SPEC 1.0.0）
//
// 来源：PROJECT_BOOK.md §7.1、§7.3、IMPLEMENTATION_PLAN.md §16。
// 两类前沿各自独立分区，各自首批显示 6 条、标明总数并展开全部；
// 只按条数与 ID 排序——该顺序由引擎给出，本组件不重排、不推荐。
// 标题写“没有多余放宽项的路线”，不写“最佳妥协”或“最低代价”。

import { useState } from "react";
import type {
  CaseDocument,
  Route,
  Selection,
} from "../../domain/types.js";
import { FRONTIER_META, expandLabel } from "./results-helpers.js";
import { RouteCard } from "./RouteCard.js";

export interface FrontierSectionProps {
  doc: CaseDocument;
  frontier: "possible" | "confirmed";
  routes: Route[];
  selection: Selection;
  /** 点击某条路线的“预览这组取舍”时回调（App 层经 selectRoute 接线）。 */
  onPreview?: (selection: NonNullable<Selection>) => void;
  /** 初始即展开全部（测试用；产品默认只显示前 6 条）。 */
  initialExpanded?: boolean;
}

const FIRST_SHOWN = 6;

export function FrontierSection({
  doc,
  frontier,
  routes,
  selection,
  onPreview,
  initialExpanded = false,
}: FrontierSectionProps) {
  const [expanded, setExpanded] = useState(initialExpanded);
  const meta = FRONTIER_META[frontier];
  const shown = expanded ? routes : routes.slice(0, FIRST_SHOWN);
  const remaining = routes.length - shown.length;
  return (
    <section
      className={`results-frontier results-frontier--${frontier}`}
      aria-label={`${meta.title}（共 ${routes.length} 条）`}
    >
      <h3 className="results-frontier__title">
        {meta.title}（共 {routes.length} 条）
      </h3>
      <p className="results-frontier__subtitle">{meta.subtitle}</p>
      <p className="results-frontier__help">
        没有多余放宽项的路线：少放宽其中任何一条，就达不到这一类恢复目标。
      </p>
      {routes.length === 0 ? (
        <p className="results-frontier__empty">
          没有符合这一类目标的路线。
        </p>
      ) : (
        <>
          <div className="results-frontier__list">
            {shown.map((route) => (
              <RouteCard
                key={route.relaxedConditionIds.join("+") || "(empty)"}
                doc={doc}
                route={route}
                frontier={frontier}
                selection={selection}
                onPreview={onPreview}
              />
            ))}
          </div>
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
