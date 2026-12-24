// ================================================================
//  展廳共用的零件（12-23 整間重排）：牆、展台、收藏櫃、羊皮紙卡、整頁的說明卡。
//  常設展、本週特展（hall_ui.js）和館友的展廳（hall_visit.js）是同壹間房間的三種樣子，都用這裡的零件排。
//  這裡只畫，不改存檔；要做什麼由叫的人傳進來。樣式在 css/rooms/hall.css（字首 xh-）。
// ================================================================
import { ART } from "../../core/art.js";
import { itemTitle, miniLayer, closeOnOutside, go } from "../../core/ui_core.js";
import { UI, btn, h, icon } from "../../core/ui_dom.js";
import { roomHead } from "../../core/ui_room.js";
import { collectionStrip, stripStatFilters, stripStatSorts } from "../../core/ui_strip.js";

// ---------- 標題列：右邊壹排頁籤和按鈕。o：{ t 字, s 手機的短字, ic 圖示, img 畫的圖示, tab 是頁籤（換展覽）, on 選中, run } ----------
// 頁籤是牌子：沒選的木牌、選好的亮銅牌加壹個往下指的角；別的按鈕是皮牌，不會跟頁籤搞混
export const hallTab = o => h("button", { type: "button", class: "xh-tab" + (o.tab ? " pick" : "") + (o.on ? " on" : ""), "aria-pressed": o.tab ? String(!!o.on) : null, "aria-label": o.t, onClick: o.run },
  o.img ? h("img", { src: o.img, alt: "", draggable: "false" }) : icon(o.ic), h("span", { class: "xh-tw" }, o.t), h("span", { class: "xh-ts", "aria-hidden": "true" }, o.s || o.t));
export const wingTabs = cur => [
  hallTab({ t: "常設展", img: "/lobby/nav-hall.webp", tab: true, on: cur === "main", run: () => go("hall", {}, { action: false }) }),
  hallTab({ t: "本週特展", img: "/lobby/nav-today.webp", tab: true, on: cur === "week", run: () => go("hall", { week: true }, { action: false }) }),
];
export function hallShell(root, title, tabs, cls, ...body) {
  root.classList.add("gal", "xh", ...cls.split(" ").filter(Boolean));
  const head = roomHead(title, "");
  head.append(h("div", { class: "xh-tabs" }, tabs));
  root.append(head, h("div", { class: "xh-body" }, body));
}

// ---------- 牆 ----------
export const scoreBadge = (n, foot, label = "評分") => h("div", { class: "xh-score" }, h("small", null, label), h("b", null, String(n)), h("span", null, foot));
// 中間的主題：掛起來的（on）是金色大旗，還沒有的是壹塊虛線框
export const flag = o => h("div", { class: "xh-flag" + (o.on ? " on" : "") }, h("small", null, o.tag), h("h2", null, o.name), o.text ? h("p", null, o.text) : null);
// frame：掛上的是哪壹種畫框（限定收藏的 id；沒有就是原本的框）
export const picture = o => h(o.run ? "button" : "div", { type: o.run ? "button" : null, class: "xh-pic" + (ART.artFrame(o.frame) ? " orn" : ""), style: ART.artFrame(o.frame) ? { "--fr": `url(${ART.artFrame(o.frame)})` } : null, "aria-label": o.run ? `看畫：${o.title}` : null, title: o.title, onClick: o.run || null },
  h("i", { html: o.html || "", "aria-hidden": "true" }), h("span", null, o.title), o.foot ? h("small", null, o.foot) : null);
export const paper = (title, foot, run) => h("button", { type: "button", class: "xh-paper", onClick: run }, h("b", null, title), h("span", null, foot));
export function hallWall({ badge, plates, mid, pics, room, bar }) {
  return h("section", { class: "xh-wall", "aria-label": "展廳的牆" },
    h("div", { class: "xh-up" }, h("div", { class: "xh-left" }, badge, plates && plates.length ? h("div", { class: "xh-plates" }, plates) : null), h("div", { class: "xh-mid" }, mid), h("div", { class: "xh-pics" }, pics)),
    room, bar || null);
}

// ---------- 展台。it：{ html, title, sub, tip } 或 null（空的）；acts：作品右邊的圓鈕 ----------
// 沒取名的作品，名字最後都是「佩佩」：名牌放不下就先收後面的括號（失敗作；高的電腦畫面第二行也有寫），再收這兩個字，再收「的」，才看得到不壹樣的那幾個字（多寬才收寫在 hall.css；館友自己取的名字不要經過這裡）
export const plateText = t => { const k = t.lastIndexOf("佩佩"); if (k <= 0) return t; const far = k > 4 ? " far" : "", d = t.slice(0, k).lastIndexOf("的"); return [d > 0 ? [t.slice(0, d), h("span", { class: "xh-of" + far }, "的"), t.slice(d + 1, k)] : t.slice(0, k), h("span", { class: "xh-tail" + far }, "佩佩"), t.length > k + 2 ? h("span", { class: "xh-ext" }, t.slice(k + 2)) : null]; };
// deco 是寶箱的話：整座換成打開的箱子，後面壹張、前面壹張，作品坐在中間；it.lie：躺平的很矮，坐淺壹點才不會被前板遮到臉；it.soft：抱枕，坐深壹點底邊才不會浮在箱口上
export function hallPed(i, it, o = {}) {
  const box = ART.standBox(o.deco), half = k => (box ? h("img", { class: "xh-bx " + k, src: `${box}-${k}.webp`, alt: "", draggable: "false" }) : null);
  return h("div", { class: "xh-p" + (it ? " full" : " none") + (box ? " box" + (it && it.lie ? " lie" : it && it.soft ? " soft" : "") : "") + (o.cls ? " " + o.cls : ""), "aria-label": it ? `展台 ${i + 1}：${it.name}` : `展台 ${i + 1}：空的` },
    h("div", { class: "xh-lamp", "aria-hidden": "true" }),
    it ? h("div", { class: "xh-a", html: it.html }) : h("div", { class: "xh-a", "aria-hidden": "true" }, o.friend ? null : h("span", { class: "xh-plus" }, "＋")),
    h("div", { class: "xh-b" }, half("back"), o.deco && !box ? h("div", { class: "xh-deco", html: ART.standDeco(o.deco), "aria-hidden": "true" }) : null), box ? h("div", { class: "xh-bf" }, half("front")) : null,
    it ? h("div", { class: "xh-l", title: it.tip || it.name }, h("b", null, it.title), h("span", null, it.sub)) : h("div", { class: "xh-l" }, h("b", null, "空展台"), o.friend ? null : h("span", null, "點這裡挑")),
    it && o.acts ? h("div", { class: "xh-t" }, o.acts) : null);
}
export const hallRow = els => h("div", { class: "xh-row", style: { "--n": String(els.length) } }, els);

// ---------- 收藏櫃：就在展台下面。用公用的收藏列（core/ui_strip.js），頁籤、捲到哪、篩選開著沒，擺完重畫還在 ----------
// o：{ used(item) 已經擺出來（排最後）, no(item) 這裡不能放, hint, only 只看合某個主題的（ui_strip.js） }
const KEEP = { tab: "pepe", x: 0, more: false, only: "" };
const TABS = ["pepe", "failed", "pillow", "repaired"];
export function shelf(o) {
  if ((o.only ? o.only.label : "") !== KEEP.only) { KEEP.only = o.only ? o.only.label : ""; KEEP.x = 0; } // 換主題：從頭看起
  const strip = collectionStrip({ tabs: TABS, start: KEEP.tab, title: "你的收藏", hint: o.hint, drag: true, last: it => o.used(it) || !!(o.no && o.no(it)), only: o.only, filters: stripStatFilters(), sorts: stripStatSorts(), filterKey: "hall",
    meta: it => { const used = o.used(it), no = !used && o.no && o.no(it); return h("span", { class: "xh-i-t" + (used ? " used" : no ? " no" : "") }, used ? "展出中" : no ? "不能放" : it.kind === "pillow" ? itemTitle(it) : it.pick.心情); } });
  const box = h("section", { class: "xh-shelf" + (KEEP.more ? " more" : ""), "aria-label": "你的收藏" }, strip,
    h("button", { type: "button", class: "xh-sift", "aria-expanded": String(KEEP.more), onClick: e => { KEEP.more = box.classList.toggle("more"); e.currentTarget.setAttribute("aria-expanded", String(KEEP.more)); } }, "篩選 ", h("i", { "aria-hidden": "true" }, "▾")));
  const line = strip.querySelector(".strip");
  line.addEventListener("scroll", () => { KEEP.x = line.scrollLeft; }, { passive: true });
  strip.addEventListener("click", e => {
    if (!e.target.closest(".strip-head")) return;
    const i = [...strip.querySelectorAll(".strip-head .seg:not(.strip-sort) .seg-btn")].findIndex(b => b.classList.contains("on"));
    if (TABS[i]) KEEP.tab = TABS[i];
  });
  const x = KEEP.x;
  if (x) requestAnimationFrame(() => { line.scrollLeft = x; });
  return box;
}

// ---------- 羊皮紙卡、整頁的說明卡 ----------
export const card = (cls, ...kids) => h("section", { class: "xh-card " + cls }, kids);
export const say = (text, who, gain, cls) => h("div", { class: "xh-say" + (cls ? " " + cls : "") }, h("p", null, text), h("small", null, h("span", null, who), gain ? h("em", null, gain) : null));
// 換壹個就關掉舊的；離開展廳也關
let open = null;
export function sheet(title, ...kids) {
  if (open) open.close();
  const m = miniLayer(title, "");
  m.layer.classList.add("xh-over"); m.card.classList.add("xh-sheet");
  m.card.querySelector(".sub").remove();
  const body = h("div", { class: "xh-sheet-b" }, kids);
  m.card.append(body, h("div", { class: "xh-sheet-f" }, btn("關起來", () => m.close(), "primary")));
  closeOnOutside(m);
  const close0 = m.close; m.close = () => { if (open === m) open = null; close0(); };
  open = m; UI.cleanup.push(() => m.close());
  return m;
}
