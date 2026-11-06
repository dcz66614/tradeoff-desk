// P013 取舍台 Tradeoff Desk — E2E 纯键盘操作（T010，SPEC 1.0.0）。
//
// 项目书 §7.2 / FR12：键盘 Tab 能完成录入，不依赖颜色、悬停或拖拽。
// 本测试全程只用键盘（Tab / 输入 / 方向键 / Enter），不点鼠标；
// 操作过程录屏存 evidence/T010/video/keyboard-1280x800.webm。
// 注意：Tab 前进用普通 for 循环逐个按（expect().toPass() 的轮询间隔
// 太慢，24 步 Tab 会在 15 秒内走不完）。
import { expect, test } from "@playwright/test";
import { promises as fs } from "node:fs";
import type { Page } from "@playwright/test";

/** 按 Tab 前进，直到焦点满足 predicate（最多 maxSteps 次）；返回是否到达。 */
async function tabUntil(
  page: Page,
  predicate: (active: {
    tag: string;
    id: string;
    label: string;
    text: string;
  }) => boolean,
  maxSteps = 40,
): Promise<boolean> {
  for (let i = 0; i < maxSteps; i++) {
    const active = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      return {
        tag: el?.tagName ?? "",
        id: el?.id ?? "",
        label: el?.getAttribute("aria-label") ?? "",
        text: el?.textContent ?? "",
      };
    });
    if (predicate(active)) return true;
    await page.keyboard.press("Tab");
  }
  return false;
}

test("纯键盘：填标题、载入示例、改格、分析，全程不点鼠标", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    recordVideo: {
      dir: "evidence/T010/video",
      size: { width: 1280, height: 800 },
    },
  });
  const page = await context.newPage();
  try {
    await page.goto("/");

    // Tab 直到标题输入框获得焦点，输入标题。
    const title = page.getByLabel("选择的标题");
    expect(await tabUntil(page, (a) => a.id === "case-title")).toBe(true);
    await expect(title).toBeFocused();
    await page.keyboard.type("键盘录入测试");
    await expect(title).toHaveValue("键盘录入测试");

    // Tab 到“载入示例 A（虚构）”按钮，回车载入。
    expect(
      await tabUntil(page, (a) => a.text.includes("载入示例 A")),
    ).toBe(true);
    await page.keyboard.press("Enter");
    await expect(title).toHaveValue("工作坊形式选择");

    // Tab 到第一格（屏幕演示 × 无需参与者登录）并用方向键改值：
    // 只认 select（删除按钮的 aria-label 也含方案名，必须排除）。
    // 原值满足（pass），按一次 ArrowDown 改为不满足（fail）。
    const firstCell = page.locator(
      '.matrix-table select[aria-label="方案「屏幕演示」× 条件「无需参与者登录」的状态"]',
    );
    expect(
      await tabUntil(
        page,
        (a) => a.tag === "SELECT" && a.label.includes("屏幕演示"),
      ),
    ).toBe(true);
    await expect(firstCell).toBeFocused();
    await expect(firstCell).toHaveValue("pass");
    await page.keyboard.press("ArrowDown");
    await expect(firstCell).toHaveValue("fail");

    // Tab 到“看条件结果”按钮，回车分析。
    expect(
      await tabUntil(page, (a) => a.text.includes("看条件结果")),
    ).toBe(true);
    await page.keyboard.press("Enter");
    await expect(page.getByText("已排除（3）")).toBeVisible();

    // 录屏文件落盘：关闭 context 后视频写入完成。
    const video = page.video();
    const videoPath = video === null ? undefined : await video.path();
    await context.close();
    if (videoPath !== undefined) {
      const stat = await fs.stat(videoPath);
      expect(stat.size).toBeGreaterThan(0);
    }
  } finally {
    await context.close().catch(() => undefined);
  }
});
