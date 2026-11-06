// P013 取舍台 Tradeoff Desk — E2E 主流程（T010，SPEC 1.0.0）。
//
// 对静态生产构建执行（playwright.config.ts 的 webServer 先构建再提供
// dist）。覆盖：完整样例、编辑失效、模式切换、放宽 unknown、零保留、
// 保存/导入、损坏文件、导入竞争、复制失败降级、清空、定位。
import { expect, test } from "@playwright/test";
import { promises as fs } from "node:fs";
import {
  cellSelect,
  loadAndAnalyzeSampleA,
  loadAndAnalyzeSampleB,
  waitNotice,
} from "./helpers.js";

const FIXTURES = "tests/e2e/fixtures";
const DOWNLOADS = "evidence/T010/downloads";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "取舍台 Tradeoff Desk" }),
  ).toBeVisible();
});

test("空草稿：计算不可用，顶栏按钮齐全", async ({ page }) => {
  await expect(
    page.getByRole("button", { name: "看条件结果" }),
  ).toBeDisabled();
  // FIX-T010-01 已修：空态提示句现只出现一次（InputSection 空态段），
  // 直接断言即为严格模式下的单处 guard；若重复再现，本断言会失败。
  await expect(
    page.getByText("尚无候选或条件，请添加或载入示例；计算不可用。"),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "保存矩阵" })).toBeVisible();
  await expect(page.getByRole("button", { name: "清空" })).toBeVisible();
  await expect(page.locator(".results-section")).toHaveCount(0);
});

test("完整样例 A：分组、前沿、预览对照、导出、复制、保存", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await loadAndAnalyzeSampleA(page);

  // 三类分组：按表满足 0、待核实 0、已排除 3；状态行见 §7.4。
  await expect(page.getByText("按表满足（0）")).toBeVisible();
  await expect(page.getByText("待核实（0）")).toBeVisible();
  await expect(page.getByText("已排除（3）")).toBeVisible();
  await expect(
    page.getByText("当前录入候选均有不满足项。可以补充新候选，或查看下面的取舍路线。"),
  ).toBeVisible();

  // 两类前沿分区齐全；样例 A 可能前沿 {C2}、{C3,C4}，确认前沿 {C2,C4}、{C3,C4}。
  await expect(page.getByText("尚有可能的路线（共 2 条）")).toBeVisible();
  await expect(
    page.getByText("按当前填写状态满足剩余条件的路线（共 2 条）"),
  ).toBeVisible();
  await expect(page.getByText("放宽 1 条：三十分钟内")).toBeVisible();
  // 同一路线标题会同时出现在两类前沿（{C3,C4} 既是可能路线也是确认路线），
  // 故按分区限定作用域断言。
  await expect(
    page
      .locator(".results-frontier--possible")
      .getByText("放宽 2 条：每人有实操、可导出个人作品"),
  ).toBeVisible();

  // 预览可能前沿第一条路线：已选态 + 预览对照（被放宽条件删除线标注）。
  await page
    .locator(".results-frontier--possible")
    .getByRole("button", { name: "预览这组取舍" })
    .first()
    .click();
  await expect(page.getByText("已选这条路线。")).toBeVisible();
  await expect(
    page.locator(".preview-compare s", { hasText: "三十分钟内" }),
  ).toBeVisible();
  await expect(
    page.locator(".preview-compare__relaxed"),
  ).toContainText("本次不参与筛选");

  // 导出分析 JSON：下载文件可解析，含全部结果（排除组 2 组、两类前沿各 2 条）。
  const jsonDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "导出分析 JSON" }).click();
  const jsonFile = await jsonDownload;
  expect(jsonFile.suggestedFilename()).toBe("analysis.json");
  const jsonPath = `${DOWNLOADS}/analysis-a.json`;
  await jsonFile.saveAs(jsonPath);
  const exported = JSON.parse(await fs.readFile(jsonPath, "utf8")) as {
    analysis: { exclusionGroups: unknown[]; possibleFrontier: unknown[]; confirmedFrontier: unknown[] };
  };
  expect(exported.analysis.exclusionGroups).toHaveLength(2);
  expect(exported.analysis.possibleFrontier).toHaveLength(2);
  expect(exported.analysis.confirmedFrontier).toHaveLength(2);

  // 导出分析报告 MD：含标题与全部结果。
  const mdDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "导出分析报告（MD）" }).click();
  const mdFile = await mdDownload;
  expect(mdFile.suggestedFilename()).toBe("analysis.md");
  const mdPath = `${DOWNLOADS}/analysis-a.md`;
  await mdFile.saveAs(mdPath);
  const mdText = await fs.readFile(mdPath, "utf8");
  expect(mdText).toContain("工作坊形式选择");
  expect(mdText).toContain("三十分钟内");

  // 复制说明：剪贴板可读回报告全文。
  await page.getByRole("button", { name: "复制说明" }).click();
  await expect(page.getByText("已复制说明")).toBeVisible();
  const clipboardText = await page.evaluate(() =>
    navigator.clipboard.readText(),
  );
  expect(clipboardText).toContain("工作坊形式选择");

  // 保存矩阵：下载 case.json，内容与样例 A 一致。
  const saveDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "保存矩阵" }).click();
  const saveFile = await saveDownload;
  expect(saveFile.suggestedFilename()).toBe("case.json");
  const savePath = `${DOWNLOADS}/case-a.json`;
  await saveFile.saveAs(savePath);
  const saved = JSON.parse(await fs.readFile(savePath, "utf8")) as {
    title: string;
    options: { label: string }[];
  };
  expect(saved.title).toBe("工作坊形式选择");
  expect(saved.options.map((o) => o.label)).toEqual([
    "屏幕演示",
    "结对练习",
    "账号制实验",
  ]);
});

test("编辑失效：改格后旧结果消失并提示重新计算", async ({ page }) => {
  await loadAndAnalyzeSampleA(page);
  await expect(page.locator(".results-section")).toHaveCount(1);
  // C×C1 原为不满足，改为满足：C 进入按表满足，已排除由 3 变 2。
  await cellSelect(page, "账号制实验", "无需参与者登录").selectOption("pass");
  await expect(page.getByText("条件已变，请重新计算")).toBeVisible();
  await expect(page.locator(".results-section")).toHaveCount(0);
  await expect(page.locator(".app-export")).toHaveCount(0);
  // 重新计算后结果恢复：按表满足 1、已排除 2。
  await page.getByRole("button", { name: "看条件结果" }).click();
  await expect(page.getByText("按表满足（1）")).toBeVisible();
  await expect(page.getByText("已排除（2）")).toBeVisible();
});

test("模式切换：C2 改为不可协商后前沿不再含放宽 C2 的路线", async ({
  page,
}) => {
  await loadAndAnalyzeSampleA(page);
  await expect(page.getByText("放宽 1 条：三十分钟内")).toBeVisible();
  await page.getByLabel("条件 C2 的模式").selectOption("locked");
  await expect(page.getByText("条件已变，请重新计算")).toBeVisible();
  await page.getByRole("button", { name: "看条件结果" }).click();
  await expect(page.getByText("放宽 1 条：三十分钟内")).toHaveCount(0);
  await expect(
    page
      .locator(".results-frontier--possible")
      .getByText("放宽 2 条：每人有实操、可导出个人作品"),
  ).toBeVisible();
});

test("放宽 unknown：样例 B 可能前沿含空移除路线，确认路线注明未核实", async ({
  page,
}) => {
  await loadAndAnalyzeSampleB(page);
  // B 的 C2 由不满足改为未知：可能前沿含“无需先放宽”。
  await expect(page.getByText("无需先放宽")).toBeVisible();
  // 预览确认路线 {C2,C4}：C2 原先未知，须注明取消不代表核实。
  // “原先未知：结对练习”与“取消要求并不代表核实该事实”在多条路线卡片
  // 里都会出现，故限定在第一条确认路线卡片内断言。
  const confirmed = page.locator(".results-frontier--confirmed");
  const firstConfirmedRoute = confirmed.locator("article").first();
  await confirmed
    .getByRole("button", { name: "预览这组取舍" })
    .first()
    .click();
  await expect(
    firstConfirmedRoute.getByText("原先未知：结对练习").first(),
  ).toBeVisible();
  await expect(
    firstConfirmedRoute.getByText("取消要求并不代表核实该事实。"),
  ).toBeVisible();
  await expect(
    page.getByText("该条件原先未知，本次取消要求，事实仍未核实"),
  ).toBeVisible();
});

test("零保留：单条件单方案，放宽全部后保留条件 0 条", async ({ page }) => {
  await page.getByLabel("选择的标题").fill("单条件测试");
  await page.getByLabel("新方案名称").fill("方案甲");
  await page.getByRole("button", { name: "添加方案" }).click();
  await page.getByLabel("新条件名称").fill("条件甲");
  await page.getByRole("button", { name: "添加条件" }).click();
  await page.getByLabel("条件 C1 的模式").selectOption("negotiable");
  await cellSelect(page, "方案甲", "条件甲").selectOption("fail");
  await page.getByRole("button", { name: "看条件结果" }).click();
  // 单条件单方案：两类前沿各含同一条 {C1} 路线，按分区断言。
  await expect(
    page
      .locator(".results-frontier--possible")
      .getByText("放宽 1 条：条件甲"),
  ).toBeVisible();
  await page
    .locator(".results-frontier--possible")
    .getByRole("button", { name: "预览这组取舍" })
    .first()
    .click();
  await expect(
    page.getByText("保留条件0条，当前没有剩余检查条件。").first(),
  ).toBeVisible();
  await expect(
    page.locator(".preview-compare s", { hasText: "条件甲" }),
  ).toBeVisible();
});

test("保存/导入往返：下载的 case.json 可重新导入恢复矩阵", async ({
  page,
}) => {
  await loadAndAnalyzeSampleA(page);
  const saveDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "保存矩阵" }).click();
  const saveFile = await saveDownload;
  const savePath = `${DOWNLOADS}/case-roundtrip.json`;
  await saveFile.saveAs(savePath);

  // 清空后回到空表，再导入刚才保存的文件。
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "清空" }).click();
  await expect(
    page.getByText("尚无候选或条件，请添加或载入示例；计算不可用。"),
  ).toBeVisible();
  await page.setInputFiles("#app-import-file", savePath);
  // 保存/清空的旧通知仍在：用轮询等导入通知覆盖它，不要读旧文案。
  await expect(page.locator(".app-notice")).toContainText(
    "已导入「工作坊形式选择」",
  );
  await expect(page.getByLabel("选择的标题")).toHaveValue("工作坊形式选择");
  await page.getByRole("button", { name: "看条件结果" }).click();
  await expect(page.getByText("已排除（3）")).toBeVisible();
});

test("导入拒绝：损坏、超限、无效 UTF-8、分析报告冒充案例均保留当前矩阵", async ({
  page,
}) => {
  await loadAndAnalyzeSampleA(page);
  const badFiles = [
    `${FIXTURES}/corrupt.json`,
    `${FIXTURES}/over-limit-case.json`,
    `${FIXTURES}/invalid-utf8.bin`,
    `${FIXTURES}/analysis.json`,
  ];
  for (const badFile of badFiles) {
    const notice = page.locator(".app-notice");
    // textContent() 在元素不存在时会等满超时：先 count() 判定是否存在。
    const prev =
      (await notice.count()) > 0 ? await notice.textContent() : null;
    await page.setInputFiles("#app-import-file", badFile);
    // 等通知文本变化（不是上一条旧文案），再断言本次导入确实被拒。
    await page.waitForFunction(
      (prevText) => {
        const el = document.querySelector(".app-notice");
        return el !== null && el.textContent !== prevText;
      },
      prev,
      { timeout: 5000 },
    );
    expect((await notice.textContent()) ?? "").toContain("导入失败");
    // 当前矩阵未被覆盖：标题与结果都在。
    await expect(page.getByLabel("选择的标题")).toHaveValue(
      "工作坊形式选择",
    );
    await expect(page.getByText("已排除（3）")).toBeVisible();
  }
});

test("导入竞争：读取未完成时新导入取代旧导入，旧导入被拒收", async ({
  page,
}) => {
  // 文件读取是异步的，真实读取都在 1ms 内完成，竞态窗口不可观测；
  // 本测试用 addInitScript 把第一个文件的 arrayBuffer 延迟 500ms，
  // 只是把窗口放大到可观测，竞态语义本身由会话层保证
  // （见 tests/unit/import-race.test.ts 的 8 个确定性测试）。
  await page.addInitScript(() => {
    const orig = Blob.prototype.arrayBuffer;
    let delayed = false;
    Blob.prototype.arrayBuffer = async function (
      this: Blob,
    ): Promise<ArrayBuffer> {
      const buf = await orig.call(this);
      if (!delayed && buf.byteLength > 1000) {
        delayed = true;
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
      return buf;
    };
  });
  await page.goto("/");
  // 先选大文件（读取被延迟），紧接着选小文件（立即读完并应用）；
  // 大文件读完时已无进行中的导入，应被拒收。
  await page.setInputFiles("#app-import-file", `${FIXTURES}/large-valid-case.json`);
  await page.setInputFiles("#app-import-file", `${FIXTURES}/valid-case.json`);
  // 第一条通知（小文件已导入）会被第二条（大文件被拒收）覆盖；等覆盖发生。
  await expect(page.locator(".app-notice")).toContainText(
    "已被更新的导入取代",
  );
  await expect(page.getByLabel("选择的标题")).toHaveValue("导入测试案例");
});

test("复制失败降级：剪贴板写入被拒时展示可全选文本与下载", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async () => {
          throw new Error("denied");
        },
      },
      configurable: true,
    });
  });
  await page.goto("/");
  await loadAndAnalyzeSampleA(page);
  await page.getByRole("button", { name: "复制说明" }).click();
  await expect(page.getByText("复制失败，未写入剪贴板。")).toBeVisible();
  const fallback = page.getByLabel("报告全文，可全选复制");
  await expect(fallback).toBeVisible();
  await expect(fallback).toContainText("工作坊形式选择");
  const mdDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "下载 analysis.md" }).click();
  const mdFile = await mdDownload;
  expect(mdFile.suggestedFilename()).toBe("analysis.md");
});

test("清空：有数据时确认一次，确认后回到空表", async ({ page }) => {
  await loadAndAnalyzeSampleA(page);
  page.once("dialog", (dialog) => {
    expect(dialog.type()).toBe("confirm");
    dialog.accept();
  });
  await page.getByRole("button", { name: "清空" }).click();
  await expect(
    page.getByText("尚无候选或条件，请添加或载入示例；计算不可用。"),
  ).toBeVisible();
  await expect(page.locator(".results-section")).toHaveCount(0);
  await expect(page.locator(".app-notice")).toContainText("已清空");
});

test("定位：点击失败原因定位到矩阵中对应条件并高亮", async ({ page }) => {
  await loadAndAnalyzeSampleA(page);
  await page
    .getByRole("button", { name: "定位条件「每人有实操」" })
    .first()
    .click();
  expect(await waitNotice(page)).toContain("已定位到条件「每人有实操」");
  const highlighted = page.locator(".app-locate-highlight");
  await expect(highlighted.first()).toBeVisible();
  await expect(highlighted.first()).toContainText("每人有实操");
});
