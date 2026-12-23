// ================================================================
//  九頂鴨舌帽的畫面這一半（決定 0223）：什麼時候看「做到了沒」、拿到時跳卡片。規則在 shared/social/caps.js。
//  什麼時候看：進大廳和大廳抓到 bankHall（ui_headline.js）、簽到之後（ui_signin.js 叫 ADDONS.capsTick）、
//    館友證打開和拿到賭場摘要（ui_pass.js）、銀行的資料換新和賭場讀到錢包（這支自己看，不用改銀行和賭場的檔）。
//  卡片用 ui_party.js 的 noticeCard。館友證那一區在 ui_pass.js，樣式在 css/panels/pass.css。
// ================================================================
import { capCheck, capStocks } from "../../../shared/social/caps.js";
import { passCaps } from "../../../shared/social/pass.js";
import { isFree, todayStr } from "../../../shared/core/logic.js";
import { NET } from "../core/net_firebase.js";
import { ADDONS, P, persist, showEvents } from "../core/ui_core.js"; import { UI, h } from "../core/ui_dom.js";
import { noticeCard } from "./ui_party.js";
import { itemArt, useNow } from "./ui_signin.js";

// 這次開著看到的最新資料（不存檔）。換日、換帳號就丟掉
let seen = { uid: null, day: "", meals: null, ate: null, stocks: null };
export function capsContext() {
  const day = todayStr(), uid = (NET.me && NET.me.id) || null;
  if (seen.day !== day || seen.uid !== uid) seen = { uid, day, meals: null, ate: null, stocks: null };
  return { day, meals: seen.meals, ate: seen.ate, stocks: seen.stocks };
}

// more：{ meals, ate, stocks } 只給剛從伺服器拿到的（舊的不要再塞一次）
export function capsTick(more = {}) {
  hookWallet();
  if (!P || isFree(P)) return;
  capsContext();
  if (more.stocks) seen.stocks = more.stocks;
  if (Number.isFinite(more.meals)) seen.meals = more.meals;
  if (Number.isFinite(more.ate)) seen.ate = more.ate;
  const ctx = capsContext(), before = JSON.stringify(P.caps), got = capCheck(P, ctx);
  if (got.length) { persist(); showEvents(got.flatMap(g => g.events)); card(got, ctx); } // showEvents：手作坊標「新」、存檔；"deed" 的解鎖它不另外跳提示
  else if (JSON.stringify(P.caps) !== before) persist();
}

// 剛拿到的帽子幾秒內又「拿到」壹次：是伺服器剛改過存檔，網頁重讀到還沒拿到的那份、又給了壹次（材料還是壹份），卡不跳第二張（12-24 餐車買餐時看到）
const carded = {};
function card(all, ctx) {
  const now = performance.now(), got = all.filter(g => !(now - carded[g.id] < 10000));
  got.forEach(g => { carded[g.id] = now; });
  if (!got.length) return;
  const list = passCaps(P, ctx).list.filter(x => got.some(g => g.id === x.id)), again = got.every(g => g.again);
  noticeCard({
    who: (again ? "又" : "") + (list.length === 1 ? "拿到壹頂帽子" : `拿到 ${list.length} 頂帽子`),
    sub: h("span", { class: "cap-got" }, list.map(x => h("span", { class: "cap-got-i" },
      h("span", { class: "sg-item-art", html: itemArt(x.id), "aria-hidden": "true" }),
      h("span", { class: "cap-got-t" }, h("b", null, x.name), h("span", null, x.desc), x.fx.length ? h("span", { class: "cap-fx" }, "在地下：" + x.fx.join("；")) : null))),
      h("span", { class: "cap-one" }, "每頂的材料只夠做壹隻。")),
    actions: [{ label: "去手作坊戴上", primary: true, run: () => useNow(list[0].id) }, { label: "知道了" }],
    ms: 120000, wait: !document.querySelector(".nb-casino"), // 賭場整間是壹個框：在餐車拿到的要當場蓋在上面，不然離開賭場才看得到（12-24）
  });
}

// 賭場讀到錢包（買完餐點也會）：錢包的 st.meals 是吃過幾種、st.ate 是總共幾份。包在 ADDONS.workPeek 外面；它比這支晚載入也沒關係，每次叫都看一下
function hookWallet() {
  const prev = ADDONS.workPeek;
  if (!prev || prev.caps) return;
  ADDONS.workPeek = w => { const st = (w && w.st) || {}; if (Number.isFinite(st.meals)) capsTick({ meals: st.meals, ate: st.ate }); return prev(w); };
  ADDONS.workPeek.caps = true;
}

// 銀行的資料換新（bank_hall.js 的 putHall 會換掉 UI.bankHall）：示範資料不算
let lastHall = null;
setInterval(() => {
  hookWallet();
  const v = UI.bankHall;
  if (!v || v === lastHall || v.demo || !P) return;
  lastHall = v;
  capsTick({ stocks: capStocks(v) });
}, 2000);

ADDONS.capsTick = capsTick;
