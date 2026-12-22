// ================================================================
//  幕的畫面（12-18 翊文「都照建議」：連三天的三幕；規則 shared/story/scenes.js，內容在每日檔的 scene）
//  - 進館時 storyTick 叫 sceneTick(lib)：有該演的就蓋壹層全畫面，壹句壹句點下去；演完才關（不會錯過）。
//  - 圖書館書櫃的館藏多壹張「幕」：演過的重看、過了 until 沒演的也從這裡演（ADDONS.sceneCard）。
//  - 名牌：plateNick() 給自己的名牌用（空了回 ""）；只在自己的畫面。
//  - show: "glass" 那句：美術之後換成抬頭看到的玻璃（現在是壹塊框，裡面寫館友名）。
// ================================================================
import { isFree, todayStr } from "../../../shared/core/logic.js";
import { pickText } from "../../../shared/story/choice.js";
import { finishScene, plateName, sceneAskStep, sceneById, sceneMarks, sceneNext, sceneShelf } from "../../../shared/story/scenes.js";
import { NET } from "../core/net_firebase.js";
import { ADDONS, P, persist, ptNode, rerender } from "../core/ui_core.js";
import { UI, btn, h, snd } from "../core/ui_dom.js";
import { openLookUp } from "./ui_lookup.js";
import { bookBack } from "../core/ui_room.js";
import { nodCard, sceneFx } from "./ui_scene_fx.js";

// 館友名：登入的暱稱；沒登入就寫「你」
const myNick = () => (UI.net && NET.me && NET.me.nick) || "";
export function plateNick(nick) { return P && !isFree(P) ? plateName(P, nick) : nick; }
const fillName = t => t.split("{name}").join(myNick() || "你");

let playing = false;
let devLib = null; // 開發版 #scene 用的假內容（debug_boot.js）
export function setSceneDevLib(l) { devLib = l; }
// 演壹幕：回傳 Promise，演完才 resolve。replay ＝從圖書館點開重看（照樣壹句壹句，但不改存檔）
export function playScene(lib, s) {
  if (playing || !s) return Promise.resolve();
  playing = true;
  return new Promise(res => {
    const body = h("div", { class: "scene-body", "aria-live": "polite" }), foot = h("div", { class: "scene-foot" });
    const card = h("div", { class: "scene-card" }, body, foot);
    const layer = h("div", { class: "scene-layer" + (s.dream ? " scene-dream" : ""), role: "dialog", "aria-label": s.title || "幕" }, card);
    document.body.append(layer);
    let i = 0, pick = "";
    const presses = {};
    const say = (t, cls) => { const p = h("p", { class: "scene-line" + (cls ? " " + cls : "") }, ptNode(fillName(pickText(P, t)))); body.append(p); p.scrollIntoView({ block: "end" }); return p; };
    // 抬頭看到的玻璃：上面冷白、有條縫、蹲著的人只有剪影；我們的暖光從下面照亮他。名牌貼在玻璃左邊（館友名）
    const glass = pencil => body.append(h("div", { class: "scene-glass", role: "img", "aria-label": pencil ? "玻璃，上面用鉛筆寫著名字" : "玻璃，有人蹲在上面，名牌貼在玻璃上" },
      h("div", { class: "sg-pane", html: glassSvg(!pencil) }),
      pencil ? h("div", { class: "sg-pen" }, h("b", null, myNick() || "你")) : h("div", { class: "sg-plate" }, h("b", null, myNick() || "你"))));
    const end = () => {
      const r = finishScene(P, lib, s.id, pick, todayStr());
      if (r.ok && !r.replay) { persist(); rerender(); }
      layer.remove(); playing = false; res(r);
    };
    const next = () => {
      foot.replaceChildren();
      if (i >= s.beats.length) { foot.append(btn("闔上", end, "primary")); return; }
      const b = s.beats[i++];
      if (b.text) {
        say(b.text, b.show ? "scene-show-" + b.show : "");
        if (b.show === "glass" || b.show === "pencil") { // 有圖就全畫面抬頭（ui_lookup.js），沒有圖才用小玻璃；pencil＝空玻璃、鉛筆寫名字
          const pen = b.show === "pencil";
          openLookUp(myNick(), pen ? "pencil" : "tag").then(shown => { if (!shown) glass(pen); foot.append(btn("……", next, "primary")); });
          return;
        }
        if (b.show) sceneFx(b.show, layer);
        foot.append(btn("……", next, "primary"));
        return;
      }
      // 問題：按了 again 的選項只出那句、再問；按到第 max 次等於按最後壹個
      const ask = h("div", { class: "scene-ask" }, b.ask.map((o, k) => btn(o.label, () => {
        presses[k] = (presses[k] || 0) + 1;
        const st = sceneAskStep(b.ask, k, presses[k]);
        snd("click");
        if (st.next === "again") { say(st.line, "scene-again"); return; }
        if (b.record) pick = st.label;
        say(`［${st.label}］`, "scene-picked");
        ask.querySelectorAll("button").forEach(x => { x.disabled = true; });
        nodCard(card, st.label, st.line ? () => { say(st.line); foot.replaceChildren(btn("……", next, "primary")); } : next); // after：先多出壹句，再往下
      }, "ghost")));
      foot.append(ask);
    };
    next();
  });
}

// storyTick 叫：有該演的就演（標題畫面、自動截圖、開發版 #畫面 不跳）
export function sceneTick(lib) {
  if (playing || !P || isFree(P) || UI.screen === "title") return;
  const autoShot = (typeof navigator !== "undefined" && navigator.webdriver) || (import.meta.env.DEV && !!location.hash);
  if (autoShot) return;
  const L = devLib || lib, s = sceneNext(P, L, todayStr());
  if (s) playScene(L, s);
}

// 圖書館書櫃館藏上的那張「幕」（沒有幕就不放）
export function sceneCard(lib0, reader) {
  const lib = devLib || lib0;
  if (!P || isFree(P)) return null;
  const list = sceneShelf(P, lib, todayStr());
  if (!list.length) return null;
  const done = list.filter(x => x.done).length;
  const card = h("button", { type: "button", class: "uk-feature scene-feature", "aria-label": `幕，演過 ${done}／${list.length}` },
    h("span", { class: "uk-f-cover scene-cover" }, h("span", { class: "uk-f-t" }, "幕")),
    h("span", { class: "uk-f-body" }, h("b", null, "幕"), h("span", { class: "uk-f-n" }, `演過 ${done}／${list.length}`), h("span", { class: "uk-f-s" }, "那幾天發生的事，照順序。")),
    h("span", { class: "uk-f-go" }, "翻開"));
  const open = () => {
    const rows = sceneShelf(P, lib, todayStr()).map(x => h("li", null,
      h("span", null, `${x.date.slice(5).split("-").join("/")}`), h("b", null, x.title || "幕"),
      x.pick ? h("small", null, `你按了：${x.pick}`) : null,
      x.open ? btn(x.done ? "再看壹次" : "演", async () => { await playScene(lib, sceneById(lib, todayStr(), x.id)); open(); }, "small") : h("small", null, "前壹幕演完才有")));
    reader.replaceChildren(h("div", { class: "book scene-list" }, bookBack(reader), h("h2", { class: "book-title" }, "幕"), h("ol", { class: "scene-rows" }, rows)));
  };
  card.addEventListener("click", () => { card.classList.add("on"); snd("eerie", 1); open(); });
  return card;
}
// 玻璃的畫面（沒有字、沒有人臉，只有剪影）
const glassSvg = man => GLASS_SVG.split("<!--man-->").map((p, i) => (i === 1 && !man ? "" : p)).join("");
const GLASS_SVG = '<svg viewBox="0 0 320 200" aria-hidden="true"><defs><linearGradient id="sgc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E6EEF6"/><stop offset="1" stop-color="#AFC2D2"/></linearGradient><radialGradient id="sgw" cx=".28" cy=".95" r=".7"><stop offset="0" stop-color="#F0B060" stop-opacity=".75"/><stop offset="1" stop-color="#F0B060" stop-opacity="0"/></radialGradient></defs><ellipse cx="160" cy="100" rx="150" ry="92" fill="#2B2320"/><ellipse cx="160" cy="100" rx="140" ry="82" fill="url(#sgc)"/><!--man--><ellipse cx="108" cy="68" rx="20" ry="20" fill="#4A403C"/><path d="M82 84 Q70 150 96 176 L196 176 Q200 120 150 98 Q116 84 82 84Z" fill="#413836"/><ellipse cx="108" cy="72" rx="12" ry="14" fill="#8A6244" opacity=".8"/><!--man--><path d="M180 40 L200 90 L190 96 L212 160" stroke="#2A2A30" stroke-width="3" fill="none"/><ellipse cx="160" cy="100" rx="140" ry="82" fill="url(#sgw)"/></svg>';
// 名牌空了：留一塊空白，下面有一條虛線（只在自己畫面）
export function plateNode(nick) { const n = plateNick(nick); return n ? n : h("span", { class: "plate-blank", "aria-label": "名牌是空的" }, "　　　"); }
// 值班欄：照過 2/6 帽子那幕就有自己的名字和缺一角的方章
export function dutyNode() {
  const m = P && !isFree(P) ? sceneMarks(P) : null;
  const n = myNick();
  return m && m.duty && n ? h("small", { class: "duty-line" }, "值班欄　", h("b", null, n), h("i", { class: "duty-seal", "aria-hidden": "true" })) : null;
}
ADDONS.plateNode = plateNode; ADDONS.dutyNode = dutyNode;
ADDONS.plateNick = plateNick;
ADDONS.sceneMarks = () => (P && !isFree(P) ? sceneMarks(P) : { blank: false, duty: false });
