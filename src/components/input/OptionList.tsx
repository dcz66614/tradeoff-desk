// P013 取舍台 Tradeoff Desk — 候选方案列表（T007，SPEC 1.0.0）
//
// 来源：PROJECT_BOOK.md §5、§7.2、IMPLEMENTATION_PLAN.md §15。
// 纯展示组件：新增输入的草稿值与错误由父组件持有；每行可改名称、
// 可删除；删除后格子由会话层同步移除，不留错位状态。
import type { Option } from "../../domain/types.js";
import { MAX_OPTIONS, MAX_OPTION_LABEL_LENGTH } from "../../domain/schema.js";
import { AddField } from "./AddField.js";

export interface OptionListProps {
  options: Option[];
  draftLabel: string;
  draftError: string | null;
  onDraftChange: (value: string) => void;
  onAdd: () => void;
  onLabelChange: (optionId: string, label: string) => void;
  onRemove: (optionId: string) => void;
}

export function OptionList({
  options,
  draftLabel,
  draftError,
  onDraftChange,
  onAdd,
  onLabelChange,
  onRemove,
}: OptionListProps) {
  const canAdd = options.length < MAX_OPTIONS;
  return (
    <section className="option-list" aria-labelledby="option-list-heading">
      <h3 id="option-list-heading">
        候选方案（{options.length} / {MAX_OPTIONS}）
      </h3>
      {options.length === 0 ? (
        <p>尚未添加方案。</p>
      ) : (
        <ul className="option-list__items">
          {options.map((option) => (
            <li key={option.id} className="option-list__item">
              <label htmlFor={`option-label-${option.id}`}>
                方案 {option.id} 名称
              </label>
              <input
                id={`option-label-${option.id}`}
                type="text"
                value={option.label}
                maxLength={MAX_OPTION_LABEL_LENGTH}
                aria-label={`方案 ${option.id} 的名称`}
                onChange={(e) => {
                  onLabelChange(option.id, e.target.value);
                }}
              />
              <button
                type="button"
                aria-label={`删除方案「${option.label}」`}
                onClick={() => {
                  onRemove(option.id);
                }}
              >
                删除
              </button>
            </li>
          ))}
        </ul>
      )}
      <AddField
        inputId="new-option-label"
        inputLabel="新方案名称"
        placeholder="例如：小组讨论"
        value={draftLabel}
        onValueChange={onDraftChange}
        onAdd={onAdd}
        error={draftError}
        disabled={!canAdd}
        disabledHint={`方案已达上限 ${MAX_OPTIONS} 个。`}
        addLabel="添加方案"
        maxLength={MAX_OPTION_LABEL_LENGTH}
      />
    </section>
  );
}
