# TD14 — 导入期间编辑或清空（workflow）

导入开始时捕获 sessionId 与 revision；读完后若用户已编辑、清空或更换案例，
迟到文件不得覆盖新状态。

- TD14-01 导入进行中编辑了当前表 → 导入被拒，当前编辑后的表保留，
  dataRevision=4，提示重新导入。
- TD14-02 导入进行中清空 → 导入被拒；清空本身生成新 sessionId 的空表。
- TD14-03 无编辑时导入成功 → 生成新 sessionId，整表替换为样本 B，
  phase 回到 draft，dataRevision=1。
- TD14-04 已分析状态下导入成功 → 同样整表替换，旧分析与选择清除。
