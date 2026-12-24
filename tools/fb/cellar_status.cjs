// ================================================================
//  只讀：新的地下收藏庫，大家走到哪（12-24；路線圖「有紀錄以後再調難度和靈感」）
//  npm run -s fb -- cellar-status
//  讀每份存檔的 P.cellar（walk、scenes、how、marks，寫的地方是 shared/cellar/pay.js），加起來印。
//  星盤鎖和銅門：P.cellar.lock 的 n（解開、用提示、硬撬幾次，shared/cellar/ring_lock.js）和 doors（開過的門）。
//  九頂鴨舌帽：P.limited.got；借佩佩：Realtime Database 的 traces/lent（12-24 加的，都不用改存檔）。
//  帽子有沒有在用：P.hats 和背包的帽布、帽扣（12-25 加）。
//  只印人數和次數，不印是誰、不印一個人一行：館友只有幾位，GitHub 的紀錄是公開的。
// ================================================================
const box = v => (v && typeof v === "object" && !Array.isArray(v) ? v : {}), WAY = { push: "推到安靜", find: "還給牠", talk: "說話" };

// 星盤鎖和銅門有沒有人玩（規劃第八節）。一份存檔裡有幾個身分就加在一起，算一人
function lockLines(saves) {
  const sum = { solve: 0, hint: 0, pry: 0, door: 0 }, who = { solve: 0, door: 0 };
  for (const s of saves) {
    const one = { solve: 0, hint: 0, pry: 0, door: 0 };
    for (const p of Object.values(box(box(s).profiles))) {
      const L = box(box(box(p).cellar).lock), n = box(L.n);
      for (const k of ["solve", "hint", "pry"]) one[k] += Math.floor(+n[k] || 0);
      one.door += Object.keys(box(L.doors)).length;
    }
    for (const k of Object.keys(sum)) sum[k] += one[k];
    for (const k of Object.keys(who)) if (one[k]) who[k]++;
  }
  return [`星盤鎖：解開過 ${who.solve} 人、共 ${sum.solve} 次（其中用提示 ${sum.hint} 次）、硬撬 ${sum.pry} 次`, `銅門：開過 ${who.door} 人、共 ${sum.door} 扇`];
}
// 九頂鴨舌帽各有幾人拿到過（拿到過 ＝ P.limited.got，用掉了也算；規則在 shared/social/caps.js）。一份存檔裡每個身分都看，算一人
function hatLines(saves, items) {
  const has = saves.map(s => Object.values(box(box(s).profiles)).map(p => box(box(box(p).limited).got))), n = id => has.filter(l => l.some(g => g[id])).length;
  return [`九頂鴨舌帽：拿到過的 ${has.filter(l => l.some(g => items.some(x => g[x.id]))).length} 人｜` + items.map(x => `${x.opt} ${n(x.id)}`).join("、")];
}
// 帽子打開以後有沒有在用（存檔 P.hats，規則在 shared/social/hatcraft.js）。v 是打開以後讀過檔（那時候送的）、gift 是說明卡還沒看完（看完就刪掉）；d 是剩幾 %。做佩佩和在地下用本事都會扣，存檔分不出是哪一種
function hatUseLines(saves) {
  const all = saves.map(s => box(box(box(s).profiles).challenge)), hs = all.map(p => ({ got: !!box(p.hats).v, gift: Math.floor(+box(p.hats).gift || 0), list: Array.isArray(box(p.hats).list) ? p.hats.list.map(box) : [], bag: box(box(p.story).bag) })), own = f => hs.filter(h => h.list.some(f)).length, sum = f => hs.reduce((a, h) => a + h.list.filter(f).length, 0), n = k => hs.reduce((a, h) => a + Math.floor(+h.bag[k] || 0), 0), has = k => hs.filter(h => +h.bag[k] > 0).length;
  const used = x => x.d < 100, out = x => x.d <= 0;
  return [`帽子：打開以後進來過 ${hs.filter(h => h.got).length} 人（說明卡還沒看完的 ${hs.filter(h => h.gift).length} 人）｜現在記著 ${sum(() => true)} 頂（戴著的 ${sum(x => x.on)}）`,
    `帽子用過的：${own(used)} 人、${sum(used)} 頂，壞了的 ${own(out)} 人、${sum(out)} 頂，剩最後一次的 ${sum(x => x.last)} 頂`,
    `手上的帽布 ${has("hm:帽布")} 人、${n("hm:帽布")} 塊，帽扣 ${has("hm:帽扣")} 人、${n("hm:帽扣")} 個`];
}
// 跟館友借過佩佩、帶牠走過一層的人（Realtime Database 的 traces/lent/{主人}/{借的人}，functions/coop/trace.js）。一對只留最後一次
function lentLines(v) {
  const all = Object.values(box(v)).map(box), who = new Set(all.flatMap(x => Object.keys(x)));
  return [`借佩佩：${who.size} 人借過、${all.filter(x => Object.keys(x).length).length} 人的被借過`];
}
// Realtime Database 用網址讀，不用連線：讀不到馬上知道原因，也不會讓程式停不下來。金鑰放在標頭，不放網址
async function lentRead(cred, get = fetch) {
  const { FIREBASE_PROJECTS } = await import(require("url").pathToFileURL(require("path").join(__dirname, "..", "..", "web", "src", "core", "firebase_config.js")).href);
  const r = await get(FIREBASE_PROJECTS.prod.databaseURL + "/traces/lent.json", { headers: { Authorization: "Bearer " + (await cred.getAccessToken()).access_token }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error("回 " + r.status);
  return r.json();
}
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
  if (!went) return out.concat(lockLines(saves));
  out.push("最深走到：" + Object.entries(best).sort((a, b) => a[0] - b[0]).map(([k, n]) => `${+k ? "B" + k : "還沒過 B1"} ${n} 人`).join("、"));
  out.push("每一場過了幾次（多的在前面；沒過的不會記，所以看不到失敗）：");
  for (const [id, x] of Object.entries(scenes).sort((a, b) => b[1].n - a[1].n)) out.push(`  ${id}：${x.who} 人、${x.n} 次｜第一次怎麼過 ${Object.entries(x.how).map(([k, n]) => k + " " + n).join("、")}`);
  if (Object.keys(ways).length) out.push("每種怪物，用過哪種過法的人數：");
  for (const [foe, x] of Object.entries(ways)) out.push(`  ${foe}：${Object.entries(x).map(([k, n]) => WAY[k] + " " + n).join("、")}`);
  return out.concat(lockLines(saves));
}
async function cellarStatus(db, lent, log = console.log) {
  const saves = []; for (const d of (await db.collection("saves").get()).docs) { const raw = d.data().data; try { saves.push(typeof raw === "string" ? JSON.parse(raw) : raw); } catch (e) { log("有一份存檔讀不懂，跳過"); } }
  cellarLines(saves).forEach(x => log(x));
  const { LIMITED_ITEMS } = await import(require("url").pathToFileURL(require("path").join(__dirname, "..", "..", "shared", "core", "config.js")).href);
  hatLines(saves, LIMITED_ITEMS.filter(x => x.from === "deed")).concat(hatUseLines(saves)).forEach(x => log(x));
  if (lent) { try { lentLines(await lent()).forEach(x => log(x)); } catch (e) { log("借佩佩：讀不到（" + String((e && e.message) || e).split("\n")[0].slice(0, 80) + "）"); process.exitCode = 1; } }
}
module.exports = { cellarLines, hatLines, hatUseLines, lentLines, lentRead, lockLines, cellarStatus };
