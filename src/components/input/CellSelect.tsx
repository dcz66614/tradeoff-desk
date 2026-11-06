// P013 取舍台 Tradeoff Desk — 格子三态选择控件（T007，SPEC 1.0.0）
//
// 来源：PROJECT_BOOK.md §7.2、IMPLEMENTATION_PLAN.md §15。
// 每格使用原生 select，选项按“未知 / 满足 / 不满足”排列（默认未知在前，
// 不提供批量全设为满足，不用连续点击循环切换）。状态同时以文字与图形
// 符号表示，不只靠颜色；控件有可访问名称。
import type { CellState } from "../../domain/types.js";
import { CELL_STATE_META } from "./input-helpers.js";

export interface CellSelectProps {
  optionLabel: string;
  conditionLabel: string;
  value: CellState;
  onChange: (state: CellState) => void;
  disabled?: boolean;
}

/** 选项顺序固定：未知在前，默认状态最容易看到、也最容易保持。 */
const STATE_ORDER: CellState[] = ["unknown", "pass", "fail"];

export function CellSelect({
  optionLabel,
  conditionLabel,
  value,
  onChange,
  disabled = false,
}: CellSelectProps) {
  const meta = CELL_STATE_META[value];
  return (
    <span className={`cell-state cell-state--${value}`}>
      <span className="cell-state__symbol" aria-hidden="true">
        {meta.symbol}
      </span>
      <select
        className="cell-state__select"
        aria-label={`方案「${optionLabel}」× 条件「${conditionLabel}」的状态`}
        value={value}
        disabled={disabled}
        onChange={(e) => {
          onChange(e.target.value as CellState);
        }}
      >
        {STATE_ORDER.map((state) => (
          <option key={state} value={state}>
            {CELL_STATE_META[state].label}
          </option>
        ))}
      </select>
    </span>
  );
}
