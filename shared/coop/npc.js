// ================================================================
//  旅客一起下地下收藏庫：他的數字和他帶的那隻佩佩（決定 0149）
//  旅客沒有帳號、沒有存檔，所以 P 是每一步照他的資料現做的（coopNpcP），不寫回任何存檔。functions/coop/board.js 開始那場時叫。
//  誰邀得動、答不答應、錢：shared/npc/coop.js。他在地圖上怎麼走、怎麼打：shared/cellar/board_ai.js。
// ================================================================
import { SKILLS } from "../core/config.js";
import { fullPick, hashStr, mulberry32, pepeKey, setRng } from "../core/logic_base.js";
import { ensureDay, newProfile } from "../core/logic.js";

// 旅客帶的是這兩隻的其中壹隻：稀有（強度 2）、俄國8+9（不剋別人、也不被剋），強度很穩，不會太強
const NPC_PEPES = [
  { 稀有度: "稀有", 心情: "俄國8+9", 顏色: "黃", 帽子: "沒有", 姿勢: "站著" },
  { 稀有度: "稀有", 心情: "俄國8+9", 顏色: "紅", 帽子: "沒有", 姿勢: "站著" },
];
// 專長變成技能數字（NPC 的 P 照這個做；搬運看手工藝、帶路看偵查、壯膽看說服；其他技能 35）
const ROLE_SKILL = { carry: { 手工藝: 90 }, lead: { 偵查: 60 }, calm: { 說服: 70 } };

// 這位 NPC 的 P（每一步現做，不存）。san ＝他現在的理智；day ＝今天。要在 setRng 之前叫（裡面自己設種子、用完還原）
export function coopNpcP(info, floor, san, day, hurt) {
  setRng(mulberry32(hashStr("npcP:" + info.npc)));
  let P;
  try { P = newProfile("challenge"); ensureDay(P, day); } finally { setRng(null); }
  const key = coopNpcKey(info.npc);
  P.pepes = { [key]: { n: 1, s: 1, perfect: false } }; P.injured = {};
  (Array.isArray(hurt) ? hurt : []).forEach(k => { P.injured[k] = 1; }); // 這一趟前面受傷的（run 上記的 m.got.injured）：每一步重做，傷不能被清掉
  P.sanity = Math.max(1, Math.round(san)); if (P.day) P.day.startSan = P.sanity; P.myth = 0; P.insp = 0;
  P.job = null; P.vid = null;
  const sk = Object.assign({}, ROLE_SKILL[info.role] || {});
  P.skills = {}; SKILLS.forEach(s => { P.skills[s] = sk[s] != null ? sk[s] : 35; }); // 一般技能 35，專長那一項拉高
  P.cellar.best = Math.max(P.cellar.best || 0, floor - 1);
  return P;
}
// 他帶的那隻：照他的 id 挑一隻，同一位旅客每次都帶同一隻
export function coopNpcKey(npc) {
  const h = NPC_PEPES[hashStr("npcKey:" + npc) % NPC_PEPES.length];
  return pepeKey(fullPick(h));
}
