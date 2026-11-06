// P013 取舍台 Tradeoff Desk — 冻结类型契约（T002，SPEC 1.0.0）
//
// 来源：PROJECT_BOOK.md 第 9 节、IMPLEMENTATION_PLAN.md 第 6 节。
// 本文件只含类型，不含任何运行时值；实现分别归 T003（校验）、T005（分析）、
// T009（序列化与报告）。类型冻结为 1.0.0：任何改动必须走 docs/CONTRACT_CHANGELOG.md
// 的契约变更记录并经独立复核，不得自行扩充产品功能。

/** 格子状态：满足 / 不满足 / 未知。未知既不是已知失败，也不是已核实满足。 */
export type CellState = "pass" | "fail" | "unknown";

/** 条件模式：不可协商（locked）/ 可协商（negotiable）。新增条件默认 locked。 */
export type ConditionMode = "locked" | "negotiable";

export interface Condition {
  id: string;
  label: string;
  mode: ConditionMode;
}

export interface Option {
  id: string;
  label: string;
}

export interface Cell {
  optionId: string;
  conditionId: string;
  state: CellState;
  /** 备注保留原文，只把 CRLF/CR 规范为 LF；不做 Unicode 归一化或语义改写。 */
  note: string;
}

export interface CaseDocument {
  schemaVersion: "1.0.0";
  title: string;
  conditions: Condition[];
  options: Option[];
  cells: Cell[];
}

export type ErrorCode =
  | "INVALID_JSON"
  | "INVALID_UTF8"
  | "INVALID_SCHEMA"
  | "DUPLICATE_ID"
  | "INCOMPLETE_MATRIX"
  | "LIMIT_EXCEEDED"
  | "NO_OPTIONS"
  | "NO_CONDITIONS"
  | "LOCKED_RELAXATION"
  | "STALE_ANALYSIS"
  | "NOT_ANALYZED";

export type Result<T> =
  | { ok: true; value: T }
  | {
      ok: false;
      error: {
        code: ErrorCode;
        /** 具体字段路径；"" 表示整个输入/文件。 */
        path: string;
        message: string;
      };
    };

export interface CandidateStatus {
  optionId: string;
  status: "satisfied" | "needs_check" | "excluded";
  failedConditionIds: string[];
  unknownConditionIds: string[];
}

export interface ExclusionGroup {
  conditionIds: string[];
  witnesses: {
    removedConditionId: string;
    survivingOptionIds: string[];
  }[];
}

export interface Route {
  relaxedConditionIds: string[];
  satisfiedOptionIds: string[];
  pendingOptions: {
    optionId: string;
    unknownConditionIds: string[];
  }[];
}

export interface Analysis {
  definitionVersion: "1.0.0";
  baseline: CandidateStatus[];
  exclusionGroups: ExclusionGroup[];
  possibleFrontier: Route[];
  confirmedFrontier: Route[];
}

export type Selection =
  | null
  | {
      frontier: "possible" | "confirmed";
      relaxedConditionIds: string[];
    };

export interface Session {
  sessionId: string;
  dataRevision: number;
  doc: CaseDocument;
  phase: "draft" | "analyzed";
  analysis: Analysis | null;
  analysisRevision: number | null;
  selection: Selection;
}

// ---------------------------------------------------------------------------
// 公开 API 签名（只冻结签名；实现归属见注释）
// ---------------------------------------------------------------------------

/** T003 实现：校验原始输入，返回规范化后的 CaseDocument。 */
export type ValidateCase = (raw: unknown) => Result<CaseDocument>;

/**
 * T005 实现：只接收已验证数据，为同步纯函数，不发网络请求、不修改输入。
 * 返回完整分析（基线、全部排除组与见证、两类完整前沿）。
 */
export type AnalyzeCase = (doc: Readonly<CaseDocument>) => Analysis;

/** T004 实现：按给定放宽集合分类候选；放宽 locked 条件返回 LOCKED_RELAXATION。 */
export type ClassifyOptions = (
  doc: Readonly<CaseDocument>,
  relaxedIds: string[],
) => Result<CandidateStatus[]>;

/** T005 实现：预览一条放宽路线；放宽 locked 条件返回 LOCKED_RELAXATION。 */
export type PreviewRoute = (
  doc: Readonly<CaseDocument>,
  relaxedIds: string[],
) => Result<Route>;

/** T009 实现：只接收验证成功的数据；固定键顺序，条件与方案按 ID 排序。 */
export type SerializeCase = (doc: Readonly<CaseDocument>) => string;

/** T003 实现：解析 Case JSON 文本；不接受分析报告，不信任导入文件中的计算结果。 */
export type ParseCase = (text: string) => Result<CaseDocument>;

/** T009 实现：生成 Markdown 分析报告（含全部集合与见证）。 */
export type MakeAnalysisReport = (
  doc: Readonly<CaseDocument>,
  analysis: Analysis,
  selection: Selection,
) => string;

/** T009 实现：生成分析 JSON（根对象为 reportSchemaVersion / definitionVersion / case / analysis / selection）。 */
export type MakeAnalysisJSON = (
  doc: Readonly<CaseDocument>,
  analysis: Analysis,
  selection: Selection,
) => string;

/** 域层公开 API 的完整形状。实现由各任务分别提供，不得增删成员。 */
export interface DomainApi {
  validateCase: ValidateCase;
  analyzeCase: AnalyzeCase;
  classifyOptions: ClassifyOptions;
  previewRoute: PreviewRoute;
  serializeCase: SerializeCase;
  parseCase: ParseCase;
  makeAnalysisReport: MakeAnalysisReport;
  makeAnalysisJSON: MakeAnalysisJSON;
}
