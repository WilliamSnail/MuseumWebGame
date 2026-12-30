// ================================================================
//  德州賭神版的出場曲（決定 0274）：坐下時全桌聽到自己選的一小段。純函式。
//  選哪一首記在錢包 w.hdi.tune（沒有這欄＝不放，預設）；只有賭神版的桌子把它寫進座位的樣子。
//  口袋收音機（NUM.casino.holdem.items.radio）：一手開打起、結算時也行，到下一手發牌為止，自己按一下把一首放給全桌聽。每人本來就有、不會用完；
//    放哪一首另外記在 w.hdi.radio（沒選過＝跟出場曲一樣）；一人一手一次，全桌前一段放完才能放下一段（照那首歌的長度鎖，跨到下一手也一樣）。不影響牌和錢。
//  聲音是 web/public/sfx/ 的檔（file 是 sfx_files.js 的 id；翊文用 Suno 做的，決定 0275），按鈕在 web/src/rooms/casino/holdem_tune.js。
// ================================================================
import { NUM } from "../core/config.js";
import { hiFix } from "./holdem_items.js";

// id 存在錢包裡，換歌不改 id：選過的人不用重選。sec 是聲音檔幾秒（無條件進位到 0.1），收音機照它鎖；換檔要跟著改（test/casino/tune.test.cjs 會擋）
export const HD_TUNES = [{ id: "a", name: "亮相", file: "tune-a", sec: 3.9 }, { id: "b", name: "登場", file: "tune-b", sec: 4.3 }, { id: "c", name: "壓軸", file: "tune-c", sec: 5.9 }, { id: "d", name: "滿堂彩", file: "tune-d", sec: 5.8 }, { id: "e", name: "全開", file: "tune-e", sec: 5.5 }, { id: "f", name: "駕到", file: "tune-f", sec: 5.9 }, { id: "g", name: "風雲", file: "tune-g", sec: 8.9 }, { id: "h", name: "闊步", file: "tune-h", sec: 7.7 }];
const tnOk = id => HD_TUNES.some(x => x.id === id);
const tnOf = w => (w && w.hdi && tnOk(w.hdi.tune) ? w.hdi.tune : "");

// 選一首（""＝不放）。回 { ok, tune, write }
export function casTuneSet(w, id) {
  if (!NUM.casino.holdem.items.on || !w || (id && !tnOk(id))) return { ok: false, reason: "沒有這一首。" };
  if (tnOf(w) === id) return { ok: true, tune: id, write: false };
  const h = hiFix(w);
  if (id) h.tune = id; else delete h.tune;
  return { ok: true, tune: id, write: true };
}
// ---------- 口袋收音機 ----------
const rdOn = t => t.ed === "god" && !!(NUM.casino.holdem.items.on && NUM.casino.holdem.items.radio);
const rdTune = w => (w && w.hdi && tnOk(w.hdi.radio) ? w.hdi.radio : tnOf(w));
const rdBusy = (t, now) => !!(t.hiRadio && now < t.hiRadio.until);
// 現在能不能按。回原因（畫面寫在鈕上），能按回 ""
function casRadioWhy(t, uid, now) {
  const s = t.seats[uid];
  if (!s) return "你不在這桌。";
  if (t.phase !== "play" && t.phase !== "over") return "開局以後才能放。"; // 結算也能放（翊文 12-27）
  if (s.hi && s.hi.radio) return "這手放過了。";
  return rdBusy(t, now) ? "等這首放完。" : "";
}
// d：{ hand 畫面看到的第幾手, tune 選哪一首（不給＝上次那首） }
export function casRadioPlay(t, uid, d, ctx, now) {
  const no = reason => ({ ok: false, write: false, reason }), s = t.seats[uid], w = ctx.wallets[uid], hand = Number(d.hand), id = String(d.tune || "");
  if (!rdOn(t)) return no("還沒開放。");
  if (!s || !w) return no("你不在這桌。");
  if (s.hi && s.hi.radio && hand === t.hand && (!id || id === s.hi.radio)) return { ok: true, again: true, write: false }; // 回覆掉了重送
  if (hand !== t.hand) return { ok: false, write: false, stale: true, reason: "桌上已經往下打了。" };
  if (id && !tnOk(id)) return no("沒有這一首。");
  const why = casRadioWhy(t, uid, now);
  if (why) return no(why);
  const tune = id || rdTune(w);
  if (!tune) return no("先選一首。");
  if (id) hiFix(w).radio = id;
  (s.hi && typeof s.hi === "object" ? s.hi : (s.hi = {})).radio = tune;
  t.hiRadio = { until: now + Math.round(HD_TUNES.find(x => x.id === tune).sec * 1000), uid, nick: s.nick, tune }; // 誰在放記在這裡：換手會清掉 hiPub，歌還在放
  (Array.isArray(t.hiPub) ? t.hiPub : (t.hiPub = [])).push({ k: "radio", uid, nick: s.nick, tune, at: t.acts | 0 });
  return { ok: true, tune };
}

// 併進 casHView：傳統版什麼都不加
export function casTuneView(v, t, uid, ctx, now) {
  if (t.ed !== "god" || !NUM.casino.holdem.items.on || !ctx || !ctx.wallets) return;
  for (const s of v.seats) { const k = tnOf(ctx.wallets[s.uid]); if (k) s.tune = k; }
  v.tune = tnOf(ctx.wallets[uid]);
  // until：放到幾點（跟 v.now 同一個時鐘），畫面自己到點把鈕點亮
  // by：正在放的那一首（誰、哪一首），放完就沒有。小卡和名牌音符看這個，不看 hi.pub（下一手就清掉了）
  if (!rdOn(t) || !t.seats[uid]) return;
  v.radio = { tune: rdTune(ctx.wallets[uid]), why: casRadioWhy(t, uid, now), until: rdBusy(t, now) ? t.hiRadio.until : 0 };
  if (v.radio.until && t.hiRadio.uid) v.radio.by = { uid: t.hiRadio.uid, nick: t.hiRadio.nick, tune: t.hiRadio.tune };
}
