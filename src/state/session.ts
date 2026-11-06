// P013 取舍台 Tradeoff Desk — 会话状态与结果失效（T006，SPEC 1.0.0）
//
// 来源：PROJECT_BOOK.md 第 5、6、9 节、IMPLEMENTATION_PLAN.md §6.3、§14。
//
// 本模块是会话层的状态容器与全部状态迁移。设计要点：
// - Session 本身是冻结类型（src/domain/types.ts），本模块不改动它，
//   只在其上叠加两层运行期状态：analyzedOnce（本会话是否曾经分析过，
//   用于区分导出时的 NOT_ANALYZED 与 STALE_ANALYSIS）与 pendingImport
//   （进行中的导入捕获的 sessionId + dataRevision）。
// - 全部迁移都是纯函数：输入会话永不被修改；无实际变化时返回同一引用，
//   调用方可用引用相等判断“无变化”（幂等）。
// - 分析只在点击“看条件结果”时调用（本模块的 analyze）；编辑操作从不
//   自动重算。任何实际输入变化递增 dataRevision，清除 analysis、
//   analysisRevision、selection，回到 draft；备注也是真实输入，同样失效。
// - 不使用 localStorage、IndexedDB、自动恢复或后台同步；不发网络请求。

import type {
  Analysis,
  CaseDocument,
  CellState,
  Condition,
  ConditionMode,
  ErrorCode,
  Option,
  Result,
  Selection,
  Session,
} from "../domain/types.js";
import { analyzeCase } from "../core/analyze.js";
import { normalizeNote } from "../core/normalize.js";
import { validateCase } from "../core/validate.js";

/** 进行中的导入在开始时捕获的快照：读完后与当前会话比对，变了就拒收。 */
export interface ImportHandle {
  sessionId: string;
  dataRevision: number;
}

/**
 * 会话层持有的完整状态。session 是冻结的 Session 数据；analyzedOnce 与
 * pendingImport 是运行期状态，不进入冻结类型、不参与序列化。
 */
export interface SessionStore {
  readonly session: Session;
  /** 本会话是否曾经成功分析过（含已被编辑失效的那次）。 */
  readonly analyzedOnce: boolean;
  /** 进行中的导入捕获的快照；无导入进行时为 null。 */
  readonly pendingImport: ImportHandle | null;
}

/**
 * 导出快照：一次不可变导出的数据。checkExport 返回它时做深拷贝，
 * 调用方改动快照不影响会话；T009 的报告/JSON 生成以它为输入。
 */
export interface ExportSnapshot {
  readonly sessionId: string;
  readonly dataRevision: number;
  readonly doc: CaseDocument;
  readonly analysis: Analysis;
  readonly selection: Selection;
}

/** 导入完成的结果：applied 为 false 时 session 保持原样，notice 说明原因。 */
export type ImportCompletion =
  | { applied: true; store: SessionStore }
  | {
      applied: false;
      store: SessionStore;
      notice: "state-changed" | "no-pending-import";
    };

// ---------------------------------------------------------------------------
// 会话 ID 与空文档
// ---------------------------------------------------------------------------

let idCounter = 0;

/** 生成新的会话 ID。只要求同一运行期内唯一，不作全局持久标识。 */
export function newSessionId(): string {
  idCounter += 1;
  const uuid = globalThis.crypto?.randomUUID?.();
  if (typeof uuid === "string" && uuid.length > 0) return `s-${uuid}`;
  return `s-${Date.now().toString(36)}-${idCounter.toString(36)}-${Math.floor(
    Math.random() * 0xffffff,
  ).toString(36)}`;
}

/** 空案例文档（清空后的会话内容）。 */
export function emptyDoc(): CaseDocument {
  return {
    schemaVersion: "1.0.0",
    title: "",
    conditions: [],
    options: [],
    cells: [],
  };
}

// ---------------------------------------------------------------------------
// 构造
// ---------------------------------------------------------------------------

/** 以给定文档新建会话：draft，dataRevision 从 1 开始，从未分析过。 */
export function createStore(
  doc: CaseDocument,
  sessionId: string = newSessionId(),
): SessionStore {
  return {
    session: {
      sessionId,
      dataRevision: 1,
      doc,
      phase: "draft",
      analysis: null,
      analysisRevision: null,
      selection: null,
    },
    analyzedOnce: false,
    pendingImport: null,
  };
}

/** 新建空会话（清空后的形态；标题、条件、方案、格子全空）。 */
export function createEmptyStore(
  sessionId: string = newSessionId(),
): SessionStore {
  return createStore(emptyDoc(), sessionId);
}

/**
 * 由已有的 Session 数据恢复为 Store（夹具、测试与 T007/T010 的载入入口）。
 * analyzedOnce 由 analysis 是否存在推导：带分析的会话视为曾经分析过。
 */
export function storeFromSession(session: Session): SessionStore {
  return {
    session,
    analyzedOnce: session.analysis !== null,
    pendingImport: null,
  };
}

// ---------------------------------------------------------------------------
// 内部：输入变化后的失效
// ---------------------------------------------------------------------------

/**
 * 应用一次文档变化：实际变化时递增 dataRevision，清除 analysis、
 * analysisRevision、selection，回到 draft；analyzedOnce 保持不变
 * （曾经分析过的事实不因编辑而消失，导出时据此报 STALE_ANALYSIS）。
 * nextDoc 为 null 表示无实际变化，返回原 Store（同一引用）。
 */
function applyDocChange(
  store: SessionStore,
  nextDoc: CaseDocument | null,
): SessionStore {
  if (nextDoc === null) return store;
  const { session } = store;
  return {
    ...store,
    session: {
      ...session,
      doc: nextDoc,
      dataRevision: session.dataRevision + 1,
      phase: "draft",
      analysis: null,
      analysisRevision: null,
      selection: null,
    },
  };
}

/** 找不到目标时返回 null（调用方据此判定无变化）；不抛错、不改状态。 */
function findCell(
  doc: CaseDocument,
  optionId: string,
  conditionId: string,
): { index: number } | null {
  const index = doc.cells.findIndex(
    (c) => c.optionId === optionId && c.conditionId === conditionId,
  );
  return index === -1 ? null : { index };
}

// ---------------------------------------------------------------------------
// 编辑操作：任何实际输入变化都失效；同值更新幂等（返回同一引用）
// ---------------------------------------------------------------------------

/** 改格子状态。同值更新幂等；不存在的格子不改状态。 */
export function setCell(
  store: SessionStore,
  optionId: string,
  conditionId: string,
  state: CellState,
): SessionStore {
  const { doc } = store.session;
  const found = findCell(doc, optionId, conditionId);
  if (found === null) return store;
  if (doc.cells[found.index].state === state) return store;
  const nextCells = doc.cells.slice();
  nextCells[found.index] = { ...nextCells[found.index], state };
  return applyDocChange(store, { ...doc, cells: nextCells });
}

/**
 * 改格子备注。备注按 T003 规则规范化（CRLF/CR 转 LF，不做 Unicode
 * 归一化）；规范化后与原值相同视为同值更新，幂等。
 */
export function setCellNote(
  store: SessionStore,
  optionId: string,
  conditionId: string,
  note: string,
): SessionStore {
  const { doc } = store.session;
  const found = findCell(doc, optionId, conditionId);
  if (found === null) return store;
  const normalized = normalizeNote(note);
  if (doc.cells[found.index].note === normalized) return store;
  const nextCells = doc.cells.slice();
  nextCells[found.index] = { ...nextCells[found.index], note: normalized };
  return applyDocChange(store, { ...doc, cells: nextCells });
}

/** 改方案标签。同值更新幂等；不存在的方案不改状态。 */
export function setOptionLabel(
  store: SessionStore,
  optionId: string,
  label: string,
): SessionStore {
  const { doc } = store.session;
  const index = doc.options.findIndex((o) => o.id === optionId);
  if (index === -1) return store;
  if (doc.options[index].label === label) return store;
  const nextOptions = doc.options.slice();
  nextOptions[index] = { ...nextOptions[index], label };
  return applyDocChange(store, { ...doc, options: nextOptions });
}

/** 改条件标签。同值更新幂等；不存在的条件不改状态。 */
export function setConditionLabel(
  store: SessionStore,
  conditionId: string,
  label: string,
): SessionStore {
  const { doc } = store.session;
  const index = doc.conditions.findIndex((c) => c.id === conditionId);
  if (index === -1) return store;
  if (doc.conditions[index].label === label) return store;
  const nextConditions = doc.conditions.slice();
  nextConditions[index] = { ...nextConditions[index], label };
  return applyDocChange(store, { ...doc, conditions: nextConditions });
}

/** 改条件模式。同值更新幂等；不存在的条件不改状态。 */
export function setConditionMode(
  store: SessionStore,
  conditionId: string,
  mode: ConditionMode,
): SessionStore {
  const { doc } = store.session;
  const index = doc.conditions.findIndex((c) => c.id === conditionId);
  if (index === -1) return store;
  if (doc.conditions[index].mode === mode) return store;
  const nextConditions = doc.conditions.slice();
  nextConditions[index] = { ...nextConditions[index], mode };
  return applyDocChange(store, { ...doc, conditions: nextConditions });
}

/**
 * 改案例标题。同值更新幂等。
 * 注意：标题与标签按原文保存，不做 trim；trim 是 T003 校验/规范化
 * 在导入与序列化时的职责，不在每次按键时改写用户输入。
 */
export function setTitle(store: SessionStore, title: string): SessionStore {
  const { doc } = store.session;
  if (doc.title === title) return store;
  return applyDocChange(store, { ...doc, title });
}

/**
 * 新增方案：追加方案与每条条件对应的格子（默认 unknown、备注空）。
 * ID 已存在时不改状态（同一引用返回）；新增的格子保持矩阵完整。
 */
export function addOption(
  store: SessionStore,
  option: Option,
): SessionStore {
  const { doc } = store.session;
  if (doc.options.some((o) => o.id === option.id)) return store;
  const nextCells = doc.cells.concat(
    doc.conditions.map((c) => ({
      optionId: option.id,
      conditionId: c.id,
      state: "unknown" as CellState,
      note: "",
    })),
  );
  return applyDocChange(store, {
    ...doc,
    options: doc.options.concat([{ ...option }]),
    cells: nextCells,
  });
}

/** 删除方案及其全部格子。不存在的方案不改状态。 */
export function removeOption(
  store: SessionStore,
  optionId: string,
): SessionStore {
  const { doc } = store.session;
  if (!doc.options.some((o) => o.id === optionId)) return store;
  return applyDocChange(store, {
    ...doc,
    options: doc.options.filter((o) => o.id !== optionId),
    cells: doc.cells.filter((c) => c.optionId !== optionId),
  });
}

/**
 * 新增条件：追加条件与每个方案对应的格子（默认 unknown、备注空）。
 * ID 已存在时不改状态（同一引用返回）；新增的格子保持矩阵完整。
 */
export function addCondition(
  store: SessionStore,
  condition: Condition,
): SessionStore {
  const { doc } = store.session;
  if (doc.conditions.some((c) => c.id === condition.id)) return store;
  const nextCells = doc.cells.concat(
    doc.options.map((o) => ({
      optionId: o.id,
      conditionId: condition.id,
      state: "unknown" as CellState,
      note: "",
    })),
  );
  return applyDocChange(store, {
    ...doc,
    conditions: doc.conditions.concat([{ ...condition }]),
    cells: nextCells,
  });
}

/** 删除条件及其全部格子。不存在的条件不改状态。 */
export function removeCondition(
  store: SessionStore,
  conditionId: string,
): SessionStore {
  const { doc } = store.session;
  if (!doc.conditions.some((c) => c.id === conditionId)) return store;
  return applyDocChange(store, {
    ...doc,
    conditions: doc.conditions.filter((c) => c.id !== conditionId),
    cells: doc.cells.filter((c) => c.conditionId !== conditionId),
  });
}

// ---------------------------------------------------------------------------
// 分析：只在点击“看条件结果”时调用
// ---------------------------------------------------------------------------

function fail<T>(
  code: ErrorCode,
  path: string,
  message: string,
): Result<T> {
  return { ok: false, error: { code, path, message } };
}

/**
 * 对当前文档计算完整分析。
 * - 已是最新分析时幂等（返回同一引用，不重算）。
 * - 空文档不能分析：无条件返回 NO_CONDITIONS，无方案返回 NO_OPTIONS，
 *   状态不变（调用方据此禁用“看条件结果”，不是把空文档当作有效输入）。
 * - 计算前先调 validateCase（实施计划 §6.1：草稿必须先通过校验才能
 *   分析；FIX-T013-01）：校验失败返回其错误（稳定 code + path + 中文
 *   信息），不计算、不生成分析、不改变会话状态。校验只作门禁，仍用
 *   原文档计算（标签不参与运算，规范化是导入与序列化的职责）。
 * - analyzeCase 的结构性抛错会原样抛出：那是编程期错误（会话层保证
 *   只把有效文档交给引擎），不得当作用户输入错误展示。
 */
export function analyze(store: SessionStore): Result<SessionStore> {
  const { session } = store;
  if (
    session.phase === "analyzed" &&
    session.analysis !== null &&
    session.analysisRevision === session.dataRevision
  ) {
    return { ok: true, value: store };
  }
  if (session.doc.conditions.length === 0) {
    return fail(
      "NO_CONDITIONS",
      "conditions",
      "条件为空，至少需要 1 条条件才能分析。",
    );
  }
  if (session.doc.options.length === 0) {
    return fail(
      "NO_OPTIONS",
      "options",
      "方案为空，至少需要 1 个方案才能分析。",
    );
  }
  const validation = validateCase(session.doc);
  if (!validation.ok) {
    return fail(
      validation.error.code,
      validation.error.path,
      validation.error.message,
    );
  }
  const analysis: Analysis = analyzeCase(session.doc);
  return {
    ok: true,
    value: {
      ...store,
      session: {
        ...session,
        phase: "analyzed",
        analysis,
        analysisRevision: session.dataRevision,
      },
      analyzedOnce: true,
    },
  };
}

/**
 * 选择一条放宽路线（只更新 selection；不改数据、不递增 revision）。
 * - 未分析：从未分析过返回 NOT_ANALYZED，分析过又被编辑失效返回
 *   STALE_ANALYSIS（与导出守卫同一区分）。
 * - 选择不在其标注前沿：INVALID_SCHEMA，path 为 "selection"，状态不变。
 * - 选择与当前选择相同：幂等，返回同一引用。
 */
export function selectRoute(
  store: SessionStore,
  selection: NonNullable<Selection>,
): Result<SessionStore> {
  const { session } = store;
  if (
    session.phase !== "analyzed" ||
    session.analysis === null ||
    session.analysisRevision !== session.dataRevision
  ) {
    return store.analyzedOnce
      ? fail(
          "STALE_ANALYSIS",
          "analysis",
          "分析已因编辑而失效，请重新计算后再选择路线。",
        )
      : fail("NOT_ANALYZED", "analysis", "尚未分析，请先点击“看条件结果”。");
  }
  const frontier =
    selection.frontier === "possible"
      ? session.analysis.possibleFrontier
      : session.analysis.confirmedFrontier;
  const wanted = [...selection.relaxedConditionIds].sort();
  const found = frontier.some((route) => {
    const ids = [...route.relaxedConditionIds].sort();
    return (
      ids.length === wanted.length &&
      ids.every((id, i) => id === wanted[i])
    );
  });
  if (!found) {
    return fail(
      "INVALID_SCHEMA",
      "selection",
      "所选路线不在其标注的前沿中，无法选择。",
    );
  }
  const current = session.selection;
  if (
    current !== null &&
    current.frontier === selection.frontier &&
    [...current.relaxedConditionIds].sort().join("\u0000") ===
      wanted.join("\u0000")
  ) {
    return { ok: true, value: store };
  }
  return {
    ok: true,
    value: {
      ...store,
      session: {
        ...session,
        selection: {
          frontier: selection.frontier,
          relaxedConditionIds: [...selection.relaxedConditionIds],
        },
      },
    },
  };
}

// ---------------------------------------------------------------------------
// 清空、整表替换与导入竞争
// ---------------------------------------------------------------------------

/**
 * 清空：生成新 sessionId 的空会话（draft，dataRevision 回到 1）。
 * 进行中的导入不受影响（仍保留捕获的快照；完成时因 sessionId 已变
 * 而被拒收，见 TD14-02）。
 */
export function clearStore(store: SessionStore): SessionStore {
  return {
    session: {
      sessionId: newSessionId(),
      dataRevision: 1,
      doc: emptyDoc(),
      phase: "draft",
      analysis: null,
      analysisRevision: null,
      selection: null,
    },
    analyzedOnce: false,
    pendingImport: store.pendingImport,
  };
}

/**
 * 以新文档整表替换当前会话（成功导入、载入示例的共同路径）：
 * 生成新 sessionId，dataRevision 回到 1，回到 draft，旧分析与选择清除。
 * 进行中的导入随之失效（pendingImport 清空）。
 */
export function replaceSessionDoc(
  _store: SessionStore,
  doc: CaseDocument,
): SessionStore {
  return {
    session: {
      sessionId: newSessionId(),
      dataRevision: 1,
      doc,
      phase: "draft",
      analysis: null,
      analysisRevision: null,
      selection: null,
    },
    analyzedOnce: false,
    pendingImport: null,
  };
}

/**
 * 导入开始：捕获当前 sessionId 与 dataRevision。已有进行中的导入时，
 * 新的捕获取代旧的（同一时间只跟踪最近一次导入）。
 */
export function beginImport(store: SessionStore): SessionStore {
  return {
    ...store,
    pendingImport: {
      sessionId: store.session.sessionId,
      dataRevision: store.session.dataRevision,
    },
  };
}

/**
 * 导入完成：只有捕获的 sessionId 与 dataRevision 都与当前会话一致时
 * 才应用（整表替换）；否则拒收，当前会话原样保留，调用方提示重新导入。
 * 无进行中的导入时同样拒收（notice 为 "no-pending-import"）。
 * 无论成功与否，完成一次尝试即消耗本次捕获（pendingImport 清空）。
 */
export function completeImport(
  store: SessionStore,
  doc: CaseDocument,
): ImportCompletion {
  const handle = store.pendingImport;
  if (handle === null) {
    return {
      applied: false,
      store,
      notice: "no-pending-import",
    };
  }
  const { session } = store;
  if (
    handle.sessionId !== session.sessionId ||
    handle.dataRevision !== session.dataRevision
  ) {
    return {
      applied: false,
      store: { ...store, pendingImport: null },
      notice: "state-changed",
    };
  }
  return { applied: true, store: replaceSessionDoc(store, doc) };
}
