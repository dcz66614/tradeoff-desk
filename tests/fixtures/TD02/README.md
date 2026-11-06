# TD02 — 样本 B（B 的 C2 由 fail 改为 unknown）

核心回归用例：空 possible 路线不得压掉两条 confirmed 路线。

- B 不再有 fail，故不存在覆盖全部候选的排除组：exclusionGroups 为空数组。
- possible 前沿只含一个空移除集合（B 待核实 C2/C4）。
- confirmed 前沿仍为 {C2,C4} 与 {C3,C4}，与 TD01 相同。
- 两类前沿必须分别极小化，不能合并后支配过滤。
