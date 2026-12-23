// ================================================================
//  只讀：新的地下收藏庫，大家走到哪（12-24；路線圖「有紀錄以後再調難度和靈感」）
//  npm run -s fb -- cellar-status
//  讀每份存檔的 P.cellar（walk、scenes、how、marks，寫的地方是 shared/cellar/pay.js），加起來印。
//  只印人數和次數，不印是誰、不印一個人一行：館友只有幾位，GitHub 的紀錄是公開的。
// ================================================================
const box = v => (v && typeof v === "object" && !Array.isArray(v) ? v : {}), WAY = { push: "推到安靜", find: "還給牠", talk: "說話" };

// saves：每份存檔（已經 JSON.parse 的）。回傳要印的字
function cellarLines(saves) {
  const best = {}, scenes = {}, ways = {}; let went = 0;
  for (const s of saves) {
    const c = box(box(box(box(s).profiles).challenge).cellar), sc = box(c.scenes); if (!Object.keys(sc).length && !box(c.walk).best) continue;
    went++; const b = Math.floor(+box(c.walk).best || 0); best[b] = (best[b] || 0) + 1;
    for (const [id, r] of Object.entries(sc)) { const x = (scenes[id] = scenes[id] || { who: 0, n: 0, how: {} }); x.who++; x.n += Math.floor(+box(r).n || 0); const h = WAY[box(r).how] || "只是走過"; x.how[h] = (x.how[h] || 0) + 1; }
    for (const [foe, h] of Object.entries(box(c.how))) for (const k of Object.keys(WAY)) if (box(h)[k]) { const x = (ways[foe] = ways[foe] || {}); x[k] = (x[k] || 0) + 1; }
  }
  const out = [`走過新的地下：${went} 人（存檔 ${saves.length} 份）`];
  if (!went) return out;
  out.push("最深走到：" + Object.entries(best).sort((a, b) => a[0] - b[0]).map(([k, n]) => `${+k ? "B" + k : "還沒過 B1"} ${n} 人`).join("、"));
  out.push("每一場過了幾次（多的在前面；沒過的不會記，所以看不到失敗）：");
  for (const [id, x] of Object.entries(scenes).sort((a, b) => b[1].n - a[1].n)) out.push(`  ${id}：${x.who} 人、${x.n} 次｜第一次怎麼過 ${Object.entries(x.how).map(([k, n]) => k + " " + n).join("、")}`);
  if (Object.keys(ways).length) out.push("每種怪物，用過哪種過法的人數：");
  for (const [foe, x] of Object.entries(ways)) out.push(`  ${foe}：${Object.entries(x).map(([k, n]) => WAY[k] + " " + n).join("、")}`);
  return out;
}
async function cellarStatus(db, log = console.log) {
  const saves = []; for (const d of (await db.collection("saves").get()).docs) { const raw = d.data().data; try { saves.push(typeof raw === "string" ? JSON.parse(raw) : raw); } catch (e) { log("有一份存檔讀不懂，跳過"); } }
  cellarLines(saves).forEach(x => log(x));
}
module.exports = { cellarLines, cellarStatus };
