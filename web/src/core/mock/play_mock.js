// 牌桌的假伺服器（單人 21 點、轉盤、差壹畫、大禮包、餐車）：只有 mock_net.js 載入（開發版）。看演出用的，12-23 做立體輪盤時加。
// 不是錄的：在瀏覽器裡放壹個假錢包、假莊家，直接叫 shared/casino/ 的真規則（只在這個分頁，重新整理就重來）。
// 網址 ?mock&hand=0,4,12,21（21 點照順序發這幾張：你、莊家、你、莊家……；0～51，除以 13 的餘數 0 是 A）
// 網址 ?mock&slot=24（轉盤壹定停第幾格，0 開始）、?mock&stars=5（大禮包壹定開到幾星，只改畫面看到的）、
//   ?mock&play=1（21 點的牌固定：你 10、6，莊家明牌 9，要牌拿 2；量版面用，tools/check/ui_states.cjs）
import { NUM } from "../../../../shared/core/config.js";
import { casInSecret } from "../../../../shared/stock/in.js";
import { casBuy, casHouseFix, casHouseNew, casOpenPacks, casSplitOk, casStepDeal, casStepHit, casStepSplit, casStepStand, casWalletFix, casWalletNew, casWalletView } from "../../../../shared/casino/wallet.js";
import { casRoundView } from "../../../../shared/casino/core.js";
import { CAS_PACKS } from "../../../../shared/casino/text.js";
import { WHEEL_SLOTS, casWheelSpin } from "../../../../shared/casino/wheel.js";
import { casMiscountSpin } from "../../../../shared/casino/miscount.js";
import { todayStr } from "../../../../shared/core/logic.js";
import { P } from "../ui_core.js";

// 牌號：花色 × 13 ＋（點數 − 1）。casNewRound 從後面拿：你、莊家底牌、你、莊家明牌
const DECK = [20, 30, 40, 1, 8, 5, 6, 9];

let M = null;
function box(chips) {
  if (M) return M;
  casInSecret("本機測試用");
  const day = todayStr(), w = casWalletFix(casWalletNew(), day), house = casHouseFix(casHouseNew(), day).house;
  w.chips = chips; w.tickets = 10; M = { w, house, day, round: null, P: null, id: 0 }; return M;
}
export const PLAY_ACTS = ["wheel", "miscount", "pack", "buy", "deal", "hit", "stand", "split"];
// base：錄好的 casino:open（畫面其他地方要的東西）；param(k)：網址的參數
export function playMock(base, d, param) {
  const b = box((base.wallet || {}).chips || 0), slot = param("slot"), stars = Math.floor(+param("stars")); let extra, r;
  if (d.act === "wheel") { r = casWheelSpin(b.w, b.house, b.day, d.bets, slot !== "" ? () => (+slot + 0.5) / WHEEL_SLOTS.length : undefined); extra = { spin: r }; }
  else if (d.act === "miscount") { r = casMiscountSpin(b.w, b.house, b.day, d.bets); extra = { spin: r }; }
  else if (d.act === "pack") {
    r = casOpenPacks(b.w, b.house, d.n, b.day); extra = { packs: r.packs, total: r.total, ach: r.ach };
    const p = CAS_PACKS.find(x => x.stars === stars); if (r.ok && p) { r.packs.forEach(x => Object.assign(x, { stars: p.stars, name: p.name, chips: p.base })); extra.total = p.base * r.packs.length; }
  } else if (d.act === "buy") { // 餐車：心情、理智加在複本上
    r = casBuy(b.w, b.house, d.item, b.day, undefined, P ? JSON.parse(JSON.stringify(P)) : null); extra = { lines: r.lines, item: r.item, tickets: r.tickets, ach: r.ach, mood: r.mood, san: r.san };
  } else {
    const hand = String(param("hand") || "").split(",").filter(Boolean).map(Number); b.deck = param("play") ? DECK : hand.length ? Array.from({ length: 52 }, (_, i) => i).filter(c => !hand.includes(c)).concat(hand.reverse()) : undefined;
    if (param("split") != null && param("split") !== "") NUM.casino.split.on = true; // ?mock&split=1&hand=7,8,20,21：開關關掉時，只在這個分頁打開
    b.id++; r = d.act === "deal" ? casStepDeal(b, d.text) : d.act === "hit" ? casStepHit(b, d.seq) : d.act === "split" ? casStepSplit(b, d.seq) : casStepStand(b, d.seq);
    extra = { settle: r.settle ? { ach: r.settle.ach, lines: r.settle.lines, houseBroke: r.settle.houseBroke, streak: r.settle.streak || [] } : null, ticket: !!r.ticket };
  }
  if (!r.ok) return { ok: false, reason: r.reason || "沒辦法", gag: !!r.gag, ...(r.keep ? { round: casRoundView(b.round) } : {}) };
  const round = b.round ? casRoundView(b.round) : null; if (round && round.state === "playing" && casSplitOk(b.round, "player", b.w, b.house, b.day, round.player.cards)) round.canSplit = true;
  return Object.assign(base, { ok: true, wallet: Object.assign({}, base.wallet, casWalletView(b.w, b.day, b.house)), round }, extra);
}

// 餐車賣的牌桌道具（?mock&truck=choco 只有朱古力｜all 加藥水｜no 兩樣都不能買｜gift 開幕禮還沒領、放不下）。買了記著，重新整理就忘了
const TK = {};
export function truckMock(flag, chips) {
  return (flag === "choco" ? ["choco"] : ["choco", "ink"]).map(k => {
    const g = NUM.casino.truck.goods[k], had = flag === "no" && k === "choco" ? g.perDay : TK[k] || 0, have = (k === "choco" ? 3 : 0) + (TK[k] || 0);
    return { k, day: todayStr(), price: g.price, perDay: g.perDay, had, have, why: flag === "gift" ? "先坐壹次賭神版領開幕禮，再來買。" : had >= g.perDay ? "今天買夠了，明天再來。" : chips < g.price || flag === "no" ? "籌碼不夠。" : "" };
  });
}
export const truckMockBuy = k => { TK[k] = (TK[k] || 0) + 1; };

// 餐車旁邊兜售眼鏡的客人（?mock&ped 他在｜ped=bought 今天買過｜ped=poor 錢不夠）。不帶＝他不在
let PED = "";
export function pedMock(flag, chips) {
  if (!flag && !PED) return null;
  return { goods: Object.entries(NUM.casino.peddler.goods).map(([k, g]) => { const price = g.usd ? g.usd * 32 : g.chips; return { k, n: g.n, price, why: PED || flag === "bought" ? "今天已經買過壹副了。" : flag === "poor" || chips < price ? "籌碼不夠。" : "" }; }) };
}
export const pedMockBuy = k => { PED = k; };

// 餐車賣的戒指、手錶（?mock&rings=rich 全部買得起｜on 照假錢包的籌碼）。不帶＝開關關著，什麼都沒有。買了、換戴記著，重新整理就忘了
const RG = { have: ["jade", "silver", "gold"], wear: "silver", watch: "gold" }, RG_PRICE = { silver: 1e4, wood: 1e5, seal: 5e5, ruby: 2e6, black: 1e7, pepe: 5e7 }; // 戒指的價錢還沒填進 NUM 時先用這份
export function ringMock(flag, chips) {
  if (!flag) return null;
  return Object.entries(NUM.casino.rings.list).map(([k, g]) => { const price = g.price != null ? g.price : RG_PRICE[k], owned = RG.have.includes(k); return { k, name: g.name, watch: !!g.watch, price, like: g.like || null, secs: g.secs || 0, owned, worn: k === RG.wear || k === RG.watch, why: owned ? "" : flag !== "rich" && chips < price ? "籌碼不夠。" : "" }; });
}
export const ringMockAct = d => { if (d.act === "ringBuy") RG.have.push(d.k); if (d.k === "nowatch") RG.watch = ""; else RG[NUM.casino.rings.list[d.k].watch ? "watch" : "wear"] = d.k; };
