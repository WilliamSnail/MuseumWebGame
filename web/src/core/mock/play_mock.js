// 賭場「玩到一半」的假伺服器（tools/check/ui_states.cjs 量版面用）：只有 mock_net.js 載入（開發版），網址加 ?mock&play=1 才會動。
// 不是手寫的數字：假錢包、假莊家放在瀏覽器裡，直接叫 shared/casino 的真規則（21 點、轉盤、大禮包、餐車），回應的形狀照 functions/casino/core.js 的 shape。
// 只在這個分頁，重新整理就重來。21 點的牌是固定的：你拿 10、6，莊家明牌 9，要牌拿到 2。
import { casHouseFix, casHouseLines, casHouseNew, casBuy, casOpenPacks, casStepDeal, casStepHit, casStepStand, casWalletFix, casWalletNew, casWalletView } from "../../../../shared/casino/wallet.js";
import { casRoundView } from "../../../../shared/casino/core.js";
import { casWheelSpin } from "../../../../shared/casino/wheel.js";
import { todayStr } from "../../../../shared/core/logic.js";
import { P } from "../ui_core.js";

// 牌號：花色 × 13 ＋（點數 − 1）。casNewRound 從後面拿：你、莊家底牌、你、莊家明牌
const DECK = [20, 30, 40, 1, 8, 5, 6, 9]; // 後面四張：你 10（9）、底牌 7（6）、你 6（5）、明牌 9（8）；要牌拿 2（1）
let M = null;
function box(chips) {
  if (M) return M;
  const day = todayStr(), w = casWalletFix(casWalletNew(), day), house = casHouseFix(casHouseNew(), day).house;
  if (chips > 0) w.chips = chips;
  M = { day, w, house, round: null };
  return M;
}
const PLAY = ["casino:deal", "casino:hit", "casino:stand", "casino:wheel", "casino:pack", "casino:buy"];
export const playHandles = key => PLAY.includes(key);
// base：錄下來的 casino:open（其他欄位照用）
export function playMock(base, d) {
  const b = box(base.wallet && base.wallet.chips), ctx = { w: b.w, house: b.house, round: b.round, day: b.day, P: null, id: "mock-round", deck: DECK };
  const out = extra => Object.assign(JSON.parse(JSON.stringify(base)), { wallet: casWalletView(b.w, b.day, b.house), round: b.round ? casRoundView(b.round, "") : null, house: casHouseLines(b.house), rev: 2, letter: null, bankNotes: [], wkNew: [], wkDone: false }, extra);
  const no = r => ({ ok: false, reason: r.reason || "沒辦法" });
  if (d.act === "deal" || d.act === "hit" || d.act === "stand") {
    const r = d.act === "deal" ? casStepDeal(ctx, d.text) : d.act === "hit" ? casStepHit(ctx, d.seq) : casStepStand(ctx, d.seq);
    if (!r.ok) return no(r);
    b.round = ctx.round;
    return out({ settle: r.settle ? { ach: r.settle.ach, lines: r.settle.lines, houseBroke: r.settle.houseBroke, streak: r.settle.streak || [] } : null, ticket: !!r.ticket });
  }
  if (d.act === "wheel") { const r = casWheelSpin(b.w, b.house, b.day, d.bets); return r.ok ? out({ spin: r }) : no(r); }
  if (d.act === "pack") { const r = casOpenPacks(b.w, b.house, d.n, b.day); return r.ok ? out({ packs: r.packs, total: r.total, ach: r.ach }) : no(r); }
  const r = casBuy(b.w, b.house, d.item, b.day, undefined, P ? JSON.parse(JSON.stringify(P)) : null); // 餐車：心情、理智加在複本上
  return r.ok ? out({ lines: r.lines, item: r.item, tickets: r.tickets, ach: r.ach, mood: r.mood, san: r.san }) : no(r);
}
