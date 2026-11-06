# TD15 — 导出完整性与矩阵往返（workflow）

- TD15-01 样本 A：导出 JSON 与 MD 各含 2 个排除组、两类前沿各 2 条路线，
  无截断，见证齐全。
- TD15-02 TD07-32-groups：导出含全部 32 组及其见证；首屏 6 组、展开 26 组
  是界面行为，导出文件本身不得截断。
- TD15-03 serialize 后 parse：往返后与原文档相等。
- TD15-04 输入为换序的 TD09 文档：序列化结果必须与样本 A 的规范文本
  字节相同（expected-serialized.txt，SHA-256 见 expected-04.json）。
  规范顺序：条件与方案按 ID 排序，cells 按 optionId、conditionId 排序，
  两空格缩进，LF，末尾换行。
