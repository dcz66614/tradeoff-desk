// P013 取舍台 Tradeoff Desk — 分析操作条（T007，SPEC 1.0.0）
//
// 来源：PROJECT_BOOK.md §5、§7.4、IMPLEMENTATION_PLAN.md §15。
// 纯展示组件：“看条件结果”只在有候选且有条件时可用（默认空草稿不能
// 分析）；编辑使旧结果失效后显示“条件已变，请重新计算”（role="status"
// 礼貌通知，不强抢焦点）。本组件不渲染分析结果，结果由 T008 负责。
// FIX-T010-01：空态引导句“尚无候选或条件……”原先也在本组件重复出现，
// 与 InputSection 的空态段堆叠；现只由 InputSection 的空态段呈现，
// 本组件空草稿时仅禁用按钮（§7.4 的引导要求仍由该空态段满足）。
export interface AnalyzeBarProps {
  canAnalyze: boolean;
  stale: boolean;
  onAnalyze: () => void;
}

export function AnalyzeBar({ canAnalyze, stale, onAnalyze }: AnalyzeBarProps) {
  return (
    <div className="analyze-bar">
      {stale && (
        <p className="analyze-bar__stale" role="status">
          条件已变，请重新计算
        </p>
      )}
      <button type="button" onClick={onAnalyze} disabled={!canAnalyze}>
        看条件结果
      </button>
    </div>
  );
}
