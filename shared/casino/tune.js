// ================================================================
//  德州賭神版的出場曲（決定 0274）：坐下時全桌聽到自己選的一小段。純函式。
//  選哪一首記在錢包 w.hdi.tune（沒有這欄＝不放，預設）；只有賭神版的桌子把它寫進座位的樣子。
//  聲音是 web/public/sfx/ 的檔（file 是 sfx_files.js 的 id；翊文用 Suno 做的，決定 0275），按鈕在 web/src/rooms/casino/holdem_tune.js。
// ================================================================
import { NUM } from "../core/config.js";
import { hiFix } from "./holdem_items.js";

// id 存在錢包裡，換歌不改 id：選過的人不用重選
export const HD_TUNES = [{ id: "a", name: "亮相", file: "tune-a" }, { id: "b", name: "登場", file: "tune-b" }, { id: "c", name: "壓軸", file: "tune-c" }, { id: "d", name: "滿堂彩", file: "tune-d" }, { id: "e", name: "全開", file: "tune-e" }, { id: "f", name: "駕到", file: "tune-f" }, { id: "g", name: "風雲", file: "tune-g" }];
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
// 併進 casHView：傳統版什麼都不加
export function casTuneView(v, t, uid, ctx) {
  if (t.ed !== "god" || !NUM.casino.holdem.items.on || !ctx || !ctx.wallets) return;
  for (const s of v.seats) { const k = tnOf(ctx.wallets[s.uid]); if (k) s.tune = k; }
  v.tune = tnOf(ctx.wallets[uid]);
}
