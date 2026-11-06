// P013 T003 — 规范化与序列化测试。
//
// 覆盖：标题/标签 trim、备注 CRLF/CR 转 LF、集合按 ID 排序、
// 规范化幂等、校验→序列化→解析往返等价、序列化字节形式固定、
// 不做 Unicode 归一化、不修改输入。
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { normalizeCase, normalizeNote } from "../../src/core/normalize.js";
import { validateCase } from "../../src/core/validate.js";
import { parseCase, serializeCase } from "../../src/io/case-json.js";
import type { CaseDocument } from "../../src/domain/types.js";
import { sampleCaseA, sampleCaseB } from "../../src/mocks/index.js";

const FIXTURES = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "fixtures",
);

function baseCase(): CaseDocument {
  return JSON.parse(JSON.stringify(sampleCaseA)) as CaseDocument;
}

/** 全部 analysis 类夹具输入的相对路径（TD01–TD16 的 manifest 中 kind 为 analysis 者）。 */
function analysisInputs(): string[] {
  const paths: string[] = [];
  for (const group of readdirSync(FIXTURES)) {
    if (!/^TD\d{2}$/.test(group)) continue;
    const manifest = JSON.parse(
      readFileSync(join(FIXTURES, group, "manifest.json"), "utf8"),
    ) as {
      subcases: { kind: string; input: string | null }[];
    };
    for (const sub of manifest.subcases) {
      if (sub.kind === "analysis" && sub.input !== null) {
        paths.push(join(FIXTURES, group, sub.input));
      }
    }
  }
  return paths.sort();
}

/** 列表是否已按 ID 纯字符串字典序排列。 */
function isSortedById(items: { id: string }[]): boolean {
  return items.every((item, i) => i === 0 || items[i - 1].id <= item.id);
}

/** 格子是否已按 (optionId, conditionId) 字典序排列。 */
function isSortedCells(
  cells: { optionId: string; conditionId: string }[],
): boolean {
  return cells.every((cell, i) => {
    if (i === 0) return true;
    const prev = cells[i - 1];
    if (prev.optionId !== cell.optionId) return prev.optionId < cell.optionId;
    return prev.conditionId <= cell.conditionId;
  });
}

describe("normalizeNote", () => {
  it("CRLF and lone CR become LF; LF stays", () => {
    expect(normalizeNote("第一行\r\n第二行\r第三行\n第四行")).toBe(
      "第一行\n第二行\n第三行\n第四行",
    );
    expect(normalizeNote("")).toBe("");
    expect(normalizeNote("无换行")).toBe("无换行");
  });
});

describe("normalizeCase: trim and sort", () => {
  it("trims title and labels; empty title after trim stays empty", () => {
    const doc = baseCase();
    doc.title = "  工作坊形式选择  ";
    doc.options[0].label = "\t屏幕演示\n";
    const result = validateCase(doc);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.title).toBe("工作坊形式选择");
      expect(result.value.options[0].label).toBe("屏幕演示");
    }
  });

  it("sorts conditions/options by ID and cells by (optionId, conditionId)", () => {
    const doc = baseCase();
    doc.conditions.reverse();
    doc.options.reverse();
    doc.cells.reverse();
    const result = validateCase(doc);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.conditions.map((c) => c.id)).toEqual([
        "C1",
        "C2",
        "C3",
        "C4",
      ]);
      expect(result.value.options.map((o) => o.id)).toEqual(["A", "B", "C"]);
      expect(
        result.value.cells.map((c) => `${c.optionId}-${c.conditionId}`),
      ).toEqual([
        "A-C1",
        "A-C2",
        "A-C3",
        "A-C4",
        "B-C1",
        "B-C2",
        "B-C3",
        "B-C4",
        "C-C1",
        "C-C2",
        "C-C3",
        "C-C4",
      ]);
    }
  });

  it("sorts by plain string order: C10 before C9", () => {
    const doc: CaseDocument = {
      schemaVersion: "1.0.0",
      title: "t",
      conditions: [
        { id: "C9", label: "九", mode: "negotiable" },
        { id: "C10", label: "十", mode: "negotiable" },
      ],
      options: [{ id: "A", label: "甲" }],
      cells: [
        { optionId: "A", conditionId: "C10", state: "pass", note: "" },
        { optionId: "A", conditionId: "C9", state: "pass", note: "" },
      ],
    };
    const normalized = normalizeCase(doc);
    expect(normalized.conditions.map((c) => c.id)).toEqual(["C10", "C9"]);
    expect(
      normalized.cells.map((c) => c.conditionId),
    ).toEqual(["C10", "C9"]);
  });

  it("normalizeCase is idempotent and does not mutate its input", () => {
    const doc = baseCase();
    doc.title = "  工作坊形式选择  ";
    doc.cells[0].note = "a\r\nb";
    const before = JSON.stringify(doc);
    const once = normalizeCase(doc);
    const twice = normalizeCase(once);
    expect(twice).toEqual(once);
    expect(JSON.stringify(doc)).toBe(before);
    expect(once.title).toBe("工作坊形式选择");
    expect(once.cells[0].note).toBe("a\nb");
  });

  it("validateCase is idempotent on its own output", () => {
    const doc = baseCase();
    doc.conditions.reverse();
    doc.cells.reverse();
    const first = validateCase(doc);
    expect(first.ok).toBe(true);
    if (first.ok) {
      const second = validateCase(first.value);
      expect(second.ok).toBe(true);
      if (second.ok) expect(second.value).toEqual(first.value);
    }
  });
});

describe("serializeCase: fixed form", () => {
  it("key order is schemaVersion, title, conditions, options, cells", () => {
    const text = serializeCase(sampleCaseA);
    const order = ["schemaVersion", "title", "conditions", "options", "cells"]
      .map((key) => text.indexOf(`"${key}"`));
    expect(order.every((pos, i) => i === 0 || order[i - 1] < pos)).toBe(true);
  });

  it("two-space indent, LF only, trailing newline", () => {
    const text = serializeCase(sampleCaseA);
    expect(text.endsWith("}\n")).toBe(true);
    expect(text).not.toContain("\r");
    expect(text).toContain('\n  "title"');
    expect(text).toContain('\n    {\n      "id": "C1"');
  });

  it("does not mutate its input", () => {
    const before = JSON.stringify(sampleCaseA);
    serializeCase(sampleCaseA);
    expect(JSON.stringify(sampleCaseA)).toBe(before);
  });

  it("serialize is idempotent", () => {
    const once = serializeCase(sampleCaseA);
    const parsed = parseCase(once);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(serializeCase(parsed.value)).toBe(once);
  });
});

describe("round-trip: validate -> serialize -> parse", () => {
  it("all 22 analysis fixture inputs round-trip (serialize is canonical)", () => {
    const inputs = analysisInputs();
    expect(inputs.length).toBe(22);
    for (const path of inputs) {
      const text = readFileSync(path, "utf8");
      const parsed = parseCase(text);
      expect(parsed.ok).toBe(true);
      if (!parsed.ok) continue;
      const canonical = serializeCase(parsed.value);
      // 语义往返：序列化后再解析，文档不变；序列化幂等。
      const reparsed = parseCase(canonical);
      expect(reparsed.ok).toBe(true);
      if (reparsed.ok) {
        expect(reparsed.value).toEqual(parsed.value);
        expect(serializeCase(reparsed.value)).toBe(canonical);
      }
      // 输入文件若已按契约顺序排列，序列化结果应与文件逐字节相同；
      // 否则（例如 TD07-32-groups 的条件按 C1..C10 数字顺序写）只要求
      // 序列化输出为契约顺序（纯字符串比较，C10 < C2）。
      // 注意：parsed.value 已被 validateCase 规范化（恒有序），须对原始
      // JSON 的数组顺序做判断。
      const raw = JSON.parse(text) as CaseDocument;
      const isCanonicalOrder =
        isSortedById(raw.conditions) &&
        isSortedById(raw.options) &&
        isSortedCells(raw.cells);
      if (isCanonicalOrder) {
        expect(canonical).toBe(text);
      } else {
        expect(canonical).not.toBe(text);
        const order = JSON.parse(canonical) as CaseDocument;
        expect(isSortedById(order.conditions)).toBe(true);
        expect(isSortedById(order.options)).toBe(true);
        expect(isSortedCells(order.cells)).toBe(true);
      }
    }
  });

  it("sampleCaseB round-trips through serialize/parse", () => {
    const text = serializeCase(sampleCaseB);
    const parsed = parseCase(text);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.value).toEqual(sampleCaseB);
  });

  it("a doc with CRLF notes and surrounding spaces round-trips to canonical form", () => {
    const doc = baseCase();
    doc.title = "  工作坊形式选择 ";
    doc.cells[7].note = "未查\r\n详情";
    const result = validateCase(doc);
    expect(result.ok).toBe(true);
    if (result.ok) {
      const text = serializeCase(result.value);
      const reparsed = parseCase(text);
      expect(reparsed.ok).toBe(true);
      if (reparsed.ok) {
        expect(reparsed.value).toEqual(result.value);
        expect(reparsed.value.cells[7].note).toBe("未查\n详情");
      }
      expect(serializeCase(result.value)).toBe(text);
    }
  });
});

describe("no Unicode normalization", () => {
  it("decomposed characters stay decomposed (length 2, not NFC length 1)", () => {
    const doc = baseCase();
    doc.options[0].label = "e\u0301"; // e + U+0301 combining acute
    expect(doc.options[0].label.length).toBe(2);
    const result = validateCase(doc);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.options[0].label.length).toBe(2);
      expect(result.value.options[0].label).toBe("e\u0301");
    }
  });

  it("full-width characters are kept as-is", () => {
    const doc = baseCase();
    doc.options[0].label = "ＡＢＣ";
    const result = validateCase(doc);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.options[0].label).toBe("ＡＢＣ");
  });

  it("a note with CRLF inside an emoji sequence only normalizes the newline", () => {
    const doc = baseCase();
    doc.cells[0].note = "😀\r\n😀";
    const result = validateCase(doc);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.cells[0].note).toBe("😀\n😀");
  });
});
