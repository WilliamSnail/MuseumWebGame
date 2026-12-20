// 拚經濟小遊戲（act econCard，決定 0200）的假伺服器：只有 mock_net.js 載入（開發版）。
// 不是錄的：在瀏覽器裡放壹個假錢包、假莊家，直接叫 shared/casino/econ_card.js 的真規則，所以按鈕都按得動（只在這個分頁，重新整理就重來）。
// 網址 ?mock&econ=run（開拚到第 2 關）、top（第 5 關）、bust（開拚到第 2 關，再追加壹定爆掉）、done（今天拚完了）、crowd（全館已經有人拚過，看得到「今天全館」和本週的尺）；不帶＝剛開始。
import { casHouseFix, casHouseNew, casWalletFix, casWalletNew } from "../../../../shared/casino/wallet.js";
import { casEconCardView, casEconMore, casEconStart, casEconStop } from "../../../../shared/casino/econ_card.js";
import { casEconFix, casEconView } from "../../../../shared/casino/econ.js";
import { todayStr } from "../../../../shared/core/logic.js";
import { RNG } from "../../../../shared/core/logic_base.js";

let M = null;
const WIN = () => 0, LOSE = () => 0.999;
function box(mode) {
  if (M && M.mode === mode) return M;
  const day = todayStr(), w = casWalletFix(casWalletNew(), day), house = casHouseFix(casHouseNew(), day).house;
  house.budget = mode === "tight" ? 360000000 : 600000000; casEconFix(w, day); // tight：館方預算吃緊（決定 0202，撥 72%）
  if (mode === "crowd" || mode === "done") {
    for (let i = 0; i < 24; i++) { const u = "npc" + (i % 5); w.ec.n = 0; w.ec.run = null; casEconStart(w, house, day, u, i % 3, null, i % 4 ? WIN : LOSE); if (w.ec.run) { if (i % 2) casEconMore(w, house, day, u, i % 5 ? WIN : LOSE); if (w.ec.run) casEconStop(w, house, day, u, LOSE); } }
    w.ec.n = 0; w.ec.run = null; w.ec.best = 3; w.ec.sday = day; w.ec.sn = 4; w.ec.tday = day; w.ec.ts = 2; house.mk = { e: { tourism: 0.42, arts: 0.18, tech: -0.12 } }; // 拚經濟推到外面的（畫面看得到）
  }
  if (mode === "done") w.ec.n = 3;
  if (mode === "run" || mode === "top" || mode === "near" || mode === "bust") { casEconStart(w, house, day, "me", 1, null, WIN); casEconMore(w, house, day, "me", WIN); }
  if (mode === "near") casEconMore(w, house, day, "me", WIN); // 下壹關就蓋章
  if (mode === "top") { casEconMore(w, house, day, "me", WIN); casEconMore(w, house, day, "me", WIN); casEconMore(w, house, day, "me", WIN); }
  M = { mode, day, w, house };
  return M;
}
// 錄下來的回應（casino:open 等）壹律換成這個分頁的拚經濟檢視
export function econMockView(mode) { const b = box(mode || ""); return casEconCardView(b.w, b.house, b.day, null); }
export function econMockLeft(mode) { const b = box(mode || ""); return casEconView(b.w, b.day); }
// act econCard：真的擲
export function econMock(mode, d) {
  const b = box(mode || ""), op = String(d.op || ""), rnd = mode === "bust" && op === "more" ? LOSE : RNG;
  const r = op === "start" ? casEconStart(b.w, b.house, b.day, "me", d.card, null, rnd) : op === "more" ? casEconMore(b.w, b.house, b.day, "me", rnd) : op === "stop" ? casEconStop(b.w, b.house, b.day, "me", rnd) : { ok: false, reason: "沒有這個動作" };
  if (!r.ok) return { ok: false, reason: r.reason };
  return { ok: true, econRes: { op, win: !!r.win, bust: !!r.bust, stage: r.stage, card: r.card, pend: r.pend || 0, amount: r.amount || 0, lost: r.lost || 0, floor: r.floor || 0, world: r.world || 0, sink: r.sink || 0, loot: r.loot || 0, ticket: !!r.ticket, rescued: !!r.rescued, auto: null, lines: r.lines }, econ: casEconView(b.w, b.day), econCard: casEconCardView(b.w, b.house, b.day, null) };
}
