// P013 取舍台 Tradeoff Desk — 交互性能门禁运行器（T011，SPEC 1.0.0）。
//
// 来源：PROJECT_BOOK.md §12.2、IMPLEMENTATION_PLAN.md §19。
// 方法（与规格逐字对应）：
//   - 在生产构建（npm run build  freshly built dist）上测量，经本地静态
//     服务（scripts/serve.mjs，127.0.0.1:4173）提供；不测开发服务器。
//   - 三个样本各做 5 次预热、30 次正式，分别报告 P95，不合并样本稀释慢路径。
//     样本：常规样例 A（载入示例按钮）、固定 12×10 满尺寸样本
//     （tests/fixtures/property/perf-12x10.json，UI 导入）、TD07-32-groups
//     多解释路径（tests/fixtures/TD07/input-32-groups.json，UI 导入）。
//   - 计时窗口：同一 evaluate 调用内记录 performance.now() 后立即同步
//     click “看条件结果”（按钮处理函数随即开始），到结果段出现（标题
//     “读懂结果”可见）后的下一次 requestAnimationFrame；包含校验、计算
//     与首屏更新。每次迭代用全新页面（状态干净），预热与正式同一流程。
//   - P95 取 30 次排序后第 29 个（0 起下标 28），每样本均要求 ≤ 200ms；
//     不删除慢样本，不用懒计算，只测真实交互。
//   - 全部 30 个原始值与环境信息写入 evidence/T011/perf/perf-results.json；
//     任一样本 P95 超标即退出 1。
// 用法：node tests/perf/run-perf.mjs [--sample sampleA|perf12x10|td07-32]
//   默认跑全部三个样本。
import { spawn, spawnSync } from "node:child_process";
import { cpus, totalmem } from "node:os";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const DIR = dirname(fileURLToPath(import.meta.url));
const ROOT = join(DIR, "..", "..");
const PORT = 4173;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const EVIDENCE_DIR = join(ROOT, "evidence", "T011", "perf");
const P95_LIMIT_MS = 200;
const WARMUP = 5;
const MEASURED = 30;

const SAMPLES = [
  {
    id: "sampleA",
    label: "常规样例 A（3 候选 × 4 条件）",
    load: async (page) => {
      await page.getByRole("button", { name: "载入示例 A（虚构）" }).click();
      await page.getByRole("button", { name: "看条件结果" }).waitFor();
    },
  },
  {
    id: "perf12x10",
    label: "固定 12×10 满尺寸样本",
    file: join(ROOT, "tests", "fixtures", "property", "perf-12x10.json"),
    load: async (page) => {
      await page.setInputFiles("#app-import-file", join(ROOT, "tests", "fixtures", "property", "perf-12x10.json"));
      await expectNotice(page, "已导入");
    },
  },
  {
    id: "td07-32",
    label: "TD07-32-groups（32 组排除结果）",
    file: join(ROOT, "tests", "fixtures", "TD07", "input-32-groups.json"),
    load: async (page) => {
      await page.setInputFiles("#app-import-file", join(ROOT, "tests", "fixtures", "TD07", "input-32-groups.json"));
      await expectNotice(page, "已导入");
    },
  },
];

async function expectNotice(page, text) {
  await page.waitForFunction(
    (t) => {
      const el = document.querySelector(".app-notice");
      return el !== null && el.textContent !== null && el.textContent.includes(t);
    },
    text,
    { timeout: 10_000 },
  );
}

/** 单次测量：全新页面 → 载入案例 → 同步记录 t0 并点击分析 → 结果出现后一帧记 t1。 */
async function measureOnce(browser, sample) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  try {
    await page.goto(BASE_URL, { waitUntil: "load" });
    await page.getByRole("heading", { name: "取舍台 Tradeoff Desk" }).waitFor();
    await sample.load(page);
    const t0 = await page.evaluate(() => {
      const t = performance.now();
      const btn = [...document.querySelectorAll("button")].find(
        (b) => b.textContent !== null && b.textContent.trim() === "看条件结果",
      );
      if (!btn) throw new Error("analyze button not found");
      btn.click();
      return t;
    });
    await page.getByRole("heading", { name: "读懂结果" }).waitFor({ timeout: 10_000 });
    const t1 = await page.evaluate(
      () =>
        new Promise((resolve) => {
          requestAnimationFrame(() => resolve(performance.now()));
        }),
    );
    return t1 - t0;
  } finally {
    await context.close();
  }
}

async function waitForServerReady(timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    try {
      const res = await fetch(BASE_URL, { method: "GET" });
      if (res.ok || res.status === 404) return;
    } catch {
      // 未就绪，继续等。
    }
    if (Date.now() > deadline) throw new Error(`server did not become ready at ${BASE_URL}`);
    await new Promise((r) => setTimeout(r, 200));
  }
}

function percentile95(sorted) {
  return sorted[28];
}

async function main() {
  const arg = process.argv.find((a) => a.startsWith("--sample="));
  const only = arg ? arg.slice("--sample=".length) : null;
  const samples = only ? SAMPLES.filter((s) => s.id === only) : SAMPLES;
  if (samples.length === 0) {
    console.error(`unknown sample: ${only} (expected one of ${SAMPLES.map((s) => s.id).join(", ")})`);
    process.exit(2);
  }

  console.log("perf: building production dist (npm run build) …");
  const build = spawnSync("npm", ["run", "build"], { cwd: ROOT, stdio: "inherit" });
  if (build.status !== 0) {
    console.error("perf: build failed");
    process.exit(build.status ?? 1);
  }

  // 端口若已有服务在监听，明确失败，不静默复用可能过期的构建。
  try {
    const probe = await fetch(BASE_URL, { method: "GET" });
    if (probe.ok || probe.status === 404) {
      console.error(`perf: port ${PORT} already serves something; refusing to reuse it`);
      process.exit(1);
    }
  } catch {
    // 无监听，正常。
  }

  const server = spawn(
    "node",
    ["scripts/serve.mjs", "--host", "127.0.0.1", "--port", String(PORT), "--root", "dist"],
    { cwd: ROOT, stdio: "ignore" },
  );
  let browser = null;
  const results = {
    task: "T011",
    specVersion: "1.0.0",
    generatedAt: new Date().toISOString(),
    node: process.version,
    environment: {
      os: process.platform,
      cpus: cpus().length,
      totalMemMiB: Math.round(totalmem() / 1024 / 1024),
    },
    method: {
      warmup: WARMUP,
      measured: MEASURED,
      p95Rule: "sorted[28] of 30, each sample <= 200ms",
      timingWindow: "performance.now() immediately before synchronous analyze-button click, to one requestAnimationFrame after the results heading becomes visible",
      viewport: "1280x800",
      server: "scripts/serve.mjs on 127.0.0.1:4173 serving freshly built dist",
    },
    samples: {},
    pass: true,
  };
  try {
    await waitForServerReady();
    browser = await chromium.launch();
    for (const sample of samples) {
      console.log(`perf: ${sample.id} — ${WARMUP} warmup + ${MEASURED} measured …`);
      for (let i = 0; i < WARMUP; i++) {
        await measureOnce(browser, sample);
      }
      const values = [];
      for (let i = 0; i < MEASURED; i++) {
        values.push(await measureOnce(browser, sample));
      }
      const sorted = [...values].sort((a, b) => a - b);
      const p95 = percentile95(sorted);
      const pass = p95 <= P95_LIMIT_MS;
      if (!pass) results.pass = false;
      results.samples[sample.id] = {
        label: sample.label,
        values: values.map((v) => Math.round(v * 100) / 100),
        sorted: sorted.map((v) => Math.round(v * 100) / 100),
        p95: Math.round(p95 * 100) / 100,
        min: Math.round(sorted[0] * 100) / 100,
        max: Math.round(sorted[sorted.length - 1] * 100) / 100,
        limitMs: P95_LIMIT_MS,
        pass,
      };
      console.log(
        `perf: ${sample.id} p95=${p95.toFixed(2)}ms min=${sorted[0].toFixed(2)}ms max=${sorted[sorted.length - 1].toFixed(2)}ms -> ${pass ? "PASS" : "FAIL"}`,
      );
    }
  } finally {
    if (browser) await browser.close().catch(() => {});
    server.kill("SIGTERM");
  }
  mkdirSync(EVIDENCE_DIR, { recursive: true });
  writeFileSync(join(EVIDENCE_DIR, "perf-results.json"), JSON.stringify(results, null, 2) + "\n", "utf8");
  console.log(`perf: results written to evidence/T011/perf/perf-results.json — overall ${results.pass ? "PASS" : "FAIL"}`);
  process.exit(results.pass ? 0 : 1);
}

main().catch((e) => {
  console.error("perf: FAILED", e);
  process.exit(1);
});
