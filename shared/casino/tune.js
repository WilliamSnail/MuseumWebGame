// ================================================================
//  德州賭神版的出場曲（決定 0274）：坐下時全桌聽到自己選的一小段。純函式。
//  選哪一首記在錢包 w.hdi.tune（沒有這欄＝不放，預設）；只有賭神版的桌子把它寫進座位的樣子。
//  聲音在 web/src/fx/fx_sound.js（tune_a～tune_d），按鈕在 web/src/rooms/casino/holdem_tune.js。
// ================================================================
import { NUM } from "../core/config.js";
import { hiFix } from "./holdem_items.js";

export const HD_TUNES = [{ id: "a", name: "慢步" }, { id: "b", name: "口哨" }, { id: "c", name: "鈴聲" }, { id: "d", name: "低音" }];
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
