// P013 取舍台 — 会话模拟数据（T002 提供，供 T006/T007/T008 使用）。
//
// analyzedSession.analysis 是人工推导的样例 A 分析结果，与
// tests/fixtures/TD01/expected.json 相同；契约测试逐字段比对两者，
// 防止 mock 与金标准漂移。切勿把 mock 当作生产引擎的输出。
import type { Analysis, Session } from "../domain/types.js";
import { sampleCaseA } from "./cases.js";

/** 样例 A 的人工推导分析（与 TD01 expected 相同）。 */
export const sampleAnalysisA: Analysis = {
  definitionVersion: "1.0.0",
  baseline: [
    {
      optionId: "A",
      status: "excluded",
      failedConditionIds: ["C3", "C4"],
      unknownConditionIds: [],
    },
    {
      optionId: "B",
      status: "excluded",
      failedConditionIds: ["C2"],
      unknownConditionIds: ["C4"],
    },
    {
      optionId: "C",
      status: "excluded",
      failedConditionIds: ["C1"],
      unknownConditionIds: [],
    },
  ],
  exclusionGroups: [
    {
      conditionIds: ["C1", "C2", "C3"],
      witnesses: [
        { removedConditionId: "C1", survivingOptionIds: ["C"] },
        { removedConditionId: "C2", survivingOptionIds: ["B"] },
        { removedConditionId: "C3", survivingOptionIds: ["A"] },
      ],
    },
    {
      conditionIds: ["C1", "C2", "C4"],
      witnesses: [
        { removedConditionId: "C1", survivingOptionIds: ["C"] },
        { removedConditionId: "C2", survivingOptionIds: ["B"] },
        { removedConditionId: "C4", survivingOptionIds: ["A"] },
      ],
    },
  ],
  possibleFrontier: [
    {
      relaxedConditionIds: ["C2"],
      satisfiedOptionIds: [],
      pendingOptions: [{ optionId: "B", unknownConditionIds: ["C4"] }],
    },
    {
      relaxedConditionIds: ["C3", "C4"],
      satisfiedOptionIds: ["A"],
      pendingOptions: [],
    },
  ],
  confirmedFrontier: [
    {
      relaxedConditionIds: ["C2", "C4"],
      satisfiedOptionIds: ["B"],
      pendingOptions: [],
    },
    {
      relaxedConditionIds: ["C3", "C4"],
      satisfiedOptionIds: ["A"],
      pendingOptions: [],
    },
  ],
};

/** 草稿会话：样例 A，尚未分析。 */
export const draftSession: Session = {
  sessionId: "mock-draft",
  dataRevision: 1,
  doc: sampleCaseA,
  phase: "draft",
  analysis: null,
  analysisRevision: null,
  selection: null,
};

/** 已分析会话：样例 A，已分析，选择 possible 前沿的 {C2}。 */
export const analyzedSession: Session = {
  sessionId: "mock-analyzed",
  dataRevision: 1,
  doc: sampleCaseA,
  phase: "analyzed",
  analysis: sampleAnalysisA,
  analysisRevision: 1,
  selection: { frontier: "possible", relaxedConditionIds: ["C2"] },
};
