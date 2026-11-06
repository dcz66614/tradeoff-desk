# TD06 — 仅可协商未知条件

放宽未知条件是取消要求，不是核实事实；放宽后该格子的 unknown 状态不变。

- TD06-01：全部条件 negotiable、全部格子 unknown。confirmed 前沿唯一路线
  是放宽全部 4 条条件；放宽全部条件时保留条件 0 条，必须明确显示
  “保留条件 0 条”，不显示已验证结论。
- TD06-02：C1 locked 且全部 pass；C2–C4 negotiable、全部 unknown。
  confirmed 前沿唯一路线是放宽 {C2,C3,C4}，保留条件为 C1。
