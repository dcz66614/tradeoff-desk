// P013 取舍台 Tradeoff Desk — 会话只读视图与导出守卫（T006，SPEC 1.0.0）
//
// 来源：PROJECT_BOOK.md 第 5、6、9 节、IMPLEMENTATION_PLAN.md §6.3、§14。
//
// 本模块只读不写：全部函数不修改传入的 Store，只返回派生视图或判定。
// 导出守卫（checkExport）是“同一份快照”原则的落点：只有同一 sessionId、
// analysisRevision 等于 dataRevision 的分析才能导出；导出快照是深拷贝，
// 调用方改动快照不会反写会话；selection 必须属于其标注前沿。

import type {
  Analysis,
  CaseDocument,
  ErrorCode,
  Result,
  Route,
  Selection,
  Session,
} from "../domain/types.js";
import type { ExportSnapshot, SessionStore } from "./session.js";

// ---------------------------------------------------------------------------
// 基础视图
// ---------------------------------------------------------------------------

export function getSession(store: SessionStore): Session {
  return store.session;
}

export function getDoc(store: SessionStore): CaseDocument {
  return store.session.doc;
}

export function getAnalysis(store: SessionStore): Analysis | null {
  return store.session.analysis;
}

export function getSelection(store: SessionStore): Selection {
  return store.session.selection;
}

export function getPhase(store: SessionStore): Session["phase"] {
  return store.session.phase;
}

export function getDataRevision(store: SessionStore): number {
  return store.session.dataRevision;
}

export function hasPendingImport(store: SessionStore): boolean {
  return store.pendingImport !== null;
}

/** 当前分析是否有效：已分析、分析存在、且版本号与数据版本号一致。 */
export function isAnalyzed(store: SessionStore): boolean {
  const { session } = store;
  return (
    session.phase === "analyzed" &&
    session.analysis !== null &&
    session.analysisRevision === session.dataRevision
  );
}

/** 本会话是否曾经成功分析过（含已被编辑失效的那次）。 */
export function wasAnalyzed(store: SessionStore): boolean {
  return store.analyzedOnce;
}

/**
 * 分析是否已过期：曾经分析过，但当前没有与数据版本一致的分析。
 * 从未分析过的草稿不是“过期”，而是“未分析”，两者导出错误码不同。
 */
export function isStale(store: SessionStore): boolean {
  return store.analyzedOnce && !isAnalyzed(store);
}

// ---------------------------------------------------------------------------
// 路线与选择
// ---------------------------------------------------------------------------

/**
 * 在给定分析的指定前沿中查找路线。按 relaxedConditionIds 的集合相等
 * 匹配（顺序无关）；找不到返回 undefined。
 */
export function findRoute(
  analysis: Analysis,
  frontier: "possible" | "confirmed",
  relaxedConditionIds: string[],
): Route | undefined {
  const routes =
    frontier === "possible"
      ? analysis.possibleFrontier
      : analysis.confirmedFrontier;
  const wanted = [...relaxedConditionIds].sort();
  return routes.find((route) => {
    const ids = [...route.relaxedConditionIds].sort();
    return (
      ids.length === wanted.length &&
      ids.every((id, i) => id === wanted[i])
    );
  });
}

/**
 * 当前选择是否合法：未选择视为合法；已选择时必须分析有效、
 * 且所选路线属于其标注的前沿。
 */
export function selectionIsValid(store: SessionStore): boolean {
  const { session } = store;
  if (session.selection === null) return true;
  if (!isAnalyzed(store) || session.analysis === null) return false;
  return (
    findRoute(
      session.analysis,
      session.selection.frontier,
      session.selection.relaxedConditionIds,
    ) !== undefined
  );
}

// ---------------------------------------------------------------------------
// 导出守卫
// ---------------------------------------------------------------------------

function fail<T>(
  code: ErrorCode,
  path: string,
  message: string,
): Result<T> {
  return { ok: false, error: { code, path, message } };
}

/**
 * 导出分析前的守卫检查（T009 的导出入口必须先调它）：
 * - 从未分析：NOT_ANALYZED（path "analysis"）。
 * - 分析过又被编辑失效、或版本号对不上：STALE_ANALYSIS（path "analysis"）。
 * - 选择不在其标注前沿：INVALID_SCHEMA（path "selection"）。
 * - 通过时返回深拷贝的导出快照：同一 sessionId、当前 dataRevision、
 *   当前文档、当前分析、当前选择；调用方改动快照不影响会话。
 */
export function checkExport(store: SessionStore): Result<ExportSnapshot> {
  const { session } = store;
  if (!isAnalyzed(store) || session.analysis === null) {
    return store.analyzedOnce
      ? fail(
          "STALE_ANALYSIS",
          "analysis",
          "分析已因编辑而失效，请重新计算后再导出。",
        )
      : fail("NOT_ANALYZED", "analysis", "尚未分析，无法导出分析报告。");
  }
  if (!selectionIsValid(store)) {
    return fail(
      "INVALID_SCHEMA",
      "selection",
      "当前选择不在其标注的前沿中，无法导出。",
    );
  }
  const snapshot: ExportSnapshot = {
    sessionId: session.sessionId,
    dataRevision: session.dataRevision,
    doc: session.doc,
    analysis: session.analysis,
    selection: session.selection,
  };
  // 深拷贝：快照与会话彻底脱钩，之后任何一方改动都不影响另一方。
  return { ok: true, value: structuredClone(snapshot) };
}
