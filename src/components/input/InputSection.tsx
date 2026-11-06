// P013 取舍台 Tradeoff Desk — “录入条件”段（T007，SPEC 1.0.0）
//
// 来源：PROJECT_BOOK.md §5、§7.1、§7.4、IMPLEMENTATION_PLAN.md §15。
// 三段式页面的第一段。组合纯子组件，自身只持有界面草稿状态
// （新增输入框的文字与错误、选中格）；全部数据变更都通过
// onAction 转发会话操作（T006 applyAction），不直接改状态、
// 不自行计算分析、不渲染分析结果（结果由 T008 负责）。
// 保存矩阵与清空属于顶部栏，由 T010 集成时接管，不在本段实现。
import { useState } from "react";
import type { SessionAction } from "../../state/actions.js";
import type { SessionStore } from "../../state/session.js";
import { isStale } from "../../state/selectors.js";
import "../../styles/input.css";
import { AnalyzeBar } from "./AnalyzeBar.js";
import { CellDetail } from "./CellDetail.js";
import { ConditionList } from "./ConditionList.js";
import { MatrixTable, type MatrixCellRef } from "./MatrixTable.js";
import { OptionList } from "./OptionList.js";
import { SampleButtons } from "./SampleButtons.js";
import { TitleField } from "./TitleField.js";
import { buildAddCondition, buildAddOption, findCell } from "./input-helpers.js";

export interface InputSectionProps {
  store: SessionStore;
  onAction: (action: SessionAction) => void;
}

export function InputSection({ store, onAction }: InputSectionProps) {
  const { doc } = store.session;
  const [draftOptionLabel, setDraftOptionLabel] = useState("");
  const [draftOptionError, setDraftOptionError] = useState<string | null>(
    null,
  );
  const [draftConditionLabel, setDraftConditionLabel] = useState("");
  const [draftConditionError, setDraftConditionError] = useState<
    string | null
  >(null);
  const [selectedCell, setSelectedCell] = useState<MatrixCellRef | null>(null);

  // 选中格可能因删除或载入示例而失效：找不到格子时不渲染详情区。
  const selectedCellData =
    selectedCell === null
      ? undefined
      : findCell(doc, selectedCell.optionId, selectedCell.conditionId);
  const selectedOption =
    selectedCell === null
      ? undefined
      : doc.options.find((o) => o.id === selectedCell.optionId);
  const selectedCondition =
    selectedCell === null
      ? undefined
      : doc.conditions.find((c) => c.id === selectedCell.conditionId);

  const handleAddOption = () => {
    const result = buildAddOption(doc, draftOptionLabel);
    if ("error" in result) {
      setDraftOptionError(result.error);
      return;
    }
    onAction(result.action);
    setDraftOptionLabel("");
    setDraftOptionError(null);
  };

  const handleAddCondition = () => {
    const result = buildAddCondition(doc, draftConditionLabel);
    if ("error" in result) {
      setDraftConditionError(result.error);
      return;
    }
    onAction(result.action);
    setDraftConditionLabel("");
    setDraftConditionError(null);
  };

  const canAnalyze = doc.options.length > 0 && doc.conditions.length > 0;

  return (
    <section className="input-section" aria-labelledby="input-section-heading">
      <h2 id="input-section-heading">录入条件</h2>
      <p className="input-section__claim">看清哪条条件卡住了当前方案</p>
      <p className="input-section__note">
        内容在本页处理，关闭或刷新前请自行保存
      </p>

      <TitleField
        title={doc.title}
        onTitleChange={(title) => {
          onAction({ op: "setTitle", title });
        }}
      />

      <SampleButtons
        onLoadExample={(example) => {
          onAction({ op: "loadExample", doc: example });
        }}
      />

      <OptionList
        options={doc.options}
        draftLabel={draftOptionLabel}
        draftError={draftOptionError}
        onDraftChange={(value) => {
          setDraftOptionLabel(value);
          if (draftOptionError !== null) setDraftOptionError(null);
        }}
        onAdd={handleAddOption}
        onLabelChange={(optionId, label) => {
          onAction({ op: "setOptionLabel", optionId, label });
        }}
        onRemove={(optionId) => {
          onAction({ op: "removeOption", optionId });
        }}
      />

      <ConditionList
        conditions={doc.conditions}
        draftLabel={draftConditionLabel}
        draftError={draftConditionError}
        onDraftChange={(value) => {
          setDraftConditionLabel(value);
          if (draftConditionError !== null) setDraftConditionError(null);
        }}
        onAdd={handleAddCondition}
        onLabelChange={(conditionId, label) => {
          onAction({ op: "setConditionLabel", conditionId, label });
        }}
        onModeChange={(conditionId, mode) => {
          onAction({ op: "setConditionMode", conditionId, mode });
        }}
        onRemove={(conditionId) => {
          onAction({ op: "removeCondition", conditionId });
        }}
      />

      {canAnalyze ? (
        <MatrixTable
          doc={doc}
          selectedCell={selectedCell}
          onCellChange={(optionId, conditionId, state) => {
            onAction({ op: "setCell", optionId, conditionId, state });
          }}
          onSelectCell={(optionId, conditionId) => {
            setSelectedCell({ optionId, conditionId });
          }}
        />
      ) : (
        <p className="input-section__empty">
          尚无候选或条件，请添加或载入示例；计算不可用。
        </p>
      )}

      {selectedCell !== null &&
        selectedCellData !== undefined &&
        selectedOption !== undefined &&
        selectedCondition !== undefined && (
          <CellDetail
            optionId={selectedCell.optionId}
            conditionId={selectedCell.conditionId}
            optionLabel={selectedOption.label}
            conditionLabel={selectedCondition.label}
            value={selectedCellData.state}
            note={selectedCellData.note}
            onStateChange={(state) => {
              onAction({
                op: "setCell",
                optionId: selectedCell.optionId,
                conditionId: selectedCell.conditionId,
                state,
              });
            }}
            onNoteChange={(note) => {
              onAction({
                op: "setCellNote",
                optionId: selectedCell.optionId,
                conditionId: selectedCell.conditionId,
                note,
              });
            }}
            onClose={() => {
              setSelectedCell(null);
            }}
          />
        )}

      <AnalyzeBar
        canAnalyze={canAnalyze}
        stale={isStale(store)}
        onAnalyze={() => {
          onAction({ op: "analyze" });
        }}
      />
    </section>
  );
}
