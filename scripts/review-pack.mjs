// P013 review-pack 真实实现（T010，IMPLEMENTATION_PLAN.md §8、§18）。
//
// 生成 SOURCE_MANIFEST.csv、分批 REVIEW_PACK_XX.md 与 REVIEW_INDEX.md
// 草稿。输出目标位于仓库外（--output），不写回工作区。
//
// 关于 --commit：
// 本仓库不是 Git 仓库（基线为文件 + SHA-256，见 HOW_TO_REPRODUCE.md
// §0），所以 --commit 接受一个声明的基线标签（例如 T010-dry-run），
// 脚本在输出中如实记录“无 Git 仓库，文件取自工作树，每文件 SHA-256
// 见清单”，并额外计算整树指纹（全部“SHA-256 + 路径”行排序后的哈希）。
// 若工作区存在 .git 且该提交可解析，则改为从该 Git 提交读取文件
// （git ls-tree + git show），并在输出中注明提交哈希。
// 两种模式都不从脏工作树“拼接”出一份未声明来源的清单：工作树模式
// 的来源就是工作树本身，每文件哈希即证据。
//
// 受控文件范围（第一方）：src/、tests/、scripts/、docs/、handoffs/ 与
// 根目录的规格与配置文件；排除 node_modules/、dist/、.git/、evidence/、
// logs/、test-results/、coverage/、playwright-report/、*.tsbuildinfo。
// 文本文件全文进审查包；二进制文件（.docx/.zip/.png 等）只列路径、
// 字节数与 SHA-256，不贴全文。
//
// 用法：
//   node scripts/review-pack.mjs --commit <基线标签> --output <仓库外目录>
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(join(fileURLToPath(import.meta.url), "..", ".."));
const MAX_FILES_PER_PACK = 25;
const TEXT_EXTENSIONS = new Set([
  ".md",
  ".ts",
  ".tsx",
  ".js",
  ".mjs",
  ".cjs",
  ".json",
  ".css",
  ".html",
  ".txt",
  ".csv",
  ".yml",
  ".yaml",
]);
const INCLUDE_DIRS = ["src", "tests", "scripts", "docs", "handoffs"];
const EXCLUDE_DIRS = new Set([
  "node_modules",
  "dist",
  ".git",
  "evidence",
  "logs",
  "test-results",
  "coverage",
  "playwright-report",
]);

function fail(message, code = 1) {
  console.error(`review-pack.mjs: ${message}`);
  process.exit(code);
}

function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

function isTextFile(path, buffer) {
  // 无扩展名或点开头的文件名（LICENSE、.gitignore、.node-version）
  // 也按文本候选处理，最终由 NUL 字节检查决定。
  const base = path.slice(path.lastIndexOf("/") + 1);
  const dot = base.lastIndexOf(".");
  const ext = dot > 0 ? base.slice(dot).toLowerCase() : "";
  if (ext !== "" && !TEXT_EXTENSIONS.has(ext)) return false;
  // 扩展名像文本也不信任：前 8 KiB 含 NUL 字节即按二进制处理。
  return !buffer.subarray(0, 8192).includes(0);
}

function parseArgs(argv) {
  let commit = "";
  let output = "";
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--commit" && argv[i + 1] !== undefined) commit = argv[++i];
    else if (argv[i] === "--output" && argv[i + 1] !== undefined) output = argv[++i];
    else fail(`未知参数 ${argv[i]}。用法：node scripts/review-pack.mjs --commit <基线标签> --output <仓库外目录>`, 2);
  }
  if (commit === "") fail("缺少 --commit <基线标签>。", 2);
  if (output === "") fail("缺少 --output <仓库外目录>。", 2);
  return { commit, output: resolve(output) };
}

function gitCommitExists(commit) {
  const result = spawnSync("git", ["-C", ROOT, "rev-parse", "--verify", `${commit}^{commit}`], {
    encoding: "utf8",
  });
  return result.status === 0;
}

function listGitFiles(commit) {
  const result = spawnSync("git", ["-C", ROOT, "ls-tree", "-r", "--name-only", commit], {
    encoding: "utf8",
  });
  if (result.status !== 0) fail(`无法从 Git 提交读取文件清单：${result.stderr.trim()}`);
  return result.stdout.split("\n").filter((line) => line !== "");
}

function readGitFile(commit, path) {
  const result = spawnSync("git", ["-C", ROOT, "show", `${commit}:${path}`], {
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.status !== 0) fail(`无法从 Git 提交读取文件 ${path}。`);
  return result.stdout;
}

/** 工作树模式：按受控范围走访，返回相对路径（POSIX 风格）列表。 */
function listWorkTreeFiles() {
  const out = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      const rel = relative(ROOT, full).split(sep).join("/");
      if (entry.isDirectory()) {
        if (EXCLUDE_DIRS.has(entry.name)) continue;
        walk(full);
        continue;
      }
      if (!entry.isFile()) continue;
      if (rel.endsWith(".tsbuildinfo")) continue;
      out.push(rel);
    }
  };
  for (const dir of INCLUDE_DIRS) walk(join(ROOT, dir));
  // 根目录：只收规格与配置文件，不收临时文件。
  for (const entry of readdirSync(ROOT, { withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const name = entry.name;
    if (
      name.endsWith(".md") ||
      name.endsWith(".json") ||
      name.endsWith(".ts") ||
      name.endsWith(".html") ||
      name === "LICENSE" ||
      name === ".node-version" ||
      name === ".gitignore" ||
      name.endsWith(".docx") ||
      name.endsWith(".zip")
    ) {
      out.push(name);
    }
  }
  return [...new Set(out)].sort();
}

function csvCell(value) {
  return `"${String(value).replaceAll('"', '""')}"`;
}

function main() {
  const { commit, output } = parseArgs(process.argv.slice(2));
  if (output === ROOT || output.startsWith(ROOT + sep)) {
    fail(`--output 必须在仓库外，收到 ${output}。`);
  }

  const useGit = existsSync(join(ROOT, ".git")) && gitCommitExists(commit);
  const source = useGit ? "git" : "worktree";
  const paths = useGit ? listGitFiles(commit).sort() : listWorkTreeFiles();

  const entries = paths.map((path) => {
    const buffer = useGit
      ? readGitFile(commit, path)
      : readFileSync(join(ROOT, path));
    return {
      path,
      bytes: buffer.length,
      sha256: sha256(buffer),
      text: isTextFile(path, buffer),
      buffer,
    };
  });
  if (entries.length === 0) fail("受控文件为空，未生成审查包。");

  const treeFingerprint = sha256(
    entries.map((e) => `${e.sha256}  ${e.path}\n`).join(""),
  );
  const totalBytes = entries.reduce((sum, e) => sum + e.bytes, 0);
  const textCount = entries.filter((e) => e.text).length;
  const binaryCount = entries.length - textCount;
  const packCount = Math.ceil(entries.length / MAX_FILES_PER_PACK);

  mkdirSync(output, { recursive: true });
  // 清掉上次同名输出，避免旧分批残留。
  for (const old of readdirSync(output)) {
    if (
      old === "SOURCE_MANIFEST.csv" ||
      old === "REVIEW_INDEX.md" ||
      /^REVIEW_PACK_\d+\.md$/.test(old)
    ) {
      rmSync(join(output, old));
    }
  }

  // SOURCE_MANIFEST.csv：路径、字节数、SHA-256、基线标签、分批编号。
  const manifestLines = ["path,bytes,sha256,commit,batch"];
  const packs = [];
  for (let i = 0; i < packCount; i += 1) {
    const batch = entries.slice(i * MAX_FILES_PER_PACK, (i + 1) * MAX_FILES_PER_PACK);
    const packNo = String(i + 1).padStart(2, "0");
    const packName = `REVIEW_PACK_${packNo}.md`;
    for (const e of batch) {
      manifestLines.push(
        [csvCell(e.path), e.bytes, e.sha256, csvCell(commit), packNo].join(","),
      );
    }
    const lines = [
      `# REVIEW_PACK_${packNo}`,
      "",
      `- 基线标签：${commit}`,
      `- 来源：${useGit ? `Git 提交 ${commit}` : "工作树（本仓库无 Git，文件取自工作树，每文件 SHA-256 见 SOURCE_MANIFEST.csv）"}`,
      `- 整树指纹：${treeFingerprint}`,
      `- 本批文件：${batch.length} 个（累计 ${entries.length} 个中的第 ${i * MAX_FILES_PER_PACK + 1}–${i * MAX_FILES_PER_PACK + batch.length} 个）`,
      `- 文本文件全文在下；二进制文件只列哈希，不贴全文。`,
      "",
    ];
    for (const e of batch) {
      lines.push(`## ${e.path}`);
      lines.push("");
      lines.push(`- 字节数：${e.bytes}`);
      lines.push(`- SHA-256：${e.sha256}`);
      lines.push("");
      if (e.text) {
        lines.push("```");
        lines.push(e.buffer.toString("utf8"));
        lines.push("```");
      } else {
        lines.push("（二进制文件，只列哈希，不贴全文。）");
      }
      lines.push("");
    }
    writeFileSync(join(output, packName), lines.join("\n"));
    packs.push({
      name: packName,
      files: batch.length,
      bytes: batch.reduce((sum, e) => sum + e.bytes, 0),
      sha256: sha256(readFileSync(join(output, packName))),
    });
  }
  writeFileSync(join(output, "SOURCE_MANIFEST.csv"), manifestLines.join("\n") + "\n");

  // REVIEW_INDEX.md 草稿。
  const indexLines = [
    "# REVIEW_INDEX（草稿）",
    "",
    `- 基线标签：${commit}`,
    `- 来源：${useGit ? `Git 提交 ${commit}` : "工作树（本仓库无 Git，文件取自工作树，每文件 SHA-256 见 SOURCE_MANIFEST.csv）"}`,
    `- 整树指纹：${treeFingerprint}`,
    `- 覆盖总数：${entries.length} 个文件，共 ${totalBytes} 字节；文本 ${textCount} 个（全文在审查包内），二进制 ${binaryCount} 个（只列哈希）。`,
    `- 分批：${packCount} 批，每批最多 ${MAX_FILES_PER_PACK} 个文件。`,
    "",
    "| 分批文件 | 文件数 | 字节数 | SHA-256 |",
    "| --- | ---: | ---: | --- |",
    ...packs.map(
      (p) => `| ${p.name} | ${p.files} | ${p.bytes} | ${p.sha256} |`,
    ),
    "",
  ];
  writeFileSync(join(output, "REVIEW_INDEX.md"), indexLines.join("\n"));

  // 自校验：重读清单，对每文件重算 SHA-256。
  const manifest = readFileSync(join(output, "SOURCE_MANIFEST.csv"), "utf8")
    .trim()
    .split("\n")
    .slice(1);
  if (manifest.length !== entries.length) {
    fail(`自校验失败：清单 ${manifest.length} 行，实际 ${entries.length} 个文件。`);
  }
  for (const line of manifest) {
    const match = line.match(/^"(.+)",(\d+),([0-9a-f]{64}),/);
    if (match === null) fail(`自校验失败：清单行无法解析：${line}`);
    const [, path, bytes, hash] = match;
    const actual = useGit ? readGitFile(commit, path) : readFileSync(join(ROOT, path));
    if (actual.length !== Number(bytes) || sha256(actual) !== hash) {
      fail(`自校验失败：${path} 的字节数或 SHA-256 与清单不一致。`);
    }
  }

  console.log(
    `review-pack: ${entries.length} 个文件（文本 ${textCount}、二进制 ${binaryCount}），` +
      `${totalBytes} 字节，${packCount} 批，整树指纹 ${treeFingerprint}，` +
      `来源 ${source}，输出 ${output}，自校验通过。`,
  );
}

main();
