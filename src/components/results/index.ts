// P013 取舍台 Tradeoff Desk — 结果段桶文件（T008，SPEC 1.0.0）。
export { CandidateGroups } from "./CandidateGroups.js";
export type { CandidateGroupsProps } from "./CandidateGroups.js";
export { ExclusionGroups } from "./ExclusionGroups.js";
export type { ExclusionGroupsProps } from "./ExclusionGroups.js";
export { RouteCard } from "./RouteCard.js";
export type { RouteCardProps } from "./RouteCard.js";
export { FrontierSection } from "./FrontierSection.js";
export type { FrontierSectionProps } from "./FrontierSection.js";
export { ResultsSection } from "./ResultsSection.js";
export type { ResultsSectionProps } from "./ResultsSection.js";
export {
  BASELINE_STATUS_META,
  FRONTIER_META,
  cellStateOf,
  conditionLabel,
  conditionOf,
  expandLabel,
  groupBaseline,
  joinLabels,
  lockedConditionsInExclusions,
  optionLabel,
  optionOf,
  relaxedCellStates,
  retainedConditionIds,
  routeHasLocked,
  routeRelaxesUnknown,
} from "./results-helpers.js";
export type { RelaxedCellStates } from "./results-helpers.js";
