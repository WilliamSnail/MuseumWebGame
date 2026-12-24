// ================================================================
//  自己挑幾份東西（翊文 12-24「照這張表做」）：帽布、四種道具、靈感。純函式：只改傳進來的 P
//  限時活動「壹起下去」走完用這壹支（pay.js 的 payGift）；以後寶箱要開到更好的東西，也用這壹支，不要另外寫壹份。
//    treatOpen(P, rule)      幫他挑好、直接放進存檔，回傳 rec。rule：{ n 幾份, cloth 帽布最多幾份, insp 壹份靈感幾點 }
//    treatSwap(P, rec, i, k) 把第 i 份換成 k。回 { ok, why }：why 是 max（帽布挑滿了）、full（家裡存滿了）、used（原來那份已經用掉，不能換）、none（不認得）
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

export const TREAT_KINDS = ["cloth", ...POCKET_KINDS, "insp"];
export const treatMat = () => (NUM.hats.open ? HAT_MATS.cloth : "mat:畫布");
const gfNum = v => Math.max(0, Math.floor(+v) || 0), gfId = (rec, k) => (k === "cloth" ? rec.mat : CELLAR_ITEMS[k].bag);
export const treatHave = (P, rec, k) => (k === "insp" ? gfNum(P.insp) : gfNum(storyState(P).bag[gfId(rec, k)]));
function gfAdd(P, rec, k, n) {
  if (k === "insp") { P.insp = gfNum(P.insp) + n * rec.insp; return; }
  const bag = storyState(P).bag, id = gfId(rec, k), v = gfNum(bag[id]) + n; if (v > 0) bag[id] = v; else delete bag[id];
}
export function treatWhy(P, rec, k, i = -1) {
  if (!TREAT_KINDS.includes(k)) return "none"; if (k === "insp") return "";
  if (k === "cloth") return rec.got.filter((x, j) => x === "cloth" && j !== i).length >= rec.cloth ? "max" : "";
  return treatHave(P, rec, k) - (rec.got[i] === k ? 1 : 0) >= NUM.cellarBoard.item.keep ? "full" : "";
}
export function treatOpen(P, rule) {
  const rec = { n: gfNum(rule.n), cloth: gfNum(rule.cloth), insp: gfNum(rule.insp), mat: treatMat(), got: [] };
  for (let i = 0; i < rec.n; i++) { // 帽布先，再來是家裡最少的道具，全滿了給靈感
    const k = !treatWhy(P, rec, "cloth") ? "cloth" : POCKET_KINDS.filter(x => !treatWhy(P, rec, x)).sort((a, b) => treatHave(P, rec, a) - treatHave(P, rec, b))[0] || "insp";
    gfAdd(P, rec, k, 1); rec.got.push(k);
  }
  return rec;
}
export function treatSwap(P, rec, i, k) {
  const was = rec && Array.isArray(rec.got) ? rec.got[i] : null; if (!was || !TREAT_KINDS.includes(k)) return { ok: false, why: "none" }; if (was === k) return { ok: true, why: "" };
  if (treatHave(P, rec, was) < (was === "insp" ? rec.insp : 1)) return { ok: false, why: "used" };
  const why = treatWhy(P, rec, k, i); if (why) return { ok: false, why };
  gfAdd(P, rec, was, -1); gfAdd(P, rec, k, 1); rec.got[i] = k; return { ok: true, why: "" };
}
