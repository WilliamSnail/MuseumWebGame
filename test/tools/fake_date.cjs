// 把「現在」撥到以後再跑測試（12-24）：node test/run_all.cjs --date 2026-12-28 會用 --require 先載入這支。只動 Node 裡的 Date，不動電腦的時鐘。
// 抓的是「今天綠、到了那天自己變紅」的測試：寫死的年份、照今天的日期看真的內容的檢查。
// vm 裡（test/load_shared.cjs 載 shared/ 用的）有自己的 Date，所以 createContext 也要一起換。
// construct 要把 sub（真正被 new 的那個）傳下去：不傳的話，測試自己寫的 class extends Date 會變回普通的 Date，改過的方法不見（12-26）。
"use strict";
const SRC = off => `(() => {
  const D = Date, real = D.now.bind(D); D.now = () => real() + ${off};
  globalThis.Date = new Proxy(D, { construct: (t, a, sub) => Reflect.construct(t, a.length ? a : [real() + ${off}], sub), apply: () => new D(real() + ${off}).toString() });
  D.prototype.constructor = globalThis.Date;
})()`;
const off = Number(process.env.TEST_DATE_OFFSET) || 0;
if (off) {
  const vm = require("vm"), make = vm.createContext;
  vm.runInThisContext(SRC(off));
  vm.createContext = (...a) => { const c = make(...a); vm.runInContext(SRC(off), c); return c; };
}
module.exports = { SRC };
