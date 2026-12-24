// 樓梯口的帽盒那壹頁（規則 shared/cellar/hatbox.js；board_ui.js 的「換帽子」打開）。底、卡片跟「換道具」同壹套（crate.css）
//    hatFace(it, hat)   壹隻佩佩戴著那頂的小圖；it 沒給就用壹隻普通的
//    hatBox()           帽盒的圖（美術統籌 12-24）
//    openHats(host, o)  o：{ hats: [{ hat, used }], wear 現在戴的, on 誰戴著, pals: [{ id, it, name, hat 原本那頂, out 那頂壞了（當成沒有本事）, stuck 拿不下來 }], onDone({ id, hat }；hat 空的＝戴回原本的；沒換就是 null) }；回傳 { close }
import { BD_TEXT } from "../../../../shared/cellar/board_text.js";
import { bagClose } from "./board_bag.js";
import { crewPartFx } from "../../../../shared/cellar/crew.js";
import { itemHTML } from "../../core/ui_core.js";
import { h, snd } from "../../core/ui_dom.js";

const T = BD_TEXT.hat, fill = (t, o) => Object.entries(o).reduce((a, [k, v]) => a.split("{" + k + "}").join(String(v)), t), BARE = { 稀有度: "普通", 顏色: "綠", 心情: "開心", 姿勢: "坐著", 帽子: "沒有" };
export const hatBox = () => h("i", { class: "crate-hatbox", "aria-hidden": "true" });
export const hatFace = (it, hat) => h("span", { class: "crate-hatf", "aria-hidden": "true", html: itemHTML(Object.assign({ kind: "pepe", key: "" }, it, { pick: Object.assign({}, it ? it.pick : BARE, { 帽子: hat }) }), { noBg: true }) });
// 這頂會什麼：壹樣壹句，代價用紅字
const says = hat => crewPartFx("帽子", hat).flatMap((t, i) => [i ? "；" : "", h("i", { class: t.cost ? "cost" : null }, `${t.name}：${t.say}${t.n ? `（${t.n} 次）` : ""}`)]);
export function openHats(host, o) {
  const can = o.pals.filter(p => !p.stuck), veil = h("div", { class: "crate-veil crate-bagveil" }), back = document.activeElement; let hat = o.wear || "", who = o.on || (can.find(p => p.out) || can.find(p => !crewPartFx("帽子", p.hat).length) || can[0]).id, tip = ""; // 先幫你選帽子壞了的，再來是原本沒有本事的
  const close = () => { document.removeEventListener("keydown", key, true); veil.remove(); if (back && back.isConnected) back.focus({ preventScroll: true }); };
  const key = e => { if (e.key !== "Escape") return; e.stopPropagation(); close(); o.onDone(null); };
  const same = () => hat === (o.wear || "") && (!hat || who === o.on), pal = () => o.pals.find(p => p.id === who);
  const card = (cls, on, no, tap, ...kids) => h("button", { type: "button", class: "crate-bagone" + (on ? " on" : "") + (no ? " no" : "") + cls, "aria-pressed": String(on), "aria-disabled": no ? "true" : null, onClick: () => { if (no) { snd("error"); tip = no; draw(); tip = ""; return; } tap(); snd("click"); draw(); } }, kids);
  function draw() {
    const p = pal(), had = p.hat && !p.out && crewPartFx("帽子", p.hat).length ? p.hat : ""; const at = [...veil.querySelectorAll("button")].indexOf(document.activeElement);
    veil.replaceChildren(h("div", { class: "crate-bagsheet", role: "dialog", "aria-modal": "true", "aria-label": T.name },
      h("div", { class: "crate-bagtop" }, h("h2", { class: "crate-plate" }, T.name), hatBox(), bagClose(() => { snd("click"); close(); o.onDone(null); })), h("p", { class: tip ? "tip" : "", role: "status" }, tip || T.tip),
      h("div", { class: "crate-hats" }, o.hats.map(x => card("", hat === x.hat, x.used ? T.used : "", () => { hat = hat === x.hat ? "" : x.hat; }, hatFace(p.it, x.hat), h("span", null, h("b", null, x.hat), h("small", null, x.used ? T.used : says(x.hat))), h("i", { "aria-hidden": "true" }, hat === x.hat ? "✓" : "")))),
      h("h3", null, T.who), h("div", { class: "crate-hatw" }, o.pals.map(q => card("", who === q.id, q.stuck ? T.stuck : "", () => { who = q.id; }, hatFace(q.it, who === q.id && hat ? hat : q.hat), h("span", null, h("b", null, q.name), h("small", null, q.stuck ? T.stuck : q.hat && q.hat !== "沒有" ? [fill(T.own, { t: q.hat }), q.out ? h("i", { class: "cost" }, T.broke) : null] : T.bare))))),
      h("p", { class: "crate-hatn" }, [hat && had && had !== hat ? fill(T.stop, { t: had }) : "", o.on && who !== o.on && hat ? fill(T.move, { t: o.pals.find(q => q.id === o.on).name }) : "", T.keep].join("")),
      h("button", { type: "button", class: "crate-go", onClick: () => { const same0 = same(), r = { id: hat ? who : o.on, hat }; if (hat && p.hat === hat && !p.out) { snd("error"); tip = BD_TEXT.why.samehat; draw(); tip = ""; return; } close(); o.onDone(same0 ? null : r); } }, same() ? T.close : hat ? fill(T.go, { t: p.name }) : T.back)));
    const b = veil.querySelectorAll("button"); if (at >= 0 && b[at]) b[at].focus({ preventScroll: true });
  }
  document.addEventListener("keydown", key, true); draw(); host.append(veil); const first = veil.querySelector(".crate-bagone"); if (first) first.focus({ preventScroll: true });
  return { close };
}
