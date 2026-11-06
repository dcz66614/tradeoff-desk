// P013 取舍台 Tradeoff Desk — 选择标题输入框（T007，SPEC 1.0.0）
//
// 来源：PROJECT_BOOK.md §5、IMPLEMENTATION_PLAN.md §15。
// 纯展示组件：标题按原文保存（T006 决定：不做 trim，trim 是 T003
// 在导入与序列化时的职责）；长度上限 80 个 UTF-16 代码单元。
import { MAX_TITLE_LENGTH } from "../../domain/schema.js";

export interface TitleFieldProps {
  title: string;
  onTitleChange: (title: string) => void;
}

export function TitleField({ title, onTitleChange }: TitleFieldProps) {
  return (
    <div className="input-section__title">
      <label htmlFor="case-title">选择的标题</label>
      <input
        id="case-title"
        type="text"
        value={title}
        maxLength={MAX_TITLE_LENGTH}
        placeholder="例如：工作坊形式选择"
        onChange={(e) => {
          onTitleChange(e.target.value);
        }}
      />
    </div>
  );
}
