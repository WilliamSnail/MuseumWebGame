// 寫好、時間還沒到的常設場景（12-24）：先收在帳本 extend.scenesLater，開始輪流前 7 天內才搬進 content/cellar/scenes/
//   npm run scene -- later          看有哪幾場、哪場到了
//   npm run scene -- later --put    把到了的搬過去、重新打包；帳本那份拿掉
const fs = require("fs"), path = require("path"), { tooEarly, write } = require("../pack/cellar_pack.cjs");
const ROOT = path.join(__dirname, "..", "..", ".."), LEDGER = path.join(ROOT, "content", "story", "帳本.json"), DIR = path.join(ROOT, "content", "cellar", "scenes");
const box = L => (L.extend && L.extend.scenesLater) || { list: [] };
const list = (L, today) => box(L).list.slice().sort((a, b) => a.since.localeCompare(b.since)).map(sc => ({ id: sc.id, since: sc.since, ready: !tooEarly([sc], today).length, sc }));
function put(L, today, save) { const go = list(L, today).filter(x => x.ready); go.forEach(x => save(x.id, x.sc)); box(L).list = box(L).list.filter(s => !go.some(x => x.id === s.id)); return go.map(x => x.id); }
function main(rest, today) {
  const L = JSON.parse(fs.readFileSync(LEDGER, "utf8"));
  if (!rest.includes("--put")) { const rows = list(L, today); console.log(rows.map(x => `${x.ready ? "到了" : "還沒"}　${x.id}　${x.since} 開始`).join("\n") || "帳本裡沒有等著的場景"); return; }
  const ids = put(L, today, (id, sc) => { const f = path.join(DIR, id + ".json"); if (fs.existsSync(f)) throw new Error(`已經有 ${id}.json，不蓋掉`); fs.writeFileSync(f, JSON.stringify(sc, null, 1)); });
  if (!ids.length) { console.log("還沒有哪場到了"); return; }
  fs.writeFileSync(LEDGER, JSON.stringify(L, null, 2)); write(); console.log(`搬好了：${ids.join("、")}。接著跑 node test/tools/cellar_pack.test.cjs`);
}
module.exports = { list, put, main };
