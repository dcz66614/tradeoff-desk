// P013 取舍台 Tradeoff Desk — 三态矩阵（T007，SPEC 1.0.0）
//
// 来源：PROJECT_BOOK.md §7.1、§7.2、IMPLEMENTATION_PLAN.md §15。
// 纯展示组件，同一份数据两种呈现：
// - 宽屏：横向可滚动的表格，表头与候选名称保持可见（CSS sticky），
//   表头含条件名称与模式文字。
// - 390 宽：每个方案一张纵向卡片，条件文字与模式完整保留，数据含义相同。
// 两种呈现由 CSS 媒体查询切换（见 src/styles/input.css），不同时显示。
// 每格一个原生 select；“备注”按钮打开选中格详情区（父组件渲染）。
// 缺格不静默默认：渲染显式错误，由调用方排查数据问题。
import type { CaseDocument, CellState } from "../../domain/types.js";
import { findCell } from "./input-helpers.js";
import { CellSelect } from "./CellSelect.js";

export interface MatrixCellRef {
  optionId: string;
  conditionId: string;
}

export interface MatrixTableProps {
  doc: CaseDocument;
  selectedCell: MatrixCellRef | null;
  onCellChange: (
    optionId: string,
    conditionId: string,
    state: CellState,
  ) => void;
  onSelectCell: (optionId: string, conditionId: string) => void;
}

function modeText(mode: "locked" | "negotiable"): string {
  return mode === "locked" ? "不可协商" : "可协商";
}

interface MatrixCellProps {
  doc: CaseDocument;
  optionId: string;
  optionLabel: string;
  conditionId: string;
  conditionLabel: string;
  isSelected: boolean;
  onCellChange: (
    optionId: string,
    conditionId: string,
    state: CellState,
  ) => void;
  onSelectCell: (optionId: string, conditionId: string) => void;
}

/** 一个格子：三态选择 + 详情按钮；缺格时显式报错，不静默当作未知。 */
function MatrixCell({
  doc,
  optionId,
  optionLabel,
  conditionId,
  conditionLabel,
  isSelected,
  onCellChange,
  onSelectCell,
}: MatrixCellProps) {
  const cell = findCell(doc, optionId, conditionId);
  if (cell === undefined) {
    return (
      <span className="cell-missing" role="alert">
        缺格：数据不完整
      </span>
    );
  }
  return (
    <>
      <CellSelect
        optionLabel={optionLabel}
        conditionLabel={conditionLabel}
        value={cell.state}
        onChange={(state) => {
          onCellChange(optionId, conditionId, state);
        }}
      />
      <button
        type="button"
        className="cell-detail-button"
        aria-pressed={isSelected}
        aria-label={`查看方案「${optionLabel}」× 条件「${conditionLabel}」的详情与备注`}
        onClick={() => {
          onSelectCell(optionId, conditionId);
        }}
      >
        备注{cell.note.length > 0 ? " · 已填" : ""}
      </button>
    </>
  );
}

export function MatrixTable({
  doc,
  selectedCell,
  onCellChange,
  onSelectCell,
}: MatrixTableProps) {
  const isSelected = (optionId: string, conditionId: string): boolean =>
    selectedCell !== null &&
    selectedCell.optionId === optionId &&
    selectedCell.conditionId === conditionId;
  return (
    <>
      <div className="matrix-scroll">
        <table className="matrix-table" aria-label="三态矩阵">
          <thead>
            <tr>
              <th scope="col">方案 ＼ 条件</th>
              {doc.conditions.map((condition) => (
                <th key={condition.id} scope="col">
                  {condition.label}
                  <span className="matrix-table__mode">
                    {modeText(condition.mode)}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {doc.options.map((option) => (
              <tr key={option.id}>
                <th scope="row">{option.label}</th>
                {doc.conditions.map((condition) => (
                  <td key={condition.id}>
                    <MatrixCell
                      doc={doc}
                      optionId={option.id}
                      optionLabel={option.label}
                      conditionId={condition.id}
                      conditionLabel={condition.label}
                      isSelected={isSelected(option.id, condition.id)}
                      onCellChange={onCellChange}
                      onSelectCell={onSelectCell}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="matrix-cards">
        {doc.options.map((option) => (
          <section
            key={option.id}
            className="option-card"
            aria-label={`方案「${option.label}」`}
          >
            <h4>{option.label}</h4>
            <ul className="option-card__cells">
              {doc.conditions.map((condition) => (
                <li key={condition.id} className="option-card__cell">
                  <span className="option-card__condition">
                    {condition.label}（{modeText(condition.mode)}）
                  </span>
                  <MatrixCell
                    doc={doc}
                    optionId={option.id}
                    optionLabel={option.label}
                    conditionId={condition.id}
                    conditionLabel={condition.label}
                    isSelected={isSelected(option.id, condition.id)}
                    onCellChange={onCellChange}
                    onSelectCell={onSelectCell}
                  />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
