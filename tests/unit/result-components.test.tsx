// P013 T008 — 结果与取舍界面组件测试。
//
// 无 jsdom（Node 环境；package 冻结，不新增依赖）：
// - 渲染断言用 react-dom/server 的 renderToStaticMarkup；
// - 交互断言直接调用无 hook 的纯组件函数，触发返回元素树上的处理器；
// - 含 useState 的 FrontierSection / ExclusionGroups / ResultsSection
//   只做静态标记断言（initialExpanded 覆盖展开态），真实浏览器交互
//   由 T010 的 E2E 补。
// 夹具驱动：全部 Analysis 由生产 analyzeCase 对 TD01–TD07 冻结输入
// 实时算出，并与 expected.json 逐字段比对，防 mock 与金标准漂移。
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { analyzeCase } from "../../src/core/analyze.js";
import type {
  Analysis,
  CaseDocument,
  Route,
} from "../../src/domain/types.js";
import { sampleCaseA } from "../../src/mocks/index.js";
import { analyze, createStore, selectRoute } from "../../src/state/session.js";
import { CandidateGroups } from "../../src/components/results/CandidateGroups.js";
import { ExclusionGroups } from "../../src/components/results/ExclusionGroups.js";
import { FrontierSection } from "../../src/components/results/FrontierSection.js";
import { ResultsSection } from "../../src/components/results/ResultsSection.js";
import { RouteCard } from "../../src/components/results/RouteCard.js";
import {
  groupBaseline,
  joinLabels,
  lockedConditionsInExclusions,
  relaxedCellStates,
  retainedConditionIds,
  routeHasLocked,
  routeRelaxesUnknown,
} from "../../src/components/results/results-helpers.js";

const FIXTURES = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "fixtures",
);

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

function loadCase(group: string, file = "input.json"): CaseDocument {
  return readJson<CaseDocument>(join(FIXTURES, group, file));
}

function loadExpected(group: string, file = "expected.json"): Analysis {
  return readJson<Analysis>(join(FIXTURES, group, file));
}

/** 生产引擎对冻结输入的实时分析（与 expected 逐字段一致才继续）。 */
function analyzed(group: string, inputFile = "input.json", expectedFile = "expected.json"): { doc: CaseDocument; analysis: Analysis } {
  const doc = loadCase(group, inputFile);
  const analysis = analyzeCase(doc);
  expect(analysis).toEqual(loadExpected(group, expectedFile));
  return { doc, analysis };
}

function markup(element: ReactElement): string {
  return renderToStaticMarkup(element);
}

// ---------------------------------------------------------------------------
// 元素树工具：展开无 hook 的函数组件，查找元素、触发处理器
// ---------------------------------------------------------------------------

type AnyProps = Record<string, unknown>;

function childElements(el: ReactElement): ReactElement[] {
  const out: ReactElement[] = [];
  const walk = (node: unknown): void => {
    if (node === undefined || node === null || typeof node === "boolean") {
      return;
    }
    // JSX 里的 map 结果是嵌套数组，必须递归展平。
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    if (
      typeof node === "object" &&
      node !== null &&
      "type" in node &&
      "props" in node
    ) {
      const element = node as ReactElement;
      out.push(element);
      const props = element.props as AnyProps;
      if (props && "children" in props) walk(props.children);
    }
  };
  walk(el);
  return out;
}

function findButtons(root: ReactElement): ReactElement[] {
  return childElements(root).filter((el) => el.type === "button");
}

function buttonWithLabel(root: ReactElement, label: string): ReactElement {
  const found = findButtons(root).find((el) => {
    const props = el.props as AnyProps;
    return (
      typeof props["aria-label"] === "string" &&
      (props["aria-label"] as string).includes(label)
    );
  });
  if (!found) throw new Error(`找不到 aria-label 含「${label}」的按钮`);
  return found;
}

function clickButton(el: ReactElement): void {
  const props = el.props as AnyProps;
  const onClick = props.onClick as (() => void) | undefined;
  expect(typeof onClick).toBe("function");
  onClick?.();
}

// ---------------------------------------------------------------------------
// 纯辅助函数
// ---------------------------------------------------------------------------

describe("results-helpers", () => {
  it("样例 A 基线分组为 0 / 0 / 3", () => {
    const { analysis } = analyzed("TD01");
    const { satisfied, needsCheck, excluded } = groupBaseline(analysis);
    expect(satisfied).toHaveLength(0);
    expect(needsCheck).toHaveLength(0);
    expect(excluded.map((s) => s.optionId)).toEqual(["A", "B", "C"]);
  });

  it("被取消格子的原先状态按 fail / unknown 分开列出", () => {
    const { doc, analysis } = analyzed("TD01");
    const [routeC2] = analysis.possibleFrontier;
    expect(routeC2.relaxedConditionIds).toEqual(["C2"]);
    expect(relaxedCellStates(doc, routeC2)).toEqual([
      { conditionId: "C2", failOptionIds: ["B"], unknownOptionIds: [] },
    ]);
    const routeC2C4 = analysis.confirmedFrontier.find((r) =>
      r.relaxedConditionIds.includes("C4"),
    )!;
    expect(
      relaxedCellStates(doc, routeC2C4).find((e) => e.conditionId === "C4"),
    ).toEqual({ conditionId: "C4", failOptionIds: ["A"], unknownOptionIds: ["B"] });
  });

  it("保留条件为原表减去放宽集合；全部放宽时为空", () => {
    const { doc, analysis } = analyzed("TD01");
    expect(retainedConditionIds(doc, analysis.possibleFrontier[0])).toEqual([
      "C1",
      "C3",
      "C4",
    ]);
    const td06 = analyzed("TD06", "input-01.json", "expected-01.json");
    const allRelaxed = td06.analysis.confirmedFrontier[0];
    expect(allRelaxed.relaxedConditionIds).toEqual(["C1", "C2", "C3", "C4"]);
    expect(retainedConditionIds(td06.doc, allRelaxed)).toEqual([]);
  });

  it("路线含 locked 条件即无效；引擎路线均不含 locked", () => {
    const { doc, analysis } = analyzed("TD01");
    for (const route of [
      ...analysis.possibleFrontier,
      ...analysis.confirmedFrontier,
    ]) {
      expect(routeHasLocked(doc, route)).toBe(false);
    }
    const bad: Route = {
      relaxedConditionIds: ["C1"],
      satisfiedOptionIds: [],
      pendingOptions: [],
    };
    expect(routeHasLocked(doc, bad)).toBe(true);
  });

  it("取消 unknown 的判定：只放宽 C2 为否，含 C4 为是", () => {
    const { doc, analysis } = analyzed("TD01");
    expect(routeRelaxesUnknown(doc, analysis.possibleFrontier[0])).toBe(false);
    expect(routeRelaxesUnknown(doc, analysis.confirmedFrontier[0])).toBe(true);
  });

  it("参与排除组的 locked 条件可列出；空标签列表显示（无）", () => {
    const td03 = analyzed("TD03");
    expect(lockedConditionsInExclusions(td03.doc, td03.analysis)).toEqual([
      "C1",
    ]);
    expect(joinLabels([])).toBe("（无）");
    expect(joinLabels(["甲", "乙"])).toBe("甲、乙");
  });
});

// ---------------------------------------------------------------------------
// 三类候选分组
// ---------------------------------------------------------------------------

describe("CandidateGroups", () => {
  it("样例 A：三组数量 0 / 0 / 3，失败原因列出条件名", () => {
    const { doc, analysis } = analyzed("TD01");
    const html = markup(<CandidateGroups doc={doc} analysis={analysis} />);
    expect(html).toContain("按表满足（0）");
    expect(html).toContain("待核实（0）");
    expect(html).toContain("已排除（3）");
    expect(html).toContain("结对练习");
    expect(html).toContain("不满足：");
    expect(html).toContain("三十分钟内");
  });

  it("点击失败原因按钮定位对应条件", () => {
    const { doc, analysis } = analyzed("TD01");
    const onLocateCondition = vi.fn();
    const root = CandidateGroups({
      doc,
      analysis,
      onLocateCondition,
    }) as unknown as ReactElement;
    clickButton(buttonWithLabel(root, "定位条件「三十分钟内」"));
    expect(onLocateCondition).toHaveBeenCalledWith("C2");
  });

  it("全部满足时三组为 3 / 0 / 0，待核实组显示（无）", () => {
    const { doc, analysis } = analyzed("TD04");
    const html = markup(<CandidateGroups doc={doc} analysis={analysis} />);
    expect(html).toContain("按表满足（3）");
    expect(html).toContain("待核实（0）");
    expect(html).toContain("已排除（0）");
  });

  it("有未知无失败时待核实组列出未知条件", () => {
    const { doc, analysis } = analyzed("TD05");
    const html = markup(<CandidateGroups doc={doc} analysis={analysis} />);
    expect(html).toContain("待核实（3）");
    expect(html).toContain("已排除（0）");
    expect(html).toContain("待核实：");
  });
});

// ---------------------------------------------------------------------------
// 已知排除组与见证
// ---------------------------------------------------------------------------

describe("ExclusionGroups", () => {
  it("样例 A：两组全显，见证措辞不写成已核实可行", () => {
    const { doc, analysis } = analyzed("TD01");
    const html = markup(<ExclusionGroups doc={doc} analysis={analysis} />);
    expect(html).toContain("已知排除组（共 2 组）");
    expect(html).toContain("去掉「三十分钟内」后，结对练习不再被这组已知排除。");
    expect(html).toContain("见证只表示去掉该条件后不再被这组排除，不代表已核实可行。");
    // “已核实可行”只出现在上述否定性提示里一次，见证行本身不作此宣称。
    expect(html.split("已核实可行").length - 1).toBe(1);
    expect(html).toContain("无需参与者登录（不可协商）");
  });

  it("无排除组时显示没有已知排除组", () => {
    const { doc, analysis } = analyzed("TD05");
    const html = markup(<ExclusionGroups doc={doc} analysis={analysis} />);
    expect(html).toContain("没有已知排除组。");
  });

  it("TD07-32-groups：默认只显示前 6 组，按钮写明展开其余 26 条", () => {
    const { doc, analysis } = analyzed(
      "TD07",
      "input-32-groups.json",
      "expected-32-groups.json",
    );
    expect(analysis.exclusionGroups).toHaveLength(32);
    const html = markup(<ExclusionGroups doc={doc} analysis={analysis} />);
    expect(html).toContain("已知排除组（共 32 组）");
    expect(html).toContain("排除组 6：");
    expect(html).not.toContain("排除组 7：");
    expect(html).toContain("展开其余 26 条");
  });

  it("TD07-32-groups：展开态显示全部 32 组，不再有展开按钮", () => {
    const { doc, analysis } = analyzed(
      "TD07",
      "input-32-groups.json",
      "expected-32-groups.json",
    );
    const html = markup(
      <ExclusionGroups doc={doc} analysis={analysis} initialExpanded />,
    );
    expect(html).toContain("排除组 32：");
    expect(html).not.toContain("展开其余");
  });
});

// ---------------------------------------------------------------------------
// 单条路线卡片
// ---------------------------------------------------------------------------

describe("RouteCard", () => {
  it("可能路线 {C2}：保留 3 条、按表满足无、待核实列出剩余未知", () => {
    const { doc, analysis } = analyzed("TD01");
    const route = analysis.possibleFrontier[0];
    const html = markup(
      <RouteCard
        doc={doc}
        route={route}
        frontier="possible"
        selection={null}
      />,
    );
    expect(html).toContain("放宽 1 条：三十分钟内");
    expect(html).toContain("继续保留（3 条）：无需参与者登录、每人有实操、可导出个人作品");
    expect(html).toContain("原先不满足：结对练习；原先未知：（无）");
    expect(html).not.toContain("取消要求并不代表核实该事实。");
    expect(html).toContain("按表满足：（无）");
    expect(html).toContain("结对练习");
    expect(html).toContain("还未知：可导出个人作品");
    expect(html).toContain("预览这组取舍");
  });

  it("确认路线 {C2,C4}：按表满足为结对练习，并显示取消不代表核实", () => {
    const { doc, analysis } = analyzed("TD01");
    const route = analysis.confirmedFrontier[0];
    expect(route.relaxedConditionIds).toEqual(["C2", "C4"]);
    const html = markup(
      <RouteCard
        doc={doc}
        route={route}
        frontier="confirmed"
        selection={null}
      />,
    );
    expect(html).toContain("放宽 2 条：三十分钟内、可导出个人作品");
    expect(html).toContain("按表满足：结对练习");
    expect(html).toContain("取消要求并不代表核实该事实。");
    expect(html).toContain("原先未知：结对练习");
  });

  it("空移除路线标题为“无需先放宽”", () => {
    const { doc, analysis } = analyzed("TD04");
    const route = analysis.possibleFrontier[0];
    expect(route.relaxedConditionIds).toEqual([]);
    const html = markup(
      <RouteCard
        doc={doc}
        route={route}
        frontier="possible"
        selection={null}
      />,
    );
    expect(html).toContain("无需先放宽");
    expect(html).toContain("继续保留（4 条）");
  });

  it("全部放宽时显示保留条件 0 条，不显示已验证结论", () => {
    const { doc, analysis } = analyzed("TD06", "input-01.json", "expected-01.json");
    const route = analysis.confirmedFrontier[0];
    const html = markup(
      <RouteCard
        doc={doc}
        route={route}
        frontier="confirmed"
        selection={null}
      />,
    );
    expect(html).toContain("保留条件0条，当前没有剩余检查条件。");
    expect(html).not.toContain("已验证");
  });

  it("含 locked 条件的路线显示错误且不提供预览按钮", () => {
    const { doc } = analyzed("TD01");
    const bad: Route = {
      relaxedConditionIds: ["C1"],
      satisfiedOptionIds: [],
      pendingOptions: [],
    };
    const html = markup(
      <RouteCard doc={doc} route={bad} frontier="possible" selection={null} />,
    );
    expect(html).toContain("无效路线：放宽集合包含不可协商条件，不能预览。");
    expect(html).not.toContain("预览这组取舍");
  });

  it("点击预览回调传回前沿与放宽集合；已选时显示已选状态", () => {
    const { doc, analysis } = analyzed("TD01");
    const route = analysis.possibleFrontier[0];
    const onPreview = vi.fn();
    const root = RouteCard({
      doc,
      route,
      frontier: "possible",
      selection: null,
      onPreview,
    }) as unknown as ReactElement;
    const preview = findButtons(root).find((el) =>
      markup(el).includes("预览这组取舍"),
    );
    expect(preview).toBeDefined();
    clickButton(preview!);
    expect(onPreview).toHaveBeenCalledWith({
      frontier: "possible",
      relaxedConditionIds: ["C2"],
    });

    const selectedHtml = markup(
      <RouteCard
        doc={doc}
        route={route}
        frontier="possible"
        selection={{ frontier: "possible", relaxedConditionIds: ["C2"] }}
      />,
    );
    expect(selectedHtml).toContain("已选这条路线");
    expect(selectedHtml).not.toContain("预览这组取舍");
  });
});

// ---------------------------------------------------------------------------
// 前沿分区
// ---------------------------------------------------------------------------

describe("FrontierSection", () => {
  it("样例 A 可能前沿：标题、副文案、帮助文本与两条路线齐全", () => {
    const { doc, analysis } = analyzed("TD01");
    const html = markup(
      <FrontierSection
        doc={doc}
        frontier="possible"
        routes={analysis.possibleFrontier}
        selection={null}
      />,
    );
    expect(html).toContain("尚有可能的路线（共 2 条）");
    expect(html).toContain("消除已知不满足项；可能仍有未知，也可能已按表满足。");
    expect(html).toContain("没有多余放宽项的路线：少放宽其中任何一条，就达不到这一类恢复目标。");
    expect(html).toContain("放宽 1 条：三十分钟内");
    expect(html).toContain("放宽 2 条：每人有实操、可导出个人作品");
    expect(html).not.toContain("展开其余");
  });

  it("确认前沿标题与副文案与可能前沿不同", () => {
    const { doc, analysis } = analyzed("TD01");
    const html = markup(
      <FrontierSection
        doc={doc}
        frontier="confirmed"
        routes={analysis.confirmedFrontier}
        selection={null}
      />,
    );
    expect(html).toContain("按当前填写状态满足剩余条件的路线（共 2 条）");
    expect(html).toContain("至少有一个候选在保留条件上全部为满足。");
  });

  it("空前沿显示没有符合这一类目标的路线", () => {
    const { doc, analysis } = analyzed("TD03");
    expect(analysis.possibleFrontier).toEqual([]);
    expect(analysis.confirmedFrontier).toEqual([]);
    const html = markup(
      <FrontierSection
        doc={doc}
        frontier="possible"
        routes={analysis.possibleFrontier}
        selection={null}
      />,
    );
    expect(html).toContain("没有符合这一类目标的路线。");
  });

  it("超过 6 条时默认只显示前 6 条，展开态显示全部（人工构造 7 条）", () => {
    const { doc, analysis } = analyzed("TD01");
    const extra: Route[] = [
      ["C2"],
      ["C3"],
      ["C4"],
      ["C2", "C3"],
      ["C2", "C4"],
      ["C3", "C4"],
      ["C2", "C3", "C4"],
    ].map((relaxedConditionIds) => ({
      relaxedConditionIds,
      satisfiedOptionIds: [],
      pendingOptions: [],
    }));
    void analysis;
    const collapsed = markup(
      <FrontierSection
        doc={doc}
        frontier="possible"
        routes={extra}
        selection={null}
      />,
    );
    expect(collapsed).toContain("尚有可能的路线（共 7 条）");
    expect(collapsed).toContain("展开其余 1 条");
    const expanded = markup(
      <FrontierSection
        doc={doc}
        frontier="possible"
        routes={extra}
        selection={null}
        initialExpanded
      />,
    );
    expect(expanded).toContain("放宽 3 条：三十分钟内、每人有实操、可导出个人作品");
    expect(expanded).not.toContain("展开其余");
  });

  it("TD07-32-groups：两类前沿各 5 条，顺序与引擎一致", () => {
    const { doc, analysis } = analyzed(
      "TD07",
      "input-32-groups.json",
      "expected-32-groups.json",
    );
    const html = markup(
      <FrontierSection
        doc={doc}
        frontier="possible"
        routes={analysis.possibleFrontier}
        selection={null}
      />,
    );
    expect(html).toContain("尚有可能的路线（共 5 条）");
    // 引擎按（条数，ID 字典序）排序：路线标题“条件10、条件9”在“条件3、条件4”之前。
    const titleC10 = html.indexOf("放宽 2 条：条件10、条件9");
    const titleC3 = html.indexOf("放宽 2 条：条件3、条件4");
    expect(titleC10).toBeGreaterThan(-1);
    expect(titleC3).toBeGreaterThan(-1);
    expect(titleC10).toBeLessThan(titleC3);
  });
});

// ---------------------------------------------------------------------------
// 结果段组合与真实会话流程
// ---------------------------------------------------------------------------

describe("ResultsSection", () => {
  it("样例 A 真实会话流程：状态行、三组、前沿与已选路线齐全", () => {
    const analyzedResult = analyze(createStore(sampleCaseA));
    expect(analyzedResult.ok).toBe(true);
    if (!analyzedResult.ok) throw new Error("analyze 失败");
    const selected = selectRoute(analyzedResult.value, {
      frontier: "possible",
      relaxedConditionIds: ["C2"],
    });
    expect(selected.ok).toBe(true);
    if (!selected.ok) throw new Error("selectRoute 失败");
    const store = selected.value;
    const html = markup(
      <ResultsSection
        doc={store.session.doc}
        analysis={store.session.analysis!}
        selection={store.session.selection}
      />,
    );
    expect(html).toContain("读懂结果");
    expect(html).toContain("比较取舍");
    expect(html).toContain("当前录入候选均有不满足项。");
    expect(html).toContain("已知排除组（共 2 组）");
    expect(html).toContain("尚有可能的路线（共 2 条）");
    expect(html).toContain("按当前填写状态满足剩余条件的路线（共 2 条）");
    expect(html).toContain("已选这条路线");
  });

  it("TD03：两类前沿为空时解释锁定条件，不生成违规放宽路线", () => {
    const { doc, analysis } = analyzed("TD03");
    const html = markup(
      <ResultsSection doc={doc} analysis={analysis} selection={null} />,
    );
    expect(html).toContain("没有符合这一类目标的路线。");
    expect(html).toContain(
      "以下不可协商条件参与了排除，无法通过放宽恢复：无需参与者登录。",
    );
    expect(html).not.toContain("预览这组取舍");
  });

  it("TD05：有未知无失败时显示还有待核实的信息，确认前沿为空", () => {
    const { doc, analysis } = analyzed("TD05");
    const html = markup(
      <ResultsSection doc={doc} analysis={analysis} selection={null} />,
    );
    expect(html).toContain("还有待核实的信息。不能说全部方案失败。");
    expect(html).toContain("无需先放宽");
  });

  it("全段文案不含禁用的结论词", () => {
    const { doc, analysis } = analyzed("TD01");
    const html = markup(
      <ResultsSection doc={doc} analysis={analysis} selection={null} />,
    );
    for (const banned of ["最佳", "最低代价", "事实已验证", "现实无解"]) {
      expect(html).not.toContain(banned);
    }
  });
});
