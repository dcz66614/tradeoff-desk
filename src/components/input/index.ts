// P013 取舍台 Tradeoff Desk — 输入组件入口（T007，SPEC 1.0.0）。
export { AddField } from "./AddField.js";
export type { AddFieldProps } from "./AddField.js";
export { AnalyzeBar } from "./AnalyzeBar.js";
export type { AnalyzeBarProps } from "./AnalyzeBar.js";
export { CellDetail } from "./CellDetail.js";
export type { CellDetailProps } from "./CellDetail.js";
export { CellSelect } from "./CellSelect.js";
export type { CellSelectProps } from "./CellSelect.js";
export { ConditionList } from "./ConditionList.js";
export type { ConditionListProps } from "./ConditionList.js";
export { InputSection } from "./InputSection.js";
export type { InputSectionProps } from "./InputSection.js";
export { MatrixTable } from "./MatrixTable.js";
export type { MatrixCellRef, MatrixTableProps } from "./MatrixTable.js";
export { OptionList } from "./OptionList.js";
export type { OptionListProps } from "./OptionList.js";
export { SampleButtons } from "./SampleButtons.js";
export type { SampleButtonsProps } from "./SampleButtons.js";
export { TitleField } from "./TitleField.js";
export type { TitleFieldProps } from "./TitleField.js";
export {
  CELL_STATE_META,
  buildAddCondition,
  buildAddOption,
  findCell,
  nextConditionId,
  nextOptionId,
  validateNewLabel,
} from "./input-helpers.js";
export type {
  AddConditionResult,
  AddOptionResult,
} from "./input-helpers.js";
