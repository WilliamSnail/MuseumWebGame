// 每日特展登記過的畫（只讀 content/weeks，不寫東西）：打包給伺服器查價（copy_shared.cjs）、算旅客平均一天買多少畫（tools/check/econ_check.cjs）
// 回傳 { "週/畫 id": { date, title, frame?, san?, clue?, rarity?, auction? } }
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..");
function artData() {
  const dir = path.join(ROOT, "content", "weeks"), out = {}, isDay = s => typeof s === "string" && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(s);
  if (!fs.existsSync(dir)) return out;
  for (const name of fs.readdirSync(dir).sort()) {
    if (!/^[0-9]{4}-W[0-9]{2}$/.test(name)) continue;
    for (let n = 1; n <= 7; n++) {
      const df = path.join(dir, name, "d" + n + ".json");
      if (!fs.existsSync(df)) continue;
      try {
        const d = JSON.parse(fs.readFileSync(df, "utf8"));
        if (!isDay(d.date) || !d.show || !Array.isArray(d.show.works)) continue;
        for (const w of d.show.works) {
          if (!w || typeof w.id !== "string" || w.vote !== undefined) continue; // 照投票結果分版的畫不上藝術市場（伺服器不知道哪版算數）
          const x = { date: d.date, title: typeof w.title === "string" ? w.title : "" };
          if (typeof w.frame === "string") x.frame = w.frame;
          if (w.san) x.san = w.san;
          if (w.clue) x.clue = w.clue;
          if (Number.isFinite(+w.rarity)) x.rarity = +w.rarity;
          if (w.auction) x.auction = true;
          out[name + "/" + w.id] = x;
        }
      } catch (e) { console.error("藝術市場：讀不出來", df, e.message); }
    }
  }
  return out;
}
module.exports = { artData };
