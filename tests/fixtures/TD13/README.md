# TD13 — 编辑使旧分析与所选路线失效（workflow）

初始状态：已分析样本 A，dataRevision=1，selection 为 possible 前沿 {C2}。
（TD13-07 的初始状态为未分析的草稿。）

- TD13-01 改格子、TD13-02 改名、TD13-03 改备注、TD13-04 改模式：
  任何实际输入变化都递增 dataRevision、清除 analysis/analysisRevision/
  selection、回到 draft。备注也是真实输入编辑，同样使旧结果失效。
- TD13-05 同值更新：把 B–C4 设为原来的 unknown——幂等，不递增 revision，
  分析与选择保持不变。
- TD13-06 失效后导出分析 → STALE_ANALYSIS。
- TD13-07 未分析就导出 → NOT_ANALYZED。
- TD13-08 切换路线只更新 selection：dataRevision 不变，分析保持。
- TD13-09 选择不在其标注前沿的路线 → INVALID_SCHEMA，状态不变。
