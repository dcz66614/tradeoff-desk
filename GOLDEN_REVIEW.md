# P013 取舍台 — 金标准人工推导与独立核对记录（T002）

状态：**作者推导完成；独立审者签署待定**。

本文件记录全部 22 个 analysis 子例的预期值是如何人工推导出来的。
推导方法：按实施计划 §7.1 的定义，先列失败集，再求命中集（排除组）
与两类前沿，逐条论证包含极小性。生产引擎在 T002 时尚不存在，
expected 不可能由引擎生成。

独立交叉核对：`evidence/T002/check_expected.mjs`（按 §7.1 从头实现的
暴力枚举器，不引用 `src/` 代码）对 22 个子例全部比对一致
（`checked 22 analysis subcases, 0 mismatches`，日志见
`evidence/T002/check_expected.log`）。该枚举器只是第二道检查，不能
替代独立审者逐组手算签署——签署前本文件状态仍为“待独立签署”。

## 记号

- 失败集 F(X)：候选 X 的 fail 条件集合；未知集 U(X)：unknown 条件集合。
- 排除组 K：非空，且每个候选在 K 中至少有一个 fail；包含极小指删任一
  元素后不再是排除组。
- 对放宽集合 S（只含可协商条件）：保留条件为 C \ S；D(S) 为保留条件全
  pass 的候选；P(S) 为保留条件无 fail 的候选。
- possible 前沿：P(S) 非空的全部包含极小 S；confirmed 前沿：D(S) 非空
  的全部包含极小 S。两类分别极小化，不合并支配过滤。
- 路线 pending = P(S) \ D(S)，其 unknown 列表只含保留条件中的 unknown。

## TD01 — 样例 A

失败集：F(A)={C3,C4}，F(B)={C2}，F(C)={C1}。

- 基线：A、B、C 均有 fail → 全部 excluded；B 的 unknown 为 [C4]。
- 排除组：命中集须含 C1（覆盖 C）、C2（覆盖 B）及 C3/C4 之一（覆盖 A），
  故恰为 {C1,C2,C3} 与 {C1,C2,C4}。见证：{C1,C2,C3} 删 C1→C 存活
  （C 在 C2、C3 均为 pass），删 C2→B 存活，删 C3→A 存活；
  {C1,C2,C4} 删 C1→C，删 C2→B（C4 为 unknown，不是 fail），删 C4→A。
- possible：S={C2} 时保留 {C1,C3,C4}，P={B}（B 无 fail，C4 未知），
  S={} 时 P 为空，故 {C2} 极小；S={C3,C4} 时保留 {C1,C2}，P=D={A}，
  其真子集 {C3}、{C4} 均使 P 为空，故极小；其余 S 要么 P 为空，要么
  包含已入选的路线。possible = [{C2}, {C3,C4}]。
- confirmed：S={C2,C4} 时保留 {C1,C3}，D={B}，其真子集均使 D 为空；
  S={C3,C4} 时保留 {C1,C2}，D={A}，同理极小。confirmed = [{C2,C4}, {C3,C4}]。
- C 因 locked 的 C1 失败，无合法恢复路线；放宽 C4 不改变 B–C4 的 unknown。

## TD02 — 样本 B（B 的 C2 由 fail 改为 unknown）

失败集：F(A)={C3,C4}，F(B)={}，F(C)={C1}。

- B 无 fail，故不存在覆盖全部候选的排除组：exclusionGroups = []。
- possible：S={} 时 P={B} 非空，故 possible = [[]]，pending 为 B（未知 C2、C4）。
- confirmed：{C2,C4}（保留 {C1,C3}，D={B}）与 {C3,C4}（保留 {C1,C2}，
  D={A}）仍极小。**注意 {C3,C4} 路线的 pending**：保留条件中 B 无 fail
  （C2 为 unknown）故 B ∈ P(S)，但 B 不在 D(S) 中，故 pending 为
  [{B, [C2]}]——此前初版误写为 []，已由枚举器发现并修正。
- 空 possible 路线没有压掉两条 confirmed 路线：两类分别极小化。

## TD03 — 全部候选的 C1 均为 fail

失败集：F(A)={C1,C3,C4}，F(B)={C1,C2}，F(C)={C1}。

- 唯一排除组 {C1}：C 的失败集只有 C1，任何排除组必含 C1；{C1} 本身
  覆盖全部候选，删去后为空集不再覆盖。见证：删 C1 后全部候选存活。
- 两类前沿均为 []：C1 为 locked，任何合法 S 都保留 C1，所有候选仍被
  C1 排除。

## TD04 — 全部格子 pass

- 基线全部 satisfied；无 fail 故无排除组。
- S={} 时 P=D={A,B,C}，两类前沿各含一个空集合。

## TD05 — 全部格子 unknown，且含 locked 条件

- 基线全部 needs_check（未知 [C1,C2,C3,C4]）；无 fail 故无排除组。
- possible：S={} 时 P={A,B,C}，故含空集合；confirmed：任何 S 的保留条件
  中总有 unknown（C1 locked 无法放宽），D 恒为空，故 confirmed = []。

## TD06 — 仅可协商未知条件

- TD06-01（全部条件 negotiable、全部未知）：possible 含空集合；
  confirmed 唯一路线是放宽全部 4 条条件（任一真子集都留下一个 unknown
  在保留条件中，D 为空）；放宽全部条件后保留条件 0 条。
- TD06-02（C1 locked 且全部 pass；C2–C4 negotiable、全部未知）：
  possible 含空集合；confirmed 唯一路线是放宽 {C2,C3,C4}，保留条件为 C1。

## TD07 — 不同大小的包含极小集合与 32 组结果子例

### TD07-01

失败集：F(P)={C1,C2}，F(Q)={C1,C3}，F(R)={C1,C2,C3}。

- 排除组：{C1}（大小 1）覆盖全部；{C2,C3}（大小 2）也覆盖全部
  （P 取 C2、Q 取 C3、R 取其一），且删任一元素后都有候选存活，故同为
  包含极小。**见证**：{C2,C3} 删 C2 后剩 {C3}，P 的 C3 为 pass → 存活
  [P]；删 C3 后剩 {C2}，Q 的 C2 为 pass → 存活 [Q]。
  （此前初版把两处见证写反了，已由枚举器发现并修正。）
  只取最小条数会漏掉 {C2,C3}。
- 两类前沿均为 []：C1 locked 且所有候选都败于 C1。

### TD07-02

失败集：F(A)={C2}，F(B)={C3,C4,C5}。

- 排除组：命中集须含 C2 及 C3/C4/C5 之一，故为 {C2,C3}、{C2,C4}、{C2,C5}。
  见证：删 C2 后剩单条件，A 在该条件为 pass → 存活 [A]；删另一条件后
  剩 {C2}，B 的 C2 为 pass → 存活 [B]。
  （此前初版把三组见证全部写反了，已由枚举器发现并修正。）
- 路线 {C2}（大小 1）与 {C3,C4,C5}（大小 3）同为包含极小：
  {C2} 的真子集为空集，P 为空；{C3,C4,C5} 去掉任一元素后 B 在保留条件
  中仍有 fail。只取最短路线会漏掉 {C3,C4,C5}。两类前沿均为这两条路线。

### TD07-32-groups

候选 Oi 只在第 i 对条件 (C2i-1, C2i) 上为 fail，其余全 pass。

- 排除组：每对至少取一条，共 2^5 = 32 组，每组大小 5；删去某对中的一条
  后，该对的候选不再被剩余组排除，故见证恰为该候选（每组 5 个见证，
  各 1 名候选）。见证的所属对由条件编号本身算出（C(2j-1)/C(2j) 属于
  第 j 对），不得用排序后列表的下标推断——初版曾因此错配见证，已修正，
  并由枚举器逐见证核对（0 处不符）。
- 两类前沿各 5 条路线：分别移除某一整对条件；任一真子集都留下一个 fail
  在保留条件中。

## TD08 — 重复语义候选

样本 A 加上与 B 完全相同的 B2。失败集作为集合不变，故排除组与两类
前沿的放宽集合与 TD01 完全相同；见证候选与名单增加：删 C2 后的存活者
为 [B, B2]；{C2} 路线的 pending 为 B 与 B2；{C2,C4} 路线的 satisfied
为 [B, B2]。

## TD09 — 条件与候选换序

输入与 TD01 是同一矩阵，仅排列顺序不同。expected 与 TD01 的 expected
字节相同（契约测试强制检查）。

## TD10 — 单候选单条件

- TD10-01 pass + negotiable：satisfied；两前沿各含空集合。
- TD10-02 fail + negotiable：排除组 {C1}；两前沿各为 [{C1}]（放宽后
  保留条件为空，候选按表满足）。
- TD10-03 fail + locked：排除组 {C1}；两前沿均为 []。
- TD10-04 unknown + negotiable：possible 含空集合（pending [X]）；
  confirmed 为 [{C1}]。
- TD10-05 unknown + locked：possible 含空集合；confirmed 为 []。
- TD10-06 pass + locked：satisfied；两前沿各含空集合。
- TD10-07 全 locked：X 败 C2、Y 败 C1；唯一排除组 {C1,C2}，见证为
  删 C1→[Y]、删 C2→[X]；两前沿均为 []。
- TD10-08 无关全 pass 条件：样本 A 加 locked 的 C5（全部 pass），
  结果与 TD01 完全相同。

## TD16 — HTML 样字符串与中文输入

- TD16-01：样本 A，B–C4 备注为 HTML 标签原文；备注不参与分析，
  故分析结果与 TD01 相同；另断言序列化输出原样包含该字符串。
- TD16-02：2×2 中文矩阵。A：C1 pass、C2 unknown → needs_check；
  B：C1 fail → excluded。无排除组（A 无 fail）；possible 含空集合
  （pending A 待核实 C2）；confirmed 唯一路线 {C2}（保留 {C1}，
  A 按表满足）。备注 UTF-16 长度已逐字核对：A–C2 备注 11 单元，
  B–C2 备注 5 单元。

## 交叉核对记录

- 2026-11-06：独立枚举器（`evidence/T002/check_expected.mjs`）首次运行
  发现 3 处作者推导错误，全部已修正并重新核对通过：
  1. TD02 {C3,C4} 路线的 pending 漏写 B（待核实 C2）；
  2. TD07-01 {C2,C3} 排除组的两处见证写反；
  3. TD07-02 三个排除组的见证全部写反。
  另发现 TD07-32-groups 生成脚本用排序后下标推断见证所属对，导致
  见证错配，已改为由条件编号计算所属对，并逐见证核对（0 处不符）。
- 修正后：`checked 22 analysis subcases, 0 mismatches`；
  契约测试 `tests/unit/fixtures-contract.test.ts` 14/14 通过。
- 以上 3 处错误均出在作者手写推导环节，枚举器与契约测试未参与推导，
  故交叉核对有效。但枚举器与作者可能共享同一种误解，因此本文件仍须
  独立审者逐组手算后签署，签署前不得声称金标准已独立核对。

## 独立签署（T011 手算核对，2026-11-06）

审者：T011 执行者（独立会话，与 T002 作者、T005 生产实现均不同会话；
未参与金标准推导与生产引擎编写）。方法：逐组取夹具输入的失败集、
未知集与条件模式，按 §7.1 定义手算基线、全部命中集（排除组）与两类
前沿（含逐项极小性检验与见证），再与 `expected.json` 逐字段比对。
手算不依赖生产引擎输出；另有两道程序交叉核对（T002 枚举器 22/22；
T011 新独立 oracle 与 22 个 expected 全部一致），但签署依据是以下手算。

- TD01：F(A)={C3,C4}、F(B)={C2}、F(C)={C1}。命中集必含 C1、C2 及
  C3/C4 之一，恰两组；见证逐项核对（删 C1→C、删 C2→B、删 C3/C4→A）。
  possible [{C2},{C3,C4}]、confirmed [{C2,C4},{C3,C4}]，各真子集均使
  目标为空，已验极小；{C2,C3} 等含已入选路线者不入选。✓
- TD02：B 无 fail，故无排除组；possible [[]]，pending 为 B [C2,C4]；
  confirmed [{C2,C4},{C3,C4}]，其中 {C3,C4} 路线的 pending 为
  [{B,[C2]}]（B 在保留条件中无 fail 但有 unknown C2）——此前初版漏写
  处已复核无误。空 possible 路线未压掉 confirmed。✓
- TD03：C 的失败集只有 C1，故任何排除组必含 C1；{C1} 本身覆盖全部，
  唯一极小组，见证为删 C1 后全部存活；C1 locked 使两类前沿均为 []。✓
- TD04：全部 pass，无排除组；S={} 时 P=D={A,B,C}，两类前沿各含空集合。✓
- TD05：全部 unknown 且 C1 locked，无排除组；possible 含空集合（pending
  全员 [C1..C4]）；任何 S 保留 C1（unknown），D 恒为空，confirmed=[]。✓
- TD06-01：全部 negotiable、全部 unknown；possible 含空集合；confirmed
  唯一路线为放宽全部 4 条（任一真子集留下一个 unknown 在保留条件中）。✓
- TD06-02：C1 locked 且全部 pass，C2–C4 negotiable、全部未知；possible
  含空集合；confirmed 唯一路线 {C2,C3,C4}，保留条件为 C1。✓
- TD07-01：F(P)={C1,C2}、F(Q)={C1,C3}、F(R)={C1,C2,C3}。排除组为
  {C1} 与 {C2,C3}；{C2,C3} 见证删 C2→[P]、删 C3→[Q]（此前初版写反处
  已复核无误）；C1 locked 且全体败于 C1，两类前沿均为 []。✓
- TD07-02：F(A)={C2}、F(B)={C3,C4,C5}。排除组为 {C2,C3}、{C2,C4}、
  {C2,C5}，见证删 C2→[A]、删另一条件→[B]（此前初版写反处已复核无误）；
  两类前沿均为 [{C2},{C3,C4,C5}]，大小 1 与 3 并存，{C3,C4,C5} 的三
  个二元真子集均使 P 为空，已验极小。✓
- TD07-32-groups：五对互不重叠 fail 对；排除组恰从每对各取一条，共
  2^5=32 组，每组大小 5；见证为删去某对中一条后该对候选恰好存活（每组
  5 个见证，各 1 名候选）；首组 [C1,C10,C3,C5,C7] 与末组
  [C2,C4,C6,C8,C9] 已抽查，组数 32 已数清；两类前沿各 5 条整对移除
  路线；基线 O5 失败列表 [C10,C9] 符合纯字符串字典序（"C10" < "C9"）。✓
- TD08：样本 A 加与 B 完全相同的 B2；失败集作为集合不变，排除组与
  前沿放宽集合与 TD01 相同；见证与名单增加 B2（删 C2 后存活 [B,B2]；
  {C2} 路线 pending 为 B、B2；{C2,C4} 路线 satisfied 为 [B,B2]）。✓
- TD09：与 TD01 同一矩阵仅排列不同；expected 与 TD01 逐字段相同
  （基线按 optionId 排序为 A、B、C）。✓
- TD10-01～08：单格八例逐一核对：pass+negotiable（两前沿各含空集合）；
  fail+negotiable（排除组 {C1}，两前沿各为 [{C1}]）；unknown+negotiable
  （possible 含空集合 pending [X]，confirmed [{C1}]）；pass+locked
  （两前沿各含空集合）；fail+locked（排除组 {C1}，两前沿 []）；
  unknown+locked（possible 含空集合，confirmed []）；全 locked 双候选
  （唯一排除组 {C1,C2}，见证删 C1→[Y]、删 C2→[X]，两前沿 []）；
  样本 A 加 locked 全 pass 的 C5（结果与 TD01 完全相同）。✓
- TD16-01：矩阵与 TD01 相同（备注不参与分析），expected 与 TD01 相同。✓
- TD16-02：A 为 needs_check（未知 C2）、B 为 excluded（失败 C1）；
  A 无 fail 故无排除组；possible 含空集合（pending A [C2]）；confirmed
  唯一路线 {C2}（保留 {C1}，A 按表满足）。✓

结论：22 个 analysis 子例手算全部一致，0 处不符。签署后金标准视为
已独立核对；此后任何 expected 变更须重新手算签署，不得沿用本签署。

## 独立签署

| 项目 | 内容 |
|---|---|
| 作者推导 | T002 执行者，2026-11-06；推导见上，生成脚本见 `evidence/T002/gen_fixtures.py` |
| 枚举器交叉核对 | 22/22 一致，`evidence/T002/check_expected.log` |
| 独立审者手算签署 | T011 执行者（独立会话），2026-11-06；核对范围：全部 22 个 analysis 子例（TD01–TD10、TD16），逐组手算，0 处不符；核对记录见上节“独立签署（T011 手算核对）” |
