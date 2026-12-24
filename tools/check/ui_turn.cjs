// 館友證換頁有沒有從開頭看起（12-24）。ui:reach 在兩種手機大小（p360、p375）多量這一項，有問題會擋。
//   換頁：先把封面捲到最底，點「看全部」或頁籤，新的一頁開頭要剛好在頁籤下面。
//   同一頁重畫：留在原來的地方（再按一次目前的頁籤，會照原樣重畫）。
//   從隨身物點進來：裝備那段要在畫面裡，標題不能被頁籤蓋住。
"use strict";
const SIZES = ["p360", "p375"], SCREEN = "pass", GAP = 44; // 正常是 38：留給那一段的牌子
const TURN = `(async () => {
  const bad = [], $ = q => document.querySelector(".nb-pass " + q), all = q => [...document.querySelectorAll(".nb-pass " + q)], rest = () => new Promise(r => setTimeout(r, 250));
  const box = () => [$(".ps-layout"), $(".ps-body")].find(e => e && /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 8);
  const home = async () => { all(".nb-tab")[0].click(); await rest(); const b = box(); if (b) b.scrollTop = 9999; return b ? b.scrollTop : 0; };
  const gap = () => Math.round($(".ps-body").firstElementChild.getBoundingClientRect().top - $(".nb-tabs").getBoundingClientRect().bottom);
  const look = who => { const g = gap(); if (g < -2 || g > ${GAP}) bad.push(who + "：開頭離頁籤 " + g); };
  if (!$(".ps-layout")) return ["館友證沒打開"];
  if (!(await home())) bad.push("封面捲不動，量不到");
  const tiles = all(".ps-tile").length, tabs = all(".nb-tab").length; if (!tiles || tabs < 2) bad.push("找不到「看全部」或頁籤");
  for (let i = 0; i < tiles; i++) { await home(); const t = all(".ps-tile")[i], n = t.innerText.trim().split(/\\s/)[0]; t.click(); await rest(); look("看全部・" + n); }
  for (let i = 1; i < tabs; i++) { await home(); const t = all(".nb-tab")[i], n = t.innerText.trim(); t.click(); await rest(); look("頁籤・" + n); }
  await home(); { const b = box(), y = b ? b.scrollTop = Math.round(b.scrollTop / 2) : 0; all(".nb-tab.on")[0].click(); await rest(); const c = box(); if (Math.abs((c ? c.scrollTop : 0) - y) > 2) bad.push("同一頁重畫：" + y + " 變 " + (c ? c.scrollTop : 0)); }
  await home(); { const g = $(".ps-slot"); if (!g) bad.push("找不到隨身物"); else { g.click(); await rest(); const e = $(".pv-seats, .ps-body .shp-list, .ps-body .pv-gear"), s = e && (e.closest(".sp-sec") || e), h = s && (s.querySelector("h3") || s); if (!h) bad.push("隨身物：找不到裝備那段"); else { const r = h.getBoundingClientRect(), t = $(".nb-tabs").getBoundingClientRect().bottom; if (r.top < t - 2 || r.top > innerHeight - 60) bad.push("隨身物：裝備那段的標題在 " + Math.round(r.top) + "，頁籤底 " + Math.round(t)); } } }
  await home(); const b = box(); if (b) b.scrollTop = 0;
  return bad;
})()`;
module.exports = { SIZES, SCREEN, TURN };
