// 幾位旅客同壹張德州桌打幾手，每句話、每個口頭禪出現幾次（12-25，寫口頭禪時要知道會不會太多）
//   node tools/content/npc/holdem_talk.cjs v-wei,v-bin,v-jie [--hands 20] [--tables 50] [--find 就是遜,不要啦]
// 讀 content/npc 的檔（不用先打包）。加壹位亂打的館友。有人輸太多離桌，那桌就停，只算大家都在的時候（不然後半只剩壹個人講，次數會偏少）。印的是「每打幾手」平均出現幾次，不是真人玩的
const fs = require("fs"), path = require("path"), { load } = require("../../../test/load_shared.cjs");
const DIR = path.join(__dirname, "..", "..", "..", "content", "npc"), DAY = "2026-12-25";
const lcg = seed => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
// 回傳 { out: [{ who, text, hand }], done 打了幾手 }
function run(ids, hands, seed) {
  const G = load({ __realMoney: true }); Object.assign(G.NUM.casino.npcCas, { dayCap: 1e12 });
  const list = fs.readdirSync(DIR).filter(f => f.endsWith(".json")).map(f => JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8"))).filter(n => n.kind !== "trace").map(n => Object.assign(n, { budget: { perDay: 9e11 } }));
  const house = G.casHouseFix(G.casHouseNew(), DAY).house, wallet = G.casWalletFix(G.casWalletNew(), DAY); wallet.chips = 1e10; house.world = house.bankroll = 1e12;
  const ctx = { wallets: { H: wallet }, house, day: DAY, hlog: [], secret: "s" + seed, npcList: list, counters: null }, t = G.casHNew({ pid: "p" + seed, lv: 0, now: 1 }), rnd = lcg(seed * 7 + 3), out = [];
  G.setRng(lcg(seed)); G.casHBuyin(t, "H", "館友", 100000, wallet, ctx);
  ids.forEach(id => { const n = list.find(x => x.id === id), uid = "npc:" + id; if (!n) throw new Error("沒有這位旅客：" + id); t.seats[uid] = { uid, nick: n.name, stack: 60000, put: 0, bet: 0, cap: 0, st: "idle", acted: false, hole: [], s0: 0, timeouts: 0, npc: { id, style: G.npcCasStyle(n), host: "H", until: 9e15, said: 0, recent: [] } }; t.order.push(uid); });
  let now = 1000, seen = 0, done = 0; const take = () => (t.talk || []).forEach(x => { if (x.n > seen) { seen = x.n; out.push({ who: x.nick, text: x.text, hand: done + 1 }); } });
  for (let k = 0; k < hands * 60 && done < hands; k++) {
    if (t.phase !== "play") { t.order.forEach(u => { if (t.seats[u].stack < 40000) t.seats[u].stack = 60000; }); now += 12000; G.casHAdvance(t, ctx, now); take(); continue; }
    const leg = G.casHView(t, "H", now, ctx).legal, r = rnd(), a = r < 0.25 ? "fold" : r < 0.4 && leg.canRaise ? "raise" : r < 0.42 ? "allin" : leg.check ? "check" : "call", res = G.casHAct(t, "H", a, leg.minTo, ctx, now);
    if (!res.ok) throw new Error(res.reason); take(); if (res.finished) { done++; if (ids.some(id => !t.seats["npc:" + id] || t.seats["npc:" + id].leaving)) break; }
  }
  G.setRng(null); return { out, done };
}
module.exports = { run };
if (require.main === module) {
  const a = process.argv.slice(2), val = (k, d) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : d; }, ids = (a[0] || "").split(",").filter(Boolean), hands = +val("--hands", 20), tables = +val("--tables", 50), find = val("--find", "").split(",").filter(Boolean);
  if (!ids.length || a[0].startsWith("--")) { console.log("用法：node tools/content/npc/holdem_talk.cjs v-wei,v-bin,v-jie [--hands 20] [--tables 50] [--find 就是遜,不要啦]"); process.exit(1); }
  const all = [], n = {}; let done = 0; for (let s = 1; done < hands * tables && s <= tables * 20; s++) { const r = run(ids, hands, s); done += r.done; all.push(...r.out); }
  const per = c => (c / done * hands).toFixed(1); all.forEach(x => { const k = x.who + "：" + x.text; n[k] = (n[k] || 0) + 1; });
  console.log(`共 ${done} 手（程式打的）。下面是每 ${hands} 手平均幾次；全部 ${per(all.length)} 句`);
  [...new Set(all.map(x => x.who))].forEach(w => console.log(`${w} ${per(all.filter(x => x.who === w).length)} 句`));
  find.forEach(f => console.log(`有「${f}」的：${[...new Set(all.map(x => x.who))].map(w => w + " " + per(all.filter(x => x.who === w && x.text.includes(f)).length)).join("、")}`));
  console.log(Object.entries(n).sort((x, y) => y[1] - x[1]).slice(0, 25).map(([k, c]) => `  ${per(c)}　${k}`).join("\n"));
}
