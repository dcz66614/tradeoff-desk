// P013 T007 — 输入界面组件测试。
//
// 无 jsdom（Node 环境；package 冻结，不新增依赖）：
// - 渲染断言用 react-dom/server 的 renderToStaticMarkup；
// - 交互断言直接调用无 hook 的纯组件函数，触发返回元素树上的处理器；
// - InputSection（含 useState）只做静态标记断言，其动作接线由纯子组件
//   与 input-helpers 的单测覆盖，真实浏览器交互由 T010 的 E2E 补。
import { describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { applyAction, type SessionAction } from "../../src/state/actions.js";
import { createEmptyStore, createStore } from "../../src/state/session.js";
import { isStale } from "../../src/state/selectors.js";
import type {
  CaseDocument,
  Condition,
  Option,
} from "../../src/domain/types.js";
import { sampleCaseA, sampleCaseB } from "../../src/mocks/index.js";
import { AddField } from "../../src/components/input/AddField.js";
import { AnalyzeBar } from "../../src/components/input/AnalyzeBar.js";
import { CellDetail } from "../../src/components/input/CellDetail.js";
import { CellSelect } from "../../src/components/input/CellSelect.js";
import { ConditionList } from "../../src/components/input/ConditionList.js";
import { InputSection } from "../../src/components/input/InputSection.js";
import { MatrixTable } from "../../src/components/input/MatrixTable.js";
import { OptionList } from "../../src/components/input/OptionList.js";
import { SampleButtons } from "../../src/components/input/SampleButtons.js";
import { TitleField } from "../../src/components/input/TitleField.js";
import {
  buildAddCondition,
  buildAddOption,
  nextConditionId,
  nextOptionId,
  validateNewLabel,
} from "../../src/components/input/input-helpers.js";

// ---------------------------------------------------------------------------
// 元素树工具：展开无 hook 的函数组件，查找元素、触发处理器、取可见文字
// ---------------------------------------------------------------------------

type AnyProps = Record<string, unknown>;

function markup(element: ReactElement): string {
  return renderToStaticMarkup(element);
}

function childElements(el: ReactElement): ReactElement[] {
  const out: ReactElement[] = [];
  const walk = (node: unknown): void => {
    if (node === undefined || node === null || typeof node === "boolean") {
      return;
    }
    // JSX 里的 map 结果是嵌套数组，必须递归展平，否则表格的 <td> 会被丢掉。
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    if (
      typeof node === "object" &&
      "type" in (node as Record<string, unknown>)
    ) {
      out.push(node as ReactElement);
    }
  };
  walk((el.props as AnyProps).children);
  return out;
}

/** 展开一棵 React 元素树（直接调用无 hook 的函数组件）。 */
function expand(root: ReactElement, out: ReactElement[] = []): ReactElement[] {
  out.push(root);
  if (typeof root.type === "function") {
    const rendered = (root.type as (props: AnyProps) => ReactElement)(
      root.props as AnyProps,
    );
    expand(rendered, out);
    return out;
  }
  for (const child of childElements(root)) expand(child, out);
  return out;
}

function findAll(
  root: ReactElement,
  pred: (el: ReactElement) => boolean,
): ReactElement[] {
  return expand(root).filter(pred);
}

function findOne(
  root: ReactElement,
  pred: (el: ReactElement) => boolean,
): ReactElement {
  const found = findAll(root, pred);
  expect(found).toHaveLength(1);
  return found[0];
}

function propsOf(el: ReactElement): AnyProps {
  return el.props as AnyProps;
}

/** 元素及其子树渲染出的可见文字（字符串子节点拼接）。 */
function textOf(el: ReactElement): string {
  let text = "";
  for (const node of expand(el)) {
    const children = (node.props as AnyProps).children;
    if (typeof children === "string") text += children;
    if (typeof children === "number") text += String(children);
  }
  return text;
}

function click(el: ReactElement): void {
  const onClick = propsOf(el).onClick as (() => void) | undefined;
  expect(typeof onClick).toBe("function");
  onClick?.();
}

function changeValue(el: ReactElement, value: string): void {
  const onChange = propsOf(el).onChange as
    | ((e: { target: { value: string } }) => void)
    | undefined;
  expect(typeof onChange).toBe("function");
  onChange?.({ target: { value } });
}

/** 所有匹配的 select（矩阵同一格在表格与卡片各渲染一次，应得 2 个）。 */
function selectsByAriaLabel(root: ReactElement, label: string): ReactElement[] {
  return findAll(
    root,
    (el) => el.type === "select" && propsOf(el)["aria-label"] === label,
  );
}

/** 唯一匹配的 select（非矩阵组件用）。 */
function singleSelectByAriaLabel(
  root: ReactElement,
  label: string,
): ReactElement {
  const found = selectsByAriaLabel(root, label);
  expect(found).toHaveLength(1);
  return found[0];
}

function buttonByText(root: ReactElement, text: string): ReactElement {
  return findOne(
    root,
    (el) => el.type === "button" && textOf(el).includes(text),
  );
}

function docWith(options: Option[], conditions: Condition[]): CaseDocument {
  return {
    schemaVersion: "1.0.0",
    title: "t",
    options,
    conditions,
    cells: [],
  };
}

// ---------------------------------------------------------------------------
// CellSelect
// ---------------------------------------------------------------------------

describe("CellSelect", () => {
  const base = {
    optionLabel: "屏幕演示",
    conditionLabel: "无需参与者登录",
    onChange: () => undefined,
  };

  it("选项按 未知/满足/不满足 排列，值与中文一一对应", () => {
    const html = markup(<CellSelect {...base} value="unknown" />);
    expect(html).toContain('<option value="unknown" selected="">未知</option>');
    expect(html).toContain('<option value="pass">满足</option>');
    expect(html).toContain('<option value="fail">不满足</option>');
    expect(html.indexOf('value="unknown"')).toBeLessThan(
      html.indexOf('value="pass"'),
    );
    expect(html.indexOf('value="pass"')).toBeLessThan(
      html.indexOf('value="fail"'),
    );
  });

  it("选中项随 value 变化（三态逐一核对）", () => {
    for (const [value, label] of [
      ["unknown", "未知"],
      ["pass", "满足"],
      ["fail", "不满足"],
    ] as const) {
      const html = markup(
        <CellSelect {...base} value={value} />,
      );
      expect(html).toContain(
        `<option value="${value}" selected="">${label}</option>`,
      );
    }
  });

  it("有可访问名称：包含方案与条件名称", () => {
    const html = markup(<CellSelect {...base} value="pass" />);
    expect(html).toContain(
      'aria-label="方案「屏幕演示」× 条件「无需参与者登录」的状态"',
    );
  });

  it("图形符号与状态一致（未知 ？ / 满足 ✓ / 不满足 ✕），且对读屏隐藏", () => {
    expect(markup(<CellSelect {...base} value="unknown" />)).toContain("？");
    expect(markup(<CellSelect {...base} value="pass" />)).toContain("✓");
    expect(markup(<CellSelect {...base} value="fail" />)).toContain("✕");
    expect(markup(<CellSelect {...base} value="pass" />)).toContain(
      'aria-hidden="true"',
    );
  });

  it("改选后回调收到新状态", () => {
    const onChange = vi.fn();
    const tree = CellSelect({
      ...base,
      value: "unknown",
      onChange,
    });
    const select = findOne(tree, (el) => el.type === "select");
    changeValue(select, "pass");
    expect(onChange).toHaveBeenCalledWith("pass");
  });

  it("disabled 透传到原生 select", () => {
    const html = markup(<CellSelect {...base} value="unknown" disabled />);
    expect(html).toContain("disabled");
  });
});

// ---------------------------------------------------------------------------
// CellDetail
// ---------------------------------------------------------------------------

describe("CellDetail", () => {
  const base = {
    optionId: "B",
    conditionId: "C4",
    optionLabel: "结对练习",
    conditionLabel: "可导出个人作品",
    value: "unknown" as const,
    note: "未查",
    onStateChange: () => undefined,
    onNoteChange: () => undefined,
    onClose: () => undefined,
  };

  it("标题写明方案 × 条件，备注框上限 200 字并显示计数", () => {
    const html = markup(<CellDetail {...base} />);
    expect(html).toContain("选中格：方案「结对练习」× 条件「可导出个人作品」");
    expect(html).toContain('maxLength="200"');
    expect(html).toContain("2 / 200 字");
    expect(html).toContain("备注只作依据记录，不参与计算");
  });

  it("改备注后回调收到新文本", () => {
    const onNoteChange = vi.fn();
    const tree = CellDetail({ ...base, onNoteChange });
    const textarea = findOne(tree, (el) => el.type === "textarea");
    changeValue(textarea, "已电话确认");
    expect(onNoteChange).toHaveBeenCalledWith("已电话确认");
  });

  it("改状态后回调收到新状态", () => {
    const onStateChange = vi.fn();
    const tree = CellDetail({ ...base, onStateChange });
    const select = findOne(tree, (el) => el.type === "select");
    changeValue(select, "fail");
    expect(onStateChange).toHaveBeenCalledWith("fail");
  });

  it("关闭按钮触发 onClose", () => {
    const onClose = vi.fn();
    const tree = CellDetail({ ...base, onClose });
    click(buttonByText(tree, "关闭详情"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

// ---------------------------------------------------------------------------
// AddField
// ---------------------------------------------------------------------------

describe("AddField", () => {
  const base = {
    inputId: "new-option-label",
    inputLabel: "新方案名称",
    placeholder: "例如：小组讨论",
    value: "",
    onValueChange: () => undefined,
    onAdd: () => undefined,
    error: null as string | null,
    addLabel: "添加方案",
    maxLength: 60,
  };

  it("渲染标签、输入框（带 maxLength）与添加按钮", () => {
    const html = markup(<AddField {...base} />);
    expect(html).toContain("新方案名称");
    // React 服务端渲染保留 maxLength 的驼峰写法。
    expect(html).toContain('maxLength="60"');
    expect(html).toContain("添加方案");
  });

  it("有错误时贴近输入显示 role=alert，输入标记 aria-invalid 并关联错误", () => {
    const html = markup(<AddField {...base} error="名称不能为空。" />);
    expect(html).toContain('role="alert"');
    expect(html).toContain("名称不能为空。");
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain('aria-describedby="new-option-label-error"');
  });

  it("无错误时没有 alert，aria-invalid 为 false", () => {
    const html = markup(<AddField {...base} />);
    expect(html).not.toContain('role="alert"');
    expect(html).toContain('aria-invalid="false"');
  });

  it("点击添加触发 onAdd，输入变化触发 onValueChange", () => {
    const onAdd = vi.fn();
    const onValueChange = vi.fn();
    const tree = AddField({ ...base, onAdd, onValueChange });
    click(buttonByText(tree, "添加方案"));
    expect(onAdd).toHaveBeenCalledTimes(1);
    const input = findOne(tree, (el) => el.type === "input");
    changeValue(input, "小组讨论");
    expect(onValueChange).toHaveBeenCalledWith("小组讨论");
  });

  it("达上限时禁用输入与按钮并说明原因", () => {
    const html = markup(
      <AddField {...base} disabled disabledHint="方案已达上限 12 个。" />,
    );
    expect(html).toContain("方案已达上限 12 个。");
    expect(html.match(/disabled/g)?.length).toBeGreaterThanOrEqual(2);
  });
});

// ---------------------------------------------------------------------------
// OptionList
// ---------------------------------------------------------------------------

describe("OptionList", () => {
  const base = {
    options: sampleCaseA.options,
    draftLabel: "",
    draftError: null as string | null,
    onDraftChange: () => undefined,
    onAdd: () => undefined,
    onLabelChange: () => undefined,
    onRemove: () => undefined,
  };

  it("每行显示方案名称输入框与删除按钮（带可访问名称）", () => {
    const html = markup(<OptionList {...base} />);
    expect(html).toContain("候选方案");
    expect(html).toContain("候选方案（3 / 12）");
    expect(html).toContain('aria-label="方案 A 的名称"');
    expect(html).toContain('value="屏幕演示"');
    expect(html).toContain('aria-label="删除方案「屏幕演示」"');
  });

  it("改名称回调收到方案 id 与新名称", () => {
    const onLabelChange = vi.fn();
    const tree = OptionList({ ...base, onLabelChange });
    const input = findOne(
      tree,
      (el) =>
        el.type === "input" &&
        propsOf(el)["aria-label"] === "方案 A 的名称",
    );
    changeValue(input, "屏幕演示改");
    expect(onLabelChange).toHaveBeenCalledWith("A", "屏幕演示改");
  });

  it("点删除回调收到方案 id", () => {
    const onRemove = vi.fn();
    const tree = OptionList({ ...base, onRemove });
    const button = findOne(
      tree,
      (el) =>
        el.type === "button" &&
        propsOf(el)["aria-label"] === "删除方案「屏幕演示」",
    );
    click(button);
    expect(onRemove).toHaveBeenCalledWith("A");
  });

  it("空列表时显示显式提示而非空白", () => {
    const html = markup(<OptionList {...base} options={[]} />);
    expect(html).toContain("尚未添加方案。");
  });

  it("12 个方案时添加被禁用并说明上限", () => {
    const twelve: Option[] = Array.from({ length: 12 }, (_, i) => ({
      id: `O${i + 1}`,
      label: `方案${i + 1}`,
    }));
    const html = markup(<OptionList {...base} options={twelve} />);
    expect(html).toContain("方案已达上限 12 个。");
    const tree = OptionList({ ...base, options: twelve });
    const input = findOne(
      tree,
      (el) => el.type === "input" && propsOf(el).id === "new-option-label",
    );
    expect(propsOf(input).disabled).toBe(true);
  });

  it("草稿与错误透传到新增输入框", () => {
    const html = markup(
      <OptionList {...base} draftLabel="小组" draftError="名称与已有项目重复。" />,
    );
    expect(html).toContain('value="小组"');
    expect(html).toContain("名称与已有项目重复。");
  });
});

// ---------------------------------------------------------------------------
// ConditionList
// ---------------------------------------------------------------------------

describe("ConditionList", () => {
  const base = {
    conditions: sampleCaseA.conditions,
    draftLabel: "",
    draftError: null as string | null,
    onDraftChange: () => undefined,
    onAdd: () => undefined,
    onLabelChange: () => undefined,
    onModeChange: () => undefined,
    onRemove: () => undefined,
  };

  it("每行显示条件名称输入框与模式选择，模式文字说明在场", () => {
    const html = markup(<ConditionList {...base} />);
    expect(html).toContain("条件");
    expect(html).toContain("条件默认不可协商；改为可协商是一次明确编辑，旧结果随即失效。");
    expect(html).toContain('aria-label="条件 C1 的模式"');
    expect(html).toContain(
      '<option value="locked" selected="">不可协商</option>',
    );
    expect(html).toContain(
      '<option value="negotiable" selected="">可协商</option>',
    );
  });

  it("改模式回调收到条件 id 与新模式", () => {
    const onModeChange = vi.fn();
    const tree = ConditionList({ ...base, onModeChange });
    const select = singleSelectByAriaLabel(tree, "条件 C2 的模式");
    changeValue(select, "locked");
    expect(onModeChange).toHaveBeenCalledWith("C2", "locked");
  });

  it("改名称与删除回调收到条件 id", () => {
    const onLabelChange = vi.fn();
    const onRemove = vi.fn();
    const tree = ConditionList({ ...base, onLabelChange, onRemove });
    const input = findOne(
      tree,
      (el) =>
        el.type === "input" &&
        propsOf(el)["aria-label"] === "条件 C1 的名称",
    );
    changeValue(input, "条件改");
    expect(onLabelChange).toHaveBeenCalledWith("C1", "条件改");
    const button = findOne(
      tree,
      (el) =>
        el.type === "button" &&
        propsOf(el)["aria-label"] === "删除条件「无需参与者登录」",
    );
    click(button);
    expect(onRemove).toHaveBeenCalledWith("C1");
  });

  it("空列表时显示显式提示", () => {
    const html = markup(<ConditionList {...base} conditions={[]} />);
    expect(html).toContain("尚未添加条件。");
  });

  it("10 个条件时添加被禁用并说明上限", () => {
    const ten: Condition[] = Array.from({ length: 10 }, (_, i) => ({
      id: `C${i + 1}`,
      label: `条件${i + 1}`,
      mode: "locked" as const,
    }));
    const html = markup(<ConditionList {...base} conditions={ten} />);
    expect(html).toContain("条件已达上限 10 条。");
  });
});

// ---------------------------------------------------------------------------
// MatrixTable
// ---------------------------------------------------------------------------

describe("MatrixTable", () => {
  const base = {
    doc: sampleCaseA,
    selectedCell: null,
    onCellChange: () => undefined,
    onSelectCell: () => undefined,
  };

  it("表头含条件名称与模式文字", () => {
    const html = markup(<MatrixTable {...base} />);
    expect(html).toContain("无需参与者登录");
    expect(html).toContain("三十分钟内");
    expect(html).toContain("不可协商");
    expect(html).toContain("可协商");
    expect(html).toContain('aria-label="三态矩阵"');
  });

  it("每格的 select 值与金标准一致（样例 A 的 12 格）", () => {
    const tree = MatrixTable({ ...base });
    const expected: Record<string, string> = {
      // 与 src/mocks/cases.ts 的 sampleCaseA 逐格一致（TD01 夹具同值）。
      "A-C1": "pass",
      "A-C2": "pass",
      "A-C3": "fail",
      "A-C4": "fail",
      "B-C1": "pass",
      "B-C2": "fail",
      "B-C3": "pass",
      "B-C4": "unknown",
      "C-C1": "fail",
      "C-C2": "pass",
      "C-C3": "pass",
      "C-C4": "pass",
    };
    const optionLabels: Record<string, string> = {
      A: "屏幕演示",
      B: "结对练习",
      C: "账号制实验",
    };
    const conditionLabels: Record<string, string> = {
      C1: "无需参与者登录",
      C2: "三十分钟内",
      C3: "每人有实操",
      C4: "可导出个人作品",
    };
    for (const [key, state] of Object.entries(expected)) {
      const [optionId, conditionId] = key.split("-");
      const selects = selectsByAriaLabel(
        tree,
        `方案「${optionLabels[optionId]}」× 条件「${conditionLabels[conditionId]}」的状态`,
      );
      // 表格与卡片各渲染一次同一格，两处值必须一致。
      expect(selects).toHaveLength(2);
      expect(selects.every((s) => propsOf(s).value === state)).toBe(true);
    }
  });

  it("改格后回调收到方案 id、条件 id 与新状态", () => {
    const onCellChange = vi.fn();
    const tree = MatrixTable({ ...base, onCellChange });
    const selects = selectsByAriaLabel(
      tree,
      "方案「结对练习」× 条件「三十分钟内」的状态",
    );
    expect(selects).toHaveLength(2);
    changeValue(selects[0], "pass");
    expect(onCellChange).toHaveBeenCalledWith("B", "C2", "pass");
  });

  it("点备注按钮回调收到格子坐标，选中格 aria-pressed 为 true", () => {
    const onSelectCell = vi.fn();
    const tree = MatrixTable({ ...base, onSelectCell });
    const buttons = findAll(
      tree,
      (el) =>
        el.type === "button" &&
        (propsOf(el)["aria-label"] as string) ===
          "查看方案「屏幕演示」× 条件「无需参与者登录」的详情与备注",
    );
    // 表格与卡片各渲染一次同一格，两处按钮都应触发同一回调。
    expect(buttons).toHaveLength(2);
    click(buttons[0]);
    expect(onSelectCell).toHaveBeenCalledWith("A", "C1");

    const selected = MatrixTable({
      ...base,
      selectedCell: { optionId: "A", conditionId: "C1" },
    });
    const pressed = findAll(
      selected,
      (el) =>
        el.type === "button" &&
        (propsOf(el)["aria-label"] as string) ===
          "查看方案「屏幕演示」× 条件「无需参与者登录」的详情与备注",
    );
    expect(pressed).toHaveLength(2);
    expect(pressed.every((el) => propsOf(el)["aria-pressed"] === true)).toBe(
      true,
    );
  });

  it("390 宽卡片与表格渲染同一份数据（每方案一张卡片，条件文字完整）", () => {
    const html = markup(<MatrixTable {...base} />);
    expect(html).toContain('class="matrix-cards"');
    expect(html).toContain('aria-label="方案「屏幕演示」"');
    expect(html).toContain('aria-label="方案「结对练习」"');
    expect(html).toContain('aria-label="方案「账号制实验」"');
    expect(html).toContain("无需参与者登录（不可协商）");
    expect(html).toContain("三十分钟内（可协商）");
  });

  it("有备注的格子显示“备注 · 已填”", () => {
    const html = markup(<MatrixTable {...base} />);
    expect(html).toContain("备注 · 已填");
  });

  it("缺格时显式报错，不静默当作未知", () => {
    const broken: CaseDocument = {
      ...sampleCaseA,
      cells: sampleCaseA.cells.filter(
        (c) => !(c.optionId === "A" && c.conditionId === "C1"),
      ),
    };
    const html = markup(<MatrixTable {...base} doc={broken} />);
    expect(html).toContain("缺格：数据不完整");
    expect(html).toContain('role="alert"');
  });
});

// ---------------------------------------------------------------------------
// SampleButtons / AnalyzeBar / TitleField
// ---------------------------------------------------------------------------

describe("SampleButtons", () => {
  it("两个按钮都标注虚构，载入样例 A / B", () => {
    const onLoadExample = vi.fn();
    const tree = SampleButtons({ onLoadExample });
    click(buttonByText(tree, "载入示例 A（虚构）"));
    expect(onLoadExample).toHaveBeenCalledWith(sampleCaseA);
    click(buttonByText(tree, "载入示例 B（虚构）"));
    expect(onLoadExample).toHaveBeenCalledWith(sampleCaseB);
  });
});

describe("AnalyzeBar", () => {
  it("失效时显示“条件已变，请重新计算”（role=status）", () => {
    const html = markup(
      <AnalyzeBar canAnalyze onAnalyze={() => undefined} stale />,
    );
    expect(html).toContain("条件已变，请重新计算");
    expect(html).toContain('role="status"');
  });

  it("未失效时不显示提示；空草稿时按钮禁用，引导句不在本组件", () => {
    const html = markup(
      <AnalyzeBar canAnalyze={false} onAnalyze={() => undefined} stale={false} />,
    );
    expect(html).not.toContain("条件已变，请重新计算");
    expect(html).toContain("disabled");
    // FIX-T010-01：空态引导句只由 InputSection 的空态段呈现，
    // AnalyzeBar 不再重复写第二份（§7.4 的引导要求由该空态段满足）。
    expect(html).not.toContain("尚无候选或条件，请添加或载入示例；计算不可用。");
  });

  it("可用时点击触发 onAnalyze", () => {
    const onAnalyze = vi.fn();
    const tree = AnalyzeBar({
      canAnalyze: true,
      stale: false,
      onAnalyze,
    });
    click(buttonByText(tree, "看条件结果"));
    expect(onAnalyze).toHaveBeenCalledTimes(1);
  });
});

describe("TitleField", () => {
  it("显示标题，长度上限 80，变化时回调", () => {
    const html = markup(
      <TitleField title="工作坊形式选择" onTitleChange={() => undefined} />,
    );
    expect(html).toContain('value="工作坊形式选择"');
    expect(html).toContain('maxLength="80"');
    const onTitleChange = vi.fn();
    const tree = TitleField({ title: "", onTitleChange });
    const input = findOne(tree, (el) => el.type === "input");
    changeValue(input, "新标题");
    expect(onTitleChange).toHaveBeenCalledWith("新标题");
  });
});

// ---------------------------------------------------------------------------
// InputSection（静态标记断言；含 useState，不展开元素树）
// ---------------------------------------------------------------------------

describe("InputSection", () => {
  const noop = () => undefined;

  it("空草稿：标题与主张在场，载入示例在场，矩阵不在，分析禁用", () => {
    const html = markup(
      <InputSection store={createEmptyStore()} onAction={noop} />,
    );
    // 页面标题“取舍台”由 T001 的 App 渲染；本段只渲染“录入条件”段标题与主张。
    expect(html).toContain("录入条件");
    expect(html).toContain("看清哪条条件卡住了当前方案");
    expect(html).toContain("载入示例 A（虚构）");
    expect(html).toContain("尚无候选或条件，请添加或载入示例；计算不可用。");
    // FIX-T010-01 回归 guard：空态引导句在整个 InputSection 只出现一次
    //（AnalyzeBar 不再重复写第二份）。
    expect(
      (html.match(/尚无候选或条件，请添加或载入示例；计算不可用。/g) ?? [])
        .length,
    ).toBe(1);
    expect(html).not.toContain("<table");
    expect(html).toContain(">看条件结果</button>");
    expect(html).toContain("disabled");
    expect(html).not.toContain("条件已变，请重新计算");
    expect(html).toContain("内容在本页处理，关闭或刷新前请自行保存");
  });

  it("样例 A：矩阵在场（表 + 卡片共 28 个 select），分析可用，无失效提示", () => {
    const html = markup(
      <InputSection store={createStore(sampleCaseA)} onAction={noop} />,
    );
    expect(html).toContain("<table");
    expect(html).toContain('class="matrix-cards"');
    expect((html.match(/<select/g) ?? []).length).toBe(28);
    expect(html).toContain('value="工作坊形式选择"');
    expect(html).not.toContain('disabled="">看条件结果');
    expect(html).not.toContain("条件已变，请重新计算");
  });

  it("分析后改格：出现“条件已变，请重新计算”", () => {
    let store = createStore(sampleCaseA);
    store = applyAction(store, { op: "analyze" }).store;
    store = applyAction(store, {
      op: "setCell",
      optionId: "B",
      conditionId: "C2",
      state: "pass",
    }).store;
    expect(isStale(store)).toBe(true);
    const html = markup(<InputSection store={store} onAction={noop} />);
    expect(html).toContain("条件已变，请重新计算");
  });

  it("不渲染批量设置与自动填充文案", () => {
    const html = markup(
      <InputSection store={createStore(sampleCaseA)} onAction={noop} />,
    );
    expect(html).not.toContain("全部设为满足");
    expect(html).not.toContain("自动填充");
  });
});

// ---------------------------------------------------------------------------
// input-helpers
// ---------------------------------------------------------------------------

describe("input-helpers", () => {
  it("nextOptionId：空为 O1，递增，复用最小空缺，满 12 返回 null", () => {
    const empty = docWith([], []);
    expect(nextOptionId(empty)).toBe("O1");
    const two = docWith(
      [
        { id: "O1", label: "甲" },
        { id: "O2", label: "乙" },
      ],
      [],
    );
    expect(nextOptionId(two)).toBe("O3");
    const gap = docWith(
      [
        { id: "O1", label: "甲" },
        { id: "O3", label: "丙" },
      ],
      [],
    );
    expect(nextOptionId(gap)).toBe("O2");
    const full = docWith(
      Array.from({ length: 12 }, (_, i) => ({
        id: `O${i + 1}`,
        label: `方案${i + 1}`,
      })),
      [],
    );
    expect(nextOptionId(full)).toBeNull();
  });

  it("nextConditionId：空为 C1，递增，复用最小空缺，满 10 返回 null", () => {
    expect(nextConditionId(docWith([], []))).toBe("C1");
    const gap = docWith(
      [],
      [
        { id: "C1", label: "甲", mode: "locked" as const },
        { id: "C3", label: "丙", mode: "locked" as const },
      ],
    );
    expect(nextConditionId(gap)).toBe("C2");
    const full = docWith(
      [],
      Array.from({ length: 10 }, (_, i) => ({
        id: `C${i + 1}`,
        label: `条件${i + 1}`,
        mode: "locked" as const,
      })),
    );
    expect(nextConditionId(full)).toBeNull();
  });

  it("validateNewLabel：空、空白、超长、重复（去首尾空格后）均有明确错误", () => {
    // 实际签名：validateNewLabel(label, existingLabels, maxLength)。
    const existing = ["屏幕演示"];
    expect(validateNewLabel("", existing, 60)).toBe("名称不能为空。");
    expect(validateNewLabel("   ", existing, 60)).toBe("名称不能为空。");
    expect(validateNewLabel("x".repeat(61), existing, 60)).toBe(
      "名称最多 60 字。",
    );
    expect(validateNewLabel("屏幕演示", existing, 60)).toBe(
      "名称与已有项目重复。",
    );
    expect(validateNewLabel(" 屏幕演示 ", existing, 60)).toBe(
      "名称与已有项目重复。",
    );
    expect(validateNewLabel("屏幕演示改", existing, 60)).toBeNull();
    // 大小写敏感：小写 a 与已有大写 A 不算重复
    expect(validateNewLabel("a", ["A"], 60)).toBeNull();
    // 条件名称用 80 上限：61 字可通过，81 字不通过
    expect(validateNewLabel("x".repeat(61), ["无需参与者登录"], 80)).toBeNull();
    expect(validateNewLabel("x".repeat(81), ["无需参与者登录"], 80)).toBe(
      "名称最多 80 字。",
    );
  });

  it("buildAddOption：成功生成 addOption 动作，失败返回错误", () => {
    const doc = docWith([{ id: "O1", label: "甲" }], []);
    const ok = buildAddOption(doc, "小组讨论");
    expect(ok).toEqual({
      action: {
        op: "addOption",
        option: { id: "O2", label: "小组讨论" },
      },
    });
    expect(buildAddOption(doc, "")).toEqual({ error: "名称不能为空。" });
    expect(buildAddOption(doc, "甲")).toEqual({
      error: "名称与已有项目重复。",
    });
  });

  it("buildAddCondition：成功生成 addCondition 动作（默认 locked），失败返回错误", () => {
    const doc = docWith(
      [],
      [{ id: "C1", label: "甲", mode: "locked" as const }],
    );
    const ok = buildAddCondition(doc, "乙");
    expect(ok).toEqual({
      action: {
        op: "addCondition",
        condition: { id: "C2", label: "乙", mode: "locked" },
      },
    });
    expect(buildAddCondition(doc, "")).toEqual({ error: "名称不能为空。" });
  });
});

// ---------------------------------------------------------------------------
// 全流程（真实 store + 真实 applyAction）：新增/删除保持矩阵完整，
// 改格使分析失效，载入示例后可分析
// ---------------------------------------------------------------------------

describe("input flow with a real store", () => {
  const baseDoc: CaseDocument = {
    schemaVersion: "1.0.0",
    title: "t",
    conditions: [
      { id: "C1", label: "条件一", mode: "locked" },
      { id: "C2", label: "条件二", mode: "negotiable" },
    ],
    options: [{ id: "A", label: "方案甲" }],
    cells: [
      { optionId: "A", conditionId: "C1", state: "pass", note: "" },
      { optionId: "A", conditionId: "C2", state: "unknown", note: "" },
    ],
  };

  it("新增方案：矩阵补齐新格（默认 unknown），不沿用旧方案的状态；删除后格子同步收回", () => {
    let store = createStore(baseDoc);
    let draft = "";
    let draftError: string | null = null;
    const dispatch = (action: SessionAction) => {
      store = applyAction(store, action).store;
    };
    const renderList = () =>
      OptionList({
        options: store.session.doc.options,
        draftLabel: draft,
        draftError,
        onDraftChange: (v) => {
          draft = v;
        },
        onAdd: () => {
          const result = buildAddOption(store.session.doc, draft);
          if ("error" in result) {
            draftError = result.error;
            return;
          }
          dispatch(result.action);
          draft = "";
          draftError = null;
        },
        onLabelChange: (id, label) =>
          dispatch({ op: "setOptionLabel", optionId: id, label }),
        onRemove: (id) => dispatch({ op: "removeOption", optionId: id }),
      });

    const input = findOne(
      renderList(),
      (el) => el.type === "input" && propsOf(el).id === "new-option-label",
    );
    changeValue(input, "方案乙");
    click(buttonByText(renderList(), "添加方案"));

    expect(store.session.doc.options).toHaveLength(2);
    const newCells = store.session.doc.cells.filter(
      (c) => c.optionId === "O1",
    );
    expect(newCells).toHaveLength(2);
    expect(newCells.every((c) => c.state === "unknown")).toBe(true);
    // 旧方案的 pass 格未被新方案沿用
    expect(
      store.session.doc.cells.find(
        (c) => c.optionId === "A" && c.conditionId === "C1",
      )?.state,
    ).toBe("pass");

    const removeBtn = findOne(
      renderList(),
      (el) =>
        el.type === "button" &&
        propsOf(el)["aria-label"] === "删除方案「方案乙」",
    );
    click(removeBtn);
    expect(store.session.doc.options).toHaveLength(1);
    expect(store.session.doc.cells).toHaveLength(2);
  });

  it("新增条件：矩阵补齐新格（默认 unknown，默认 locked）；删除后格子同步收回", () => {
    let store = createStore(baseDoc);
    let draft = "";
    let draftError: string | null = null;
    const dispatch = (action: SessionAction) => {
      store = applyAction(store, action).store;
    };
    const renderList = () =>
      ConditionList({
        conditions: store.session.doc.conditions,
        draftLabel: draft,
        draftError,
        onDraftChange: (v) => {
          draft = v;
        },
        onAdd: () => {
          const result = buildAddCondition(store.session.doc, draft);
          if ("error" in result) {
            draftError = result.error;
            return;
          }
          dispatch(result.action);
          draft = "";
          draftError = null;
        },
        onLabelChange: (id, label) =>
          dispatch({ op: "setConditionLabel", conditionId: id, label }),
        onModeChange: (id, mode) =>
          dispatch({ op: "setConditionMode", conditionId: id, mode }),
        onRemove: (id) => dispatch({ op: "removeCondition", conditionId: id }),
      });

    const input = findOne(
      renderList(),
      (el) => el.type === "input" && propsOf(el).id === "new-condition-label",
    );
    changeValue(input, "条件三");
    click(buttonByText(renderList(), "添加条件"));

    expect(store.session.doc.conditions).toHaveLength(3);
    const newCondition = store.session.doc.conditions[2];
    expect(newCondition.id).toBe("C3");
    expect(newCondition.mode).toBe("locked");
    const newCells = store.session.doc.cells.filter(
      (c) => c.conditionId === "C3",
    );
    expect(newCells).toHaveLength(1);
    expect(newCells[0].state).toBe("unknown");

    const removeBtn = findOne(
      renderList(),
      (el) =>
        el.type === "button" &&
        propsOf(el)["aria-label"] === "删除条件「条件三」",
    );
    click(removeBtn);
    expect(store.session.doc.conditions).toHaveLength(2);
    expect(store.session.doc.cells).toHaveLength(2);
  });

  it("改格使已分析结果失效（真实 store 的 isStale）", () => {
    let store = createStore(sampleCaseA);
    store = applyAction(store, { op: "analyze" }).store;
    expect(store.session.phase).toBe("analyzed");
    const dispatch = (action: SessionAction) => {
      store = applyAction(store, action).store;
    };
    const tree = MatrixTable({
      doc: store.session.doc,
      selectedCell: null,
      onCellChange: (optionId, conditionId, state) =>
        dispatch({ op: "setCell", optionId, conditionId, state }),
      onSelectCell: () => undefined,
    });
    const selects = selectsByAriaLabel(
      tree,
      "方案「结对练习」× 条件「三十分钟内」的状态",
    );
    expect(selects).toHaveLength(2);
    changeValue(selects[0], "pass");
    expect(isStale(store)).toBe(true);
    expect(
      markup(<InputSection store={store} onAction={() => undefined} />),
    ).toContain("条件已变，请重新计算");
  });

  it("载入示例 A 后可以分析（空草稿 → 示例 → 分析，真实 store）", () => {
    let store = createEmptyStore();
    const dispatch = (action: SessionAction) => {
      store = applyAction(store, action).store;
    };
    const buttons = SampleButtons({
      onLoadExample: (doc) => dispatch({ op: "loadExample", doc }),
    });
    click(buttonByText(buttons, "载入示例 A（虚构）"));
    expect(store.session.doc).toEqual(sampleCaseA);
    expect(store.session.phase).toBe("draft");

    const bar = AnalyzeBar({
      canAnalyze: true,
      stale: false,
      onAnalyze: () => dispatch({ op: "analyze" }),
    });
    click(buttonByText(bar, "看条件结果"));
    expect(store.session.phase).toBe("analyzed");
    expect(store.session.analysis).not.toBeNull();
  });
});
