// P013 取舍台 Tradeoff Desk — E2E 共享辅助（T010，SPEC 1.0.0）。
//
// 注意：矩阵在宽屏渲染为表格（.matrix-table），在 ≤600px 渲染为每方案
// 卡片（.matrix-cards），同一格子在两种呈现中各有一个 select；按可访问
// 名称定位时会命中两处，故本文件按当前视口宽度限定作用域。
import type { Page } from "@playwright/test";

export const EVIDENCE_DIR = "evidence/T010";

/** 当前视口的矩阵作用域：≤600px 为卡片，否则为表格。 */
export function matrixScope(page: Page): string {
  const width = page.viewportSize()?.width ?? 1280;
  return width <= 600 ? ".matrix-cards" : ".matrix-table";
}

/** 指定格子的三态 select（按方案名 × 条件名定位）。 */
export function cellSelect(page: Page, optionLabel: string, conditionLabel: string) {
  return page.locator(
    `${matrixScope(page)} select[aria-label="方案「${optionLabel}」× 条件「${conditionLabel}」的状态"]`,
  );
}

/** 载入虚构样例 A 并分析，停在结果页。 */
export async function loadAndAnalyzeSampleA(page: Page): Promise<void> {
  await page.getByRole("button", { name: "载入示例 A（虚构）" }).click();
  await page.getByRole("button", { name: "看条件结果" }).click();
  await page.getByRole("heading", { name: "读懂结果" }).waitFor();
}

/** 载入虚构样例 B 并分析，停在结果页。 */
export async function loadAndAnalyzeSampleB(page: Page): Promise<void> {
  await page.getByRole("button", { name: "载入示例 B（虚构）" }).click();
  await page.getByRole("button", { name: "看条件结果" }).click();
  await page.getByRole("heading", { name: "读懂结果" }).waitFor();
}

/** 等待通知条出现并返回其文本。 */
export async function waitNotice(page: Page): Promise<string> {
  const notice = page.locator(".app-notice");
  await notice.waitFor();
  return (await notice.textContent()) ?? "";
}
