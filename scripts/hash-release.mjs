/**
 * P013 取舍台 Tradeoff Desk — T014 发布校验器（release:verify）。
 *
 * 对发布目录做完整一致性校验，全部通过才 exit 0；任一失败列出明细并 exit 1。
 * 校验项：
 * 1. 必需文件齐全且可读（见 REQUIRED 列表）。
 * 2. SHA256SUMS.txt：每行哈希与实际文件一致；目录内每个文件（除自身外）
 *    恰好被列出一次，无多余、无遗漏。
 * 3. SOURCE_MANIFEST.csv：每行文件在 tradeoff-desk-source.zip 内存在且字节数、
 *    SHA-256 一致；zip 内无清单外文件；两行发布包自记录与实际 zip 文件一致。
 *    （清单为 review-pack 的 5 列格式 path,bytes,sha256,commit,batch，外加
 *    末尾两行 3 列的发布包自记录。）
 * 4. DIST_MANIFEST.csv：同上，针对 tradeoff-desk-dist.zip。
 * 5. REVIEW_INDEX.md：每行文件都出现且 SHA-256 前后片段一致；引用的审查包存在。
 * 6. REVIEW_PACK_XX.md：每包内每个文件的 SHA-256 与清单一致。
 * 7. 截图：screenshots/ 至少 4 张 PNG。
 * 8. 门禁日志：VERIFY_LOG.txt 含 "verify: ALL STEPS PASSED"；TEST_LOG.txt 含
 *    499 passed；E2E_LOG.txt 含 42 passed；ORACLE_LOG.txt 含 6 passed。
 * 9. 性能：PERF_RESULTS.json pass 为 true，三样本 P95 均 ≤ 200 ms。
 * 10. 第三方许可证：THIRD_PARTY_NOTICES.md 同时存在于源码包与成品包内，
 *     两份内容逐字节一致，且含 react / react-dom MIT 通知。
 * 11. 评估与隐私：EVALUATION_REPORT.md 含 USER_VALUE_NOT_MEASURED；
 *     PRIVACY_REVIEW.md 存在。
 *
 * 注意：本脚本只校验发布目录，不改任何文件，不调用 verify / release:pack。
 * 用法：node scripts/hash-release.mjs [--dir <release-dir>]
 * 默认目录：<工作区>/../p013-release；也可用 RELEASE_DIR 环境变量指定。
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  readFileSync,
  readdirSync,
  statSync,
} from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(join(fileURLToPath(new URL('.', import.meta.url)), '..'));
const DEFAULT_DIR = resolve(ROOT, '..', 'p013-release');

const REQUIRED_FILES = [
  'tradeoff-desk-source.zip',
  'tradeoff-desk-dist.zip',
  'SOURCE_MANIFEST.csv',
  'DIST_MANIFEST.csv',
  'SHA256SUMS.txt',
  'ENVIRONMENT.md',
  'BUILD_LOG.txt',
  'TEST_LOG.txt',
  'ORACLE_LOG.txt',
  'E2E_LOG.txt',
  'PERF_LOG.txt',
  'PERF_RESULTS.json',
  'VERIFY_LOG.txt',
  'INSTALL_LOG.txt',
  'EVALUATION_REPORT.md',
  'PRIVACY_REVIEW.md',
  'RELEASE_PACK_LOG.txt',
  'RELEASE_VERIFY_LOG.txt',
  'REVIEW_INDEX.md',
  'REVIEW_PACK_01.md',
  'LICENSE',
  'LICENSE_REPORT.md',
  'THIRD_PARTY_NOTICES.md',
  'RELEASE_METADATA.json',
  'DRIVE_MANIFEST.md',
];

function sha256Hex(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function walkFiles(dir, base) {
  const found = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...walkFiles(full, base));
    else if (entry.isFile()) found.push(relative(base, full).split(sep).join('/'));
  }
  return found.sort();
}

function parseSums(text) {
  const rows = [];
  for (const line of text.split('\n')) {
    if (line.length === 0) continue;
    const m = line.match(/^([0-9a-f]{64})  (.+)$/);
    if (!m) throw new Error(`bad SHA256SUMS line: ${line}`);
    rows.push({ hash: m[1], file: m[2] });
  }
  return rows;
}

/** 解析清单：5 列 review-pack 行 + 3 列发布包自记录行。 */
function parseCsvManifest(text, name) {
  const lines = text.split('\n').filter((l) => l.length > 0);
  if (lines[0] !== 'path,bytes,sha256' && lines[0] !== 'path,bytes,sha256,commit,batch') {
    throw new Error(`bad ${name} header: ${lines[0]}`);
  }
  return lines.slice(1).map((line) => {
    let m = line.match(/^"((?:[^"]|"")*)",(\d+),([0-9a-f]{64}),"((?:[^"]|"")*)",(\d+)$/);
    if (m) {
      return { path: m[1].replace(/""/g, '"'), bytes: Number(m[2]), sha256: m[3] };
    }
    m = line.match(/^([^,]+),(\d+),([0-9a-f]{64})$/);
    if (m) return { path: m[1], bytes: Number(m[2]), sha256: m[3] };
    throw new Error(`bad ${name} row: ${line}`);
  });
}

// 用 unzip -p 读出 zip 内单个文件（不解压到磁盘）。
function zipRead(zipPath, entry) {
  return execFileSync('unzip', ['-p', zipPath, entry], { maxBuffer: 64 * 1024 * 1024 });
}

function zipList(zipPath) {
  const out = execFileSync('unzip', ['-l', zipPath], { encoding: 'utf-8' });
  const entries = [];
  for (const line of out.split('\n')) {
    const m = line.match(/^\s*(\d+)\s+\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}\s+(.+)$/);
    if (m) entries.push({ bytes: Number(m[1]), path: m[2] });
  }
  return entries;
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function main() {
  const argv = process.argv.slice(2);
  let dir = process.env.RELEASE_DIR ? resolve(process.env.RELEASE_DIR) : DEFAULT_DIR;
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--dir') dir = resolve(argv[++i]);
    else throw new Error(`unknown argument: ${argv[i]}`);
  }
  const failures = [];
  const passes = [];
  const fail = (msg) => failures.push(msg);
  const pass = (msg) => passes.push(msg);

  if (!existsSync(dir) || !statSync(dir).isDirectory()) {
    console.error(`[hash-release] release dir not found: ${dir}`);
    process.exit(1);
  }

  // 1. 必需文件。
  const missing = REQUIRED_FILES.filter((f) => !existsSync(join(dir, f)));
  if (missing.length > 0) fail(`missing required files: ${missing.join(', ')}`);
  else pass(`required files present (${REQUIRED_FILES.length})`);
  const screenshots = existsSync(join(dir, 'screenshots'))
    ? walkFiles(join(dir, 'screenshots'), join(dir, 'screenshots')).filter((f) => f.endsWith('.png'))
    : [];
  if (screenshots.length < 4) fail(`screenshots/: expected >= 4 PNG, found ${screenshots.length}`);
  else pass(`screenshots present (${screenshots.length} PNG)`);

  // 2. SHA256SUMS.txt。
  const allFiles = walkFiles(dir, dir).filter((f) => f !== 'SHA256SUMS.txt');
  try {
    const sums = parseSums(readFileSync(join(dir, 'SHA256SUMS.txt'), 'utf-8'));
    const listed = new Set(sums.map((s) => s.file));
    for (const s of sums) {
      if (!existsSync(join(dir, s.file))) {
        fail(`SHA256SUMS lists missing file: ${s.file}`);
        continue;
      }
      const actual = sha256Hex(readFileSync(join(dir, s.file)));
      if (actual !== s.hash) fail(`SHA256SUMS mismatch: ${s.file}`);
    }
    for (const f of allFiles) {
      if (!listed.has(f)) fail(`SHA256SUMS missing entry for: ${f}`);
    }
    if (failures.length === 0) pass(`SHA256SUMS.txt verified (${sums.length} entries)`);
  } catch (e) {
    fail(`SHA256SUMS.txt unreadable: ${e.message}`);
  }

  // 3+4. 两个 zip 与各自清单。
  function checkZip(zipName, manifestName) {
    const zipPath = join(dir, zipName);
    const manifestPath = join(dir, manifestName);
    if (!existsSync(zipPath) || !existsSync(manifestPath)) {
      fail(`cannot check ${zipName} / ${manifestName}: missing`);
      return;
    }
    const rows = parseCsvManifest(readFileSync(manifestPath, 'utf-8'), manifestName);
    const entries = zipList(zipPath);
    const entryMap = new Map(entries.map((e) => [e.path, e.bytes]));
    const selfRows = rows.filter((r) => r.path === 'tradeoff-desk-source.zip' || r.path === 'tradeoff-desk-dist.zip');
    const fileRows = rows.filter((r) => !selfRows.includes(r));
    for (const row of fileRows) {
      if (!entryMap.has(row.path)) {
        fail(`${manifestName}: ${row.path} not in ${zipName}`);
        continue;
      }
      if (entryMap.get(row.path) !== row.bytes) {
        fail(`${manifestName}: size mismatch ${row.path}`);
      }
      let content;
      try {
        content = zipRead(zipPath, row.path);
      } catch {
        fail(`${manifestName}: cannot read ${row.path} from ${zipName}`);
        continue;
      }
      if (sha256Hex(content) !== row.sha256) fail(`${manifestName}: hash mismatch ${row.path}`);
    }
    for (const e of entries) {
      if (!fileRows.some((r) => r.path === e.path)) {
        fail(`${zipName} has extra entry not in ${manifestName}: ${e.path}`);
      }
    }
    for (const row of selfRows) {
      const actualPath = join(dir, row.path);
      if (!existsSync(actualPath)) {
        fail(`${manifestName}: self-record file missing: ${row.path}`);
        continue;
      }
      const bytes = readFileSync(actualPath);
      if (bytes.length !== row.bytes) fail(`${manifestName}: self-record size mismatch ${row.path}`);
      if (sha256Hex(bytes) !== row.sha256) fail(`${manifestName}: self-record hash mismatch ${row.path}`);
    }
    pass(`${zipName} matches ${manifestName} (${fileRows.length} files)`);
  }
  checkZip('tradeoff-desk-source.zip', 'SOURCE_MANIFEST.csv');
  checkZip('tradeoff-desk-dist.zip', 'DIST_MANIFEST.csv');

  // 5. REVIEW_INDEX.md 与清单一致。
  try {
    const index = readFileSync(join(dir, 'REVIEW_INDEX.md'), 'utf-8');
    const sourceRows = parseCsvManifest(readFileSync(join(dir, 'SOURCE_MANIFEST.csv'), 'utf-8'), 'SOURCE_MANIFEST.csv')
      .filter((r) => r.path !== 'tradeoff-desk-source.zip' && r.path !== 'tradeoff-desk-dist.zip');
    let indexChecked = 0;
    for (const row of sourceRows) {
      const re = new RegExp(`\\| \`${escapeRegExp(row.path)}\` \\| \`([0-9a-f]{12})…([0-9a-f]{4})\` \\| ${row.bytes} \\| REVIEW_PACK_\\d+\\.md \\|`);
      const m = index.match(re);
      if (!m) {
        fail(`REVIEW_INDEX.md missing or inconsistent row: ${row.path}`);
      } else if (!row.sha256.startsWith(m[1]) || !row.sha256.endsWith(m[2])) {
        fail(`REVIEW_INDEX.md hash prefix mismatch: ${row.path}`);
      } else {
        indexChecked += 1;
      }
    }
    const packRefs = [...index.matchAll(/REVIEW_PACK_\d+\.md/g)].map((m) => m[0]);
    const uniquePacks = [...new Set(packRefs)];
    const missingPacks = uniquePacks.filter((p) => !existsSync(join(dir, p)));
    if (missingPacks.length > 0) fail(`REVIEW_INDEX.md references missing packs: ${missingPacks.join(', ')}`);
    else if (indexChecked === sourceRows.length) pass(`REVIEW_INDEX.md consistent (${indexChecked} rows, ${uniquePacks.length} pack(s))`);
  } catch (e) {
    fail(`REVIEW_INDEX.md check failed: ${e.message}`);
  }

  // 6. REVIEW_PACK_XX.md 内文件哈希与清单一致（P013 格式：## 路径 / - 字节数：N / - SHA-256：hash）。
  try {
    const sourceRows = parseCsvManifest(readFileSync(join(dir, 'SOURCE_MANIFEST.csv'), 'utf-8'), 'SOURCE_MANIFEST.csv')
      .filter((r) => r.path !== 'tradeoff-desk-source.zip' && r.path !== 'tradeoff-desk-dist.zip');
    const rowMap = new Map(sourceRows.map((r) => [r.path, r.sha256]));
    const packFiles = walkFiles(dir, dir).filter((f) => /^REVIEW_PACK_\d+\.md$/.test(f));
    let checked = 0;
    for (const packFile of packFiles) {
      const text = readFileSync(join(dir, packFile), 'utf-8');
      const blocks = [...text.matchAll(/^## (.+)$\n\n- 字节数：(\d+)\n- SHA-256：([0-9a-f]{64})$/gm)];
      for (const [, path, , hash] of blocks) {
        checked += 1;
        if (!rowMap.has(path)) fail(`${packFile}: file not in manifest: ${path}`);
        else if (rowMap.get(path) !== hash) fail(`${packFile}: hash mismatch: ${path}`);
      }
    }
    if (checked === 0) fail('no files found inside REVIEW_PACK files');
    else if (checked !== sourceRows.length) fail(`REVIEW_PACK coverage ${checked} != manifest ${sourceRows.length}`);
    else pass(`REVIEW_PACK contents match manifest (${checked} files)`);
  } catch (e) {
    fail(`REVIEW_PACK check failed: ${e.message}`);
  }

  // 7. 门禁日志关键行。
  try {
    const verifyLog = readFileSync(join(dir, 'VERIFY_LOG.txt'), 'utf-8');
    if (!verifyLog.includes('verify: ALL STEPS PASSED')) fail('VERIFY_LOG.txt: no ALL STEPS PASSED');
    else pass('VERIFY_LOG.txt: ALL STEPS PASSED');
    const testLog = readFileSync(join(dir, 'TEST_LOG.txt'), 'utf-8');
    if (!/499 passed/.test(testLog)) fail('TEST_LOG.txt: no 499 passed');
    else pass('TEST_LOG.txt: 499 passed');
    const e2eLog = readFileSync(join(dir, 'E2E_LOG.txt'), 'utf-8');
    if (!/42 passed/.test(e2eLog)) fail('E2E_LOG.txt: no 42 passed');
    else pass('E2E_LOG.txt: 42 passed');
    const oracleLog = readFileSync(join(dir, 'ORACLE_LOG.txt'), 'utf-8');
    if (!/6 passed/.test(oracleLog)) fail('ORACLE_LOG.txt: no 6 passed');
    else pass('ORACLE_LOG.txt: 6 passed');
  } catch (e) {
    fail(`gate log check failed: ${e.message}`);
  }

  // 8. 性能：pass 且三样本 P95 ≤ 200 ms。
  try {
    const perf = JSON.parse(readFileSync(join(dir, 'PERF_RESULTS.json'), 'utf-8'));
    if (perf.pass !== true) fail('PERF_RESULTS.json: pass is not true');
    else {
      const bad = Object.entries(perf.samples)
        .filter(([, v]) => !(typeof v.p95 === 'number' && v.p95 <= 200));
      if (bad.length > 0) fail(`PERF_RESULTS.json: p95 over 200ms: ${bad.map(([k]) => k).join(', ')}`);
      else {
        const p95s = Object.entries(perf.samples).map(([k, v]) => `${k}=${v.p95}ms`).join(', ');
        pass(`perf: all samples p95 <= 200ms (${p95s})`);
      }
    }
  } catch (e) {
    fail(`PERF_RESULTS.json check failed: ${e.message}`);
  }

  // 9. 第三方许可证：两包内一致，含 react / react-dom MIT 通知。
  try {
    const sourceZip = join(dir, 'tradeoff-desk-source.zip');
    const distZip = join(dir, 'tradeoff-desk-dist.zip');
    const inSource = zipList(sourceZip).some((e) => e.path === 'THIRD_PARTY_NOTICES.md');
    const inDist = zipList(distZip).some((e) => e.path === 'THIRD_PARTY_NOTICES.md');
    if (!inSource) fail('THIRD_PARTY_NOTICES.md missing from tradeoff-desk-source.zip');
    if (!inDist) fail('THIRD_PARTY_NOTICES.md missing from tradeoff-desk-dist.zip');
    if (inSource && inDist) {
      const a = zipRead(sourceZip, 'THIRD_PARTY_NOTICES.md');
      const b = zipRead(distZip, 'THIRD_PARTY_NOTICES.md');
      if (!a.equals(b)) fail('THIRD_PARTY_NOTICES.md differs between source and dist zips');
      const text = a.toString('utf-8');
      const needed = ['react 19.3.1', 'react-dom 19.3.1', 'MIT License'];
      const absent = needed.filter((s) => !text.includes(s));
      if (absent.length > 0) fail(`THIRD_PARTY_NOTICES.md missing: ${absent.join(', ')}`);
      else pass('third-party notices in both zips, identical, react/react-dom MIT present');
    }
  } catch (e) {
    fail(`THIRD_PARTY_NOTICES.md check failed: ${e.message}`);
  }

  // 10. 评估与隐私报告。
  try {
    const evalText = readFileSync(join(dir, 'EVALUATION_REPORT.md'), 'utf-8');
    if (!evalText.includes('USER_VALUE_NOT_MEASURED')) fail('EVALUATION_REPORT.md: no USER_VALUE_NOT_MEASURED');
    else pass('EVALUATION_REPORT.md: USER_VALUE_NOT_MEASURED recorded');
    const privText = readFileSync(join(dir, 'PRIVACY_REVIEW.md'), 'utf-8');
    if (privText.length < 200) fail('PRIVACY_REVIEW.md: suspiciously short');
    else pass('PRIVACY_REVIEW.md present');
  } catch (e) {
    fail(`evaluation/privacy report check failed: ${e.message}`);
  }

  for (const p of passes) console.log(`[hash-release] PASS ${p}`);
  if (failures.length > 0) {
    for (const f of failures) console.error(`[hash-release] FAIL ${f}`);
    console.error(`[hash-release] FAILED: ${failures.length} failure(s)`);
    process.exit(1);
  }
  console.log('[hash-release] all checks passed');
}

main();
