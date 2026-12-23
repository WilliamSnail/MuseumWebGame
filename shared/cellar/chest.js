// ================================================================
//  新的地下：寶箱、燈下休息（翊文 12-23：「兩個都加」）。純函式
//    chestPut(sc, day, cells)     寶箱擺進常設場景：離樓梯口最遠、不在怪物旁邊。scene.js 的 scWithChest 叫，網頁和伺服器擺得一樣
//    restOf(P, g, day)            走完那場能不能坐下來：{ san 回多少, heal: [能照顧哪幾隻], both 兩樣都做 }；不能回 null。g ＝ crateSettle 的結果
//    restSit(P, g, pick, day)     坐下來：pick ＝ "san"｜"heal"｜"both"。一天一次、一場一次（g.rested）。both 要隊裡有「快去睡覺帽」（g.nap，一天可以多休息這麼多次）
//  規則：
//    寶箱每層的常設場景都有一個，位置照日期。裡面是什麼照「日期＋場景＋誰」骰（一起下去照隊長）：朋友講了沒用，關掉重進也不會變
//    好的：牠安靜下來才帶得走，一天只算一次靈感（pay.js）。壞的：扣理智（不會扣到熄燈），還沒開打的話會驚動牠。怪的：先看懂牠（省一次「看懂」）（board.js）
//      好的另外有壹樣道具：開的人拿，當場能用、不佔帶的位置；沒用掉的，牠安靜了帶得回去，壹天壹樣（board.js 的 players[].found、pay.js 的 payFound）
//      所以要選：先開，可能站得很遠就被發現；先不開，牠安靜了這場就結束
//    休息回的理智不超過那場扣掉的：不能靠下去刷理智（界線）
// ================================================================
import { NUM } from "../core/config.js";
import { hashStr, isFree, mulberry32 } from "../core/logic_base.js";
import { pocketPick } from "./items.js";
import { capNote } from "../social/caps.js";

export const CHEST_TEXT = {
  good: {
    ok: ["箱子裡是壹疊沒拆的參觀券，背面有人畫了壹隻佩佩。", "壹個舊餅乾盒，裡面整整齊齊放著別人留下的速寫。", "箱底壓著壹張館長的便條：「辛苦了，這個給你們。」"],
    low: ["箱子打開的時候，裡面的東西好像已經等很久了。是好東西，但你不太敢多看。", "裡面是壹疊速寫。最後壹張畫的是你們現在的樣子。"],
  },
  odd: {
    ok: ["箱子是空的。蓋子內側寫著日期，是明天。", "裡面只有壹隻手套，跟招領箱裡那隻剛好是壹對。", "打開的時候，樓上傳來壹聲很輕的敲門聲。"],
    low: ["箱子是空的。可是你們都聽見裡面有東西在呼吸。", "裡面是壹面小鏡子。鏡子裡少了壹個人。"],
  },
  bad: {
    ok: ["蓋子彈開，壹陣灰撲了大家壹臉。", "箱子裡塞滿了寫著「不要打開」的紙條。每壹張的字跡都不壹樣。"],
    low: ["箱子裡的東西先看見你們了。", "裡面是你們的名字，壹個壹個寫在帳上，最後壹欄是空的。"],
  },
};
// 這場的箱子裡是什麼：{ chest: good｜odd｜bad, text, dim 理智低的時候看到的, san 壞的扣多少, item 好的裡面有哪壹樣道具 }。seed ＝ 日期＋場景＋誰（scene.js 的 scOpen）
export function chestOf(seed) {
  const M = NUM.cellarMap, r = mulberry32(hashStr(`chest:${seed}`)), x = r(), kind = x < M.chestOdds[0] ? "good" : x < M.chestOdds[0] + M.chestOdds[1] ? "odd" : "bad", T = CHEST_TEXT[kind], one = l => l[Math.floor(r() * l.length)];
  return { chest: kind, text: one(T.ok), dim: one(T.low), item: kind === "good" ? pocketPick(hashStr(`chestitem:${seed}`)) : null, san: kind === "bad" ? 1 + Math.floor(r() * +M.chestSan.split("D")[1]) : 0 };
}
// cells ＝ 走得到的空格 [{ x, y }]（scene.js 算好）
export function chestPut(sc, day, cells) {
  const far = p => Math.abs(p.x - sc.start[0]) + Math.abs(p.y - sc.start[1]), at = cells.slice().sort((a, b) => far(b) - far(a) || a.y - b.y || a.x - b.x)[0]; if (!at) return sc;
  return Object.assign({}, sc, { put: sc.put.concat({ id: "chest", look: "寶箱", at: [at.x, at.y], art: "chest", chest: day }) });
}
export function restOf(P, g, day) {
  const p = P && P.cellar && P.cellar.pay; if (!g || !g.ok || g.dup || g.rested || !g.win || isFree(P) || (p && p.date === day && +p.rest > (g.nap || 0))) return null;
  const hurt = g.injured.map(x => x.key).filter(k => P.injured && P.injured[k]), san = Math.min(NUM.cellarMap.restSan, g.sanLoss || 0);
  return san || hurt.length ? { san, heal: hurt, both: !!(g.nap && san && hurt.length), nap: !!g.nap } : null;
}
export function restSit(P, g, pick, day) {
  const c = restOf(P, g, day); if (!c || !(pick === "both" ? c.both : pick === "heal" ? c.heal.length : pick === "san" && c.san)) return null;
  const out = {}; g.rested = true; capNote(P, "rest", day); /* 快去睡覺帽 */ P.cellar.pay.rest = +P.cellar.pay.rest + 1; /* 今天坐過幾次（舊存檔是 true／false） */ if (pick !== "san") { c.heal.forEach(k => { delete P.injured[k]; }); g.injured = g.injured.filter(x => !c.heal.includes(x.key)); out.heal = c.heal; if (pick === "heal") return out; }
  g.restSan = out.san = c.san; const w = P.cellar.owe; if (w && w.v === (P.visitor || 0)) w.back = c.san; /* 還沒按「回到地面」就關掉網頁：下次進館少扣這些，不然今天的休息用掉了、理智卻沒回來（12-24） */ return out; // 理智回到地面先扣完再加（看懂檢定照原本扣的算）
}
