// P013 取舍台 Tradeoff Desk — 新增输入框（T007，SPEC 1.0.0）
//
// 来源：PROJECT_BOOK.md §7.2、IMPLEMENTATION_PLAN.md §15。
// 纯展示组件：输入值与错误都由父组件传入；字段错误贴近输入显示，
// 带可读提示（role="alert"，并与输入以 aria-describedby 关联）。
// 达上限时禁用输入与按钮，并说明原因。
export interface AddFieldProps {
  inputId: string;
  inputLabel: string;
  placeholder: string;
  value: string;
  onValueChange: (value: string) => void;
  onAdd: () => void;
  error: string | null;
  disabled?: boolean;
  disabledHint?: string;
  addLabel: string;
  maxLength: number;
}

export function AddField({
  inputId,
  inputLabel,
  placeholder,
  value,
  onValueChange,
  onAdd,
  error,
  disabled = false,
  disabledHint,
  addLabel,
  maxLength,
}: AddFieldProps) {
  const errorId = `${inputId}-error`;
  return (
    <div className="add-field">
      <label htmlFor={inputId}>{inputLabel}</label>
      <div className="add-field__row">
        <input
          id={inputId}
          type="text"
          value={value}
          placeholder={placeholder}
          maxLength={maxLength}
          disabled={disabled}
          aria-invalid={error !== null}
          aria-describedby={error !== null ? errorId : undefined}
          onChange={(e) => {
            onValueChange(e.target.value);
          }}
        />
        <button type="button" onClick={onAdd} disabled={disabled}>
          {addLabel}
        </button>
      </div>
      {error !== null && (
        <p className="field-error" role="alert" id={errorId}>
          {error}
        </p>
      )}
      {disabled && disabledHint !== undefined && (
        <p className="field-hint">{disabledHint}</p>
      )}
    </div>
  );
}
