// P013 取舍台 Tradeoff Desk — 条件列表（T007，SPEC 1.0.0）
//
// 来源：PROJECT_BOOK.md §7.2、IMPLEMENTATION_PLAN.md §15。
// 纯展示组件：每行可改名称、可切换模式、可删除；模式文字为
// “不可协商”和“可协商”，默认不可协商。改为可协商是一次明确编辑，
// 旧结果随即失效（由会话层处理，本组件只转发操作）。
import type { Condition, ConditionMode } from "../../domain/types.js";
import {
  MAX_CONDITIONS,
  MAX_CONDITION_LABEL_LENGTH,
} from "../../domain/schema.js";
import { AddField } from "./AddField.js";

export interface ConditionListProps {
  conditions: Condition[];
  draftLabel: string;
  draftError: string | null;
  onDraftChange: (value: string) => void;
  onAdd: () => void;
  onLabelChange: (conditionId: string, label: string) => void;
  onModeChange: (conditionId: string, mode: ConditionMode) => void;
  onRemove: (conditionId: string) => void;
}

export function ConditionList({
  conditions,
  draftLabel,
  draftError,
  onDraftChange,
  onAdd,
  onLabelChange,
  onModeChange,
  onRemove,
}: ConditionListProps) {
  const canAdd = conditions.length < MAX_CONDITIONS;
  return (
    <section
      className="condition-list"
      aria-labelledby="condition-list-heading"
    >
      <h3 id="condition-list-heading">
        条件（{conditions.length} / {MAX_CONDITIONS}）
      </h3>
      <p>条件默认不可协商；改为可协商是一次明确编辑，旧结果随即失效。</p>
      {conditions.length === 0 ? (
        <p>尚未添加条件。</p>
      ) : (
        <ul className="condition-list__items">
          {conditions.map((condition) => (
            <li key={condition.id} className="condition-list__item">
              <label htmlFor={`condition-label-${condition.id}`}>
                条件 {condition.id} 名称
              </label>
              <input
                id={`condition-label-${condition.id}`}
                type="text"
                value={condition.label}
                maxLength={MAX_CONDITION_LABEL_LENGTH}
                aria-label={`条件 ${condition.id} 的名称`}
                onChange={(e) => {
                  onLabelChange(condition.id, e.target.value);
                }}
              />
              <label htmlFor={`condition-mode-${condition.id}`}>
                条件 {condition.id} 的模式
              </label>
              <select
                id={`condition-mode-${condition.id}`}
                aria-label={`条件 ${condition.id} 的模式`}
                value={condition.mode}
                onChange={(e) => {
                  onModeChange(condition.id, e.target.value as ConditionMode);
                }}
              >
                <option value="locked">不可协商</option>
                <option value="negotiable">可协商</option>
              </select>
              <button
                type="button"
                aria-label={`删除条件「${condition.label}」`}
                onClick={() => {
                  onRemove(condition.id);
                }}
              >
                删除
              </button>
            </li>
          ))}
        </ul>
      )}
      <AddField
        inputId="new-condition-label"
        inputLabel="新条件名称"
        placeholder="例如：不需要额外付费"
        value={draftLabel}
        onValueChange={onDraftChange}
        onAdd={onAdd}
        error={draftError}
        disabled={!canAdd}
        disabledHint={`条件已达上限 ${MAX_CONDITIONS} 条。`}
        addLabel="添加条件"
        maxLength={MAX_CONDITION_LABEL_LENGTH}
      />
    </section>
  );
}
