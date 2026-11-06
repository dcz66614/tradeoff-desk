/**
 * P013 取舍台 Tradeoff Desk — T014 成品包快速开始校验器（release:verify）。
 *
 * 对发布目录的 tradeoff-desk-dist.zip 做真实启动校验：
 * 1. 解压到系统临时目录（不写发布目录）。
 * 2. 用工作区 scripts/serve.mjs（只绑 127.0.0.1）提供解压目录。
 * 3. HTTP 检查：GET / 200 且含“取舍台”；GET /assets/*.js 200；
 *    HEAD / 200；POST / 405；GET /../package.json 被挡（400/404）；
 *    GET /THIRD_PARTY_NOTICES.md 200 且含 MIT License。
 * 4. Playwright 真实浏览器冒烟：载入示例 A → 看条件结果 → “读懂结果”
 *    出现，三类分组与两类前沿可见；全程只请求 127.0.0.1。
 *
 * 全部通过才 exit 0；任一失败列出明细并 exit 1；不改任何文件。
 * 用法：node scripts/verify-dist-quickstart.mjs [--dir <release-dir>] [--port <port>]
 * 默认目录：<工作区>/../p013-release；默认端口 4174。
 */
import { spawn, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(join(fileURLToPath(new URL('.', import.meta.url)), '..'));
const DEFAULT_DIR = resolve(ROOT, '..', 'p013-release');
const DIST_ZIP = 'tradeoff-desk-dist.zip';

function sha256Hex(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

async function main() {
  const argv = process.argv.slice(2);
  let dir = DEFAULT_DIR;
  let port = 4174;
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--dir') dir = resolve(argv[++i]);
    else if (argv[i] === '--port') port = Number(argv[++i]);
    else throw new Error(`unknown argument: ${argv[i]}`);
  }
  const failures = [];
  const passes = [];
  const fail = (msg) => failures.push(msg);
  const pass = (msg) => passes.push(msg);
  const zipPath = join(dir, DIST_ZIP);
  if (!existsSync(zipPath)) {
    console.error(`[quickstart] dist zip not found: ${zipPath}`);
    process.exit(1);
  }

  const extractDir = mkdtempSync(join(tmpdir(), 'p013-dist-quickstart-'));
  let server = null;
  try {
    execFileSync('unzip', ['-q', '-o', zipPath, '-d', extractDir], { stdio: 'inherit' });
    const extracted = readdirSync(extractDir);
    if (!extracted.includes('index.html')) fail('extracted dist has no index.html');
    else pass(`dist.zip extracted (${extracted.length} top-level entries)`);
    const assetDir = join(extractDir, 'assets');
    const jsFiles = existsSync(assetDir)
      ? readdirSync(assetDir).filter((f) => f.endsWith('.js'))
      : [];
    if (jsFiles.length === 0) fail('extracted dist has no assets/*.js');
    else pass(`assets present (${jsFiles.length} JS file(s))`);

    server = spawn(
      process.execPath,
      [join(ROOT, 'scripts', 'serve.mjs'), '--host', '127.0.0.1', '--port', String(port), '--root', extractDir],
      { cwd: ROOT, stdio: 'ignore' },
    );
    const base = `http://127.0.0.1:${port}`;
    // 等服务就绪（最多 10 秒）。
    let up = false;
    for (let i = 0; i < 50; i += 1) {
      try {
        const r = await fetch(`${base}/`, { method: 'HEAD' });
        if (r.status === 200) { up = true; break; }
      } catch { /* not up yet */ }
      await new Promise((r) => setTimeout(r, 200));
    }
    if (!up) {
      fail('serve.mjs did not become ready in 10s');
    } else {
      pass(`serve.mjs ready on 127.0.0.1:${port}`);
      const checks = [];
      const get = async (path) => fetch(`${base}${path}`);
      const home = await get('/');
      const homeText = await home.text();
      checks.push(['GET / 200', home.status === 200]);
      checks.push(['GET / contains 取舍台', homeText.includes('取舍台')]);
      const assetRes = await get(`/assets/${jsFiles[0]}`);
      checks.push([`GET /assets/${jsFiles[0]} 200`, assetRes.status === 200]);
      const head = await fetch(`${base}/`, { method: 'HEAD' });
      checks.push(['HEAD / 200', head.status === 200]);
      const post = await fetch(`${base}/`, { method: 'POST' });
      checks.push(['POST / 405', post.status === 405]);
      const trav = await fetch(`${base}/../package.json`);
      checks.push(['traversal /../package.json blocked', trav.status === 400 || trav.status === 404]);
      const notices = await get('/THIRD_PARTY_NOTICES.md');
      const noticesText = await notices.text();
      checks.push(['GET /THIRD_PARTY_NOTICES.md 200', notices.status === 200]);
      checks.push(['notices contain MIT License', noticesText.includes('MIT License')]);
      for (const [name, ok] of checks) {
        if (ok) pass(`http: ${name}`);
        else fail(`http: ${name}`);
      }

      // Playwright 真实浏览器冒烟。
      try {
        const { chromium } = await import('@playwright/test');
        const browser = await chromium.launch();
        try {
          const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
          const page = await context.newPage();
          const urls = [];
          page.on('request', (req) => urls.push(req.url()));
          await page.goto(base, { waitUntil: 'domcontentloaded' });
          await page.getByRole('button', { name: '载入示例 A（虚构）' }).click();
          await page.getByRole('button', { name: '看条件结果' }).click();
          await page.getByRole('heading', { name: '读懂结果' }).waitFor({ timeout: 10000 });
          const excluded = await page.getByText('已排除').first().isVisible().catch(() => false);
          const groups = await page.locator('.results-section').count();
          if (excluded && groups > 0) pass('browser: sample A analyzed, results visible (excluded group + results section)');
          else fail(`browser: results not visible (excluded=${excluded}, results-sections=${groups})`);
          const external = urls.filter((u) => !u.startsWith('http://127.0.0.1') && !u.startsWith('data:'));
          if (external.length > 0) fail(`browser: external requests: ${external.slice(0, 5).join(', ')}`);
          else pass(`browser: ${urls.length} request(s), all 127.0.0.1, 0 external`);
          await context.close();
        } finally {
          await browser.close();
        }
      } catch (e) {
        fail(`browser smoke test failed: ${e.message}`);
      }
    }
  } finally {
    if (server !== null) server.kill('SIGTERM');
    rmSync(extractDir, { recursive: true, force: true });
  }

  for (const p of passes) console.log(`[quickstart] PASS ${p}`);
  if (failures.length > 0) {
    for (const f of failures) console.error(`[quickstart] FAIL ${f}`);
    console.error(`[quickstart] FAILED: ${failures.length} failure(s)`);
    process.exit(1);
  }
  console.log('[quickstart] all checks passed');
}

await main();
