# TD12 — 导入拒绝（字节、schema 与上限层）

- TD12-01 原始字节含非法 UTF-8（0xFF 0xFE）→ INVALID_UTF8。
  输入为 .bin 原始字节，不得预先解码成修复后的文本。
- TD12-02 截断的 JSON 文本 → INVALID_JSON。
- TD12-03 未知 schemaVersion "2.0.0" → INVALID_SCHEMA。
- TD12-04 顶层多余字段 → INVALID_SCHEMA；TD12-05 格子内多余字段 → INVALID_SCHEMA。
- TD12-06 方案 ID 以数字开头 → INVALID_SCHEMA；TD12-07 非法 mode；
  TD12-08 非法 state。
- TD12-09 13 个方案 → LIMIT_EXCEEDED；TD12-10 11 条条件 → LIMIT_EXCEEDED。
- TD12-11 标题 81 字符、TD12-12 备注 201 字符 → INVALID_SCHEMA
  （字段长度超限属于 schema 层，不是 LIMIT_EXCEEDED）。
- TD12-13 标签全空白、TD12-14 标签重复 → INVALID_SCHEMA。
- TD12-15 标签含不成对代理项转义 "\ud800" → INVALID_SCHEMA。
  文件本身为合法 UTF-8 文本，转义序列以原文保存。
- TD12-16 文件 131080 字节（> 128 KiB）→ LIMIT_EXCEEDED。
  内容为样本 A JSON 加尾随空格：JSON 本身合法，只触发字节上限。
- TD12-17 条件 ID 重复（C1 出现两次）→ DUPLICATE_ID。
