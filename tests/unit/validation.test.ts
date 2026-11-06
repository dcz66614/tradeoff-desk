// P013 T003 — 输入校验测试。
//
// 两部分：
// 1. 夹具驱动：TD11（7 个）+ TD12（17 个）共 24 个 validation 子例，
//    逐个按 manifest 的 input/expected 走 parseCase / parseCaseBytes，
//    核对 code、path、messageContains；不要求夹具先通过校验。
// 2. 手工覆盖：任务卡要求的上下限、长度、trim 后重复、大小写、ID 格式、
//    重复/缺失格、未知状态、额外字段、非法 schema、孤立代理项。
//    本测试不调用任何生产分析函数，只测校验与解析入口。
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseCase, parseCaseBytes } from "../../src/io/case-json.js";
import { validateCase } from "../../src/core/validate.js";
import type { CaseDocument, Result } from "../../src/domain/types.js";
import { sampleCaseA } from "../../src/mocks/index.js";

const FIXTURES = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "fixtures",
);

interface ExpectedError {
  code: string;
  path: string;
  preservesCurrent?: boolean;
  messageContains?: string[];
}

interface ManifestSubcase {
  id: string;
  kind: string;
  input: string;
  expected: string;
  notes: string;
}

function expectError(
  result: Result<CaseDocument>,
  code: string,
  path: string,
  contains: string[] = [],
): void {
  expect(result.ok).toBe(false);
  if (!result.ok) {
    expect(result.error.code).toBe(code);
    expect(result.error.path).toBe(path);
    for (const sub of contains) {
      expect(result.error.message).toContain(sub);
    }
  }
}

/** 全新深拷贝的样例 A（已验证有效），供手工用例修改。 */
function baseCase(): CaseDocument {
  return JSON.parse(JSON.stringify(sampleCaseA)) as CaseDocument;
}

function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null) {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}

describe("validation fixtures TD11 + TD12", () => {
  for (const group of ["TD11", "TD12"]) {
    const manifest = JSON.parse(
      readFileSync(join(FIXTURES, group, "manifest.json"), "utf8"),
    ) as { subcases: ManifestSubcase[] };
    for (const sub of manifest.subcases) {
      it(`${sub.id}: ${sub.notes}`, () => {
        const inputPath = join(FIXTURES, group, sub.input);
        const expected = JSON.parse(
          readFileSync(join(FIXTURES, group, sub.expected), "utf8"),
        ) as ExpectedError;
        // .bin / .txt 按原始字节走 parseCaseBytes；.json 按文本走 parseCase。
        // TD12-02（截断 JSON 文本）走字节入口同样得到 INVALID_JSON；
        // TD12-01（非法 UTF-8）与 TD12-16（超限）只能走字节入口。
        const result =
          sub.input.endsWith(".bin") || sub.input.endsWith(".txt")
            ? parseCaseBytes(readFileSync(inputPath))
            : parseCase(readFileSync(inputPath, "utf8"));
        expect(result.ok).toBe(false);
        if (!result.ok) {
          expect(result.error.code).toBe(expected.code);
          expect(result.error.path).toBe(expected.path);
          for (const needle of expected.messageContains ?? []) {
            expect(result.error.message).toContain(needle);
          }
          // 错误不产生半份有效案例：错误结果中没有 value。
          expect(result).not.toHaveProperty("value");
        }
        expect(expected.preservesCurrent).toBe(true);
      });
    }
  }
});

describe("validateCase: valid inputs", () => {
  it("sampleCaseA passes unchanged (already canonical)", () => {
    const result = validateCase(baseCase());
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value).toEqual(sampleCaseA);
  });

  it("1 option x 1 condition minimal case passes", () => {
    const doc = baseCase();
    doc.conditions = [doc.conditions[0]];
    doc.options = [doc.options[0]];
    doc.cells = [doc.cells[0]];
    const result = validateCase(doc);
    expect(result.ok).toBe(true);
  });

  it("12 options and 10 conditions (upper bounds) pass", () => {
    const doc: CaseDocument = {
      schemaVersion: "1.0.0",
      title: "上限",
      conditions: Array.from({ length: 10 }, (_, i) => ({
        id: `C${i + 1}`,
        label: `条件${i + 1}`,
        mode: i === 0 ? ("locked" as const) : ("negotiable" as const),
      })),
      options: Array.from({ length: 12 }, (_, i) => ({
        id: `O${i + 1}`,
        label: `方案${i + 1}`,
      })),
      cells: [],
    };
    for (const option of doc.options) {
      for (const condition of doc.conditions) {
        doc.cells.push({
          optionId: option.id,
          conditionId: condition.id,
          state: "unknown",
          note: "",
        });
      }
    }
    expect(validateCase(doc).ok).toBe(true);
  });

  it("title of exactly 80 chars passes; whitespace-only title passes as empty", () => {
    const doc = baseCase();
    doc.title = "标".repeat(80);
    expect(validateCase(doc).ok).toBe(true);
    const blank = baseCase();
    blank.title = "   ";
    const result = validateCase(blank);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.title).toBe("");
  });

  it("option label of exactly 60 and condition label of exactly 80 pass", () => {
    const doc = baseCase();
    doc.options[0].label = "名".repeat(60);
    doc.conditions[0].label = "名".repeat(80);
    expect(validateCase(doc).ok).toBe(true);
  });

  it("note of exactly 200 chars passes", () => {
    const doc = baseCase();
    doc.cells[0].note = "注".repeat(200);
    expect(validateCase(doc).ok).toBe(true);
  });

  it("IDs differing only by case are distinct; labels differing only by case are distinct", () => {
    const doc = baseCase();
    const originalOptions = [...doc.options];
    doc.options.push({ id: "a", label: "小写方案" });
    doc.conditions.push({ id: "c1", label: "小写条件", mode: "negotiable" });
    for (const condition of doc.conditions) {
      doc.cells.push({
        optionId: "a",
        conditionId: condition.id,
        state: "unknown",
        note: "",
      });
    }
    for (const option of originalOptions) {
      doc.cells.push({
        optionId: option.id,
        conditionId: "c1",
        state: "unknown",
        note: "",
      });
    }
    const result = validateCase(doc);
    expect(result.ok).toBe(true);
  });

  it("a valid surrogate pair (emoji) in a label is accepted", () => {
    const doc = baseCase();
    doc.options[0].label = "屏幕演示 😀";
    expect(validateCase(doc).ok).toBe(true);
  });

  it("does not mutate its input", () => {
    const doc = baseCase();
    const before = JSON.stringify(doc);
    const result = validateCase(deepFreeze(doc));
    expect(result.ok).toBe(true);
    expect(JSON.stringify(doc)).toBe(before);
  });
});

describe("validateCase: limits and lengths", () => {
  it("13 options -> LIMIT_EXCEEDED at options", () => {
    const doc = baseCase();
    for (let i = 4; i <= 13; i++) {
      doc.options.push({ id: `O${i}`, label: `方案${i}` });
      for (const condition of doc.conditions) {
        doc.cells.push({
          optionId: `O${i}`,
          conditionId: condition.id,
          state: "unknown",
          note: "",
        });
      }
    }
    expectError(validateCase(doc), "LIMIT_EXCEEDED", "options", ["12"]);
  });

  it("11 conditions -> LIMIT_EXCEEDED at conditions", () => {
    const doc = baseCase();
    for (let i = 5; i <= 11; i++) {
      doc.conditions.push({
        id: `C${i}`,
        label: `条件${i}`,
        mode: "negotiable",
      });
      for (const option of doc.options) {
        doc.cells.push({
          optionId: option.id,
          conditionId: `C${i}`,
          state: "unknown",
          note: "",
        });
      }
    }
    expectError(validateCase(doc), "LIMIT_EXCEEDED", "conditions", ["10"]);
  });

  it("title of 81 chars -> INVALID_SCHEMA at title, no truncation", () => {
    const doc = baseCase();
    doc.title = "标".repeat(81);
    expectError(validateCase(doc), "INVALID_SCHEMA", "title", ["80"]);
  });

  it("option label of 61 chars -> INVALID_SCHEMA at options[0].label", () => {
    const doc = baseCase();
    doc.options[0].label = "名".repeat(61);
    expectError(validateCase(doc), "INVALID_SCHEMA", "options[0].label", [
      "60",
    ]);
  });

  it("condition label of 81 chars -> INVALID_SCHEMA at conditions[0].label", () => {
    const doc = baseCase();
    doc.conditions[0].label = "名".repeat(81);
    expectError(
      validateCase(doc),
      "INVALID_SCHEMA",
      "conditions[0].label",
      ["80"],
    );
  });

  it("note of 201 chars -> INVALID_SCHEMA at cells[0].note", () => {
    const doc = baseCase();
    doc.cells[0].note = "注".repeat(201);
    expectError(validateCase(doc), "INVALID_SCHEMA", "cells[0].note", [
      "200",
    ]);
  });
});

describe("validateCase: IDs, labels, duplicates", () => {
  it("ID starting with a digit -> INVALID_SCHEMA", () => {
    const doc = baseCase();
    doc.options[0].id = "1A";
    expectError(validateCase(doc), "INVALID_SCHEMA", "options[0].id", ["1A"]);
  });

  it("empty ID -> INVALID_SCHEMA", () => {
    const doc = baseCase();
    doc.options[0].id = "";
    expectError(validateCase(doc), "INVALID_SCHEMA", "options[0].id");
  });

  it("ID with a space -> INVALID_SCHEMA", () => {
    const doc = baseCase();
    doc.conditions[0].id = "C 1";
    expectError(validateCase(doc), "INVALID_SCHEMA", "conditions[0].id", [
      "C 1",
    ]);
  });

  it("ID of 33 chars (1 + 32) -> INVALID_SCHEMA; 32 chars pass", () => {
    const doc = baseCase();
    doc.options[0].id = `A${"x".repeat(32)}`;
    expectError(validateCase(doc), "INVALID_SCHEMA", "options[0].id");
    const ok = baseCase();
    ok.options[0].id = `A${"x".repeat(31)}`;
    ok.cells
      .filter((cell) => cell.optionId === "A")
      .forEach((cell) => {
        cell.optionId = ok.options[0].id;
      });
    expect(validateCase(ok).ok).toBe(true);
  });

  it("labels identical after trim -> INVALID_SCHEMA at the second label", () => {
    const doc = baseCase();
    doc.options[1].label = "  屏幕演示  ";
    expectError(validateCase(doc), "INVALID_SCHEMA", "options[1].label", [
      "屏幕演示",
    ]);
  });

  it("whitespace-only label -> INVALID_SCHEMA", () => {
    const doc = baseCase();
    doc.conditions[0].label = " \t ";
    expectError(validateCase(doc), "INVALID_SCHEMA", "conditions[0].label");
  });

  it("duplicate option ID -> DUPLICATE_ID at the second occurrence", () => {
    const doc = baseCase();
    doc.options[2].id = "A";
    expectError(validateCase(doc), "DUPLICATE_ID", "options[2].id", ["A"]);
  });

  it("duplicate condition ID -> DUPLICATE_ID at the second occurrence", () => {
    const doc = baseCase();
    doc.conditions[2].id = "C1";
    expectError(validateCase(doc), "DUPLICATE_ID", "conditions[2].id", ["C1"]);
  });

  it("labels are case-sensitive: 'Abc' vs 'abc' do not collide", () => {
    const doc = baseCase();
    doc.options[0].label = "Abc";
    doc.options[1].label = "abc";
    expect(validateCase(doc).ok).toBe(true);
  });
});

describe("validateCase: cells and matrix", () => {
  it("missing one cell -> INCOMPLETE_MATRIX at cells, naming the pair", () => {
    const doc = baseCase();
    doc.cells = doc.cells.filter(
      (cell) => !(cell.optionId === "B" && cell.conditionId === "C4"),
    );
    expectError(validateCase(doc), "INCOMPLETE_MATRIX", "cells", ["B", "C4"]);
  });

  it("duplicate cell -> DUPLICATE_ID at the second occurrence", () => {
    const doc = baseCase();
    doc.cells.push({ ...doc.cells[5] });
    expectError(validateCase(doc), "DUPLICATE_ID", "cells[12]", ["B", "C2"]);
  });

  it("dangling optionId -> INVALID_SCHEMA at cells[0].optionId", () => {
    const doc = baseCase();
    doc.cells[0].optionId = "Z";
    expectError(validateCase(doc), "INVALID_SCHEMA", "cells[0].optionId", [
      "Z",
    ]);
  });

  it("dangling conditionId -> INVALID_SCHEMA at cells[0].conditionId", () => {
    const doc = baseCase();
    doc.cells[0].conditionId = "C9";
    expectError(validateCase(doc), "INVALID_SCHEMA", "cells[0].conditionId", [
      "C9",
    ]);
  });

  it("unknown state -> INVALID_SCHEMA at cells[0].state", () => {
    const doc = baseCase();
    doc.cells[0].state = "maybe" as never;
    expectError(validateCase(doc), "INVALID_SCHEMA", "cells[0].state", [
      "maybe",
    ]);
  });

  it("unknown mode -> INVALID_SCHEMA at conditions[0].mode", () => {
    const doc = baseCase();
    doc.conditions[0].mode = "optional" as never;
    expectError(validateCase(doc), "INVALID_SCHEMA", "conditions[0].mode", [
      "optional",
    ]);
  });

  it("empty options -> NO_OPTIONS; empty conditions -> NO_CONDITIONS", () => {
    const noOptions = baseCase();
    noOptions.options = [];
    noOptions.cells = [];
    expectError(validateCase(noOptions), "NO_OPTIONS", "options");
    const noConditions = baseCase();
    noConditions.conditions = [];
    noConditions.cells = [];
    expectError(validateCase(noConditions), "NO_CONDITIONS", "conditions");
  });
});

describe("validateCase: structure and extra fields", () => {
  it("non-object roots -> INVALID_SCHEMA at ''", () => {
    for (const raw of [null, [], "x", 42, undefined]) {
      expectError(validateCase(raw), "INVALID_SCHEMA", "");
    }
  });

  it("unknown schemaVersion -> INVALID_SCHEMA at schemaVersion", () => {
    const doc = baseCase() as unknown as Record<string, unknown>;
    doc["schemaVersion"] = "2.0.0";
    expectError(validateCase(doc), "INVALID_SCHEMA", "schemaVersion", [
      "2.0.0",
    ]);
  });

  it("missing schemaVersion -> INVALID_SCHEMA at schemaVersion", () => {
    const doc = baseCase() as unknown as Record<string, unknown>;
    delete doc["schemaVersion"];
    expectError(validateCase(doc), "INVALID_SCHEMA", "schemaVersion");
  });

  it("extra root field -> INVALID_SCHEMA at the field name", () => {
    const doc = baseCase() as unknown as Record<string, unknown>;
    doc["comment"] = "多余字段";
    expectError(validateCase(doc), "INVALID_SCHEMA", "comment");
  });

  it("extra field in an option -> INVALID_SCHEMA at options[0].extra", () => {
    const doc = baseCase() as unknown as Record<string, unknown>;
    (doc["options"] as Record<string, unknown>[])[0]["extra"] = 1;
    expectError(validateCase(doc), "INVALID_SCHEMA", "options[0].extra");
  });

  it("extra field in a cell -> INVALID_SCHEMA at cells[0].extra", () => {
    const doc = baseCase() as unknown as Record<string, unknown>;
    (doc["cells"] as Record<string, unknown>[])[0]["extra"] = 1;
    expectError(validateCase(doc), "INVALID_SCHEMA", "cells[0].extra");
  });

  it("missing mode -> INVALID_SCHEMA at conditions[0].mode", () => {
    const doc = baseCase() as unknown as Record<string, unknown>;
    delete (doc["conditions"] as Record<string, unknown>[])[0]["mode"];
    expectError(validateCase(doc), "INVALID_SCHEMA", "conditions[0].mode");
  });

  it("missing note -> INVALID_SCHEMA at cells[0].note", () => {
    const doc = baseCase() as unknown as Record<string, unknown>;
    delete (doc["cells"] as Record<string, unknown>[])[0]["note"];
    expectError(validateCase(doc), "INVALID_SCHEMA", "cells[0].note");
  });

  it("missing title -> INVALID_SCHEMA at title", () => {
    const doc = baseCase() as unknown as Record<string, unknown>;
    delete doc["title"];
    expectError(validateCase(doc), "INVALID_SCHEMA", "title");
  });

  it("conditions not an array -> INVALID_SCHEMA at conditions", () => {
    const doc = baseCase() as unknown as Record<string, unknown>;
    doc["conditions"] = {};
    expectError(validateCase(doc), "INVALID_SCHEMA", "conditions");
  });

  it("cells not an array -> INVALID_SCHEMA at cells", () => {
    const doc = baseCase() as unknown as Record<string, unknown>;
    doc["cells"] = null;
    expectError(validateCase(doc), "INVALID_SCHEMA", "cells");
  });
});

describe("validateCase: invalid Unicode", () => {
  it("lone surrogate in a label -> INVALID_SCHEMA at options[0].label", () => {
    const doc = baseCase();
    doc.options[0].label = "bad\ud800";
    expectError(validateCase(doc), "INVALID_SCHEMA", "options[0].label");
  });

  it("lone low surrogate in a note -> INVALID_SCHEMA at cells[0].note", () => {
    const doc = baseCase();
    doc.cells[0].note = "x\udc00";
    expectError(validateCase(doc), "INVALID_SCHEMA", "cells[0].note");
  });

  it("lone surrogate in the title -> INVALID_SCHEMA at title", () => {
    const doc = baseCase();
    doc.title = "t\ud800";
    expectError(validateCase(doc), "INVALID_SCHEMA", "title");
  });

  it("lone surrogate in an ID -> INVALID_SCHEMA at that ID", () => {
    const doc = baseCase();
    doc.options[0].id = "A\ud800";
    expectError(validateCase(doc), "INVALID_SCHEMA", "options[0].id");
  });
});

describe("parseCase / parseCaseBytes", () => {
  it("truncated JSON -> INVALID_JSON at ''", () => {
    expectError(
      parseCase('{"schemaVersion": "1.0.0", "title": "截断'),
      "INVALID_JSON",
      "",
    );
  });

  it("JSON null / array -> INVALID_SCHEMA at ''", () => {
    expectError(parseCase("null"), "INVALID_SCHEMA", "");
    expectError(parseCase("[]"), "INVALID_SCHEMA", "");
  });

  it("an analysis report is not accepted as a case", () => {
    expectError(
      parseCase(
        JSON.stringify({
          reportSchemaVersion: "1.0.0",
          definitionVersion: "1.0.0",
          case: {},
          analysis: {},
          selection: null,
        }),
      ),
      "INVALID_SCHEMA",
      "schemaVersion",
    );
  });

  it("parseCaseBytes accepts valid UTF-8 bytes of TD01", () => {
    const bytes = readFileSync(join(FIXTURES, "TD01", "input.json"));
    const result = parseCaseBytes(bytes);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value).toEqual(sampleCaseA);
  });

  it("parseCaseBytes rejects invalid UTF-8 bytes -> INVALID_UTF8 at ''", () => {
    const bytes = new Uint8Array([
      0x7b, 0x22, 0x74, 0x69, 0x74, 0x6c, 0x65, 0x22, 0x3a, 0x20, 0x22, 0x62,
      0x61, 0x64, 0x20, 0xff, 0xfe, 0x22, 0x7d,
    ]);
    expectError(parseCaseBytes(bytes), "INVALID_UTF8", "");
  });

  it("parseCaseBytes rejects over-limit bytes -> LIMIT_EXCEEDED at ''", () => {
    const bytes = new Uint8Array(128 * 1024 + 1).fill(0x20);
    expectError(parseCaseBytes(bytes), "LIMIT_EXCEEDED", "", ["128"]);
  });

  it("parseCaseBytes accepts exactly 128 KiB of valid JSON", () => {
    // 标题尾部空格在校验时被 trim，不改变语义；用它把文件精确补到 128 KiB。
    const doc = baseCase();
    const baseText = JSON.stringify(doc);
    const spaces = 128 * 1024 - Buffer.byteLength(baseText, "utf8");
    expect(spaces).toBeGreaterThan(0);
    const padded = JSON.stringify({ ...doc, title: doc.title + " ".repeat(spaces) });
    const bytes = Buffer.from(padded, "utf8");
    expect(bytes.byteLength).toBe(128 * 1024);
    const result = parseCaseBytes(bytes);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.title).toBe(doc.title);
  });

  it("parseCase does not mutate a frozen valid object", () => {
    const text = JSON.stringify(deepFreeze(baseCase()));
    expect(parseCase(text).ok).toBe(true);
  });
});
