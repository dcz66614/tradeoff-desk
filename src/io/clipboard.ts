// P013 取舍台 Tradeoff Desk — 复制报告文本与降级（T009，SPEC 1.0.0）
//
// 来源：IMPLEMENTATION_PLAN.md §17。复制失败时提供可全选文本和下载 MD，
// 不循环弹窗：本函数只尝试一次剪贴板写入，失败即返回降级结果，由调用方
// 一次性展示，不重试、不循环弹提示。剪贴板 API 由调用方注入（默认取
// globalThis.navigator.clipboard），便于测试与非浏览器环境。

/** 复制结果：成功，或一次失败后携带降级材料。 */
export type CopyOutcome =
  | { ok: true }
  | {
      ok: false;
      /** "unavailable"：无剪贴板 API；"failed"：写入被拒绝或抛错。 */
      reason: "unavailable" | "failed";
      /** 降级：全文以可全选文本展示，并以同名 MD 文件提供下载。 */
      fallback: { text: string; filename: string };
    };

export interface ClipboardApi {
  writeText(text: string): Promise<void>;
}

function defaultClipboard(): ClipboardApi | null {
  const nav = (globalThis as { navigator?: { clipboard?: ClipboardApi } })
    .navigator;
  return nav?.clipboard ?? null;
}

/**
 * 复制报告文本到剪贴板（只尝试一次）。
 * - 无剪贴板 API → 立即返回降级，不抛错。
 * - 写入成功 → { ok: true }。
 * - 写入被拒绝/抛错 → 返回降级（reason "failed"），不重试。
 */
export async function copyReportText(
  text: string,
  clipboard: ClipboardApi | null = defaultClipboard(),
): Promise<CopyOutcome> {
  const fallback = { text, filename: "analysis.md" };
  if (clipboard === null) {
    return { ok: false, reason: "unavailable", fallback };
  }
  try {
    await clipboard.writeText(text);
    return { ok: true };
  } catch {
    return { ok: false, reason: "failed", fallback };
  }
}
