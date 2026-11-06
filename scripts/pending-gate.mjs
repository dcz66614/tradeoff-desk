// P013 待实现门禁占位（T001）。
// 未实现的门禁必须明确非零退出，禁止空脚本冒充通过。
// 用法：node scripts/pending-gate.mjs <gate-name> <owner-task>
// 例如：node scripts/pending-gate.mjs test:oracle T011
const [gate, owner] = process.argv.slice(2);
if (gate === undefined || owner === undefined) {
  console.error("用法：node scripts/pending-gate.mjs <gate-name> <owner-task>");
  process.exit(2);
}
console.error(
  `PENDING: ${gate} 尚未实现（负责人：${owner}）。` +
    "本命令明确以退出码 1 失败；待真实实现接替后由所属任务移除本占位。",
);
process.exit(1);
