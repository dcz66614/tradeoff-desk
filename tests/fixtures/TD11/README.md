# TD11 — 导入拒绝（结构层）

以下输入必须被拒绝，且拒绝后当前矩阵不变（preservesCurrent: true）：

- TD11-01 漏格：缺少 B–C4 → INCOMPLETE_MATRIX，path 为 cells。
- TD11-02 重复格：B–C2 出现两次 → DUPLICATE_ID，path 指第二次出现 cells[12]。
- TD11-03 悬空方案 ID：格子引用不存在的方案 Z → INVALID_SCHEMA。
- TD11-04 悬空条件 ID：格子引用不存在的条件 C9 → INVALID_SCHEMA。
- TD11-05 重复方案 ID：两个方案 id 均为 A → DUPLICATE_ID。
- TD11-06 空方案：options 为空 → NO_OPTIONS。
- TD11-07 空条件：conditions 为空 → NO_CONDITIONS。

不得要求 validation 夹具先通过校验；expected 只记录错误码、path 与保留断言。
