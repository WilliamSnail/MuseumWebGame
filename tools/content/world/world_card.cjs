// 拚經濟的政策卡（每天 dN.json 的 policy，決定 0200）的寫入：node tools/content/world/world_card.cjs …（npm run world:card -- …）。
// 照 world:news 的做法：排程不手改 JSON，一張一張加，每張先檢查（字數、fx、market、真名、政黨、預測、數字、不碰指控和災難），加滿 3 張用 check 確認。
//   npm run world:card -- add --week 2026-W52 --day 3 --title 標題 --line 一句 [--fx tourism|cellar|grant|tighten] [--market tourism]
//   npm run world:card -- list --week 2026-W52 --day 3
//   npm run world:card -- check --week 2026-W52 --day 3     要剛好 3 張（照順序是穩、中、險；寫不滿就 clear 整個不寫，遊戲用常備卡）
//   npm run world:card -- clear --week 2026-W52 --day 3
//   加 --dry 只印不寫。備用的一天（spare）不能寫。只改 repo 的檔案。規矩在 content/schedule/rules.md 一之十之三。
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..", "..");
const { checkPolicyCard } = require("../day/week_check.cjs");
function parse(argv) { const o = { _: [] }; for (let i = 0; i < argv.length; i++) { const a = argv[i]; if (a === "--dry") o.dry = true; else if (a.startsWith("--")) o[a.slice(2)] = argv[++i]; else o._.push(a); } return o; }
function ctx() { const { load } = require("../../../test/load_shared.cjs"); return load(); }
function main(argv, weeksDir = path.join(ROOT, "content", "weeks"), G = null, log = console.log) {
  const o = parse(argv), cmd = o._[0], g = G || ctx(), n = g.NUM.casino.econCard.tiers.length;
  if (!o.week || !o.day) throw new Error("要寫 --week 2026-W52 --day 3");
  const file = path.join(weeksDir, o.week, `d${+o.day}.json`);
  if (!fs.existsSync(file)) throw new Error(`沒有 ${path.relative(ROOT, file)}`);
  const raw = fs.readFileSync(file, "utf8"), d = JSON.parse(raw), tail = raw.endsWith("\n") ? "\n" : "";
  if (d.spare) throw new Error("備用的一天不能寫 policy（那不是真的某一天）");
  const save = () => { if (!o.dry) fs.writeFileSync(file, JSON.stringify(d, null, 2) + tail); };
  const list = Array.isArray(d.policy) ? d.policy : [], tier = i => (g.CAS_ECON.tiers[g.NUM.casino.econCard.tiers[i].key] || "") + "卡";
  if (cmd === "list") { list.forEach((x, i) => log(`${i + 1}. ${tier(i)}｜${x.title}｜${x.line}${x.fx ? "｜" + x.fx : ""}${x.market ? "｜" + x.market : ""}`)); log(`${list.length} 張`); return list; }
  if (cmd === "check") {
    const errs = [];
    if (list.length !== n) errs.push(`要剛好 ${n} 張（現在 ${list.length}；寫不滿就 clear，遊戲用常備卡）`);
    list.forEach((x, i) => checkPolicyCard(x, g).forEach(m => errs.push(`第 ${i + 1} 張：${m}`)));
    if (errs.length) throw new Error(errs.join("\n  "));
    log(`✓ ${list.length} 張都對（穩、中、險）`); return list;
  }
  if (cmd === "clear") { delete d.policy; save(); log((o.dry ? "（只印不寫）" : "✓ ") + "policy 拿掉了"); return []; }
  if (cmd === "add") {
    const x = { title: o.title, line: o.line }; if (o.fx) x.fx = o.fx; if (o.market) x.market = o.market;
    const errs = checkPolicyCard(x, g); if (errs.length) throw new Error("這張不合格，沒寫：\n  " + errs.join("\n  "));
    if (list.some(y => y.title === x.title || y.line === x.line)) throw new Error("同一天的卡不重複");
    if (list.length >= n) throw new Error(`最多 ${n} 張`);
    d.policy = list.concat([x]); save(); log((o.dry ? "（只印不寫）" : "✓ 寫好了 ") + `第 ${d.policy.length} 張（${tier(d.policy.length - 1)}）：${x.title}`); return d.policy;
  }
  throw new Error("用法：add --week --day --title --line [--fx] [--market]｜list｜check｜clear（加 --dry 只印不寫）");
}
module.exports = { main };
if (require.main === module) { try { main(process.argv.slice(2)); } catch (e) { console.error("✗ " + e.message); process.exit(1); } }
