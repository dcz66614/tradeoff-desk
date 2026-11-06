// P013 取舍台 Tradeoff Desk — 载入示例按钮（T007，SPEC 1.0.0）
//
// 来源：PROJECT_BOOK.md §5、§14、IMPLEMENTATION_PLAN.md §15。
// 纯展示组件：两个按钮分别载入虚构样例 A / B（T002 mocks，与
// TD01/TD02 夹具一致）；按钮与说明都明确标注“虚构”，不把样例
// 当作用户自己的数据。
import type { CaseDocument } from "../../domain/types.js";
import { sampleCaseA, sampleCaseB } from "../../mocks/index.js";

export interface SampleButtonsProps {
  onLoadExample: (doc: CaseDocument) => void;
}

export function SampleButtons({ onLoadExample }: SampleButtonsProps) {
  return (
    <div className="sample-buttons">
      <p>没有内容时，可以先载入虚构示例看看：</p>
      <button
        type="button"
        onClick={() => {
          onLoadExample(sampleCaseA);
        }}
      >
        载入示例 A（虚构）
      </button>
      <button
        type="button"
        onClick={() => {
          onLoadExample(sampleCaseB);
        }}
      >
        载入示例 B（虚构）
      </button>
      <p>示例为虚构的工作坊选择数据，仅用于熟悉操作。</p>
    </div>
  );
}
