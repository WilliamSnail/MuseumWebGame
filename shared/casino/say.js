// ================================================================
//  經理人的話（翊文 12-07 答的四題；規劃 docs/規劃/經濟/基金周邊規劃.md 第二節）
//  經理人（有基金帳戶的人）可以寫壹句話，顯示在基金明細小檔案的下面。這是「玩家寫的字」：
//   1. 字數上限 NUM.casino.copy.sayMax（40 字，照字數不是位元組）；超過就退回，不幫忙截。
//   2. 隨時可以改，但留改動紀錄：只記「什麼時候、幾個字」，不留舊的字（舊的字留著等於留下不妥的話）。
//   3. 不過濾（髒話、網址、別人的名字、「快買」都不擋）。顯示時壹律當純文字，這是安全底線，不是過濾：
//      這裡只拿掉換行和看不見的控制字元（包含會把字倒過來顯示的方向字元），讓壹句話真的只有壹行。
//   4. 沒有檢舉鈕，只有翊文能清掉（固定動作 fund-say-clear，會寫的那種，翊文要求才按）。
//  存在帶單帳戶 w.cp.lead.say ＝ { text, at 毫秒, n 改過幾次, log: 最近 10 次 [{ at, len, x? }]（x ＝ 館方清掉的） }。
//  公開的快照（casCopySnap）只帶 { text, at, n }。純函式：不碰畫面、不碰錢。
// ================================================================
import { NUM } from "../core/config.js";
import { casFill } from "./core.js";
import { CAS_SAY } from "./copy_text.js";

const BIDI = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]+/g; // 換行、控制字元、零寬字、方向字元
const sayBox = x => !!x && typeof x === "object" && !Array.isArray(x);
const sayN = v => (Number.isFinite(+v) && +v > 0 ? Math.floor(+v) : 0);
export const casSayMax = () => Math.max(1, sayN(NUM.casino.copy.sayMax) || 40);
// 壹句話：控制字元換成空白、連續空白縮成壹個、去頭尾空白
export const casSayClean = text => String(text == null ? "" : text).replace(BIDI, " ").replace(/ {2,}/g, " ").trim();
export const casSayLen = text => Array.from(String(text || "")).length;

function sayOf(L) {
  const s = sayBox(L.say) ? L.say : {};
  L.say = { text: Array.from(casSayClean(s.text)).slice(0, casSayMax()).join(""), at: sayN(s.at), n: sayN(s.n),
    log: (Array.isArray(s.log) ? s.log : []).filter(sayBox).map(e => Object.assign({ at: sayN(e.at), len: sayN(e.len) }, e.x ? { x: 1 } : null)).slice(-10) };
  return L.say;
}
const sayLog = (S, at, len, x) => { S.n += 1; S.at = at; S.log.push(Object.assign({ at, len }, x ? { x: 1 } : null)); S.log = S.log.slice(-10); };

// 寫（或換、或清空）壹句話。t：現在（毫秒）
export function casSaySet(w, text, t) {
  const L = sayBox(w && w.cp) && sayBox(w.cp.lead) ? w.cp.lead : null;
  if (!L) return { ok: false, reason: CAS_SAY.noLead };
  const S = sayOf(L), s = casSayClean(text), len = casSayLen(s);
  if (len > casSayMax()) return { ok: false, reason: casFill(CAS_SAY.long, { n: casSayMax() }) };
  if (s === S.text) return { ok: false, reason: CAS_SAY.same };
  S.text = s; sayLog(S, sayN(t), len, false);
  return { ok: true, lines: [s ? CAS_SAY.set : CAS_SAY.off] };
}
// 館方清掉（固定動作 fund-say-clear 用）：寫過才算數；留壹筆紀錄（x ＝ 館方清的）
export function casSayClear(w, t) {
  const L = sayBox(w && w.cp) && sayBox(w.cp.lead) ? w.cp.lead : null;
  if (!L) return { ok: false, reason: CAS_SAY.noLead };
  const S = sayOf(L);
  if (!S.text) return { ok: false, reason: CAS_SAY.empty };
  S.text = ""; sayLog(S, sayN(t), 0, true);
  return { ok: true };
}
// 給快照的（公開）：沒寫就是 null
export function casSayPub(L) {
  if (!sayBox(L)) return null;
  const S = sayOf(L);
  return S.text ? { text: S.text, at: S.at, n: S.n } : null;
}
// 給經理人自己的畫面：就算沒寫也要有（要畫輸入框和「改過幾次」）
export function casSayView(L) {
  if (!sayBox(L)) return null;
  const S = sayOf(L);
  return { text: S.text, at: S.at, n: S.n, log: S.log.map(e => Object.assign({}, e)), max: casSayMax() };
}
