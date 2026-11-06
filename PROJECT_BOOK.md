# P013 取舍台 Tradeoff Desk 项目书

P013 · Tradeoff Desk · SPEC_VERSION 1.0.0 · 2026-11-06

状态：FORMALLY_APPROVED / SPECIFICATION。本文是正式立项规格。产品尚未施工，性能与真人效果尚未测量。作者职责为 Agent Project Factory 创意设计、产品架构与最终独立验收；Muse 负责调度和门禁，编码、修复、测试与集成由其已经实测可用的免费模型平台承担。

## 1 项目决定与用户价值

中文独立培训师让 AI 提出几个工作坊方案后，还得逐项检查参与者能否操作、时长是否合适、是否需要注册账号、能否留下作品。继续告诉助手“这些条件都要满足”，往往只得到另一版看起来完整的方案；用户仍需判断究竟是某项条件把备选卡住，还是相关信息还没有查清。

取舍台把一次选择缩成一个可检查的小表：用户列出已有方案和现实条件，把每个格子标为满足、不满足或未知。工具解释哪些条件共同排除了当前备选，并分开列出两种取舍：消除已知不满足项、可能仍需补查的路线，以及按当前填写状态满足剩余条件的路线。不可协商的条件不会进入放宽集合，最终取舍由用户决定。

产品要减少的摩擦是“反复让助手重写，却说不清到底该保留、核实或放弃什么”。成功不以生成多少建议衡量，而以用户能否正确区分已知失败与未知、能否保住明确底线、是否愿意承担录入成本衡量。

本轮只正式立项取舍台，其他候选保留为研究备选。中文名：取舍台；英文名：Tradeoff Desk；slug：tradeoff-desk；正式目录：agent project auto/P013-tradeoff-desk/。原型预算为 64 工时加 16 工时缓冲，单人两个工作周可完成；该估算不承诺外部参与者的招募时间。

## 2 依据与去重结论

### 2.1 真正读取的工厂材料

本轮已通过 Google Drive 读取补充构思指令全文、最新工厂索引全文、P012 立项调研全文和项目书全文、P011 项目书全文；另读取已附工厂规则及手册中的职责、立项、交接和验收要求。Drive 根目录列表用于确认归档位置。历史发布源码及其 DOCX 排版没有重新审阅，本轮不重新验收历史项目。

| 材料 | 实际用途 | 访问程度 |
| --- | --- | --- |
| PROJECT_IDEATION_INSTRUCTIONS.md | 痛点优先、至少20种子、5类、至少8候选、评分与实验 | 已真正读取全文 |
| FACTORY_INDEX.md | 核对 P0001 至 P012 的已登记范围与状态 | 已真正读取全文 |
| P012 IDEATION_REPORT.md | 排除上轮24种子及8个完整候选机制 | 已真正读取全文 |
| P012 PROJECT_BOOK.md | 与短文修改授权、保护和合成划界 | 已真正读取全文 |
| P011 PROJECT_BOOK.md | 与七栏续接胶囊和记忆交接划界 | 已真正读取全文 |
| 历史项目源代码及运行证据 | 本轮未用于复验历史状态 | 未重新读取 |

最新用户规定覆盖旧手册冲突：本项目在本立项对话终审；超过五轮仍未通过，才携完整历史进入“取舍台 终审续审”。用户已经明确授权 P013 正式立项，不把重新选择或真人招募作为本轮规格交付的前置条件。

### 2.2 既有项目边界

| 已有方向 | 本项目的区别 |
| --- | --- |
| P0001 地貌拓扑、P0002 纠删码恢复 | 不处理地理形态、同调或字节恢复 |
| P006 随机反应、P007 计算光学 | 不做科学仿真或连续参数反演 |
| P008 JOIN 倍增取证 | 单表记录方案对条件的状态，不做数据关联或金额归因 |
| P009 时区与重复日程 | 不解析时区、日历或安排时隙，时长仅是用户命名的条件 |
| P010 音频增益约束 | 处理有限备选与离散判定；不计算音频、连续可行区间或数值最优解 |
| P011 对话续接胶囊 | 不提取历史、管理记忆或生成跨会话背景包 |
| P012 改稿守约 | 不比较两稿、不保护文字、不合成修改结果 |
| AlphaSentinel、Silicon CSI、既有技术情报 | 不做财务审计、芯片取证或信息聚合平台 |

P012 的先判后看、问前分岔、证据欠条、反附和对照、协作复盘本、迭代止损表、越界路标及已淘汰机制也纳入本轮禁做清单。取舍台在方案已经存在时解释选择空间，不评估是否应追问，不验证引用是否支持主张。数据版本失效、本地文件和用户确认属于通用工程要求，不作为独占创新。

### 2.3 外部先例与贡献边界

长期计划访谈研究报告了 AI 计划需要用户补充现实背景、适应变化和自行核查的现象，但其 14 名参与者不能代表本项目中文用户的频率与损失。[R1] U-Define 已研究硬软条件及相应验证流程；相关预印本也讨论输入条件的负担和解释应对应具体规则。[R2] 这些支持本问题值得测试，不能代替本项目实验。

| 最接近先例 | 已有能力 | 本项目保留的区别 |
| --- | --- | --- |
| decision-matrix 开源工具 [R3] | 本地矩阵、必须满足项、权重、敏感性和决策记录 | 聚焦三态信息与两种包含极小放宽前沿；不给候选总分，不按权重推荐赢家 |
| U-Define [R2] | 自然语言硬软条件、形式检查与模型评估 | 用户显式填写有限矩阵，全部计算可复现；不把自然语言自动译成逻辑或调用模型裁判 |
| MeetMate [R4] | 交互表达偏好并调整会议建议 | 已有有限方案的本地核算，不生成时间方案或依赖模型生成约束 |
| QuickXplain [R5] | 过约束问题的解释与放宽 | 借鉴极小性的定义；上限10条件直接枚举，不实现或改名包装其分治算法 |
| Human-centred feasibility restoration [R6] | 面向人的不可行解释与恢复方法 | 缩小到普通用户能手填的单次选择；不宣称通用约束求解或数值阈值恢复 |

贡献类型是有边界的交互与工程组合。新颖性按 3/5 的规划评分处理，仍需与直接替代比较；不主张算法原创，也不主张公开资料未写出的竞品功能一定不存在。只提出“有限候选、未知状态、锁定条件、两类完整取舍路线”这一具体组合。

## 3 用户与待验证需求

### 3.1 首要用户和时刻

首要用户是每周使用聊天式 AI 准备教学工作坊或小型社群活动的中文独立培训师。典型时刻是交付前的工作日下午：Windows 笔记本上打开聊天页，已经拿到三至六个活动形式，需要决定哪一个值得继续准备。次要用户是准备内部培训的运营人员。

首版不面向医疗、投资、法律结论等专业决策，不为企业采购评分、多人实时投票、自动日程优化或大型项目管理设计。

### 3.2 痛点假设

下列数值是访谈和排期用假设，本轮没有招募、访谈或测时。

| 项目 | 假设及需验证内容 |
| --- | --- |
| 频率 | 每周2–4次，在AI提出方案后检查现实可执行性 |
| 强度 | 4/5；要求参与者说明具体卡点，不代填主观分数 |
| 每次代价 | 核对和回问10–20分钟，可能另有改方案返工 |
| 当前办法 | 复制到表格列优缺点；回聊天强调条件；凭记忆排除 |
| 当前不足 | 未知容易被当成满足；多个条件一起排除方案时难解释；底线易混进加权分数 |
| 不解决的后果 | 重复要求重写，或在准备实施时才发现方案违反已明确条件 |
| 新工具成本 | 额外列条件、填格、回贴说明；必须纳入总耗时 |

每周20–80分钟仅为上述假设相乘的情景区间，不是调查结果。产品证据确信度设为40%，不会因为能运行算法就提高为真人价值已证实。

### 3.3 三透镜和停止条件

合意性初筛通过：有明确任务、可观察错误和普通表格对照；采用意愿未证实。可行性初筛通过：有限输入、确定性计算、静态网页，无模型服务。生存性初筛通过：无强制运行服务成本，依赖和数据规模有限；不据此宣称有订阅收入。

若实验显示录入成本抵消正确性收益，或参与者不能理解“取消要求不等于事实变真”，暂停扩展。不得以追加生成能力、跨平台抓取或大规模自动化掩盖核心问题。三透镜任一实际失败，即停止对应产品路线；工程原型的正确性与商业可持续性分别报告。

## 4 目标与范围

### 4.1 原型目标

1. 用户能在同一张表中区分满足、不满足和未知，并看到每个结论对应的格子。
2. 对当前候选输出全部包含极小的已知排除组，且有可复核的极小性见证。
3. 分别输出“尚有可能”与“按表满足”两类完整放宽前沿，保留未知项。
4. 锁定条件不被计算过程或路线预览自动放宽。
5. 输入变化使旧结果失效；导出只能对应当前已分析数据。
6. 本机断外网可使用，数据可查看、修改、删除和显式保存。
7. 中文桌面主路径可以用键盘完成；手机窄屏能查阅并填写同一模型。

### 4.2 数量与功能边界

上限为12个候选、10条条件、120格。常见主路径以3–6个候选、3–5条条件设计。每条条件是用户能自行判断的一条要求；一个格子只接受三个枚举状态。用户可写“30分钟内完成”，应用不自动读出30或计算时间。

不做全文语义提取、事实核查、真实性概率、加权综合得分、最佳方案推荐、自动降低数值门槛、连续参数优化、日程排布、聊天记录抓取、浏览器扩展、模型调用、账号、云同步、多人在线协作或自动发送。首版不导入PDF、DOCX、CSV或任意模型输出，只导入规定的JSON矩阵。

### 4.3 不能越过的解释范围

“当前候选都被排除”只指已录入的有限候选，不代表现实世界不存在其他方案。工具检查状态组合，不核实用户填入的事实。移除一条未知要求表示不再用它筛选，没有让未知事实变为已知。一个包含极小集合只保证没有多余元素，不代表代价最低或最值得选择。

## 5 完整用户流程

1. 打开本地网页，选择空表或载入明确标注为虚构的工作坊样例。
2. 填一次选择的标题，列出已有候选；不要求粘贴整段聊天。
3. 写可判断的条件。默认均为不可协商，用户明确切换后才成为可协商。
4. 在矩阵中填写满足、不满足或未知，可为格子附一行依据。没有填的格子保持未知。
5. 点击“看条件结果”，确认计算以当前所填内容为依据。这里没有第二个重复确认弹窗。
6. 先看按表满足、待核实、已排除三个分组；点击失败或未知计数定位相应格子。
7. 若存在已知排除组，打开解释，查看这些条件如何覆盖每个候选，以及少一条时哪个候选不再被排除。
8. 分别查看两类取舍路线。预览只暂时移出筛选条件，不删除原表，也不改变条件类型。
9. 比较原表结果与当前路线结果，特别查看放宽了哪些原先不满足或未知的要求。
10. 选择复制说明或下载报告，手动交给正在使用的助手继续讨论；也可以只保存JSON矩阵。
11. 编辑任一输入后，旧结果和路线选择清空；点击重新计算。结束时清空本次内容。

该流程没有外部执行动作。导出说明是下一轮讨论的材料，不是对外发送、预约、采购或承诺的授权。

## 6 功能需求与验收映射

| ID | 功能 | 级别 | 可观察结果 |
| --- | --- | --- | --- |
| FR01 | 管理标题、候选与条件 | P0 | 数量、名称、ID合法；新增格默认未知 |
| FR02 | 三态矩阵及备注 | P0 | 未知不被转成失败或满足；所有格可修改 |
| FR03 | 条件锁定与可协商标记 | P0 | 默认锁定，合法路线只含可协商ID |
| FR04 | 候选分类 | P0 | 失败优先；无失败有未知为待核实；其余按表满足 |
| FR05 | 全部极小已知排除组 | P0 | 每组有效、极小、无遗漏且展示范围准确 |
| FR06 | 两类放宽前沿 | P0 | 分别计算、分别极小化，不相互压掉结果 |
| FR07 | 极小性见证与格子定位 | P0 | 每删一条件都有具体仍可保留的候选 |
| FR08 | 路线预览与返回基线 | P0 | 原表不变；剩余条件、未知与候选分类清楚 |
| FR09 | 输入变更失效 | P0 | 旧结果不可作为新输入结果导出 |
| FR10 | JSON保存与严格导入 | P0 | 往返保持矩阵；错误导入保留当前输入 |
| FR11 | 完整MD与JSON分析报告 | P0 | 含输入、定义版本、全部结果和路线，不限于屏幕前6条 |
| FR12 | 中文界面与键盘路径 | P0 | 不依赖颜色、悬停或拖拽完成核心操作 |
| FR13 | 离线使用与清空 | P0 | 核心流程无外部请求，无自动持久化 |
| FR14 | 虚构样例及限制解释 | P1 | 首次用户能看到未知与取消要求的区别 |
| FR15 | 复制和下载回退 | P1 | 复制失败如实提示，可手工全选或下载 |

P1也属于本次计划交付；若确须删减，先同步修订四份规范并说明影响。施工会话不得静默降级P0或隐藏缺失功能。

## 7 界面与交互规格

### 7.1 信息结构

单页分为“录入条件”“读懂结果”“比较取舍”三段，顶部持续显示标题、保存矩阵、清空按钮。主文案为“看清哪条条件卡住了当前方案”。数据说明为“内容在本页处理，关闭或刷新前请自行保存”。

1280×800是必须验证的桌面尺寸。录入段左侧为候选列表，右侧为条件列表及模式，下面为三态矩阵。矩阵表头和候选名称保持可见，横向滚动时不丢失行列定位。1024宽时允许表格滚动；390宽时改为每个候选一张纵向表单，保留条件文字和模式。手机适配不另加复杂手势。

结果段先给出三个互斥候选分组及数量，再给排除原因。点击条件名高亮对应列，点击候选名定位该行；不能把全部信息缩成红绿总分。

取舍段分两个独立区块：“尚有可能的路线”和“按当前填写状态满足剩余条件的路线”。第一类副文案为“消除已知不满足项；可能仍有未知，也可能已按表满足”。每条路线内分开列出按表满足与待核实名单。前沿归属由定义决定，展示用词不能改变计算语义。

### 7.2 单元格与条件编辑

每格采用有文字标签的原生选择控件，选项为“未知”“满足”“不满足”。不用连续点击循环切换，避免误操作；不提供批量全设为满足。备注在选中格的详情区编辑，最多200个UTF-16代码单元，允许留空。

条件的模式文字为“不可协商”和“可协商”。从不可协商改成可协商属于一次明确编辑，不推送额外审批。改变类型后立即使旧结果失效。工具不推断哪些要求与安全、个人偏好或组织制度有关，也不自动调整模式。

### 7.3 取舍预览

每条路线展示放宽条件的完整名称、数量、对应候选及剩余未知格。按条数再按稳定ID排序，只表示展示顺序。标题写“没有多余放宽项的路线”，帮助文本解释“少放宽其中任何一条，就达不到这一类恢复目标”。不写“最佳妥协”或“最低代价”。

点击“预览这组取舍”后，左右或上下对照当前原表与取舍后结果。被放宽列仍可见，使用删除线和“本次不参与筛选”文字；不改写格子的原状态。若某候选通过取消未知条件进入按表满足，明确列出“该条件原先未知，本次取消要求，事实仍未核实”。

结果先显示6条，随后提供“展开其余N条”。计算必须完成全部集合后才显示结果；未显示条目仍计入总数并完整导出。最多10条件的排除组数量有界，前沿可分页，不增设无提示的截断。

### 7.4 状态文案

| 状态 | 必须显示的行为 |
| --- | --- |
| 尚无候选或条件 | 引导添加或载入示例；计算不可用 |
| 有未知但无失败 | “还有待核实的信息”；不能说全部方案失败 |
| 当前候选均有失败 | “当前录入候选均有不满足项”；提示可补新候选 |
| 锁定条件排除全部 | 解释具体锁定条件；不生成违规放宽路线 |
| 前沿含空集合 | “无需先放宽”；不同于不存在合法路线 |
| 放宽全部条件 | “保留条件0条，当前没有剩余检查条件” |
| 输入已变 | 移除旧结果，显示“条件已变，请重新计算” |
| 导入错误或超限 | 说明字段和原因；当前有效矩阵不被覆盖 |
| 复制失败 | 不显示成功，可手工复制或下载 |
| 清空 | 有数据时确认一次，清除本应用内容并回到空表 |

主色为蓝灰，待核实使用琥珀色，已排除使用柔红，同时配文字与图标。标题与关键状态避免仅靠颜色。所有控件有可访问名称；焦点顺序跟随视觉顺序，计算完成的摘要使用礼貌状态通知，不强抢焦点。参照W3C清晰步骤指南，不能据此宣称取得无障碍认证。[R7]

## 8 关键算法与数学假设

### 8.1 输入模型

设候选集合为O，条件集合为C，不可协商集合为L，可协商集合为N。L与N不交且并集为C。每个格子v(o,c)恰为pass、fail、unknown之一。1≤候选数≤12，1≤条件数≤10。

用户输入是一份有限判定表。pass仅表示用户将该格标为满足，fail仅表示其标为不满足，unknown表示尚未确定。备注用于人阅读，不被算法解释，不改变格子状态。

对合法放宽集合S，要求S是N的子集。保留条件R等于C去掉S。没有保留条件时，全称判断形式成立，但界面必须明确剩余检查条件为零。

### 8.2 三态分类

候选在保留条件中只要有一个fail，就归入excluded，并完整列出失败及未知条件。没有fail但有unknown时为needs_check。所有保留条件均为pass时为satisfied。

定义D(S)为satisfied候选集合，P(S)为没有fail的候选集合。P(S)包含D(S)，界面中的“待核实候选”严格取P(S)去掉D(S)，避免重复计数。

unknown不参与已知排除证明，也不能默认成为满足。把所有未知转成false或true都违反P0契约。

### 8.3 已知排除组

非空条件集合K是已知排除组，当且仅当每个当前候选至少在K的一条条件上为fail。K是包含极小的，当删除K中任意一条后，该性质不再成立。

输出所有这样的包含极小K。对每个K及其每个元素k，计算在K去掉k后没有fail的全部候选，作为极小性见证。见证可以仍有unknown；只能称“不再被这组已知失败排除”，不能称“已经满足全部现实要求”。

这不是一般约束系统的不可满足核。当前没有列出的方案不在证明范围中。只要原表有一个没有fail的候选，就不存在已知排除全部候选的条件组。

### 8.4 两类放宽前沿

possible前沿包含所有使P(S)非空的包含极小合法S。confirmed前沿包含所有使D(S)非空的包含极小合法S。分别计算与极小化，不能先合并再按包含关系剔除。

空集合允许作为有效路线，表示原表已经达到该目标；空数组表示没有任何合法路线，二者有不同业务含义。一个集合可同时在两个前沿出现。每条路线都列出按该S重算得到的satisfied名单和needs_check名单。

confirmed是内部枚举名，用户界面只写“按当前填写状态满足保留条件”。可协商的unknown条件允许被用户选择的路线移除，但必须显示其事实仍未知。不可协商unknown会阻止该候选进入confirmed，不能被评分或其他pass抵消。

包含极小不等于条件数最少：前沿可能同时有一条和两条的集合，只要互不严格包含。也不等于价值代价最低：本项目不提供代价权重或自动选择。

### 8.5 实现决策

生产引擎使用纯TypeScript穷举子集。按条件ID字典序分配位，最多10位、1024个子集；每行预计算failMask与unknownMask。排除谓词检查每行failMask与K的交集非空；possible检查保留条件无fail；confirmed同时检查无fail与unknown。

由于这些谓词随放宽或增加排除条件具有单调性，只需检查删除一个元素后的相邻子集，即可确定包含极小性。证明理由是：若某个更小真子集已经满足单调谓词，则至少有一个只删一项的子集也满足。因此检查所有直接子集足以排除非极小项。

所有符合规模的子集都要处理，不根据首个可行解提前结束。输出集合内ID排序，集合列表按元素数量、再按ID序列排序；候选名单按ID排序。相同输入产生同样结果，用户改变显示次序不改变集合语义。

复杂度可保守界定为O(候选数×条件数×2的条件数次方)，规模上限下足够直接验证。MVP不引入专用求解器或Web Worker；若目标VM性能不达门槛，先优化有界循环和首次绘制，不悄悄省略结果。

### 8.6 独立正确性依据

独立oracle必须使用不同推导。对于每一行，possible所需移除集合等于该行所有可协商fail；若有不可协商fail，则该行无此路线。confirmed所需移除集合等于该行所有可协商fail或unknown；若有不可协商fail或unknown，则无此路线。分别对每类行集合去重，再删除严格超集，得到各自前沿。

排除组oracle使用普通数组和Set逐个检查全部子集及真子集，不调用生产位运算与极小化函数。它与生产实现均由独立会话审查，固定预期不得从被测引擎输出反向生成。

## 9 数据结构与接口

### 9.1 持久文件结构

```typescript
type CellState = "pass" | "fail" | "unknown";
type ConditionMode = "locked" | "negotiable";

interface Condition {
  id: string;
  label: string;
  mode: ConditionMode;
}
interface Option {
  id: string;
  label: string;
}
interface Cell {
  optionId: string;
  conditionId: string;
  state: CellState;
  note: string;
}
interface CaseDocument {
  schemaVersion: "1.0.0";
  title: string;
  conditions: Condition[];
  options: Option[];
  cells: Cell[];
}
```

同类ID必须唯一，匹配`^[A-Za-z][A-Za-z0-9_-]{0,31}$`；每个候选与条件组合恰好有一个格子。候选和条件名称去首尾空白后非空，同类名称必须唯一，比较区分大小写。标题最多80、候选名60、条件名80、备注200个UTF-16代码单元。标题去首尾空白后可为空，界面显示“未命名选择”。

标签去首尾空白是明确的输入规范化，备注只将CRLF和CR转为LF；不进行Unicode归一化、繁简转换或语义改写。所有字符串拒绝不成对surrogate。导入文件限128KiB，严格UTF-8解码；拒绝非法JSON、额外字段、未知schema、重复格、漏格与悬空ID。校验失败不更新当前状态。UI编辑中可暂时没有候选或条件，分析时返回明确错误。

### 9.2 计算结果

```typescript
interface CandidateStatus {
  optionId: string;
  status: "satisfied" | "needs_check" | "excluded";
  failedConditionIds: string[];
  unknownConditionIds: string[];
}
interface ExclusionGroup {
  conditionIds: string[];
  witnesses: {
    removedConditionId: string;
    survivingOptionIds: string[];
  }[];
}
interface Route {
  relaxedConditionIds: string[];
  satisfiedOptionIds: string[];
  pendingOptions: {
    optionId: string;
    unknownConditionIds: string[];
  }[];
}
interface Analysis {
  definitionVersion: "1.0.0";
  baseline: CandidateStatus[];
  exclusionGroups: ExclusionGroup[];
  possibleFrontier: Route[];
  confirmedFrontier: Route[];
}
type Selection = {
  frontier: "possible" | "confirmed";
  relaxedConditionIds: string[];
} | null;
```

Route的两份候选名单互斥。confirmed路线至少有一个satisfied候选；possible路线至少有一个satisfied或pending候选。不可协商条件不得出现在relaxedConditionIds；重复、未知ID或不合法路线返回错误，不静默过滤。

### 9.3 状态与错误

```typescript
interface Session {
  sessionId: string;
  dataRevision: number;
  doc: CaseDocument;
  phase: "draft" | "analyzed";
  analysis: Analysis | null;
  analysisRevision: number | null;
  selection: Selection;
}
type ErrorCode =
  | "INVALID_JSON" | "INVALID_UTF8" | "INVALID_SCHEMA"
  | "DUPLICATE_ID" | "INCOMPLETE_MATRIX"
  | "LIMIT_EXCEEDED" | "NO_OPTIONS" | "NO_CONDITIONS"
  | "LOCKED_RELAXATION" | "STALE_ANALYSIS" | "NOT_ANALYZED";
type Result<T> =
  | { ok: true; value: T }
  | { ok: false; error: {
      code: ErrorCode; path: string; message: string;
    } };
```

任何实际输入编辑，包括备注、名称、数量、格子与模式，递增dataRevision，清除analysis、analysisRevision和selection，回到draft。相同值重复设置为幂等操作。计算成功后analysisRevision等于dataRevision。选择路线不改变原矩阵或dataRevision。

清空、载入示例、整表导入产生新sessionId；旧异步文件读取不得覆盖其后编辑。文件读取开始时记录sessionId与dataRevision，完成后不匹配则报告状态变化、保留新内容，并让用户重新发起导入。不得静默以旧文件覆盖。

### 9.4 公共接口与前提

```typescript
validateCase(raw: unknown): Result<CaseDocument>
analyzeCase(doc: Readonly<CaseDocument>): Analysis
classifyOptions(
  doc: Readonly<CaseDocument>, relaxedIds: string[]
): Result<CandidateStatus[]>
previewRoute(
  doc: Readonly<CaseDocument>, relaxedIds: string[]
): Result<Route>
serializeCase(doc: Readonly<CaseDocument>): string
parseCase(text: string): Result<CaseDocument>
makeAnalysisReport(
  doc: Readonly<CaseDocument>, analysis: Analysis,
  selection: Selection
): string
makeAnalysisJSON(
  doc: Readonly<CaseDocument>, analysis: Analysis,
  selection: Selection
): string
```

analyzeCase只接受已通过validateCase的不可变快照，是同步纯函数。校验错误路径与文案由域层定义；界面不重新实现分类或前沿逻辑。normalize/validate与展示模板分离，备注不能作为代码、HTML、查询或计算表达式执行。

导出协调层要求当前phase为analyzed，analysisRevision等于dataRevision，sessionId仍对应当前工作区；selection必须实际存在于其标注前沿。随后一次性取得doc、analysis、selection不可变快照，由两个报告函数生成。没有分析或版本不一致时禁用报告导出；JSON矩阵保存不要求先分析，但必须通过validateCase。空表、缺名等无效草稿保留在编辑区并提示具体错误，不保存为可导入的Case JSON。

JSON矩阵使用固定字段顺序，conditions和options按ID排序，cells按optionId再conditionId排序，UTF-8、LF、末尾换行。序列化两空格缩进。导入仅接受CaseDocument，清除任何会话结果后重新计算。分析JSON根对象为reportSchemaVersion、definitionVersion、case、analysis、selection；它只导出，不作为可恢复矩阵导入。

MD报告包含当时矩阵、条件类型、备注、定义版本、全部排除组与见证、两类完整前沿、所选取舍及剩余未知项。报告是数据快照，不声称来源真实；应用内不建立复杂签名或认证系统。交付文件及测试输入的SHA-256由发布工具和证据流程负责。

## 10 架构与技术版本

| 层 | 决定 | 职责 |
| --- | --- | --- |
| 界面 | React 19与TypeScript | 录入、矩阵、定位和两类取舍预览 |
| 核心 | 独立纯TypeScript模块 | 校验、三态分类、完整枚举与极小性见证 |
| 状态 | 不可变reducer | 数据版本、计算状态、路线选择、清空 |
| 文件 | 浏览器File与Blob、Clipboard API | 显式导入、保存、复制与失败回退 |
| 构建 | 受维护稳定版Vite | 本机开发与静态dist，不引入后端 |
| 检验 | 兼容稳定版Vitest与Playwright | 独立oracle、状态、浏览器和离线证据 |
| 本机启动 | Node内置静态服务 | 只绑定127.0.0.1，不接受业务上传 |

优先Node 24 LTS；官方发布页在本次读取时仍列为LTS。[R8] React采用19系列。[R9] T001在Muse实际VM选择并验证兼容的TypeScript、Vite、Vitest、Playwright及补丁版本，写ENVIRONMENT.md、package-lock.json和Node版本文件。只允许为真实兼容问题在正式开工门禁内确定补丁，不把尚未测试的版本写成已通过。[R10–R12]

Vite旧版本文档已标识新版本入口，因此不固定未经核实的旧主版本为长期支持承诺。T001优先VM已有且仍受维护的稳定工具链，完成一次typecheck、空壳构建和浏览器加载后冻结。之后一律npm ci，禁用浮动CDN和运行时下载字体，验收后升级须重新记录版本和相关证据。

模块划分如下：

- src/domain/types.ts、schema.ts：唯一数据和错误契约。
- src/core/validate.ts、normalize.ts：输入上限、完整矩阵和规范化。
- src/core/classify.ts：基线及取舍后三态分类。
- src/core/exclusions.ts：完整排除组和见证。
- src/core/frontiers.ts、analyze.ts：两前沿及完整分析组装。
- src/state/session.ts：会话失效、选择和清空。
- src/io/case-json.ts、analysis-json.ts、report-md.ts、files.ts、clipboard.ts：本地I/O。
- src/components/input/、results/：输入及解释组件；src/app/App.tsx：独占集成入口。
- tests/oracle/、tests/fixtures/：独立参考推导与冻结样本；scripts/：跨平台门禁、服务、打包。

核心层不依赖React或浏览器；I/O不包含算法；界面只读核心结果。默认适配Windows虚拟机；若Muse实际为Linux，Linux为首个必测环境，Windows未真实运行则登记NOT_TESTED，不从技术栈推断兼容通过。

## 11 可复现样例

### 11.1 工作坊形式选择

以下为人工构造的虚构样本，不代表真实产品或活动调研。

| 条件ID | 用户要求 | 类型 |
| --- | --- | --- |
| C1 | 无需参与者登录 | locked |
| C2 | 三十分钟内 | negotiable |
| C3 | 每人有实操 | negotiable |
| C4 | 可导出个人作品 | negotiable |

| 候选 | C1 | C2 | C3 | C4 |
| --- | --- | --- | --- | --- |
| A 屏幕演示 | pass | pass | fail | fail |
| B 结对练习 | pass | fail | pass | unknown |
| C 账号制实验 | fail | pass | pass | pass |

三行在原表均为已排除。已知排除组必须恰为{C1,C2,C3}和{C1,C2,C4}。例如第二组移除C2后，B在C1为pass、C4为unknown，所以不再被该组已知失败排除；不能把这位见证称为已核实可行。

possible前沿为{C2}与{C3,C4}。第一条使B成为待核实，未知是C4；第二条使A按剩余条件满足。

confirmed前沿为{C2,C4}与{C3,C4}。第一条使B按C1和C3满足，但C4只是被取消，没有被证实；第二条使A按C1和C2满足。C在锁定C1失败，不存在合法恢复路线。

### 11.2 可直接保存的输入

```json
{
  "schemaVersion": "1.0.0",
  "title": "工作坊形式选择",
  "conditions": [
    {"id":"C1","label":"无需参与者登录","mode":"locked"},
    {"id":"C2","label":"三十分钟内","mode":"negotiable"},
    {"id":"C3","label":"每人有实操","mode":"negotiable"},
    {"id":"C4","label":"可导出个人作品","mode":"negotiable"}
  ],
  "options": [
    {"id":"A","label":"屏幕演示"},
    {"id":"B","label":"结对练习"},
    {"id":"C","label":"账号制实验"}
  ],
  "cells": [
    {"optionId":"A","conditionId":"C1","state":"pass","note":""},
    {"optionId":"A","conditionId":"C2","state":"pass","note":""},
    {"optionId":"A","conditionId":"C3","state":"fail","note":""},
    {"optionId":"A","conditionId":"C4","state":"fail","note":""},
    {"optionId":"B","conditionId":"C1","state":"pass","note":""},
    {"optionId":"B","conditionId":"C2","state":"fail","note":""},
    {"optionId":"B","conditionId":"C3","state":"pass","note":""},
    {"optionId":"B","conditionId":"C4","state":"unknown","note":"未查"},
    {"optionId":"C","conditionId":"C1","state":"fail","note":""},
    {"optionId":"C","conditionId":"C2","state":"pass","note":""},
    {"optionId":"C","conditionId":"C3","state":"pass","note":""},
    {"optionId":"C","conditionId":"C4","state":"pass","note":""}
  ]
}
```

### 11.3 选择第一条可能路线后的说明

用户选择possible前沿的{C2}，导出中应出现以下内容；完整报告仍包含全部矩阵与其他路线。

```text
本次预览放宽：三十分钟内。
继续保留：无需参与者登录、每人有实操、可导出个人作品。
结对练习不再有已知不满足项，但能否导出个人作品仍未知。
请先核实该项，或提出保持上述条件的新方案。
账号制实验仍违反不可协商的登录限制。
结论仅针对当前录入候选，依据是本表填写的状态。
```

### 11.4 必须保留的变体

将B的C2由fail改为unknown后：排除组为空；possible前沿只有空集合，B需核实C2和C4；confirmed前沿仍保留{C2,C4}和{C3,C4}。若把两前沿混合，空集合会错误压掉后两条，这是核心回归用例。

将全部候选的C1改为fail后：排除组只有{C1}，两个放宽前沿都是空数组。不能为了有答案而自动解除C1。

全部格为unknown且存在locked时：没有已知排除组；possible包含空集合；confirmed无合法路线。若没有locked且放宽全部条件，显示零剩余条件提示，不显示已验证结论。

## 12 样本与验收标准

### 12.1 十六组冻结样本

| CASE_ID | 内容 | 必须核对的结果 |
| --- | --- | --- |
| TD01 | 第11节样例A | 两排除组、两类各两路线 |
| TD02 | B的C2改未知 | 空possible不压掉confirmed |
| TD03 | 全部C1失败 | 锁定排除，不能放宽 |
| TD04 | 全部满足 | 无排除组，两前沿各含空集合 |
| TD05 | 全部未知且含锁定 | possible空集合，confirmed空数组 |
| TD06 | 仅可协商未知条件 | 放宽未知的语义与零剩余提示 |
| TD07 | 极小集合大小不同及32组结果子例 | 不按最小条数漏解，展开与导出无截断 |
| TD08 | 重复语义候选 | 集合不变，见证候选增加 |
| TD09 | 条件与候选换序 | 结果集合语义不变 |
| TD10 | 单候选单条件 | pass、fail、unknown及两种模式 |
| TD11 | 漏格、重复格、悬空ID | 拒绝导入且不改当前矩阵 |
| TD12 | 非法UTF-8、schema、超限 | 明确错误，输入保留 |
| TD13 | 改格、改名、改备注、改模式 | 旧分析与所选路线均失效 |
| TD14 | 导入期间编辑或清空 | 迟到文件不覆盖新状态 |
| TD15 | 导出全部结果与再导入矩阵 | 结果未截断，矩阵往返等价 |
| TD16 | HTML样字符串与中文输入 | 作为文本，不执行；输入法不丢字 |

每组位于tests/fixtures/TDxx/，包含README.md与manifest.json。manifest列出唯一子例ID、kind（analysis、validation或workflow）、输入或动作文件的相对路径、expected路径。analysis输入为有效CaseDocument；validation输入为故意无效的原始字节或JSON，不能要求其通过校验；workflow使用有序actions.json。expected按类型记录完整分析结果、错误或预期状态，并由独立审者核对，不从被测代码生成。

TD07包含不同大小集合仍均为包含极小的子例；另设五个候选、十条均可协商条件，候选i只在条件2i与2i+1上为fail、其余为pass（i从0到4）。每个极小排除组必须恰从五对条件中各选一个，因此共有32组，两类前沿各有5条极小放宽路线。该子例用于超过6条的展开、完整导出与结果较多时的性能核验。边界样本的每个子例分别命名，不能一条PASS掩盖缺测分支。

### 12.2 阻断性工程门槛

| 指标 | 门槛 | 真实证据 |
| --- | --- | --- |
| 固定样本 | 16组及各子例符合预期 | 测试日志、输入hash、冻结版本 |
| 完备性和极小性 | 与独立oracle完全一致 | 5832小配置与250固定种子矩阵 |
| 三态语义 | unknown不充当已知失败或事实满足 | TD02、05、06和性质检验 |
| 锁定条件 | 所有合法路线均不包含locked | 正向、恶意选择、导出检查 |
| 版本一致性 | 编辑或异步导入后无旧结果误导出 | reducer及真实浏览器流程 |
| 导出完整性 | 输入、全部集合、见证与未知项完整 | 下载文件解析、页面预览比对 |
| 离线与隐私 | 生产核心路径外部网络请求为0 | 请求记录、断外网操作、存储检查 |
| 上限性能 | 点击到首帧P95不超过200ms | 目标VM，5预热加30次原始记录 |
| 可运行性 | npm ci、verify、E2E和启动成功 | 退出码、环境、源码commit一致 |

5832配置的定义：2候选×3条件的全部3的6次方三态矩阵，乘8种locked/negotiable组合。另250个固定seed样本覆盖至12×10；种子、生成规则、精确输入hash均在T002冻结。性质包括候选/条件换序、重复候选不改变前沿、unknown改pass不改变possible且不减少按表满足候选。检查前沿集合而非UI显示顺序。

性能分别测常规样例、固定12×10满尺寸快速路径、TD07的32组结果子例。12×10矩阵行列从0开始，状态索引为(7r+3c+rc)除3的余数，0/1/2对应pass/fail/unknown；列号除3余0为locked，其余negotiable。该矩阵含全pass行，不能代表结果较多的路径，因此不得省略TD07。每个样例分别5次预热后30次正式测量，P95为排序后第29个且各自不超过200ms，不能删除慢样本。计时从按钮处理函数开始，到全部结果进入状态、前6条控件绘制后的下一次requestAnimationFrame；包含校验、计算和首屏更新。全部结果完整生成仍是前提，不得用懒计算伪造快速首屏。

性能数值是待实现目标。环境抖动如实记录；若不达标，先修复实际瓶颈。不得把本会话文档生成环境当作Muse虚拟机跑分。

### 12.3 门禁命令契约

以下命令由施工任务创建并在真实VM运行；本轮没有声称这些脚本已经存在或执行。

```bash
node --version
npm --version
npm ci
npm run typecheck
npm run test
npm run test:oracle
npm run build
npm run test:e2e
npm run test:perf
npm run verify
node scripts/serve.mjs --host 127.0.0.1 --port 4173 --root dist
```

verify固定包含typecheck、unit、oracle和build；E2E与性能为额外必须门禁。T001注册全部脚本，未实现的门禁明确非零退出，不能以空脚本通过。serve只提供静态文件、约束根目录并绑定回环地址。最终已有dist启动不要求重新安装开发依赖，初次安装开发依赖可以联网。

## 13 用户价值实验

### 13.1 可测问题

在每周用AI准备活动方案的中文培训师中，取舍台对比原始AI方案加普通表格，能否在一周探索实验内减少把未知当满足、放弃锁定条件或错误声称无解的次数，同时不增加从阅读到形成可解释决定的总时间？

自变量是工作方式，因变量是三种错误及总时长；任务内容与阅读量配对，AB/BA顺序平衡。使用冻结的合成方案文本，避免模型当次输出变化掩盖界面效果。参与者可继续使用其现有表格习惯，不能设置刻意弱的基线。

### 13.2 最小实验

计划8名目标用户，每人4道任务，分为两对结构相同、文字不同的情景。每对分别使用A原方法与B取舍台；所有计时从读材料及录入开始，包含切换工具和填写矩阵，不能只计按钮计算时间。先用2人的形成性走查发现文案误解，不把这两人重复计为独立验证样本。

记录是否正确区分失败与未知、是否选择含locked的放宽、是否把有限候选被排除说成现实无解、总时间、录入时间、修改次数、未完成比例，以及能否复述“取消要求不代表事实已核实”。再用意愿为补充指标，不能替代正确性。

探索性继续条件：至少6/8人的分类与取舍正确率不低于自己的基线；合计上述错误减少；总时间中位数不增加；至少5/8人愿意在同类任务再用。人数不足只按实际分母描述，不把缺失样本填成成功，不临时降低门槛后仍声称达标。失败或收益不足记PRODUCT_VALUE_FAIL，暂停扩展并记录具体原因。

### 13.3 证据地位

工程门槛阻断原型终审。真人研究必须提交真实结果或明确的USER_VALUE_NOT_MEASURED说明；未招到参与者不无限阻塞本地工程原型验收，但必须列为非阻断限制，不得宣称已证明省时、提升信任或长期采用。即便工程PASS，也不能覆盖已经观察到的产品价值失败。

Muse仅在已有明确授权的渠道安排研究，不自行群发邀请或伪造参与者。模型角色扮演、合成日志和开发者自测不能替代真人。收集的私人材料只保留用户同意的脱敏部分；本项目固定演示不用真实客户资料。

## 14 隐私与许可证

默认只有当前页面内存，不使用localStorage、IndexedDB、账号、遥测或后台上传。刷新会丢失内容；显式JSON保存与MD报告由用户控制。数据、备注、标签都能查看、编辑、删除。清空时撤销Blob URL、清除应用引用及未完成读取的有效性标识；不承诺物理擦除系统内存、剪贴板、已下载文件或外部聊天副本。

所有用户文字按文本渲染，禁止innerHTML执行。来源URL若写在备注中只作为文字，不自动抓取。日志只记错误码、计数、用时和版本，不记录私人备注。测试和截图只使用虚构样例。

项目源码采用MIT。实际依赖许可证由锁文件生成清单并核对；不得在依赖未选定时宣称全部已审计。R3仓库公开标示MIT，但本项目不需要复制其代码；公开论文和产品说明只用于方法和交互比较。保留任何实际使用依赖的许可证与版权，不复刻竞品品牌、页面文案或图片。

## 15 风险与取舍

| 风险 | 级别 | 已冻结的处理 |
| --- | --- | --- |
| unknown被当成false或true | P0 | 三态定义、双前沿、独立oracle与浏览器文案测试 |
| 取消未知条件被误称已核实 | P0 | 路线显示取消了什么及原状态，保留事实未知说明 |
| 放宽锁定条件 | P0 | 核心与I/O拒绝非法ID；界面无自动解锁 |
| 当前候选排除被说成现实无解 | P0 | 结果范围文字、补充新候选入口、研究理解检查 |
| 两前沿混合导致漏解 | P0 | 独立计算，TD02防空集合支配错误 |
| 旧结果套新输入 | P0 | 不可变快照、版本失效、导入并发检查 |
| 输入负担超过收益 | 产品风险 | 首周测录入时间，与普通表格对照，失败停止扩展 |
| 复杂业务无法压成三态 | 范围风险 | 仅接有限可判断条件，保留未知，不假装理解自由文本 |
| 小屏较长条件换行不美观 | P2 | 不遮挡名称和按钮即可登记延后；核心读取不得缺失 |

最大反对意见是“普通表格已经能做，为什么再填一次”。只有当工具帮助用户准确读出未知、排除原因和取舍后果，同时总负担可接受，才值得继续。漂亮图形不能替代这一证据。

## 16 最终产物与完成条件

当前规格交付包含同版四文件：PROJECT_BOOK.md、PROJECT_BOOK.docx、IMPLEMENTATION_PLAN.md、IMPLEMENTATION_PLAN.docx；另有完整候选筛选报告、规格清单及规格包。四个实体文件齐备后，Muse才开始开发门禁。规格交付本身不代表产品已通过终审。

施工最终交付包括完整第一方源码、锁文件、README、USER_GUIDE、HOW_TO_REPRODUCE、ENVIRONMENT、16组样本和全部测试、浏览器截图、性能原始记录、网络隐私检查、许可证清单、任务交接和独立评审、source.zip、dist.zip、SHA256SUMS、SOURCE_MANIFEST.csv、REVIEW_INDEX.md与分批全文REVIEW_PACK_XX.md。

所有真实日志必须绑定同一冻结commit，包含命令、执行时间、退出码、实际环境与结果。source.zip由该commit直接归档；dist.zip由该commit构建。证据和清单在仓库外生成，避免自指哈希。最后的终审逐文件核查需求、源码、算法、配置、真实运行、UI、依赖、合规与哈希，不以开发者自评代替。

终审唯一格式按工厂规定使用FINAL_VERDICT、PROJECT_ID、RELEASE_SHA256_OR_COMMIT、COVERAGE、BLOCKERS、NON_BLOCKING、ACCEPTANCE_EVIDENCE、REQUIRED_NEXT_ACTIONS。缺证判EVIDENCE_INCOMPLETE，核心缺陷判FAIL，全部核心门槛和证据满足才判PASS。最终PASS后才能发布产品完成通知；本轮只登记正式规格状态。

## 17 参考网址与借鉴范围

访问日期：2026-11-06。网页或仓库介绍可读不等于已安装运行。论文研究不提供本项目中文用户的频率、代价或收益数据。

R1 Wang与Liu，Your plan may succeed but what about failure，2025预印本。已读摘要与元数据，14人访谈涉及长期计划的现实适应和核查。用途是需求邻近证据，不移植其样本为本项目调研。
https://arxiv.org/abs/2512.11096

R2 Lee等，U-Define，2026预印本，页面标明审稿中。已读摘要、系统结构与讨论的相关段落。借鉴硬软要求与可操作解释的问题意识，不复制模型架构或外推其效果。
https://arxiv.org/abs/2605.02765
https://arxiv.org/html/2605.02765v1

R3 MarwanMaher0 decision-matrix。已读README的本地工作流、must-have、权重、敏感性和记录说明，仓库标示MIT。作为最直接替代，不能把矩阵、本地运行和导出称为原创。
https://github.com/MarwanMaher0/decision-matrix

R4 Lawless等，I Want It That Way，Microsoft Research官方论文页。已读官方摘要。借鉴交互偏好表达的研究问题，不复用其LLM或会议排程实现。
https://www.microsoft.com/en-us/research/publication/i-want-it-that-way-enabling-interactive-decision-support-using-large-language-models-and-constraint-programming/

R5 Junker，QUICKXPLAIN，AAAI 2004。已读官方PDF的摘要和解释、放宽问题描述。极小集合是成熟概念；本项目采用有界枚举，不声称发明此算法。
https://cdn.aaai.org/AAAI/2004/AAAI04-027.pdf

R6 Senthooran等，Human-centred feasibility restoration in practice，Constraints 28，203–243，2023。已读出版社摘要。参考可理解恢复路线；不把本工具说成其通用求解框架。
https://link.springer.com/article/10.1007/s10601-023-09344-5

R7 W3C，Use Clear Step-by-step Instructions。已读设计模式。参考清晰步骤及定位，不据此声明无障碍合规或目标人群疗效。
https://www.w3.org/WAI/WCAG2/supplemental/patterns/o4p07-step-instructions/

R8 Node.js Releases，官方维护状态。用于选择受维护LTS，实际补丁以T001安装与记录为准。
https://nodejs.org/en/about/previous-releases

R9 React Versions，官方版本入口。用于React19系列选择，运行兼容性仍由VM证据验证。
https://react.dev/versions

R10 Vite官方入门。用于当前受维护构建版本及Node兼容要求，不采用浮动运行依赖。
https://vite.dev/guide/

R11 Vitest官方入门。用于测试命令及兼容版本的T001核查。
https://vitest.dev/guide/

R12 Playwright官方安装与入门。用于实际浏览器安装、跨平台执行与版本记录。
https://playwright.dev/docs/intro

工厂事实来源：
https://drive.google.com/file/d/1CPKU-0i-FHW8Cm6IGd6p3NHEcPWyk9w_/view
https://drive.google.com/file/d/1qHHIqtkjZMd96A7mcTOCmDhUhcxSZO_n/view
https://drive.google.com/file/d/1zmnkzxN3OTNlOPUaCz6P3qIbEgCrwRJJ/view
https://drive.google.com/file/d/1AHCAzdB90YkdKjnM9w77W-DAJSoxlMzm/view
https://drive.google.com/file/d/1CAp3qQHUBVRo2n4aoWFUFV-Wkioj5wSh/view

请使用谷歌云盘以及任何需要的插件，如果有了的话就算了。
