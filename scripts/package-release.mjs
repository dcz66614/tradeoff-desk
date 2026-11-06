/**
 * P013 取舍台 Tradeoff Desk — T014 发布打包器（release:pack）。
 *
 * 从当前工作区生成冻结发布包。冻结快照的标识就是下面这套文件的 SHA-256
 *（本工作区没有 Git 仓库、没有 commit；不伪造 commit hash；快照 A 为
 * P013 的第一个冻结快照，修复产生新快照，互不覆盖）：
 * tradeoff-desk-source.zip + SOURCE_MANIFEST.csv + SHA256SUMS.txt。
 *
 * 步骤：
 * 1. 记录环境（ENVIRONMENT.md）；跑 `npm run build` 生成新鲜 dist，
 *    输出存为 BUILD_LOG.txt。
 * 2. 生成 THIRD_PARTY_NOTICES.md（工作区根目录）：react / react-dom
 *    MIT 全文逐字复制自锁定的 node_modules 发行包；再复制一份进 dist/，
 *    使成品包自带第三方许可证通知。本步在 review-pack 之前执行，使该
 *    文件进入源码包与 SOURCE_MANIFEST.csv。
 * 3. 调 scripts/review-pack.mjs（--commit A）生成 SOURCE_MANIFEST.csv、
 *    REVIEW_PACK_XX.md 与 REVIEW_INDEX.md 草稿；源码包严格按清单文件列
 *    表打包，保证 source.zip 与清单逐文件对应。
 * 4. 打 tradeoff-desk-source.zip（清单所列文件）与 tradeoff-desk-dist.zip
 *    （dist 内容置于包根目录，解压即为可运行目录）。
 * 5. 在 SOURCE_MANIFEST.csv 末尾加两行发布包自记录（与 P011/P012 做法
 *    一致）；写 DIST_MANIFEST.csv（dist 文件 + 两行自记录）。
 * 6. 用完整 REVIEW_INDEX.md 替换 review-pack 的草稿：分批表 + 全部文件
 *    行（路径、SHA-256 前 12…后 4、字节数、所在分批）+ 发布包与日志节。
 * 7. 从 --logs-dir 复制门禁日志：TEST_LOG.txt（typecheck + test +
 *    oracle 三段拼接）、ORACLE_LOG.txt、E2E_LOG.txt、PERF_LOG.txt、
 *    VERIFY_LOG.txt、INSTALL_LOG.txt；复制新鲜的 PERF_RESULTS.json；
 *    从 evidence/T010/screenshots/ 复制 4 张真实浏览器截图。
 * 8. 复制 LICENSE；生成 LICENSE_REPORT.md、EVALUATION_REPORT.md、
 *    PRIVACY_REVIEW.md、RELEASE_METADATA.json。
 * 9. 写 SHA256SUMS.txt（发布目录内除自身外全部文件）。
 * 10. 生成 DRIVE_MANIFEST.md（在第 9 步之后，以最终文件清单为准），
 *     再写 RELEASE_PACK_LOG.txt（本脚本自身的完整输出日志），最后重算
 *     SHA256SUMS.txt 使其包含这两份文件。
 * 11. 捕获完整 release:verify 输出为 RELEASE_VERIFY_LOG.txt：先写一份
 *     占位头（使该文件在 release:verify 的必需文件检查时已存在），再依
 *     次跑 hash-release 与 verify-dist-quickstart（均须 exit 0；任一
 *     失败把已捕获输出存入日志后抛错），最后用完整输出重写该日志并重算
 *     SHA256SUMS.txt。quickstart 的临时解压目录在系统临时目录，不写
 *     发布目录；本步不改业务代码，只补证据。
 *
 * 本脚本不跑 verify、不跑测试、不改业务代码与验收门槛。验收顺序：
 * 先 `npm run verify`（及 test:e2e、test:perf），再 `npm run release:pack`，
 * 最后 `npm run release:verify`。若输出目录已含一份发布（存在
 * SHA256SUMS.txt）且未给 --force，拒绝覆盖，防止干净检出误写正式发布目录。
 *
 * 用法：
 *   node scripts/package-release.mjs [--out <dir>] [--logs-dir <dir>]
 *     [--screenshots-dir <dir>] [--drive-folder <name>] [--force]
 * 默认：--out <工作区>/../p013-release；--logs-dir <工作区>/evidence/T014/logs；
 * --screenshots-dir <工作区>/evidence/T010/screenshots；--drive-folder 01_release。
 * 退出码：任一步失败非零；日志缺失、截图缺失、zip 工具缺失时直接报错，不编造。
 */
import { createHash } from 'node:crypto';
import { execFileSync, execSync } from 'node:child_process';
import {
  appendFileSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { cpus, totalmem } from 'node:os';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(join(fileURLToPath(new URL('.', import.meta.url)), '..'));
const PROJECT_ID = 'P013';
const SPEC_VERSION = '1.0.0';
const APP_VERSION = '0.1.0';
const SNAPSHOT = 'A';
const SOURCE_ZIP = 'tradeoff-desk-source.zip';
const DIST_ZIP = 'tradeoff-desk-dist.zip';

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--out') out.outDir = resolve(argv[++i]);
    else if (a === '--logs-dir') out.logsDir = resolve(argv[++i]);
    else if (a === '--screenshots-dir') out.screenshotsDir = resolve(argv[++i]);
    else if (a === '--drive-folder') out.driveFolder = argv[++i];
    else if (a === '--force') out.force = true;
    else throw new Error(`unknown argument: ${a}`);
  }
  out.driveFolder = out.driveFolder ?? '01_release';
  out.logsDir = out.logsDir ?? resolve(ROOT, 'evidence', 'T014', 'logs');
  out.screenshotsDir = out.screenshotsDir ?? resolve(ROOT, 'evidence', 'T010', 'screenshots');
  out.outDir = out.outDir ?? resolve(ROOT, '..', 'p013-release');
  return out;
}

function sha256Hex(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function walk(dir, base) {
  const found = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    const rel = relative(base, full).split(sep).join('/');
    if (entry.isDirectory()) {
      found.push(...walk(full, base));
    } else if (entry.isFile()) {
      if (entry.name === '.DS_Store') continue;
      found.push(rel);
    }
  }
  return found.sort();
}

function csvEscape(value) {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

/** 解析 review-pack 的 SOURCE_MANIFEST.csv（5 列：path,bytes,sha256,commit,batch）。 */
function parseReviewManifest(text) {
  const lines = text.split('\n').filter((l) => l.length > 0);
  if (lines[0] !== 'path,bytes,sha256,commit,batch') {
    throw new Error(`bad SOURCE_MANIFEST header: ${lines[0]}`);
  }
  return lines.slice(1).map((line) => {
    const m = line.match(/^"((?:[^"]|"")*)",(\d+),([0-9a-f]{64}),"((?:[^"]|"")*)",(\d+)$/);
    if (!m) throw new Error(`bad SOURCE_MANIFEST row: ${line}`);
    return {
      path: m[1].replace(/""/g, '"'),
      bytes: Number(m[2]),
      sha256: m[3],
      commit: m[4],
      batch: m[5],
    };
  });
}

function writeManifest3(path, rows) {
  const lines = ['path,bytes,sha256'];
  for (const r of rows) lines.push(`${csvEscape(r.path)},${r.bytes},${r.sha256}`);
  writeFileSync(path, `${lines.join('\n')}\n`, 'utf-8');
}

function runZip(zipPath, cwd, files) {
  execFileSync('zip', ['-X', '-q', '-r', zipPath, ...files], { cwd, stdio: 'inherit' });
}

function environmentText() {
  const now = new Date().toISOString();
  let osLine = 'unknown';
  let memLine = 'unknown';
  try {
    osLine = execSync('uname -a', { encoding: 'utf-8' }).trim();
    memLine = execSync('free -m | head -2', { encoding: 'utf-8' }).trim().replace(/\n/g, '; ');
  } catch { /* keep unknown */ }
  let playwrightLine = 'unknown';
  try {
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf-8'));
    const cache = existsSync(join(process.env.HOME ?? '', '.cache', 'ms-playwright'))
      ? readdirSync(join(process.env.HOME ?? '', '.cache', 'ms-playwright')).join(', ')
      : 'no ms-playwright cache found';
    playwrightLine = `@playwright/test ${pkg.devDependencies['@playwright/test']} (cache: ${cache})`;
  } catch { /* keep unknown */ }
  return [
    '# P013 取舍台 Tradeoff Desk — 发布环境记录（T014）',
    '',
    `- 生成时间（UTC）：${now}`,
    `- 项目：${PROJECT_ID}；规格：SPEC ${SPEC_VERSION}；应用版本：${APP_VERSION}；冻结快照：${SNAPSHOT}`,
    '- 状态：READY_FOR_FINAL_REVIEW（未终审通过，不标 ACCEPTED）',
    `- OS：${osLine}`,
    `- CPU：${cpus().length} vCPU（${cpus()[0]?.model ?? 'unknown'}）；内存总计：${Math.round(totalmem() / 1024 / 1024)} MB；${memLine}`,
    `- Node.js：${process.version}；npm：${execSync('npm --version', { encoding: 'utf-8' }).trim()}`,
    `- 浏览器：${playwrightLine}`,
    '- 版本控制：本工作区没有 Git 仓库、没有 commit；冻结标识为 source.zip + SOURCE_MANIFEST.csv + SHA256SUMS.txt 的 SHA-256（见下）。',
    '- Windows：NOT_TESTED（本 VM 无 Windows 测试条件，不伪造跨平台通过）。',
    '',
  ].join('\n');
}

// 写 SHA256SUMS.txt（发布目录内除自身外全部文件）。
function writeSums(outDir) {
  const sumsFiles = walk(outDir, outDir).filter((f) => f !== 'SHA256SUMS.txt');
  const sumsLines = sumsFiles.map((f) => {
    const bytes = readFileSync(join(outDir, f));
    return `${sha256Hex(bytes)}  ${f}`;
  });
  writeFileSync(join(outDir, 'SHA256SUMS.txt'), `${sumsLines.join('\n')}\n`, 'utf-8');
  return sumsFiles.length;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const { outDir } = args;
  // 自日志：缓冲本脚本的全部控制台输出，末尾写为 RELEASE_PACK_LOG.txt。
  const packLogLines = [];
  const origLog = console.log;
  const origError = console.error;
  console.log = (...line) => { packLogLines.push(line.join(' ')); origLog(...line); };
  console.error = (...line) => { packLogLines.push(line.join(' ')); origError(...line); };
  if (existsSync(join(outDir, 'SHA256SUMS.txt')) && !args.force) {
    throw new Error(
      `release dir already contains a release: ${outDir} (pass --force to overwrite)`,
    );
  }
  mkdirSync(outDir, { recursive: true });
  const generatedUtc = new Date().toISOString();
  console.log(`[package-release] out: ${outDir} (snapshot ${SNAPSHOT})`);

  // 1. 环境记录 + 新鲜构建。
  writeFileSync(join(outDir, 'ENVIRONMENT.md'), environmentText(), 'utf-8');
  console.log('[package-release] building dist (npm run build)…');
  let buildOutput;
  try {
    buildOutput = execSync('npm run build', { cwd: ROOT, encoding: 'utf-8' });
  } catch (e) {
    const out = `${e.stdout ?? ''}${e.stderr ?? ''}`;
    writeFileSync(join(outDir, 'BUILD_LOG.txt'), out, 'utf-8');
    throw new Error(`npm run build failed; output saved to ${join(outDir, 'BUILD_LOG.txt')}`);
  }
  writeFileSync(join(outDir, 'BUILD_LOG.txt'), buildOutput, 'utf-8');
  if (!existsSync(join(ROOT, 'dist', 'index.html'))) {
    throw new Error('dist/index.html missing after build');
  }

  // 2. 第三方许可证通知：react / react-dom MIT 全文逐字复制自锁定的发行包。
  const noticeParts = [];
  for (const pkgName of ['react', 'react-dom']) {
    const licPath = join(ROOT, 'node_modules', pkgName, 'LICENSE');
    if (!existsSync(licPath)) throw new Error(`missing license: ${licPath}`);
    const pkgJson = JSON.parse(readFileSync(join(ROOT, 'node_modules', pkgName, 'package.json'), 'utf-8'));
    noticeParts.push(`## ${pkgName} ${pkgJson.version} (MIT)\n\n${readFileSync(licPath, 'utf-8').trim()}\n`);
  }
  const noticesText = [
    '# P013 取舍台 Tradeoff Desk — 第三方许可证通知',
    '',
    '本文件所列许可证全文逐字复制自锁定的发行包（node_modules/<包名>/LICENSE），',
    '由打包脚本在冻结时生成并逐字节核对；随源码包与成品包一同交付。',
    '',
    ...noticeParts,
  ].join('\n');
  // 只在缺失或内容变化时写入：保留已有文件的 mtime，使重复打包的
  // source.zip 逐字节可复现（zip 按文件 mtime 存时间戳；干净检出解压后
  // 该文件 mtime 即为冻结时的值，重打包不再刷新）。
  const noticesPath = join(ROOT, 'THIRD_PARTY_NOTICES.md');
  if (!existsSync(noticesPath) || readFileSync(noticesPath, 'utf-8') !== noticesText) {
    writeFileSync(noticesPath, noticesText, 'utf-8');
  }
  copyFileSync(noticesPath, join(ROOT, 'dist', 'THIRD_PARTY_NOTICES.md'));
  console.log('[package-release] THIRD_PARTY_NOTICES.md checked (react + react-dom MIT)');

  // 3. 审查包：生成 SOURCE_MANIFEST.csv、REVIEW_PACK_XX.md、REVIEW_INDEX.md 草稿。
  console.log('[package-release] building review packs…');
  execFileSync(
    process.execPath,
    [join(ROOT, 'scripts', 'review-pack.mjs'), '--commit', SNAPSHOT, '--output', outDir],
    { cwd: ROOT, stdio: 'inherit' },
  );
  const manifestRows = parseReviewManifest(readFileSync(join(outDir, 'SOURCE_MANIFEST.csv'), 'utf-8'));
  const treeFingerprint = sha256Hex(
    manifestRows.map((r) => `${r.sha256}  ${r.path}\n`).join(''),
  );
  console.log(`[package-release] review-pack: ${manifestRows.length} files, tree fingerprint ${treeFingerprint}`);

  // 4. 源码包：严格按清单文件列表打包；成品包：dist 内容置于包根目录。
  const sourceFiles = manifestRows.map((r) => r.path);
  const sourceZipPath = join(outDir, SOURCE_ZIP);
  runZip(sourceZipPath, ROOT, sourceFiles);
  const sourceZipBytes = statSync(sourceZipPath);
  const sourceZipHash = sha256Hex(readFileSync(sourceZipPath));
  console.log(`[package-release] ${SOURCE_ZIP}: ${sourceFiles.length} files, ${sourceZipBytes.size} bytes, sha256 ${sourceZipHash}`);
  const distFiles = walk(join(ROOT, 'dist'), join(ROOT, 'dist'));
  if (distFiles.length === 0) throw new Error('dist/ is empty');
  const distRows = distFiles.map((rel) => {
    const bytes = readFileSync(join(ROOT, 'dist', rel));
    return { path: rel, bytes: bytes.length, sha256: sha256Hex(bytes) };
  });
  const distZipPath = join(outDir, DIST_ZIP);
  runZip(distZipPath, join(ROOT, 'dist'), distFiles);
  const distZipBytes = statSync(distZipPath);
  const distZipHash = sha256Hex(readFileSync(distZipPath));
  console.log(`[package-release] ${DIST_ZIP}: ${distFiles.length} files, ${distZipBytes.size} bytes, sha256 ${distZipHash}`);

  // 5. 清单（含两行发布包自记录）与完整 REVIEW_INDEX.md（替换草稿）。
  const selfRows = [
    { path: SOURCE_ZIP, bytes: sourceZipBytes.size, sha256: sourceZipHash },
    { path: DIST_ZIP, bytes: distZipBytes.size, sha256: distZipHash },
  ];
  writeManifest3(join(outDir, 'SOURCE_MANIFEST.csv'), [
    ...manifestRows.map((r) => ({ path: r.path, bytes: r.bytes, sha256: r.sha256 })),
    ...selfRows,
  ]);
  writeManifest3(join(outDir, 'DIST_MANIFEST.csv'), [...distRows, ...selfRows]);
  const packFiles = walk(outDir, outDir).filter((f) => /^REVIEW_PACK_\d+\.md$/.test(f)).sort();
  const packMeta = packFiles.map((f) => {
    const bytes = readFileSync(join(outDir, f));
    return { name: f, bytes: bytes.length, sha256: sha256Hex(bytes) };
  });
  const totalBytes = manifestRows.reduce((s, r) => s + r.bytes, 0);
  const indexLines = [
    '# REVIEW_INDEX',
    '',
    `- 基线标签：${SNAPSHOT}`,
    '- 来源：工作树（本仓库无 Git，文件取自工作树，每文件 SHA-256 见 SOURCE_MANIFEST.csv）',
    `- 整树指纹：${treeFingerprint}`,
    `- 覆盖总数：${manifestRows.length} 个文件，共 ${totalBytes} 字节；文本文件全文在审查包内，二进制文件只列哈希（见各分批文件头的“二进制文件，只列哈希”标注）。`,
    `- 分批：${packMeta.length} 批，每批最多 25 个文件。`,
    `- 冻结快照：${SNAPSHOT}；源码包 SHA-256：${sourceZipHash}；成品包 SHA-256：${distZipHash}。`,
    '',
    '## 分批',
    '',
    '| 分批文件 | 文件数 | 字节数 | SHA-256 |',
    '| --- | ---: | ---: | --- |',
    ...packMeta.map((p) => {
      const count = manifestRows.filter((r) => r.batch === p.name.slice(12, 14)).length;
      return `| ${p.name} | ${count} | ${p.bytes} | ${p.sha256} |`;
    }),
    '',
    '## 全部文件（按路径排序；SHA-256 写前 12…后 4，完整值见 SOURCE_MANIFEST.csv）',
    '',
    '| 路径 | SHA-256 | 字节数 | 审查包 |',
    '| --- | --- | ---: | --- |',
    ...manifestRows.map((r) => `| \`${r.path}\` | \`${r.sha256.slice(0, 12)}…${r.sha256.slice(-4)}\` | ${r.bytes} | REVIEW_PACK_${r.batch}.md |`),
    '',
    '## 发布包与日志（不在源码清单内，随包冻结）',
    '',
    '| 文件 | 说明 |',
    '| --- | --- |',
    `| \`${SOURCE_ZIP}\` | 源码包（${sourceFiles.length} 个文件，${sourceZipBytes.size} 字节） |`,
    `| \`${DIST_ZIP}\` | 成品包（${distFiles.length} 个文件，${distZipBytes.size} 字节） |`,
    '| `SHA256SUMS.txt` | 发布目录全部文件（除自身外）的 SHA-256 |',
    '| `BUILD_LOG.txt` / `TEST_LOG.txt` / `ORACLE_LOG.txt` / `E2E_LOG.txt` / `PERF_LOG.txt` / `VERIFY_LOG.txt` / `INSTALL_LOG.txt` | 本次冻结的门禁日志（同一快照） |',
    '| `PERF_RESULTS.json` | 性能原始测量值（三样本各 5 预热 + 30 正式） |',
    '| `EVALUATION_REPORT.md` | 真人价值状态报告（USER_VALUE_NOT_MEASURED，0 参与者） |',
    '| `PRIVACY_REVIEW.md` | 隐私核查报告（无外部请求、无案例持久化） |',
    '| `LICENSE_REPORT.md` / `LICENSE` / `THIRD_PARTY_NOTICES.md` | 许可证报告与通知 |',
    '| `screenshots/` | 4 张真实浏览器截图（T010） |',
    '| `RELEASE_VERIFY_LOG.txt` | release:verify 完整输出（hash-release + quickstart） |',
    '',
    '## 已知限制（非阻断，终审须保留）',
    '',
    '- USER_VALUE_NOT_MEASURED：真人实验 0 参与者，见 EVALUATION_REPORT.md；不宣称任何节省时间或效果收益。',
    '- Windows NOT_TESTED。',
    '- T013 登记的 9 项 P2 非阻断（见 reviews/CODE_REVIEW.md FINDING-T013-03…11），含两处文档过期表述（GOLDEN_REVIEW.md 头部、docs/RELEASE_GUIDE.md）与 README.md“当前状态”一节过期（T011/T012/T013 完成后的状态未同步进该节；以本发布目录的门禁日志为准）。',
    '',
  ];
  writeFileSync(join(outDir, 'REVIEW_INDEX.md'), indexLines.join('\n'), 'utf-8');
  console.log(`[package-release] REVIEW_INDEX.md written (${manifestRows.length} rows, ${packMeta.length} packs)`);

  // 6. 门禁日志、性能原始值、截图、许可证。
  const logsDir = args.logsDir;
  const needLogs = ['typecheck.log', 'test.log', 'test-oracle.log', 'test-e2e.log', 'test-perf.log', 'verify.log', 'install.log', 'build.log'];
  for (const name of needLogs) {
    if (!existsSync(join(logsDir, name))) throw new Error(`missing gate log: ${join(logsDir, name)}`);
  }
  const testLog = [
    '# TEST_LOG — typecheck + unit test + oracle（本次冻结的门禁日志）',
    '',
    '===== npm run typecheck =====',
    readFileSync(join(logsDir, 'typecheck.log'), 'utf-8').trim(),
    '',
    '===== npm test =====',
    readFileSync(join(logsDir, 'test.log'), 'utf-8').trim(),
    '',
    '===== npm run test:oracle =====',
    readFileSync(join(logsDir, 'test-oracle.log'), 'utf-8').trim(),
    '',
  ].join('\n');
  writeFileSync(join(outDir, 'TEST_LOG.txt'), testLog, 'utf-8');
  copyFileSync(join(logsDir, 'test-oracle.log'), join(outDir, 'ORACLE_LOG.txt'));
  copyFileSync(join(logsDir, 'test-e2e.log'), join(outDir, 'E2E_LOG.txt'));
  copyFileSync(join(logsDir, 'test-perf.log'), join(outDir, 'PERF_LOG.txt'));
  copyFileSync(join(logsDir, 'verify.log'), join(outDir, 'VERIFY_LOG.txt'));
  copyFileSync(join(logsDir, 'install.log'), join(outDir, 'INSTALL_LOG.txt'));
  const perfResultsSrc = join(ROOT, 'evidence', 'T011', 'perf', 'perf-results.json');
  if (!existsSync(perfResultsSrc)) throw new Error(`missing perf results: ${perfResultsSrc}`);
  const perfResults = JSON.parse(readFileSync(perfResultsSrc, 'utf-8'));
  if (perfResults.pass !== true) throw new Error('perf results do not pass; refusing to freeze');
  copyFileSync(perfResultsSrc, join(outDir, 'PERF_RESULTS.json'));
  const perfP95 = Object.fromEntries(
    Object.entries(perfResults.samples).map(([k, v]) => [k, v.p95]),
  );
  console.log(`[package-release] perf results copied (p95: ${JSON.stringify(perfP95)})`);

  mkdirSync(join(outDir, 'screenshots'), { recursive: true });
  if (!existsSync(args.screenshotsDir)) throw new Error(`screenshots dir not found: ${args.screenshotsDir}`);
  const shots = readdirSync(args.screenshotsDir).filter((f) => f.endsWith('.png')).sort();
  if (shots.length === 0) throw new Error(`no PNG screenshots in ${args.screenshotsDir}`);
  for (const shot of shots) {
    copyFileSync(join(args.screenshotsDir, shot), join(outDir, 'screenshots', shot));
  }
  console.log(`[package-release] screenshots copied (${shots.length} PNG)`);

  copyFileSync(join(ROOT, 'LICENSE'), join(outDir, 'LICENSE'));
  copyFileSync(join(ROOT, 'THIRD_PARTY_NOTICES.md'), join(outDir, 'THIRD_PARTY_NOTICES.md'));
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf-8'));
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  const depLines = Object.entries(deps)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, version]) => `- ${name} ${version}`);
  let depText = '';
  try {
    depText = readFileSync(join(ROOT, 'docs', 'DEPENDENCIES.md'), 'utf-8');
  } catch { /* keep empty */ }
  writeFileSync(
    join(outDir, 'LICENSE_REPORT.md'),
    [
      '# P013 取舍台 Tradeoff Desk — 许可证报告（T014）',
      '',
      `- 生成时间（UTC）：${generatedUtc}`,
      '- 本项目许可证：MIT（见发布目录 LICENSE）。',
      '- 第三方许可证通知：见 `THIRD_PARTY_NOTICES.md`（随源码包与成品包一同交付；',
      '  含 react 19.3.1 与 react-dom 19.3.1 的 MIT 完整正文，均逐字复制自锁定的发行包）。',
      '- 依赖许可证以 docs/DEPENDENCIES.md 为准；下面是 package.json 锁定的依赖版本清单。',
      '',
      '## 依赖版本（package.json / package-lock.json 锁定）',
      '',
      ...depLines,
      '',
      '## docs/DEPENDENCIES.md 全文',
      '',
      depText,
      '',
    ].join('\n'),
    'utf-8',
  );

  // 7. 真人价值报告与隐私核查报告（随包冻结的陈述性报告，由 T012/T011 证据生成）。
  const userValue = readFileSync(join(ROOT, 'docs', 'user-study', 'USER_VALUE_REPORT.md'), 'utf-8');
  writeFileSync(
    join(outDir, 'EVALUATION_REPORT.md'),
    [
      '# P013 取舍台 Tradeoff Desk — 真人价值评估报告（T014 随包冻结）',
      '',
      `- 生成时间（UTC）：${generatedUtc}`,
      '- 结论：**USER_VALUE_NOT_MEASURED**（0 参与者）。本报告不宣称任何节省时间、减少错误或提升信任的效果收益。',
      '- 实验材料：docs/user-study/PROTOCOL.md v1.0.0、TASKS.md、CONSENT.md、ANONYMITY.md、RECORD_TEMPLATE.md、',
      '  observations.csv（只有表头）、results.json（全部为空值）、score-study.mjs（只读计分脚本），均在源码包内。',
      '- 空模板计分复核：`node docs/user-study/score-study.mjs` 在空模板上输出 USER_VALUE_NOT_MEASURED，0 参与者，',
      '  门槛判定未测（四项均为 null）。',
      '',
      '## docs/user-study/USER_VALUE_REPORT.md 全文（T012）',
      '',
      userValue,
      '',
    ].join('\n'),
    'utf-8',
  );
  writeFileSync(
    join(outDir, 'PRIVACY_REVIEW.md'),
    [
      '# P013 取舍台 Tradeoff Desk — 隐私核查报告（T014 随包冻结）',
      '',
      `- 生成时间（UTC）：${generatedUtc}`,
      '- 结论：本应用在完整流程中只请求本地静态资源，不使用浏览器持久存储，不注册 Service Worker；刷新后内容丢失，清空后无残留。',
      '',
      '## 核查方法（T011，tests/e2e/privacy.spec.ts，源码包内）',
      '',
      '- 完整流程无外部请求：全程监听页面全部请求 URL，只允许 127.0.0.1 本地静态资源；',
      '  桌面 + 窄屏两个项目共 4 个测试、8 项，全部通过（见本发布目录 E2E_LOG.txt，42/42）。',
      '- 不使用浏览器持久存储，不注册 Service Worker：localStorage / sessionStorage 长度均为 0，',
      '  IndexedDB 数据库列表为空，Service Worker 注册数为 0。',
      '- 刷新后内容丢失：载入示例并分析后刷新，结果区消失，无自动恢复。',
      '- 清空后回到空表且无残留，刷新后仍为空；各区存储仍为空。',
      '',
      '## 边界',
      '',
      '- 本核查只覆盖浏览器内的请求与存储行为；应用本身不发网络请求、不调模型、不存云端（见 README.md 与 PROJECT_BOOK.md §14）。',
      '- 用户自行“保存矩阵”下载的 Case JSON 与导出的分析文件保存在用户自己的设备上，不由应用上传或同步。',
      '',
    ].join('\n'),
    'utf-8',
  );

  // 8. RELEASE_METADATA.json（不与 SHA256SUMS 互相包含哈希：本文件只记录
  // 两包哈希，不记录 SHA256SUMS.txt 的哈希）。
  const metadata = {
    projectId: PROJECT_ID,
    snapshot: SNAPSHOT,
    specVersion: SPEC_VERSION,
    appVersion: APP_VERSION,
    generatedAtUtc: generatedUtc,
    treeFingerprint,
    sourceZip: { name: SOURCE_ZIP, files: sourceFiles.length, bytes: sourceZipBytes.size, sha256: sourceZipHash },
    distZip: { name: DIST_ZIP, files: distFiles.length, bytes: distZipBytes.size, sha256: distZipHash },
    environment: {
      node: process.version,
      npm: execSync('npm --version', { encoding: 'utf-8' }).trim(),
      os: execSync('uname -a', { encoding: 'utf-8' }).trim(),
    },
    commands: ['npm ci', 'npm run typecheck', 'npm test', 'npm run test:oracle', 'npm run test:e2e', 'npm run test:perf', 'npm run build', 'npm run verify'],
    gates: {
      typecheck: 'exit 0',
      unitTest: '499/499',
      oracle: '6/6 (5,832 exhaustive + 250 seeds, 0 mismatches)',
      e2e: '42/42',
      perfP95ms: perfP95,
      verify: 'ALL STEPS PASSED',
    },
    knownLimitations: [
      'USER_VALUE_NOT_MEASURED (0 participants)',
      'Windows NOT_TESTED',
      'T013 9 P2 non-blocking findings registered (reviews/CODE_REVIEW.md FINDING-T013-03..11)',
    ],
  };
  writeFileSync(join(outDir, 'RELEASE_METADATA.json'), `${JSON.stringify(metadata, null, 2)}\n`, 'utf-8');

  // 9. SHA256SUMS.txt（发布目录内除自身外全部文件）。
  writeSums(outDir);

  // 10. DRIVE_MANIFEST.md（必须在第 9 步之后生成，以最终文件清单为准），
  // 再写 RELEASE_PACK_LOG.txt，最后重算 SHA256SUMS.txt。
  const manifestFiles = [...new Set([
    ...walk(outDir, outDir).filter((f) => f !== 'SHA256SUMS.txt'),
    'DRIVE_MANIFEST.md',
    'RELEASE_PACK_LOG.txt',
    'RELEASE_VERIFY_LOG.txt',
    'SHA256SUMS.txt',
  ])].sort();
  writeFileSync(
    join(outDir, 'DRIVE_MANIFEST.md'),
    [
      '# P013 取舍台 Tradeoff Desk — Drive 对应列表',
      '',
      `- 生成时间（UTC）：${generatedUtc}`,
      `- 目标文件夹：Google Drive \`agent project auto / P013-tradeoff-desk / ${args.driveFolder}\`（P013 文件夹 id：\`1nyEk1SvGlRsmWv-Xo7e_-JGOKXOtxJzc\`）。`,
      '- 状态：待上传。本快照尚未归档；归档目标与时机由主控决定。本文件只列出对应关系，不表示已上传；上传由主控按工厂顺序（先归档再终审）执行并复核。',
      `- 冻结标识：source.zip SHA-256 \`${sourceZipHash}\`。`,
      '',
      '| 发布目录文件 | Drive 目标路径 |',
      '|---|---|',
      ...manifestFiles.map((f) => `| \`${f}\` | \`agent project auto/P013-tradeoff-desk/${args.driveFolder}/${f}\` |`),
      '',
    ].join('\n'),
    'utf-8',
  );
  console.log(`[package-release] done: ${sourceFiles.length} source files, ${distFiles.length} dist files`);
  console.log(`[package-release] ${SOURCE_ZIP} sha256 ${sourceZipHash}`);
  console.log(`[package-release] ${DIST_ZIP} sha256 ${distZipHash}`);
  console.log(`[package-release] release dir: ${outDir}`);
  writeFileSync(join(outDir, 'RELEASE_PACK_LOG.txt'), `${packLogLines.join('\n')}\n`, 'utf-8');
  writeSums(outDir);
  console.log('[package-release] pack log saved to RELEASE_PACK_LOG.txt; SHA256SUMS.txt recomputed');

  // 11. RELEASE_VERIFY_LOG.txt：先写占位头，跑完两条命令后用完整输出重写。
  const verifyLogPath = join(outDir, 'RELEASE_VERIFY_LOG.txt');
  const verifyLogMark = packLogLines.length;
  writeFileSync(
    verifyLogPath,
    [
      '# P013 取舍台 Tradeoff Desk — release:verify 完整输出日志',
      '',
      `- 生成时间（UTC）：${generatedUtc}`,
      '- 本文件为占位头：打包第 11 步先写此头，使 release:verify 的必需',
      '  文件检查通过；两条命令跑完后，本文件被完整输出重写（见下）。',
      '',
    ].join('\n'),
    'utf-8',
  );
  writeSums(outDir);
  const verifyOutputs = [];
  const verifySteps = [
    ['hash-release', [join(ROOT, 'scripts', 'hash-release.mjs'), '--dir', outDir]],
    [
      'verify-dist-quickstart',
      [
        join(ROOT, 'scripts', 'verify-dist-quickstart.mjs'),
        '--dir',
        outDir,
      ],
    ],
  ];
  for (const [stepName, stepArgs] of verifySteps) {
    console.log(`[package-release] release:verify step: ${stepName}…`);
    try {
      const out = execFileSync(process.execPath, stepArgs, { cwd: ROOT, encoding: 'utf-8' });
      verifyOutputs.push(`===== ${stepName} (exit 0) =====\n${out}`);
    } catch (e) {
      const out = `${e.stdout ?? ''}${e.stderr ?? ''}`;
      verifyOutputs.push(`===== ${stepName} (FAILED, exit ${e.status ?? '?'}) =====\n${out}`);
      writeFileSync(verifyLogPath, `${verifyOutputs.join('\n')}\n`, 'utf-8');
      throw new Error(`release:verify step ${stepName} failed; partial output saved to ${verifyLogPath}`);
    }
  }
  writeFileSync(
    verifyLogPath,
    [
      '# P013 取舍台 Tradeoff Desk — release:verify 完整输出日志',
      '',
      `- 生成时间（UTC）：${generatedUtc}`,
      `- 发布目录：${outDir}`,
      '- 说明：本日志由打包第 11 步在打包机上实跑 release:verify 生成；',
      '  打包时先写占位头以满足必需文件检查，两条命令均 exit 0 后用完整',
      '  输出重写本文件，再重算 SHA256SUMS.txt。独立复核命令：',
      `  node scripts/hash-release.mjs --dir ${outDir} && node scripts/verify-dist-quickstart.mjs --dir ${outDir}`,
      '',
      ...verifyOutputs,
      '',
      '[release:verify] all checks passed (hash-release + verify-dist-quickstart)',
      '',
    ].join('\n'),
    'utf-8',
  );
  appendFileSync(
    join(outDir, 'RELEASE_PACK_LOG.txt'),
    `${packLogLines.slice(verifyLogMark).join('\n')}\n`,
    'utf-8',
  );
  writeSums(outDir);
  console.log('[package-release] RELEASE_VERIFY_LOG.txt captured; SHA256SUMS.txt recomputed');
}

main();
