// ================================================================
//  自己挑幾份東西（翊文 12-24「照這張表做」）：帽布、四種道具、靈感。純函式：只改傳進來的 P
//  限時活動「壹起下去」走完用這壹支（pay.js 的 payGift）；別的地方要讓人自己挑，也用這壹支，不要另外寫壹份。
//  可以挑的東西都在 TREATS 這張表。要加新的壹樣，多壹列就好：挑的規則、畫面的名字和圖都讀它。
//    treatOpen(P, rule)      幫他挑好、直接放進存檔，回傳 rec。rule：{ n 幾份, cloth 帽布最多幾份, insp 壹份靈感幾點 }
//    treatSwap(P, rec, i, k) 把第 i 份換成 k。回 { ok, why }：why 是 max（這樣挑滿了）、full（家裡存滿了）、used（原來那份已經用掉，不能換）、none（不認得）
//    treatWhy(P, rec, k, i)  第 i 份能不能換成 k（不改東西）。可以是空字串
//    treatHave(P, rec, k)    家裡現在有幾個（連這次挑的）
//  rec ＝ { n, cloth, insp, mat 帽布那格放的是哪壹樣, got: ["cloth", "cocoa", …] }，可以存成 JSON。叫的人自己放（活動放在 P.cellar.gift）
//  原則：先幫他挑好、已經記進去了，所以沒挑就關掉也不會掉。換的時候先拿走舊的，再給新的，不會多出壹份。
//  帽子還沒打開的時候，帽布那格給舊畫布。
// ================================================================
import { NUM } from "../core/config.js";
import { HAT_MATS } from "../social/hatcraft.js";
import { storyState } from "../story/state.js";
import { CELLAR_ITEMS, POCKET_KINDS } from "./items.js";

const ANY = () => Infinity;
// 壹列壹樣。id 會記進存檔，定了不要改，也不要刪（舊存檔認得）
//   bag(rec)  放進背包的哪壹樣（STORY_ITEMS 的 id，名字從那裡來）；沒寫＝靈感，加 rec.insp 點
//   icon      圖怎麼拿：mat 素材、pocket 地下的道具、insp 靈感（web/src/rooms/cellar/crate_gift.js）
//   cap(rec)  這壹次最多挑幾份；keep() 家裡最多存幾個
//   auto      幫他挑的順序：小的先；壹樣小的，家裡最少的先
export const TREATS = [
  { id: "cloth", bag: rec => rec.mat, icon: "mat", cap: rec => rec.cloth, keep: ANY, auto: 1 },
  ...POCKET_KINDS.map(id => ({ id, bag: () => CELLAR_ITEMS[id].bag, icon: "pocket", cap: ANY, keep: () => NUM.cellarBoard.item.keep, auto: 2 })),
  { id: "insp", icon: "insp", cap: ANY, keep: ANY, auto: 3 },
];
export const TREAT_KINDS = TREATS.map(t => t.id);
export const treatOf = k => TREATS.find(t => t.id === k) || null;
export const treatMat = () => (NUM.hats.open ? HAT_MATS.cloth : "mat:畫布");
const gfNum = v => Math.max(0, Math.floor(+v) || 0), gfOne = (rec, t) => (t.bag ? 1 : rec.insp); // 壹份是幾個
export const treatHave = (P, rec, k) => { const t = treatOf(k); return t.bag ? gfNum(storyState(P).bag[t.bag(rec)]) : gfNum(P.insp); };
function gfAdd(P, rec, k, n) {
  const t = treatOf(k), v = treatHave(P, rec, k) + n * gfOne(rec, t); if (!t.bag) { P.insp = v; return; }
  const bag = storyState(P).bag, id = t.bag(rec); if (v > 0) bag[id] = v; else delete bag[id];
}
export function treatWhy(P, rec, k, i = -1) {
  const t = treatOf(k); if (!t) return "none";
  if (rec.got.filter((x, j) => x === k && j !== i).length >= t.cap(rec)) return "max";
  return treatHave(P, rec, k) - (rec.got[i] === k ? gfOne(rec, t) : 0) >= t.keep() ? "full" : "";
}
export function treatOpen(P, rule) {
  const rec = { n: gfNum(rule.n), cloth: gfNum(rule.cloth), insp: gfNum(rule.insp), mat: treatMat(), got: [] };
  for (let i = 0; i < rec.n; i++) {
    const t = TREATS.filter(x => !treatWhy(P, rec, x.id)).sort((a, b) => a.auto - b.auto || treatHave(P, rec, a.id) - treatHave(P, rec, b.id))[0];
    gfAdd(P, rec, t.id, 1); rec.got.push(t.id);
  }
  return rec;
}
export function treatSwap(P, rec, i, k) {
  const was = rec && Array.isArray(rec.got) ? rec.got[i] : null, t = treatOf(was); if (!t || !treatOf(k)) return { ok: false, why: "none" }; if (was === k) return { ok: true, why: "" };
  if (treatHave(P, rec, was) < gfOne(rec, t)) return { ok: false, why: "used" };
  const why = treatWhy(P, rec, k, i); if (why) return { ok: false, why };
  gfAdd(P, rec, was, -1); gfAdd(P, rec, k, 1); rec.got[i] = k; return { ok: true, why: "" };
}
