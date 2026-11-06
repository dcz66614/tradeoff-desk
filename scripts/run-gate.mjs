// P013 门禁日志包装脚本（T001，实施计划第 8 节）。
// 真实启动子进程，保存 stdout/stderr，传回原退出码，并写 metadata.json。
// 用法：
//   node scripts/run-gate.mjs --task T003 --output ../evidence/T003 \
//     [--input <file> ...] -- <command...>
import { createHash } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import { createWriteStream, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { cpus, totalmem } from "node:os";
import { join, resolve } from "node:path";

function usage() {
  console.error(
    "用法：node scripts/run-gate.mjs --task <TASK> --output <DIR> [--input <FILE> ...] -- <command...>",
  );
  process.exit(2);
}

const argv = process.argv.slice(2);
const sepIndex = argv.indexOf("--");
if (sepIndex === -1) usage();
const flags = argv.slice(0, sepIndex);
const command = argv.slice(sepIndex + 1);
if (command.length === 0) usage();

let task = "";
let output = "";
const inputs = [];
for (let i = 0; i < flags.length; i += 1) {
  if (flags[i] === "--task" && flags[i + 1] !== undefined) task = flags[++i];
  else if (flags[i] === "--output" && flags[i + 1] !== undefined) output = flags[++i];
  else if (flags[i] === "--input" && flags[i + 1] !== undefined) inputs.push(flags[++i]);
  else usage();
}
if (task === "" || output === "") usage();

const outputDir = resolve(process.cwd(), output);
mkdirSync(outputDir, { recursive: true });
const startedAt = new Date();
const startedIso = startedAt.toISOString();

const stdoutLog = createWriteStream(join(outputDir, "stdout.log"), { flags: "w" });
const stderrLog = createWriteStream(join(outputDir, "stderr.log"), { flags: "w" });

function gitHead() {
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: process.cwd(),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return null;
  }
}

function npmVersion() {
  try {
    return execFileSync("npm", ["--version"], { encoding: "utf8" }).trim();
  } catch {
    return null;
  }
}

const child = spawn(command[0], command.slice(1), { cwd: process.cwd(), shell: false });
child.stdout.on("data", (chunk) => {
  process.stdout.write(chunk);
  stdoutLog.write(chunk);
});
child.stderr.on("data", (chunk) => {
  process.stderr.write(chunk);
  stderrLog.write(chunk);
});
child.on("error", (err) => {
  console.error(`run-gate: 无法启动命令：${err.message}`);
  let finished = 0;
  const done = () => {
    finished += 1;
    if (finished < 2) return;
    process.exit(127);
  };
  stdoutLog.on("finish", done);
  stderrLog.on("finish", done);
  stdoutLog.end();
  stderrLog.end();
});
child.on("close", (code) => {
  // 先等两个日志流刷盘完成，再写 metadata 并退出，避免 process.exit 截断日志。
  let finished = 0;
  const done = () => {
    finished += 1;
    if (finished < 2) return;
    const endedAt = new Date();
    const inputRecords = inputs.map((file) => {
      const abs = resolve(process.cwd(), file);
      let sha256 = null;
      try {
        sha256 = createHash("sha256").update(readFileSync(abs)).digest("hex");
      } catch {
        sha256 = null;
      }
      return { file, sha256 };
    });
    const metadata = {
      command,
      cpu: cpus()[0]?.model ?? null,
      cpuCount: cpus().length,
      cwd: process.cwd(),
      ended_at: endedAt.toISOString(),
      executed_at: startedIso,
      exit_code: code,
      git_head: gitHead(),
      inputs: inputRecords,
      memory_total_bytes: totalmem(),
      node: process.version,
      npm: npmVersion(),
      os: `${process.platform} ${process.arch}`,
      task,
    };
    writeFileSync(join(outputDir, "metadata.json"), `${JSON.stringify(metadata, null, 2)}\n`, "utf8");
    console.log(`run-gate: task=${task} exit=${code} logs=${outputDir}`);
    process.exit(code ?? 1);
  };
  stdoutLog.on("finish", done);
  stderrLog.on("finish", done);
  stdoutLog.end();
  stderrLog.end();
});
