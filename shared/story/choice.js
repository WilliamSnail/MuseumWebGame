// ================================================================
//  選過的事，後面的內容讀得到（翊文 12-22 同意；規格：每日檔、週檔裡的壹句話，照自己選過的換字）
//  寫法：本來寫字串的地方，改寫 { "text": "預設句", "byChoice": { "from": "u-xxx", "yes": "…", "no": "…" } }
//    from：看懂的 id（u-，P.choices 記 yes／no）或幕的 id（s-，P.scenes 記按鈕上的字；那壹幕要寫 record）
//  做法：讀進來的時候就換成預設句（storyLibrary 叫 choiceFlat），另外記壹張「這句有哪些版本」的表；只有自己看的畫面顯示時查表換字（ui_core.js 的 pt）。
//    所以 Discord、館史、館友證、別人看到的、快取，自動都是預設句，不會露出誰選了什麼
//  玩家自己打的短字 {petName} 也走這張表（pet_name.js）：from 寫 petName、選項是 named
//  檢查在 tools/content/day/choice_check.cjs。純函式；表由畫面設定（跟 setStoryHolidayOf 同壹種做法）
// ================================================================
import { PET_FROM, PET_MARK, PET_NAMED, petFill, petNameOf } from "./pet_name.js";
const chObj = v => !!v && typeof v === "object" && !Array.isArray(v), chOwn = (o, k) => (chObj(o) && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);
export const isChoiceText = v => chObj(v) && typeof v.text === "string" && chObj(v.byChoice);
// 壹份內容裡的每壹句換成預設句，版本記進 book（鍵是預設句）。沒有這種寫法的部分原樣回傳，不複製
export function choiceFlat(v, book = {}) {
  if (isChoiceText(v)) { const t = petFill(v.text); book[t] = t === v.text ? v.byChoice : Object.assign({ "": v.text }, v.byChoice); return t; } // "" 是帶記號的預設句（沒有人的選項是空字串）
  if (typeof v === "string") { const t = petFill(v); if (t !== v) book[t] = { "": v }; return t; }
  if (Array.isArray(v)) { let out = v; v.forEach((x, i) => { const y = choiceFlat(x, book); if (y !== x) { if (out === v) out = v.slice(); out[i] = y; } }); return out; }
  if (!chObj(v)) return v; let out = v;
  for (const k of Object.keys(v)) { const y = choiceFlat(v[k], book); if (y !== v[k]) { if (out === v) out = Object.assign({}, v); out[k] = y; } } return out;
}
// 自己選了什麼（沒選過、id 對不上是 null）
export function choicePicked(P, from) {
  if (!chObj(P) || typeof from !== "string") return null; if (from === PET_FROM) return petNameOf(P) ? PET_NAMED : null; const r = chOwn(from.startsWith("s-") ? P.scenes : P.choices, from), k = chObj(r) ? r.pick : null; return typeof k === "string" && k ? k : null;
}
let CHOICE_BOOK = {};
export function setChoiceBook(book) { CHOICE_BOOK = chObj(book) ? book : {}; }
// 這句要顯示哪個版本：沒有版本、沒選過、選項改名了，都是原來那句
export function pickText(P, text, book = CHOICE_BOOK) {
  const by = typeof text === "string" ? chOwn(book, text) : undefined; if (!by) return text;
  const k = choicePicked(P, by.from), t = k && k !== "from" ? chOwn(by, k) : undefined, raw = typeof t === "string" && t ? t : chOwn(by, "") || text; return petFill(raw, petNameOf(P));
}
// 找出壹份內容裡的每壹處：[{ at 在哪, text, byChoice }]
export function choiceSpots(v, at = "", out = []) {
  if (isChoiceText(v)) out.push({ at, text: v.text, byChoice: v.byChoice }); else if (v && typeof v === "object") for (const k of Object.keys(v)) choiceSpots(v[k], at ? at + "." + k : k, out); return out;
}
// 檢查文字用：同壹份內容的每個版本（第壹份是預設，之後每份換壹個選項），都是平常的樣子（字串），原來的檢查直接能用。有記號的：第壹份是沒打的人看到的，之後放最長的字（字數照最長的算）
const LONGEST = "阿綠阿藍阿黃", hasMark = v => (typeof v === "string" ? v.includes(PET_MARK) : !!v && typeof v === "object" && Object.values(v).some(hasMark));
export function choiceVersions(v) {
  const spots = choiceSpots(v), n = Math.max(hasMark(v) || spots.length ? 1 : 0, ...spots.map(s => Object.keys(s.byChoice).filter(k => k !== "from").length)), fill = (s, i) => petFill(s, i < 0 ? "" : LONGEST), pick = (x, i) => {
    if (isChoiceText(x)) { const ks = Object.keys(x.byChoice).filter(k => k !== "from"); return fill(i < 0 || !ks.length ? x.text : x.byChoice[ks[Math.min(i, ks.length - 1)]], i); }
    if (typeof x === "string") return fill(x, i);
    if (Array.isArray(x)) return x.map(y => pick(y, i)); if (!chObj(x)) return x; return Object.fromEntries(Object.keys(x).map(k => [k, pick(x[k], i)])); };
  return n ? Array.from({ length: n + 1 }, (_, i) => pick(v, i - 1)) : [v];
}
