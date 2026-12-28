// ================================================================
//  德州賭神版：桌上多了什麼道具的事，就演什麼（翊文 12-26）。three.js 要演的時候才下載。
//    itemPic(k)／itemTurn(k)  桌邊的小圖、小卡裡慢慢轉的（都是從立體造型拍好的圖：tools/dev/shot/props.page.js）
//    itemFlip(slot)  道具列那壹格換東西：元宇宙眼鏡翻成後悔眼鏡，FLIP 毫秒，放在那格的小圖上面，演完自己拿掉。只有壹張長條小圖，沒有顯示卡也能演
//    itemFx(st, prev, v, draw)  ui_casino_holdem.js 每次收到新的樣子叫壹次：全桌看得到的（hi.pub）在那個人的座位前演；自己戴眼鏡看到的牌（hi.seen）演顯影；有人全下放壹個信封
//    hideSeen(st, v)  顯影還沒演完：先不把看到的牌翻出來，不然特效還沒開始就看到答案
//    ringKey(款式)  戴著的那壹款叫什麼：玉尾戒 "ring"，其他 "ring-款式"。itemPic、itemTurn、演出都用這個名字
//  不能洩底：別人用隱形眼鏡，伺服器這手打完才說；這裡也只有 seen、rest 是自己的時候才演隱形和後悔的動作。
//  剛坐下、重新整理：以前的事不重演。動不了（減少動態、沒有顯示卡、下載失敗）：直接看結果。
// ================================================================
import { h, motionOff } from "../../core/ui_dom.js";
import { newAllIn } from "./holdem_show.js";

const url = name => `${import.meta.env.BASE_URL}casino/${name}.webp`;
export const itemPic = k => () => h("img", { class: "hdi-pic", src: url("item-" + k), alt: "", width: 72, height: 72, draggable: "false" });
export const itemTurn = k => h("i", { class: "hdi-turn", "aria-hidden": "true", style: `background-image:url(${url("turn-" + k)})` });

export const FLIP = 420;
const FRAMES = 14; // flip-meta.webp 有幾格（tools/dev/shot/desk.models.js）
export function itemFlip(slot, { back = false, done = () => {} } = {}) { // slot：那格的圖外面那層（要能放絕對位置的東西）；back：反過來，後悔換回元宇宙
  const pic = slot && slot.querySelector(".hdi-pic"); if (!pic || motionOff() || document.hidden) { done(); return { stop() {} }; }
  const size = Math.min(pic.offsetWidth, pic.offsetHeight), left = pic.offsetLeft + (pic.offsetWidth - size) / 2, top = pic.offsetTop + (pic.offsetHeight - size) / 2; // 那格可能不是正方形：跟小圖壹樣放中間、不拉扁
  const el = h("span", { "aria-hidden": "true", style: `position:absolute;pointer-events:none;left:${left}px;top:${top}px;width:${size}px;height:${size}px;background:url(${url("flip-meta")}) 0 0/${FRAMES * 100}% 100% no-repeat` }), was = pic.style.visibility; let over = false;
  const end = () => { if (over) return; over = true; el.remove(); pic.style.visibility = was; done(); }; slot.append(el); pic.style.visibility = "hidden";
  const run = el.animate([{ backgroundPosition: "0 0" }, { backgroundPosition: "100% 0" }], { duration: FLIP, easing: `steps(${FRAMES}, jump-none)`, direction: back ? "reverse" : "normal", fill: "both" }); run.onfinish = run.oncancel = end; return { stop: end };
}

export const ringKey = style => (style && style !== "jade" ? "ring-" + style : "ring");

const SHORT = 5; // 剩不到幾秒：自己的動作和顯影都不演，直接給結果。別人的照演
const sameHand = (a, b) => !!a && !!b && a.pid === b.pid && a.hand === b.hand;
export const hideSeen = (st, v) => (v && v.hi && v.hi.seen && st.fxHide === v.hand ? Object.assign({}, v, { hi: Object.assign({}, v.hi, { seen: null }) }) : v);

let act = null, reveal = null; // 載入壹次就留著
const loadAct = () => act || (act = import("./holdem_act_3d.js").catch(e => { act = null; throw e; }));
const loadReveal = () => reveal || (reveal = import("./holdem_reveal.js").catch(e => { reveal = null; throw e; }));

// 比上壹個樣子多了什麼：fresh 全桌看得到的、seen 我剛看到的牌、rest 我剛戴後悔眼鏡。沒有要演的回 null
export function itemNews(prev, v) {
  if (!sameHand(prev, v) || !prev.hi || !v.hi) return null;
  const was = prev.hi, now = v.hi, fresh = (now.pub || []).slice((was.pub || []).length);
  const seen = now.seen && !(was.seen && was.seen.to === now.seen.to && was.seen.kind === now.seen.kind) ? now.seen : null, rest = !!now.rest && !was.rest;
  fresh.push(...newAllIn(prev, v).map(uid => ({ k: "letter", uid }))); // 全下：放壹個信封。只是動作，籌碼照樣推出去
  return fresh.length || seen || rest ? { fresh, seen, rest } : null;
}
// 轉戒指、看錶的時候，這個人還戴著的另壹樣：兩樣都畫在同壹隻手上。只戴壹樣就是 null
export function alsoWorn(v, k, uid) { const s = v.seats.find(x => x.uid === uid) || {}; return !k.startsWith("ring") || !s.watch ? null : k === ringKey(s.watch) ? ringKey(s.worn) : ringKey(s.watch); }
export function itemFx(st, prev, v, draw) {
  if (!v.hi || motionOff() || document.hidden) return;
  if (!st.fxReady) { st.fxReady = true; setTimeout(() => { if (st.m.layer.isConnected) loadAct().then(m => m.prepItems([...[v.hi.wear, v.hi.watch].filter(Boolean).map(ringKey), ...(v.radio ? ["radio"] : []), ...((v.hi.have && v.hi.have.meta) || v.seats.some(s => s.lit) ? ["meta"] : [])])).then(loadReveal).catch(() => { /* 沒準備好：用的時候再做 */ }); }, 2500); }
  const news = itemNews(prev, v), me = v.seats.find(s => s.me); if (!news) return;
  const seat = uid => [...st.m.surface.querySelectorAll(".seats-seat")].find(e => e.dataset.uid === uid);
  const rush = !!v.deadline && v.deadline - v.now < SHORT * 1000, { fresh, seen, rest } = { ...news, ...(rush ? { fresh: news.fresh.filter(e => !me || e.uid !== me.uid), seen: null, rest: false } : {}) };
  if (seen) st.fxHide = v.hand;
  const show = (k, uid) => loadAct().then(m => new Promise(done => { const from = st.m.layer.isConnected && seat(uid); if (from) m.playItem(st.m.surface, { k, also: alsoWorn(v, k, uid), from, mine: !!me && uid === me.uid, done }); else done(); }));
  requestAnimationFrame(async () => { // 等桌子先畫好
    try {
      const jobs = fresh.filter(e => !(seen && me && e.uid === me.uid && e.k === "us")).map(e => show(e.k === "ring" || e.k === "watch" ? ringKey(e.style) : e.k, e.uid)); if (rest && me) jobs.push(show("regret", me.uid));
      jobs.forEach(j => j.catch(() => { /* 演不了就不演 */ }));
      if (seen && me) { const eyes = loadReveal(); await show(seen.kind, me.uid).catch(() => {}); await look(st, v, seen, await eyes); }
    } catch (e) { /* 下載失敗：直接看結果 */ } finally { if (seen && st.fxHide === v.hand) { st.fxHide = null; if (st.m.layer.isConnected) draw(); } }
  });
}
// 自己看到的那張（隱形的是兩張）：從對手蓋著的牌飛出來
const look = (st, v, seen, { revealCards }) => new Promise(done => {
  const o = [...st.m.surface.querySelectorAll(".seats-seat")].find(e => e.dataset.uid === seen.to), backs = o ? [...o.querySelectorAll(".seats-cards .cas-card")] : [], who = v.seats.find(s => s.uid === seen.to);
  const cards = seen.cards || [seen.card], from = seen.cards ? backs.slice(0, cards.length) : [backs[seen.idx]]; if (!st.view || st.view.hand !== v.hand || from.length !== cards.length || from.some(x => !x)) { done(); return; }
  revealCards(st.m.surface, { kind: seen.kind, from, cards, title: `${who ? who.nick : "對手"} 的底牌`, keep: st.m.surface.querySelector(".hd-clock"), done });
});
