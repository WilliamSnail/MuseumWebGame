// ================================================================
//  拍賣收標的演出（12-24）：打開拍賣頁，伺服器說有成交，就演壹次木槌落下。拍到的畫飛去「我的收藏」，賣掉的變金幣飛去籌碼。
//    hitOf(通知的句子們, 收標結果)  演哪壹幅；hitShow(拍賣資料, 畫的圖, 歡呼)  演
//  通知只有句子（shared/casino/auction.js 的 wonLine、soldLine），用畫名對回收標結果，才知道是哪幅畫。
//  歡呼（掌聲、金粉）等木槌敲到才放；不能演的時候馬上放，跟以前壹樣。壹次演壹幅，其他的只有字。
//  離開拍賣頁就收。立體的部分在 fx/hammer_3d.js，有成交才載。
// ================================================================
import { CAS_AUC } from "../../../../shared/casino/auction.js";
import { bump, flyShow, seenOne } from "../../core/ui_got.js"; import { snd } from "../../core/ui_dom.js";

const head = (line, title) => line.split("{n}")[0].replace("{title}", () => title);
export function hitOf(notes, done) {
  const has = s => (notes || []).some(x => typeof x === "string" && x.startsWith(s)), list = (done || []).filter(x => x && x.price != null);
  for (const [kind, line] of [["won", CAS_AUC.wonLine], ["sold", CAS_AUC.soldLine]]) { const x = list.find(d => has(head(line, d.title))); if (x) return { kind, work: x.work, title: x.title }; }
  return null;
}
const HOME = { won: [".gb-collect"], sold: ["#st-chips"] };
export function hitShow(auc, artOf, cheer) {
  let told = false; const tell = () => { if (!told) { told = true; cheer(); } }, it = hitOf(auc && auc.notes, auc && auc.done);
  if (!it) { tell(); return Promise.resolve(); }
  it.svg = artOf ? artOf(it.work) : null;
  return flyShow(() => import("../../fx/hammer_3d.js"), (x, host) => x.hammerPlay(host, it, seenOne(HOME[it.kind]), () => { snd("stamp"); tell(); }, bump, () => !!document.querySelector(".gal-auction"))).then(tell);
}
