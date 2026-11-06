# TD10 — 单候选单条件

三态 × 两种模式共 6 个子例，外加 2 个边界子例：

- TD10-01 pass + negotiable；TD10-02 fail + negotiable（放宽即满足）；
  TD10-03 fail + locked（无路可走）；TD10-04 unknown + negotiable
  （possible 空集合，confirmed 须放宽）；TD10-05 unknown + locked
  （possible 空集合，confirmed 空数组）；TD10-06 pass + locked。
- TD10-07 全 locked：两候选各败一条件，唯一排除组 {C1,C2}，两前沿为空。
- TD10-08 无关全 pass 条件：样本 A 加 locked 的 C5（全部 pass），
  结果与 TD01 完全相同——无关条件不改变任何集合。
