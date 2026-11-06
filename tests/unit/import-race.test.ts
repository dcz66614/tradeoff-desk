// P013 T009 导入竞争专项测试。
//
// 模拟异步文件读取：beginImport 捕获 {sessionId, dataRevision} 后，
// 读取完成前会话可能被编辑、清空或被另一轮导入取代；completeImport
// 只在捕获与当前会话一致时应用。非法文件在解析层即被拒绝，
// 不消耗捕获、当前案例原样保留。
import { TextEncoder } from "node:util";
import { describe, expect, it } from "vitest";
import { serializeCase } from "../../src/io/case-json.js";
import { makeAnalysisJSON } from "../../src/io/analysis-json.js";
import {
  beginCaseImport,
  importCaseBytes,
} from "../../src/io/files.js";
import {
  analyze,
  clearStore,
  createStore,
  setCellNote,
  type SessionStore,
} from "../../src/state/session.js";
import { sampleCaseA, sampleCaseB } from "../../src/mocks/cases.js";

const bytesA = new TextEncoder().encode(serializeCase(sampleCaseA));
const bytesB = new TextEncoder().encode(serializeCase(sampleCaseB));

/** 模拟一次异步读取：beginImport 后等待，再交回字节。 */
async function readLater(bytes: Uint8Array, ms: number): Promise<Uint8Array> {
  await new Promise((resolve) => setTimeout(resolve, ms));
  return bytes;
}

describe("导入竞争：迟到读取被拒绝", () => {
  it("读取期间编辑：state-changed，当前会话原样保留", async () => {
    let store = beginCaseImport(createStore(sampleCaseA));
    const bytes = await readLater(bytesB, 5);
    store = setCellNote(store, "A", "C2", "读取期间改了备注");
    const result = importCaseBytes(bytes, store);
    expect(result.applied).toBe(false);
    if (result.applied) throw new Error("unreachable");
    expect(result.notice).toBe("state-changed");
    expect(result.store.session.doc.cells).toContainEqual(
      expect.objectContaining({ optionId: "A", conditionId: "C2", note: "读取期间改了备注" }),
    );
    expect(result.store.session.doc.title).toBe(sampleCaseA.title);
  });

  it("读取期间清空：新 sessionId，迟到读取被拒绝", async () => {
    let store = beginCaseImport(createStore(sampleCaseA));
    const bytes = await readLater(bytesB, 5);
    store = clearStore(store);
    expect(store.session.phase).toBe("draft");
    expect(store.session.doc.title).toBe("");
    const result = importCaseBytes(bytes, store);
    expect(result.applied).toBe(false);
    if (result.applied) throw new Error("unreachable");
    expect(result.notice).toBe("state-changed");
    expect(result.store.session.doc.title).toBe("");
  });

  it("读取期间无改动：正常应用，整表替换", async () => {
    let store = beginCaseImport(createStore(sampleCaseA));
    const bytes = await readLater(bytesB, 5);
    const result = importCaseBytes(bytes, store);
    expect(result.applied).toBe(true);
    if (!result.applied) throw new Error("unreachable");
    expect(result.store.session.doc).toEqual(sampleCaseB);
  });

  it("第二轮 beginImport 未改变会话：捕获相同，旧读取仍可应用；用过即消耗", async () => {
    // T006 冻结语义：捕获只有 {sessionId, dataRevision}，无随机数；
    // 会话未变时两次 beginImport 的捕获相同，旧读取不被第二轮取代。
    let store = beginCaseImport(createStore(sampleCaseA));
    const firstBytes = await readLater(bytesB, 5);
    store = beginCaseImport(store);
    const first = importCaseBytes(firstBytes, store);
    expect(first.applied).toBe(true);
    if (!first.applied) throw new Error("unreachable");
    expect(first.store.session.doc).toEqual(sampleCaseB);
    // 捕获已被本次完成消耗，同一会话上再完成一次被拒绝。
    const second = importCaseBytes(bytesA, first.store);
    expect(second.applied).toBe(false);
    if (second.applied) throw new Error("unreachable");
    expect(second.notice).toBe("no-pending-import");
  });

  it("一次捕获只消耗一次：同一捕获第二次完成被拒绝", () => {
    const store = beginCaseImport(createStore(sampleCaseA));
    const first = importCaseBytes(bytesB, store);
    expect(first.applied).toBe(true);
    if (!first.applied) throw new Error("unreachable");
    const second = importCaseBytes(bytesA, first.store);
    expect(second.applied).toBe(false);
    if (second.applied) throw new Error("unreachable");
    expect(second.notice).toBe("no-pending-import");
    expect(second.store.session.doc).toEqual(sampleCaseB);
  });

  it("解析失败不消耗捕获：换合法文件重试可成功", () => {
    let store = beginCaseImport(createStore(sampleCaseA));
    const bad = importCaseBytes(new Uint8Array([0x7b, 0xff]), store);
    expect(bad.applied).toBe(false);
    if (bad.applied) throw new Error("unreachable");
    expect(bad.error.code).toBe("INVALID_UTF8");
    expect(bad.store.pendingImport).not.toBeNull();
    const retry = importCaseBytes(bytesB, bad.store);
    expect(retry.applied).toBe(true);
    if (!retry.applied) throw new Error("unreachable");
    expect(retry.store.session.doc).toEqual(sampleCaseB);
  });

  it("分析报告冒充案例：INVALID_SCHEMA，捕获不消耗、案例保留", () => {
    const analyzed = analyze(createStore(sampleCaseA));
    expect(analyzed.ok).toBe(true);
    if (!analyzed.ok) throw new Error("unreachable");
    const report = makeAnalysisJSON(
      analyzed.value.session.doc,
      analyzed.value.session.analysis!,
      null,
    );
    const store = beginCaseImport(createStore(sampleCaseA));
    const result = importCaseBytes(new TextEncoder().encode(report), store);
    expect(result.applied).toBe(false);
    if (result.applied) throw new Error("unreachable");
    expect(result.error.code).toBe("INVALID_SCHEMA");
    expect(result.store.session.doc).toEqual(sampleCaseA);
    expect(result.store.pendingImport).not.toBeNull();
  });

  it("导入已分析的案例：导入后须重新分析（phase 回 draft）", () => {
    const analyzed = analyze(createStore(sampleCaseA));
    expect(analyzed.ok).toBe(true);
    if (!analyzed.ok) throw new Error("unreachable");
    const store = beginCaseImport(analyzed.value);
    const result = importCaseBytes(bytesB, store);
    expect(result.applied).toBe(true);
    if (!result.applied) throw new Error("unreachable");
    expect(result.store.session.phase).toBe("draft");
    expect(result.store.session.analysis).toBeNull();
  });
});
