// 莊家文件瘦身（決定 0251）：house.stk.tw／us 的每分鐘價 ser、past，存之前打包成字串（serZ、pastZ），讀進來馬上解開。無損。
// 一支的價 ＝ 以分為單位、只記跟前一分鐘差多少（36 進位，逗號分開；沒變的那一分鐘是空的）。不是整數分、中間有空格的那一支照原樣放，不四捨五入。
// ⚠ 解開的函式和它在 functions/casino/core.js 的呼叫不准刪：莊家裡已經是打包的，沒有它就看不到價（test/stock/stk_pack.test.cjs 擋）
import { NUM } from "../core/config.js";

const pkBox = o => !!o && typeof o === "object" && !Array.isArray(o);
const pkMap = (o, f) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, f(v)]));
function pkEnc(a) {
  if (!Array.isArray(a)) return a;
  let last = 0; const out = [];
  for (let i = 0; i < a.length; i++) {
    const c = Math.round(a[i] * 100);
    if (typeof a[i] !== "number" || !Number.isSafeInteger(c) || !Number.isSafeInteger(c - last) || c / 100 !== a[i]) return a; // 差值超過安全整數的（要很大的價才會）也照原樣
    out.push(i && c === last ? "" : (c - last).toString(36)); last = c;
  }
  return out.join(",");
}
function pkDec(s) {
  if (typeof s !== "string") return s;
  if (!s) return [];
  let c = 0;
  return s.split(",").map(d => { if (d) c += parseInt(d, 36); return c / 100; });
}
const KEYS = [["ser", "serZ", pkEnc, pkDec], ["past", "pastZ", d => (pkBox(d) ? pkMap(d, pkEnc) : d), d => (pkBox(d) ? pkMap(d, pkDec) : d)]];

// 回傳要存的莊家：打包過的複本，傳進來的不動。開關 NUM.casino.stock.packHouse 關著就原樣回傳
export function casStkPack(house) {
  if (!NUM.casino.stock.packHouse || !house || !pkBox(house.stk)) return house;
  const stk = Object.assign({}, house.stk);
  for (const mk of ["tw", "us"]) {
    if (!pkBox(stk[mk])) continue;
    const T = Object.assign({}, stk[mk]);
    for (const [k, z, enc] of KEYS) {
      if (!pkBox(T[k]) || !Object.keys(T[k]).length) continue;
      T[z] = JSON.stringify({ d: T.day, v: pkMap(T[k], enc) });
      delete T[k];
    }
    stk[mk] = T;
  }
  return Object.assign({}, house, { stk });
}
// 就地解開。壹定要能重複叫。ser 已經有東西（舊程式寫過）就用它、丟掉打包的；打包時的日子跟現在對不上（舊程式換過日）也丟掉
export function casStkUnpack(house) {
  if (!house || !pkBox(house.stk)) return house;
  for (const mk of ["tw", "us"]) {
    const T = house.stk[mk];
    if (!pkBox(T)) continue;
    for (const [k, z, , dec] of KEYS) {
      if (typeof T[z] !== "string") continue;
      if (!pkBox(T[k]) || !Object.keys(T[k]).length) {
        const o = JSON.parse(T[z]);
        if (o.d === T.day) T[k] = pkMap(o.v, dec);
      }
      delete T[z];
    }
  }
  return house;
}
