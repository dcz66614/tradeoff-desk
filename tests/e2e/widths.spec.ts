// P013 取舍台 Tradeoff Desk — E2E 三种宽度截图（T010，SPEC 1.0.0）。
//
// 项目书 §7.1：1280×800 是必须验证的桌面尺寸；1024 宽允许表格滚动；
// 390 宽改为每方案纵向卡片。截图存 evidence/T010/screenshots/，
// 由 T014 归档到 Drive 07_evidence。
import { expect, test } from "@playwright/test";
import { cellSelect, loadAndAnalyzeSampleA } from "./helpers.js";

const SHOTS = "evidence/T010/screenshots";

test("1280×800：矩阵表格可见，分析后结果完整", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  await loadAndAnalyzeSampleA(page);
  await expect(page.locator(".matrix-table")).toBeVisible();
  await expect(page.getByText("已排除（3）")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/width-1280x800.png`, fullPage: true });
});

test("粘性顶栏：滚动后标题与保存/导入/清空仍在视口顶部", async ({
  page,
}) => {
  // §7.1 要求顶栏持续显示。注意：fullPage 拼接截图会把 sticky 元素画到
  // 错误位置（已知拼接 artifact），故本项用视口截图验证真实行为。
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  await loadAndAnalyzeSampleA(page);
  await page.evaluate(() => window.scrollTo(0, 1500));
  await page.waitForTimeout(300);
  const box = await page.locator(".app-topbar").boundingBox();
  expect(box).not.toBeNull();
  expect(Math.abs((box as { y: number }).y)).toBeLessThanOrEqual(1);
  await page.screenshot({ path: `${SHOTS}/sticky-header-scrolled.png` });
});

test("1024×768：表格可横向滚动，结果完整", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto("/");
  await loadAndAnalyzeSampleA(page);
  await expect(page.locator(".matrix-table")).toBeVisible();
  await expect(page.getByText("已排除（3）")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/width-1024.png`, fullPage: true });
});

test("390×844：每方案纵向卡片，表格隐藏，数据含义相同", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "载入示例 A（虚构）" }).click();
  // 窄屏下卡片与表格各渲染一次同一格子：卡片里的 select 值与样例一致。
  await expect(
    cellSelect(page, "屏幕演示", "每人有实操"),
  ).toHaveValue("fail");
  await expect(page.locator(".matrix-table")).toBeHidden();
  await expect(page.locator(".matrix-cards")).toBeVisible();
  await page.getByRole("button", { name: "看条件结果" }).click();
  await expect(page.getByText("已排除（3）")).toBeVisible();
  await expect(page.getByText("放宽 1 条：三十分钟内")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/width-390.png`, fullPage: true });
});
