// P013 取舍台 Tradeoff Desk — 本地隐私核验（T011，SPEC 1.0.0）。
//
// 来源：PROJECT_BOOK.md §12.2、§14、IMPLEMENTATION_PLAN.md §19。
// 核验内容（对静态生产构建执行，与其他 E2E 同一配置、同一 webServer）：
//   1. 完整流程（打开、载入样例 A、分析、导出 JSON、导出 MD、保存矩阵）
//      中除本地静态资源外无任何外部网络请求。
//   2. 不使用 localStorage、sessionStorage、IndexedDB，不注册
//      Service Worker 持久化案例。
//   3. 刷新后内容丢失（无自动恢复）；清空后回到空表，刷新后仍为空。
// 注意：本文件属 T011 独占（T010 交接），只断言隐私行为，不复测业务逻辑。
import { expect, test } from "@playwright/test";
import { loadAndAnalyzeSampleA } from "./helpers.js";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "取舍台 Tradeoff Desk" }),
  ).toBeVisible();
});

test("完整流程无外部请求：只请求本地静态资源", async ({ page }) => {
  // 监听器必须在页面加载前挂上（beforeEach 已做过一次 goto，本用例重新加载）。
  const urls: string[] = [];
  page.on("request", (request) => urls.push(request.url()));
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "取舍台 Tradeoff Desk" }),
  ).toBeVisible();
  await loadAndAnalyzeSampleA(page);

  // 导出分析 JSON 与 MD、保存矩阵：下载本身不产生页面请求，但触发下载。
  const jsonDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "导出分析 JSON" }).click();
  await jsonDownload;
  const mdDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "导出分析报告（MD）" }).click();
  await mdDownload;
  const saveDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "保存矩阵" }).click();
  await saveDownload;

  expect(urls.length).toBeGreaterThan(0);
  for (const url of urls) {
    expect(
      url,
      `unexpected non-local request: ${url}`,
    ).toMatch(/^http:\/\/127\.0\.0\.1:4173\//);
  }
});

test("不使用浏览器持久存储，不注册 Service Worker", async ({ page }) => {
  await loadAndAnalyzeSampleA(page);
  const storage = await page.evaluate(async () => ({
    localStorageLength: localStorage.length,
    sessionStorageLength: sessionStorage.length,
    indexedDBDatabases: (await indexedDB.databases()).map((d) => d.name),
    serviceWorkerRegistrations: (await navigator.serviceWorker.getRegistrations()).length,
  }));
  expect(storage.localStorageLength).toBe(0);
  expect(storage.sessionStorageLength).toBe(0);
  expect(storage.indexedDBDatabases).toEqual([]);
  expect(storage.serviceWorkerRegistrations).toBe(0);
});

test("刷新后内容丢失：无自动恢复", async ({ page }) => {
  await loadAndAnalyzeSampleA(page);
  await expect(page.getByText("已排除（3）")).toBeVisible();
  await page.reload();
  await expect(
    page.getByText("尚无候选或条件，请添加或载入示例；计算不可用。"),
  ).toBeVisible();
  await expect(page.locator(".results-section")).toHaveCount(0);
});

test("清空后回到空表且无残留，刷新后仍为空", async ({ page }) => {
  await loadAndAnalyzeSampleA(page);
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "清空" }).click();
  await expect(
    page.getByText("尚无候选或条件，请添加或载入示例；计算不可用。"),
  ).toBeVisible();
  await expect(page.locator(".results-section")).toHaveCount(0);
  const storage = await page.evaluate(async () => ({
    localStorageLength: localStorage.length,
    sessionStorageLength: sessionStorage.length,
    indexedDBDatabases: (await indexedDB.databases()).map((d) => d.name),
  }));
  expect(storage.localStorageLength).toBe(0);
  expect(storage.sessionStorageLength).toBe(0);
  expect(storage.indexedDBDatabases).toEqual([]);
  await page.reload();
  await expect(
    page.getByText("尚无候选或条件，请添加或载入示例；计算不可用。"),
  ).toBeVisible();
});
