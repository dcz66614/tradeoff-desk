// P013 取舍台 Tradeoff Desk — 文件导入导出协调（T009，SPEC 1.0.0）
//
// 来源：PROJECT_BOOK.md 第 9 节、IMPLEMENTATION_PLAN.md §6、§17。
// 本模块是 UI 与会话/校验之间的协调层，不含界面、不直接碰 DOM，
// 不发网络请求、不读浏览器持久存储。
//
// 导入流程（T006 会话竞争规则 + T003 字节入口）：
//   beginImport(store) → 异步读取文件字节 → importCaseBytes(bytes, store)
// 读取开始时捕获 sessionId + dataRevision；读完后解析失败则当前案例
// 原样保留（本次捕获不消耗，用户可换文件重试）；解析成功后走
// completeImport，捕获与当前会话不一致时拒收（state-changed），
// 当前会话原样保留并提示重新导入。
// 保存流程：saveCaseFile 先调 validateCase；无效草稿不得导出为可恢复
// 的 Case JSON，返回的错误带具体 path，编辑内容保留在编辑区。
// 导出流程：一次导出只调一次 checkExport，拿到同一份不可变快照，
// 再由两个报告函数生成；不拼接旧报告缓存和新表头。
// 删除只清应用状态（T006 clearStore），不承诺抹掉已下载或复制的文件；
// 下载 URL 的撤销由 DownloadUrlRegistry 负责，下载结束与清空时调用
// revokeAll 撤销不再使用的 URL。

import { validateCase } from "../core/validate.js";
import { parseCaseBytes, serializeCase } from "./case-json.js";
import { makeAnalysisJSON } from "./analysis-json.js";
import { makeAnalysisReport } from "./report-md.js";
import type { ErrorCode, Result } from "../domain/types.js";
import {
  beginImport,
  completeImport,
  type ImportCompletion,
  type SessionStore,
} from "../state/session.js";
import { checkExport, getDoc } from "../state/selectors.js";

/** 可下载文件的描述：内容 + 文件名 + MIME 类型；实际下载由 T010 接线。 */
export interface DownloadFile {
  readonly filename: string;
  readonly text: string;
  readonly mimeType: string;
}

export interface ImportError {
  readonly code: ErrorCode;
  readonly path: string;
  readonly message: string;
}

/** importCaseBytes 的结果：解析失败时 store 原样保留且不消耗导入捕获。 */
export type CaseImportResult =
  | ImportCompletion
  | { applied: false; store: SessionStore; error: ImportError };

// ---------------------------------------------------------------------------
// 保存当前矩阵（不要求先分析；无效草稿不得保存）
// ---------------------------------------------------------------------------

/**
 * 保存当前矩阵为 Case JSON。先调 validateCase：无效草稿返回错误
 * （带具体 path，调用方保留编辑内容并定位错误字段），不产生文件；
 * 有效矩阵即使未分析也可保存。
 */
export function saveCaseFile(store: SessionStore): Result<DownloadFile> {
  const validated = validateCase(getDoc(store));
  if (!validated.ok) return validated as Result<DownloadFile>;
  return {
    ok: true,
    value: {
      filename: "case.json",
      text: serializeCase(validated.value),
      mimeType: "application/json",
    },
  };
}

// ---------------------------------------------------------------------------
// 导出分析报告（一次导出，一份不可变快照）
// ---------------------------------------------------------------------------

function exportFromSnapshot(
  store: SessionStore,
  build: (snapshot: {
    doc: Parameters<typeof makeAnalysisReport>[0];
    analysis: Parameters<typeof makeAnalysisReport>[1];
    selection: Parameters<typeof makeAnalysisReport>[2];
  }) => DownloadFile,
): Result<DownloadFile> {
  const snapshot = checkExport(store);
  if (!snapshot.ok) return snapshot as Result<DownloadFile>;
  return { ok: true, value: build(snapshot.value) };
}

/** 导出分析 JSON：先过 checkExport，再从同一快照生成。 */
export function exportAnalysisJSONFile(
  store: SessionStore,
): Result<DownloadFile> {
  return exportFromSnapshot(store, (snapshot) => ({
    filename: "analysis.json",
    text: makeAnalysisJSON(snapshot.doc, snapshot.analysis, snapshot.selection),
    mimeType: "application/json",
  }));
}

/** 导出 Markdown 报告：先过 checkExport，再从同一快照生成。 */
export function exportAnalysisMDFile(
  store: SessionStore,
): Result<DownloadFile> {
  return exportFromSnapshot(store, (snapshot) => ({
    filename: "analysis.md",
    text: makeAnalysisReport(
      snapshot.doc,
      snapshot.analysis,
      snapshot.selection,
    ),
    mimeType: "text/markdown",
  }));
}

// ---------------------------------------------------------------------------
// 导入文件字节（T003 parseCaseBytes 是唯一入口）
// ---------------------------------------------------------------------------

/**
 * 导入已读取的文件字节。解析失败（超限、损坏 UTF-8、非法 JSON、
 * 无效 schema、分析报告冒充案例）时返回错误，当前会话原样保留，
 * 本次导入捕获不消耗（用户可换文件重试）；解析成功后走
 * completeImport，按捕获一致性决定应用或拒收。
 */
export function importCaseBytes(
  bytes: Uint8Array,
  store: SessionStore,
): CaseImportResult {
  const parsed = parseCaseBytes(bytes);
  if (!parsed.ok) {
    return {
      applied: false,
      store,
      error: {
        code: parsed.error.code,
        path: parsed.error.path,
        message: parsed.error.message,
      },
    };
  }
  return completeImport(store, parsed.value);
}

/** 导入开始：捕获当前 sessionId 与 dataRevision（T006 beginImport）。 */
export function beginCaseImport(store: SessionStore): SessionStore {
  return beginImport(store);
}

// ---------------------------------------------------------------------------
// Blob URL 跟踪：下载结束与清空时撤销不再使用的 URL
// ---------------------------------------------------------------------------

export interface UrlApi {
  createObjectURL(blob: Blob): string;
  revokeObjectURL(url: string): void;
}

function defaultUrlApi(): UrlApi {
  const api = (globalThis as { URL?: UrlApi }).URL;
  if (api === undefined) {
    throw new Error("当前环境不支持 URL.createObjectURL。");
  }
  return api;
}

/**
 * 已创建的下载 URL 登记表。创建时登记，revoke / revokeAll 时撤销并
 * 移除登记；重复撤销同一 URL 是无操作。UI 在下载结束与清空时调用
 * revokeAll；不承诺抹掉已下载到别处的文件。
 */
export class DownloadUrlRegistry {
  private readonly api: UrlApi;
  private readonly urls = new Set<string>();

  constructor(api: UrlApi = defaultUrlApi()) {
    this.api = api;
  }

  create(blob: Blob): string {
    const url = this.api.createObjectURL(blob);
    this.urls.add(url);
    return url;
  }

  revoke(url: string): boolean {
    if (!this.urls.has(url)) return false;
    this.urls.delete(url);
    this.api.revokeObjectURL(url);
    return true;
  }

  revokeAll(): number {
    const count = this.urls.size;
    for (const url of this.urls) this.api.revokeObjectURL(url);
    this.urls.clear();
    return count;
  }

  get size(): number {
    return this.urls.size;
  }
}
