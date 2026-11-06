// P013 取舍台 Tradeoff Desk — 结果段组合：读懂结果 + 比较取舍（T008，SPEC 1.0.0）
//
// 来源：PROJECT_BOOK.md §5、§7.1、§7.4、IMPLEMENTATION_PLAN.md §16。
// 单页“读懂结果”段：三个互斥候选分组及数量，再给排除原因；
// “比较取舍”段：两类前沿各自独立分区。原表结果与路线结果对照呈现，
// 预览只暂时移出筛选条件，不删除原表，也不改变条件类型。
// 状态文案取自项目书 §7.4；不写“最佳”“事实已验证”“现实无解”等结论。

import type {
  Analysis,
  CaseDocument,
  Selection,
} from "../../domain/types.js";
import "../../styles/results.css";
import {
  groupBaseline,
  joinLabels,
  lockedConditionsInExclusions,
} from "./results-helpers.js";
import { CandidateGroups } from "./CandidateGroups.js";
import { ExclusionGroups } from "./ExclusionGroups.js";
import { FrontierSection } from "./FrontierSection.js";

export interface ResultsSectionProps {
  doc: CaseDocument;
  analysis: Analysis;
  selection: Selection;
  /** 点击某条路线的“预览这组取舍”时回调（App 层经 selectRoute 接线）。 */
  onSelectRoute?: (selection: NonNullable<Selection>) => void;
  /** 点击某条失败/未知原因时定位对应条件（App 层接线，T010）。 */
  onLocateCondition?: (conditionId: string) => void;
  /** 初始即展开全部前沿与排除组（测试用；产品默认只显示前 6 条）。 */
  initialExpanded?: boolean;
}

export function ResultsSection({
  doc,
  analysis,
  selection,
  onSelectRoute,
  onLocateCondition,
  initialExpanded = false,
}: ResultsSectionProps) {
  const { satisfied, needsCheck, excluded } = groupBaseline(analysis);
  const bothFrontiersEmpty =
    analysis.possibleFrontier.length === 0 &&
    analysis.confirmedFrontier.length === 0;
  const lockedInExclusions = lockedConditionsInExclusions(doc, analysis);

  let statusLine: string | null = null;
  if (analysis.baseline.length > 0 && excluded.length === analysis.baseline.length) {
    statusLine = "当前录入候选均有不满足项。可以补充新候选，或查看下面的取舍路线。";
  } else if (excluded.length === 0 && needsCheck.length > 0) {
    statusLine = "还有待核实的信息。不能说全部方案失败。";
  } else if (
    analysis.baseline.length > 0 &&
    satisfied.length === analysis.baseline.length
  ) {
    statusLine = "全部候选按表满足。";
  }

  return (
    <div className="results-section">
      <section className="results-section__read" aria-label="读懂结果">
        <h2 className="results-section__heading">读懂结果</h2>
        {statusLine !== null && (
          <p className="results-section__status" role="status">
            {statusLine}
          </p>
        )}
        <CandidateGroups
          doc={doc}
          analysis={analysis}
          onLocateCondition={onLocateCondition}
        />
        <ExclusionGroups
          doc={doc}
          analysis={analysis}
          initialExpanded={initialExpanded}
        />
      </section>
      <section className="results-section__tradeoff" aria-label="比较取舍">
        <h2 className="results-section__heading">比较取舍</h2>
        {bothFrontiersEmpty && lockedInExclusions.length > 0 && (
          <p className="results-section__locked-note" role="status">
            以下不可协商条件参与了排除，无法通过放宽恢复：
            {joinLabels(
              lockedInExclusions.map(
                (id) =>
                  doc.conditions.find((c) => c.id === id)?.label ?? id,
              ),
            )}
            。
          </p>
        )}
        <FrontierSection
          doc={doc}
          frontier="possible"
          routes={analysis.possibleFrontier}
          selection={selection}
          onPreview={onSelectRoute}
          initialExpanded={initialExpanded}
        />
        <FrontierSection
          doc={doc}
          frontier="confirmed"
          routes={analysis.confirmedFrontier}
          selection={selection}
          onPreview={onSelectRoute}
          initialExpanded={initialExpanded}
        />
      </section>
    </div>
  );
}
