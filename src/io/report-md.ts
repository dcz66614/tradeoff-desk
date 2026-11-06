// P013 取舍台 Tradeoff Desk — Markdown 分析报告（T009，SPEC 1.0.0）
//
// 来源：PROJECT_BOOK.md 第 9 节、IMPLEMENTATION_PLAN.md §6。
// 报告包含输入矩阵、条件类型、备注、schemaVersion、definitionVersion、
// 全部排除组与见证、两类完整前沿、各总数、当前选择和剩余未知项；
// 全部结果无截断。报告是数据快照，不声称来源真实。
// 用户内容只当纯文本处理：标题、标签、备注在写入报告前做 HTML 转义，
// 备注中的 <script> 等标签只显示为文字，永不执行；表格内再转义竖线。
// 本文件是纯函数：输入同一份不可变快照，输出逐字节确定的文本（LF、
// 末尾换行）。不做 HTML 或富 Markdown 渲染。

import type {
  Analysis,
  CaseDocument,
  MakeAnalysisReport,
  Route,
  Selection,
} from "../domain/types.js";
import { normalizeCase } from "../core/normalize.js";

const STATE_TEXT = { pass: "满足", fail: "不满足", unknown: "未知" } as const;
const MODE_TEXT = { locked: "不可协商", negotiable: "可协商" } as const;

/**
 * 用户内容转义：只当纯文本。&、<、> 转为 HTML 实体，使备注中的标签
 * 在渲染时只显示为文字；竖线转义，避免破坏 Markdown 表格。
 * 注意：转义只发生在报告文本层，原始备注本身不被改写。
 */
export function escapeMdText(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\|/g, "\\|");
}

/** 集合写成 {C1, C2}；空集合写成 {}。 */
function formatIdSet(ids: readonly string[]): string {
  return ids.length === 0 ? "{}" : `{${ids.join(", ")}}`;
}

/** 找标签：找不到时只写 ID（防御性；已验证文档不会走到这里）。 */
function labelOf(
  id: string,
  items: readonly { id: string; label: string }[],
): string {
  const found = items.find((item) => item.id === id);
  return found === undefined ? id : `${id} ${escapeMdText(found.label)}`;
}

function renderRoute(
  route: Route,
  doc: CaseDocument,
  heading: string,
): string[] {
  const retained = doc.conditions.filter(
    (condition) => !route.relaxedConditionIds.includes(condition.id),
  );
  const lines: string[] = [heading];
  lines.push(`- 放宽条件：${formatIdSet(route.relaxedConditionIds)}`);
  lines.push(
    `- 保留要求：${retained.length === 0 ? "无（保留条件 0 条，当前没有剩余检查条件）" : retained.map((c) => labelOf(c.id, doc.conditions)).join("、")}`,
  );
  lines.push(
    `- 按表满足：${route.satisfiedOptionIds.length === 0 ? "无" : route.satisfiedOptionIds.map((id) => labelOf(id, doc.options)).join("、")}`,
  );
  if (route.pendingOptions.length === 0) {
    lines.push("- 待核实：无");
  } else {
    lines.push("- 待核实：");
    for (const pending of route.pendingOptions) {
      lines.push(
        `  - ${labelOf(pending.optionId, doc.options)}（未知：${pending.unknownConditionIds.map((id) => labelOf(id, doc.conditions)).join("、")}）`,
      );
    }
  }
  return lines;
}

/**
 * 冻结 API：生成 Markdown 分析报告（含全部集合与见证）。
 * 输入文档先规范化（排序、trim、LF），不修改原文档；分析与选择
 * 按传入快照原样呈现，不重新计算、不截断。
 */
export const makeAnalysisReport: MakeAnalysisReport = (
  doc: Readonly<CaseDocument>,
  analysis: Analysis,
  selection: Selection,
): string => {
  const normalized = normalizeCase(doc);
  const lines: string[] = [];
  lines.push("# 取舍台分析报告");
  lines.push("");
  lines.push(`- 标题：${escapeMdText(normalized.title)}`);
  lines.push(`- 案例 schemaVersion：${normalized.schemaVersion}`);
  lines.push(`- 定义版本：${analysis.definitionVersion}`);
  lines.push("");

  // 输入矩阵
  lines.push("## 输入矩阵");
  lines.push("");
  const headerCells = ["方案", ...normalized.conditions.map((c) => `${c.id} ${escapeMdText(c.label)}（${MODE_TEXT[c.mode]}）`)];
  lines.push(`| ${headerCells.join(" | ")} |`);
  lines.push(`| ${headerCells.map(() => "---").join(" | ")} |`);
  for (const option of normalized.options) {
    const cells = normalized.cells.filter((cell) => cell.optionId === option.id);
    const row = [`${option.id} ${escapeMdText(option.label)}`];
    for (const condition of normalized.conditions) {
      const cell = cells.find((c) => c.conditionId === condition.id);
      row.push(cell === undefined ? "—" : STATE_TEXT[cell.state]);
    }
    lines.push(`| ${row.join(" | ")} |`);
  }
  lines.push("");

  // 备注（原文转义后呈现；换行保留为缩进续行，仍是纯文本）
  lines.push("## 备注");
  lines.push("");
  const noted = normalized.cells.filter((cell) => cell.note !== "");
  if (noted.length === 0) {
    lines.push("（无备注）");
  } else {
    for (const cell of noted) {
      const escaped = escapeMdText(cell.note);
      const [first, ...rest] = escaped.split("\n");
      lines.push(`- ${labelOf(cell.optionId, normalized.options)} / ${labelOf(cell.conditionId, normalized.conditions)}：${first}`);
      for (const continuation of rest) {
        lines.push(`  ${continuation}`);
      }
    }
  }
  lines.push("");

  // 候选结果
  const satisfied = analysis.baseline.filter((c) => c.status === "satisfied");
  const needsCheck = analysis.baseline.filter((c) => c.status === "needs_check");
  const excluded = analysis.baseline.filter((c) => c.status === "excluded");
  lines.push(
    `## 候选结果（共 ${analysis.baseline.length} 个：按表满足 ${satisfied.length} 个、待核实 ${needsCheck.length} 个、已排除 ${excluded.length} 个）`,
  );
  lines.push("");
  for (const candidate of analysis.baseline) {
    const statusText =
      candidate.status === "satisfied"
        ? "按表满足"
        : candidate.status === "needs_check"
          ? "待核实"
          : "已排除";
    const parts = [`- ${labelOf(candidate.optionId, normalized.options)}：${statusText}`];
    if (candidate.failedConditionIds.length > 0) {
      parts.push(`不满足：${candidate.failedConditionIds.map((id) => labelOf(id, normalized.conditions)).join("、")}`);
    }
    if (candidate.unknownConditionIds.length > 0) {
      parts.push(`未知：${candidate.unknownConditionIds.map((id) => labelOf(id, normalized.conditions)).join("、")}`);
    }
    lines.push(parts.join("；"));
  }
  lines.push("");

  // 已知排除组与见证
  lines.push(`## 已知排除组（共 ${analysis.exclusionGroups.length} 组）`);
  lines.push("");
  if (analysis.exclusionGroups.length === 0) {
    lines.push("（无）");
  } else {
    analysis.exclusionGroups.forEach((group, index) => {
      lines.push(`### ${index + 1}. ${formatIdSet(group.conditionIds)}`);
      for (const witness of group.witnesses) {
        lines.push(
          `- 去掉 ${witness.removedConditionId} 后，${witness.survivingOptionIds.map((id) => labelOf(id, normalized.options)).join("、")}不再被本组排除`,
        );
      }
      lines.push("");
    });
  }

  // 两类前沿
  const renderFrontier = (title: string, routes: readonly Route[]): void => {
    lines.push(`## ${title}（共 ${routes.length} 条）`);
    lines.push("");
    if (routes.length === 0) {
      lines.push("（无）");
      lines.push("");
      return;
    }
    routes.forEach((route, index) => {
      lines.push(...renderRoute(route, normalized, `### ${index + 1}. 放宽 ${formatIdSet(route.relaxedConditionIds)}`));
      lines.push("");
    });
  };
  renderFrontier("尚有可能的放宽路线", analysis.possibleFrontier);
  renderFrontier("按表满足的放宽路线", analysis.confirmedFrontier);

  // 当前选择
  lines.push("## 当前选择");
  lines.push("");
  if (selection === null) {
    lines.push("（未选择取舍路线）");
  } else {
    const frontier =
      selection.frontier === "possible"
        ? analysis.possibleFrontier
        : analysis.confirmedFrontier;
    const wanted = [...selection.relaxedConditionIds].sort();
    const route = frontier.find((r) => {
      const ids = [...r.relaxedConditionIds].sort();
      return (
        ids.length === wanted.length && ids.every((id, i) => id === wanted[i])
      );
    });
    lines.push(
      `- 前沿：${selection.frontier === "possible" ? "尚有可能" : "按表满足"}；放宽：${formatIdSet(selection.relaxedConditionIds)}`,
    );
    if (route === undefined) {
      lines.push("- （该路线不在其标注的前沿中）");
    } else {
      lines.push(...renderRoute(route, normalized, "").slice(1));
    }
  }
  lines.push("");

  // 剩余未知项：全部未知格子 + 所选路线下的待核实
  lines.push("## 剩余未知项");
  lines.push("");
  const unknownCells = normalized.cells.filter((cell) => cell.state === "unknown");
  if (unknownCells.length === 0) {
    lines.push("（无未知格子）");
  } else {
    lines.push("全部未知格子：");
    for (const cell of unknownCells) {
      lines.push(
        `- ${labelOf(cell.optionId, normalized.options)} / ${labelOf(cell.conditionId, normalized.conditions)}`,
      );
    }
  }
  lines.push("");
  return `${lines.join("\n")}\n`;
};
