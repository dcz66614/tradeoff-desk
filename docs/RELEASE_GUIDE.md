# 发布指南（P013 取舍台）

本文件写 T010 集成时冻结的发布方法，供 T014 冻结打包时执行。
**本文件不是发布本身**：正式冻结快照与 Drive 归档属 T014，只有终审
PASS 后才由 Muse 标注完成。

## 1. 发布前门槛

全部通过后才进入打包（见 HOW_TO_REPRODUCE.md §3 的命令与预期结果）：

```bash
npm ci
npm run typecheck
npm test
npm run build
npm run test:e2e
```

另两项独立门禁由 T011 负责，不在本文件内冒充通过：

```bash
npm run test:oracle
npm run test:perf
```

`npm run verify` 按 typecheck → unit → oracle → build 顺序执行，首错
即停；oracle 未实现时它在 oracle 一步停止，属预期——此时**不得**
进入冻结打包。

## 2. 审查包

```bash
node scripts/review-pack.mjs --commit <基线标签> --output <仓库外目录>
```

本仓库不是 Git 仓库（见 HOW_TO_REPRODUCE.md §0），`--commit` 是声明的
基线标签；正式冻结时标签取发布快照名（例如 `C`），复跑统一用该标签。
输出含 `SOURCE_MANIFEST.csv`、分批 `REVIEW_PACK_XX.md` 与
`REVIEW_INDEX.md` 草稿；二进制文件只列哈希，不贴全文。脚本生成后自
校验每文件 SHA-256 与清单一致。

## 3. 打包

构建产物在 `dist/`（`npm run build` 生成）。打包只用已验证的工具，
不临场安装不明打包工具：

- Linux：Python 标准库 `zipfile`（只是打包环境工具，不是产品运行依赖），
  或系统 `zip`（如已安装并验证过）。
- Windows：PowerShell `Compress-Archive`。

打包内容：

- `source.zip`：受控文件全集（与 review-pack 的 SOURCE_MANIFEST.csv
  同一范围：`src/`、`tests/`、`scripts/`、`docs/` 与根目录规格与配置
  文件；排除 `node_modules/`、`dist/`、`evidence/`、`logs/`、
  `*.tsbuildinfo`、Playwright 输出）。
- `dist.zip`：`dist/` 的真实内容（`index.html` + `assets/`）。

每包生成后立即记录字节数与 SHA-256，并与 SOURCE_MANIFEST.csv 核对；
快照一旦冻结就不再改写，修复产生新快照（新标签），保留历史快照。

## 4. 本地验证已打包产物

```bash
# 解压 dist.zip 到空目录，用 serve.mjs 提供，打开验证
node scripts/serve.mjs --host 127.0.0.1 --port 4173 --root <解压目录>
```

检查：首页加载、载入示例 A、分析、三类分组与两类前沿、导出下载、
无外部请求（浏览器开发者工具网络面板应只有 127.0.0.1）。

## 5. Drive 归档（T014）

归档目录见 IMPLEMENTATION_PLAN.md §5.3（`agent project auto/
P013-tradeoff-desk/` 下的 `03_source/`、`08_release/` 等）。
只有终审 PASS 后，才把终审报告与完成通知一起上传到对应文件夹；
上传前先归档、再终审（“严格先归档再终审”）。

## 6. 版本与许可证

- 发布版本由 T014 在冻结时确定；`package.json` 的 `version` 在此之前
  不擅自改动。
- 许可证 MIT（根目录 `LICENSE`）；运行时与开发依赖的许可证清单见
  `docs/DEPENDENCIES.md`，打包时随附，不删除、不改写。
