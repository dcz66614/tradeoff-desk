// P013 取舍台 Tradeoff Desk — 会话操作分发（T006，SPEC 1.0.0）
//
// 来源：PROJECT_BOOK.md 第 5、6 节、IMPLEMENTATION_PLAN.md §6.3、§14。
//
// 本模块是 UI（T007/T008/T010）与测试驱动共用的操作入口：一次调用只做
// 一件事，返回新 Store 与本次操作的结果。失败的操作不改状态
// （如选择非法路线、空文档分析、迟到导入），调用方据 outcome 展示
// 错误或提示；成功的编辑操作不自动重算分析（点击才算）。
//
// 操作词汇与 tests/fixtures/TD13、TD14 的 actions 字段一致，
// 另加 analyze（点击“看条件结果”）与 loadExample（“载入示例”按钮）。

import type {
  CaseDocument,
  CellState,
  Condition,
  ConditionMode,
  ErrorCode,
  Option,
} from "../domain/types.js";
import {
  addCondition,
  addOption,
  analyze,
  beginImport,
  clearStore,
  completeImport,
  removeCondition,
  removeOption,
  replaceSessionDoc,
  selectRoute,
  setCell,
  setCellNote,
  setConditionLabel,
  setConditionMode,
  setOptionLabel,
  setTitle,
} from "./session.js";
import type { ExportSnapshot, SessionStore } from "./session.js";
import { checkExport } from "./selectors.js";

/** 会话操作：一次调用只做一件事。 */
export type SessionAction =
  | { op: "setCell"; optionId: string; conditionId: string; state: CellState }
  | {
      op: "setCellNote";
      optionId: string;
      conditionId: string;
      note: string;
    }
  | { op: "setOptionLabel"; optionId: string; label: string }
  | { op: "setConditionLabel"; conditionId: string; label: string }
  | { op: "setConditionMode"; conditionId: string; mode: ConditionMode }
  | { op: "setTitle"; title: string }
  | { op: "addOption"; option: Option }
  | { op: "removeOption"; optionId: string }
  | { op: "addCondition"; condition: Condition }
  | { op: "removeCondition"; conditionId: string }
  /** 点击“看条件结果”：只在此时调用引擎计算完整分析。 */
  | { op: "analyze" }
  | {
      op: "selectRoute";
      frontier: "possible" | "confirmed";
      relaxedConditionIds: string[];
    }
  /** 导出分析：先过守卫，通过才给快照（T009 再生成报告/JSON）。 */
  | { op: "exportAnalysis" }
  /** 清空当前案例：生成新 sessionId 的空会话。 */
  | { op: "clear" }
  /** 导入开始：捕获当前 sessionId 与 dataRevision（file 只作记录）。 */
  | { op: "beginImport"; file: string }
  /**
   * 导入完成：doc 是调用方已读取并校验通过的文档
   * （T009 的导入入口用 parseCaseBytes 解析，非法文件不得走到这里）。
   */
  | { op: "completeImport"; doc: CaseDocument }
  /** 载入示例：以给定文档整表替换当前会话（新 sessionId）。 */
  | { op: "loadExample"; doc: CaseDocument };

/** 单次操作的结果。error / import 失败时 store 保持原样。 */
export type ActionOutcome =
  | { kind: "ok" }
  | {
      kind: "error";
      error: { code: ErrorCode; path: string; message: string };
    }
  | { kind: "export"; snapshot: ExportSnapshot }
  | {
      kind: "import";
      applied: boolean;
      notice?: "state-changed" | "no-pending-import";
    };

export interface ActionResult {
  store: SessionStore;
  outcome: ActionOutcome;
}

/**
 * 应用一次会话操作。返回新 Store 与本次结果；失败时 Store 不变。
 * 纯函数：不修改传入的 Store，不发网络请求，不做自动计算。
 */
export function applyAction(
  store: SessionStore,
  action: SessionAction,
): ActionResult {
  switch (action.op) {
    case "setCell":
      return {
        store: setCell(store, action.optionId, action.conditionId, action.state),
        outcome: { kind: "ok" },
      };
    case "setCellNote":
      return {
        store: setCellNote(store, action.optionId, action.conditionId, action.note),
        outcome: { kind: "ok" },
      };
    case "setOptionLabel":
      return {
        store: setOptionLabel(store, action.optionId, action.label),
        outcome: { kind: "ok" },
      };
    case "setConditionLabel":
      return {
        store: setConditionLabel(store, action.conditionId, action.label),
        outcome: { kind: "ok" },
      };
    case "setConditionMode":
      return {
        store: setConditionMode(store, action.conditionId, action.mode),
        outcome: { kind: "ok" },
      };
    case "setTitle":
      return {
        store: setTitle(store, action.title),
        outcome: { kind: "ok" },
      };
    case "addOption":
      return {
        store: addOption(store, action.option),
        outcome: { kind: "ok" },
      };
    case "removeOption":
      return {
        store: removeOption(store, action.optionId),
        outcome: { kind: "ok" },
      };
    case "addCondition":
      return {
        store: addCondition(store, action.condition),
        outcome: { kind: "ok" },
      };
    case "removeCondition":
      return {
        store: removeCondition(store, action.conditionId),
        outcome: { kind: "ok" },
      };
    case "analyze": {
      const result = analyze(store);
      if (!result.ok) return { store, outcome: { kind: "error", error: result.error } };
      return { store: result.value, outcome: { kind: "ok" } };
    }
    case "selectRoute": {
      const result = selectRoute(store, {
        frontier: action.frontier,
        relaxedConditionIds: action.relaxedConditionIds,
      });
      if (!result.ok) return { store, outcome: { kind: "error", error: result.error } };
      return { store: result.value, outcome: { kind: "ok" } };
    }
    case "exportAnalysis": {
      const result = checkExport(store);
      if (!result.ok) return { store, outcome: { kind: "error", error: result.error } };
      return { store, outcome: { kind: "export", snapshot: result.value } };
    }
    case "clear":
      return { store: clearStore(store), outcome: { kind: "ok" } };
    case "beginImport":
      return { store: beginImport(store), outcome: { kind: "ok" } };
    case "completeImport": {
      const result = completeImport(store, action.doc);
      return {
        store: result.store,
        outcome: result.applied
          ? { kind: "import", applied: true }
          : { kind: "import", applied: false, notice: result.notice },
      };
    }
    case "loadExample":
      return { store: replaceSessionDoc(store, action.doc), outcome: { kind: "ok" } };
    default: {
      const exhaustive: never = action;
      throw new Error(`未知会话操作：${JSON.stringify(exhaustive)}`);
    }
  }
}
