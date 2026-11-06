// P013 取舍台 Tradeoff Desk — 选中格详情区（T007，SPEC 1.0.0）
//
// 来源：PROJECT_BOOK.md §7.2、IMPLEMENTATION_PLAN.md §15。
// 备注在选中格的详情区编辑，最多 200 个 UTF-16 代码单元，允许留空；
// 备注只作依据记录，不参与计算。详情区由父组件按选中格渲染，不自行
// 持有选中状态。
import type { CellState } from "../../domain/types.js";
import { MAX_NOTE_LENGTH } from "../../domain/schema.js";
import { CellSelect } from "./CellSelect.js";

export interface CellDetailProps {
  optionId: string;
  conditionId: string;
  optionLabel: string;
  conditionLabel: string;
  value: CellState;
  note: string;
  onStateChange: (state: CellState) => void;
  onNoteChange: (note: string) => void;
  onClose: () => void;
}

export function CellDetail({
  optionId,
  conditionId,
  optionLabel,
  conditionLabel,
  value,
  note,
  onStateChange,
  onNoteChange,
  onClose,
}: CellDetailProps) {
  const noteId = `cell-note-${optionId}-${conditionId}`;
  return (
    <section
      className="cell-detail"
      aria-label={`选中格详情：方案「${optionLabel}」× 条件「${conditionLabel}」`}
    >
      <h3>
        选中格：方案「{optionLabel}」× 条件「{conditionLabel}」
      </h3>
      <CellSelect
        optionLabel={optionLabel}
        conditionLabel={conditionLabel}
        value={value}
        onChange={onStateChange}
      />
      <div className="cell-detail__note">
        <label htmlFor={noteId}>依据（可选，最多 200 字）</label>
        <textarea
          id={noteId}
          value={note}
          maxLength={MAX_NOTE_LENGTH}
          rows={2}
          onChange={(e) => {
            onNoteChange(e.target.value);
          }}
        />
        <p>
          {note.length} / 200 字
        </p>
        <p>备注只作依据记录，不参与计算；留空也可以。</p>
      </div>
      <button type="button" onClick={onClose}>
        关闭详情
      </button>
    </section>
  );
}
