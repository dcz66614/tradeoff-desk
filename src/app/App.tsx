// P013 取舍台 Tradeoff Desk — App 集成（T010，SPEC 1.0.0）
//
// 来源：PROJECT_BOOK.md §5、§7.1、§7.4、IMPLEMENTATION_PLAN.md §18。
// 单页三段：录入条件（T007 InputSection）→ 读懂结果 / 比较取舍
// （T008 ResultsSection）→ 导出与复制（T009）。顶部持续显示标题、
// 保存矩阵、导入案例、清空按钮；主文案与数据说明由 InputSection 渲染，
// 本文件不重复写第二份，避免同一文案出现两次。
//
// 集成不增加产品功能、不改 core / 金标准 / 会话状态：全部数据变更都经
// T006 applyAction，导入导出都经 T009 的协调函数，复制失败降级按 T009
// 的返回值一次性展示。定位（T008 CandidateGroups 的原因按钮）由本层
// 接线：滚动到矩阵中对应条件并高亮 3 秒，不改任何输入组件文件。
import { useRef, useState, type ChangeEvent } from "react";
import {
  applyAction,
  type ActionResult,
  type SessionAction,
} from "../state/actions.js";
import {
  createEmptyStore,
  type SessionStore,
} from "../state/session.js";
import {
  getAnalysis,
  getDoc,
  getSelection,
  isAnalyzed,
} from "../state/selectors.js";
import { InputSection } from "../components/input/index.js";
import { ResultsSection } from "../components/results/index.js";
import { copyReportText } from "../io/clipboard.js";
import {
  DownloadUrlRegistry,
  exportAnalysisJSONFile,
  exportAnalysisMDFile,
  importCaseBytes,
  saveCaseFile,
} from "../io/files.js";
import type { Selection } from "../domain/types.js";
import { PreviewCompare } from "./PreviewCompare.js";
import "../styles/app.css";

type Notice = { kind: "info" | "error"; text: string };

function hasData(store: SessionStore): boolean {
  const doc = getDoc(store);
  return (
    doc.title.trim() !== "" ||
    doc.options.length > 0 ||
    doc.conditions.length > 0
  );
}

export function App() {
  const [store, setStore] = useState<SessionStore>(() => createEmptyStore());
  // 异步导入读取期间仍需读到最新会话：用 ref 镜像 state。
  const storeRef = useRef(store);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [copyFallback, setCopyFallback] = useState<{
    text: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const registryRef = useRef<DownloadUrlRegistry | null>(null);
  const highlightTimerRef = useRef<number | null>(null);

  const registry = (): DownloadUrlRegistry => {
    if (registryRef.current === null) {
      registryRef.current = new DownloadUrlRegistry();
    }
    return registryRef.current;
  };

  /** 分发一次会话操作并同步 state 与 ref；返回结果供调用方展示错误。 */
  const dispatch = (action: SessionAction): ActionResult => {
    const result = applyAction(storeRef.current, action);
    storeRef.current = result.store;
    setStore(result.store);
    return result;
  };

  const handleAction = (action: SessionAction): void => {
    const result = dispatch(action);
    if (result.outcome.kind === "error") {
      setNotice({
        kind: "error",
        text: `操作失败：${result.outcome.error.message}`,
      });
    }
  };

  /** 触发一次文件下载；下载开始后 2 秒撤销该 Blob URL。 */
  const downloadFile = (
    filename: string,
    text: string,
    mimeType: string,
  ): void => {
    const blob = new Blob([text], { type: mimeType });
    const url = registry().create(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => {
      registry().revoke(url);
    }, 2000);
  };

  const handleSave = (): void => {
    const result = saveCaseFile(storeRef.current);
    if (!result.ok) {
      // 无效草稿不得保存为 Case JSON：保留编辑内容，定位错误字段。
      setNotice({
        kind: "error",
        text: `保存失败：${result.error.message}（${result.error.path}）`,
      });
      return;
    }
    downloadFile(
      result.value.filename,
      result.value.text,
      result.value.mimeType,
    );
    setNotice({ kind: "info", text: "已保存 case.json。" });
  };

  const handleFileChange = async (
    event: ChangeEvent<HTMLInputElement>,
  ): Promise<void> => {
    const file = event.target.files?.[0];
    // 清空选择值，同一文件之后仍可再次选择。
    event.target.value = "";
    if (file === undefined) return;
    // 读取开始时捕获 sessionId + dataRevision；读完后按捕获一致性决定
    // 应用或拒收（T006 冻结语义，T009 importCaseBytes）。
    dispatch({ op: "beginImport", file: file.name });
    const bytes = new Uint8Array(await file.arrayBuffer());
    const result = importCaseBytes(bytes, storeRef.current);
    if ("error" in result) {
      // 解析失败：当前案例原样保留，本次导入捕获不消耗，可换文件重试。
      setNotice({
        kind: "error",
        text: `导入失败：${result.error.message}（${result.error.path}），当前内容未变。`,
      });
      return;
    }
    storeRef.current = result.store;
    setStore(result.store);
    if (result.applied) {
      const title = getDoc(result.store).title;
      setNotice({
        kind: "info",
        text: `已导入${title === "" ? "未命名选择" : `「${title}」`}。`,
      });
    } else if (result.notice === "state-changed") {
      setNotice({
        kind: "error",
        text: "导入期间内容已变化，本次导入未应用，请重新导入。",
      });
    } else {
      setNotice({
        kind: "info",
        text: "该导入已被更新的导入取代，未应用。",
      });
    }
  };

  const handleClear = (): void => {
    if (hasData(storeRef.current)) {
      // 有数据时确认一次（PROJECT_BOOK §7.4）；确认后只清应用状态，
      // 不承诺抹掉已经下载或复制到别处的文件。
      const confirmed = window.confirm(
        "确定清空当前内容吗？清空后回到空表，已下载或复制的文件不受影响。",
      );
      if (!confirmed) return;
    }
    dispatch({ op: "clear" });
    registry().revokeAll();
    setCopyFallback(null);
    setNotice({ kind: "info", text: "已清空，回到空表。" });
  };

  const handleExportJSON = (): void => {
    const result = exportAnalysisJSONFile(storeRef.current);
    if (!result.ok) {
      setNotice({
        kind: "error",
        text: `导出失败：${result.error.message}`,
      });
      return;
    }
    downloadFile(
      result.value.filename,
      result.value.text,
      result.value.mimeType,
    );
    setNotice({ kind: "info", text: "已导出 analysis.json。" });
  };

  const handleExportMD = (): void => {
    const result = exportAnalysisMDFile(storeRef.current);
    if (!result.ok) {
      setNotice({
        kind: "error",
        text: `导出失败：${result.error.message}`,
      });
      return;
    }
    downloadFile(
      result.value.filename,
      result.value.text,
      result.value.mimeType,
    );
    setNotice({ kind: "info", text: "已导出 analysis.md。" });
  };

  const handleCopy = async (): Promise<void> => {
    const exported = exportAnalysisMDFile(storeRef.current);
    if (!exported.ok) {
      setNotice({
        kind: "error",
        text: `复制失败：${exported.error.message}`,
      });
      return;
    }
    const text = exported.value.text;
    const outcome = await copyReportText(text);
    if (outcome.ok) {
      setCopyFallback(null);
      setNotice({
        kind: "info",
        text: "已复制说明，可粘贴到正在使用的助手继续讨论。",
      });
      return;
    }
    // 复制失败不显示成功：一次性展示可全选文本与下载，不循环弹窗。
    setCopyFallback({ text });
    setNotice({
      kind: "error",
      text: "复制失败，未写入剪贴板。下面是报告全文，可手动全选复制或下载。",
    });
  };

  const handleSelectRoute = (selection: NonNullable<Selection>): void => {
    const result = dispatch({
      op: "selectRoute",
      frontier: selection.frontier,
      relaxedConditionIds: selection.relaxedConditionIds,
    });
    if (result.outcome.kind === "error") {
      setNotice({
        kind: "error",
        text: `选择路线失败：${result.outcome.error.message}`,
      });
    }
  };

  /** 定位条件：滚动到矩阵中对应条件并高亮 3 秒；不改任何输入组件。 */
  const handleLocateCondition = (conditionId: string): void => {
    const doc = getDoc(storeRef.current);
    const label =
      doc.conditions.find((c) => c.id === conditionId)?.label ?? conditionId;
    document
      .querySelectorAll(".app-locate-highlight")
      .forEach((el) => el.classList.remove("app-locate-highlight"));
    const candidates: Element[] = [
      ...document.querySelectorAll(".matrix-table thead th"),
      ...document.querySelectorAll(".option-card__condition"),
    ];
    const matches = candidates.filter((el) =>
      el.textContent?.includes(label),
    );
    // 只高亮当前可见的元素（窄屏时表格隐藏，卡片可见；反之亦然）。
    const visible = matches.filter((el) => el.getClientRects().length > 0);
    const targets = visible.length > 0 ? visible : matches;
    targets.forEach((el) => el.classList.add("app-locate-highlight"));
    if (targets.length > 0) {
      targets[0].scrollIntoView({ block: "nearest" });
    } else {
      document
        .querySelector(".input-section")
        ?.scrollIntoView({ block: "start" });
    }
    setNotice({ kind: "info", text: `已定位到条件「${label}」。` });
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      document
        .querySelectorAll(".app-locate-highlight")
        .forEach((el) => el.classList.remove("app-locate-highlight"));
    }, 3000);
  };

  const doc = getDoc(store);
  const analysis = getAnalysis(store);
  const selection = getSelection(store);
  const analyzed = isAnalyzed(store) && analysis !== null;

  return (
    <main>
      <header className="app-topbar">
        <h1>取舍台 Tradeoff Desk</h1>
        <div className="app-topbar__actions">
          <button type="button" onClick={handleSave}>
            保存矩阵
          </button>
          <label className="app-import-label" htmlFor="app-import-file">
            导入案例
            <input
              id="app-import-file"
              ref={fileInputRef}
              className="app-file-input"
              type="file"
              accept=".json,application/json"
              onChange={handleFileChange}
            />
          </label>
          <button type="button" onClick={handleClear}>
            清空
          </button>
        </div>
      </header>

      {notice !== null && (
        <p
          className={`app-notice${notice.kind === "error" ? " app-notice--error" : ""}`}
          role={notice.kind === "error" ? "alert" : "status"}
        >
          {notice.text}
        </p>
      )}

      <InputSection store={store} onAction={handleAction} />

      {analyzed && (
        <>
          <ResultsSection
            doc={doc}
            analysis={analysis}
            selection={selection}
            onSelectRoute={handleSelectRoute}
            onLocateCondition={handleLocateCondition}
          />
          <PreviewCompare doc={doc} analysis={analysis} selection={selection} />
          <section className="app-export" aria-label="导出与复制">
            <h2>导出与复制</h2>
            <p>
              报告只含当前分析的快照；编辑后请重新计算再导出。
            </p>
            <div className="app-export__actions">
              <button type="button" onClick={handleExportJSON}>
                导出分析 JSON
              </button>
              <button type="button" onClick={handleExportMD}>
                导出分析报告（MD）
              </button>
              <button type="button" onClick={handleCopy}>
                复制说明
              </button>
            </div>
          </section>
          {copyFallback !== null && (
            <section
              className="app-copy-fallback"
              aria-label="复制失败，可手动复制"
            >
              <h2>复制失败，可手动复制</h2>
              <p>
                剪贴板写入失败，未显示成功。你可以全选下面文本手动复制，或下载同名文件。
              </p>
              <textarea
                readOnly
                value={copyFallback.text}
                aria-label="报告全文，可全选复制"
                rows={12}
              />
              <button
                type="button"
                onClick={() => {
                  downloadFile(
                    "analysis.md",
                    copyFallback.text,
                    "text/markdown",
                  );
                }}
              >
                下载 analysis.md
              </button>
            </section>
          )}
        </>
      )}
    </main>
  );
}
