# TD05 — 全部格子 unknown，且含 locked 条件

- 基线全部 needs_check；无排除组（没有任何 fail）。
- possible 前沿含空集合（不放宽就已有待核实候选）。
- confirmed 前沿为空数组：locked 的 C1 无法放宽，保留条件中总有 unknown。
