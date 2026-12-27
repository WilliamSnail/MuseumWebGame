// ================================================================
//  地下收藏庫：結果卡上「這次拿到的」（第五步，翊文 12-22：「獎勵應該也要有道具之類的，還有從海底撈到的籌碼」）
//    gotView(lines, { trial, chips })  lines ＝ shared/cellar/pay.js 的 crateGot；chips ＝ 伺服器回撈到多少的 Promise（沒有就不寫）。籌碼晚一點才知道，回來再補一行
//  一行一樣：小圖、名字、多少；為什麼拿到寫在下面小字。扣掉的（理智、受傷）排最後、用紅色
//  worn ＝ 磨到的帽子 [{ name, from, to, last 剩最後壹次的用掉了（沒有 from）, noFix 不能修的 }]（決定 0231）：接在最下面，壞了的排前面，沒有就不畫
// ================================================================
import { BD_TEXT } from "../../../../shared/cellar/board_text.js";
import { h, note, snd } from "../../core/ui_dom.js";
import { hatMatIcon, hatWorn } from "../../core/ui_hat.js";
import { hatMendText } from "../../../../shared/social/hatcraft.js";
import { itemIcon } from "./board_icons.js";
import { itemPic } from "../casino/holdem_item_fx.js";

// 有帽子壞了：接在卡片最上面那句話下面，剛打開就看得到（詳細的在 gotView 最下面）。寫出是哪幾頂。鴨舌帽不能修，寫去哪裡看怎麼再拿
export function brokeSay(worn) {
  const out = (worn || []).filter(x => x.to <= 0), can = out.filter(x => !x.noFix), no = out.filter(x => x.noFix), names = l => [...new Set(l.map(x => x.name))].join("、");
  if (!out.length) return null;
  return h("p", { class: "crate-broke" }, can.length ? `${names(can)}壞了，修好才有本事。${hatMendText()}。` : "", no.length ? `${names(no)}壞了，不能修。怎麼再拿，看館友證的背包。` : "");
}
// 走壹半就上去的沒有結果卡，磨到的帽子用提示說（用過招就會磨）；沒磨到回空的
export const leftSay = worn => (worn || []).slice().sort((a, b) => a.to - b.to).map(x => (x.to <= 0 ? `${x.name}壞了` : `${x.name}磨到 ${x.to}%`)).join("，");
export const leftNote = got => { const l = (got && got.worn) || [], g = (got && got.g) || {}, w = leftSay(l), t = [w && w + "。", BD_TEXT.parcel[g.held], g.missed && `${BD_TEXT.got.missed}，${BD_TEXT.got.missedS}。`].filter(Boolean).join(""); if (t) note(t, l.some(x => x.to <= 0) ? "bad" : ""); };
const T = BD_TEXT.got, MEDAL = ["insp", "floor", "unlock", "key", "book", "foe", "drop", "hurt", "line"], PIC = { chips: "/kit/chip-coin.webp", san: "/kit/icon-san.webp" }; // MEDAL：小銅章一排的順序（圖用 tools/assets/got_medals.cjs 畫）
export const gotMedal = (k, cls = "medal") => h("i", { class: cls, "aria-hidden": "true", style: { backgroundPosition: 100 * Math.max(0, MEDAL.indexOf(k)) / (MEDAL.length - 1) + "% 0" } });
const deckPic = k => Object.assign(itemPic(k)(), { className: "crate-got-i" }); // 德州的道具：跟牌桌上同壹張圖，跟帽布壹樣大
const row = x => h("li", { class: "crate-got-r k-" + x.k + (x.bad ? " bad" : "") }, x.deck ? deckPic(x.deck) : x.k === "item" ? itemIcon(x.id) : x.k === "hat" ? hatMatIcon(x.id, "crate-got-i") : x.box ? h("img", { class: "crate-got-i", src: "/cellar_board/prop-chest.webp", alt: "", style: x.box === "small" ? { filter: "hue-rotate(115deg)", transform: "scale(.8)" } : {} }) /* 寶箱那幾句旁邊放箱子；小寶箱是青綠色、小壹點 */ : PIC[x.k] ? h("img", { class: "crate-got-i", src: PIC[x.k], alt: "" }) : gotMedal(x.k, "crate-got-i medal"), h("span", { class: "crate-got-t" }, h("b", null, x.tag ? h("i", { class: "crate-ev" }, x.tag) : null, x.t), x.s ? h("small", null, x.s) : null), x.n ? h("strong", null, x.n) : null);
const HEAD = o => o.head || (o.win === false ? (o.trial ? T.trialLose : T.lose) : o.trial ? T.trial : T.head);
export function gotView(lines, o = {}) {
  const list = h("ul", { class: "crate-got-l" }, lines.map(row)), box = h("section", { class: "crate-got" + (o.trial ? " trial" : ""), "aria-label": HEAD(o) }, h("h3", null, HEAD(o)), lines.length ? list : h("p", { class: "crate-got-0" }, T.none), o.trial && o.win ? h("p", { class: "crate-got-0" }, T.chipsMaybe) : null, o.win === false ? h("p", { class: "crate-got-0" }, T.loseTip) : null, hatWorn((o.worn || []).slice().sort((a, b) => a.to - b.to)));
  if (o.late) box.hidden = true; // 只剩晚到的那幾行：到了才畫，沒拿到就整塊不出現
  const said = new Set(); /* 大小寶箱講同壹句只寫壹行 */ [].concat(o.chips || []).forEach(p => Promise.resolve(p).then(r => { if (!r || !(r.found > 0 || r.deck || r.note) || (!box.isConnected && !o.late) || (r.note && said.has(r.note))) return; if (r.note) said.add(r.note); const e = row(r.note ? { k: "line", t: r.note, box: r.box } : r.deck ? { k: "line", deck: r.deck, t: T.deckName[r.deck] || r.deck, n: "+1", s: T.deck } : { k: "chips", t: T.chips, n: "+" + r.found.toLocaleString("en-US"), s: r.line || "" }); if (!list.isConnected) { const z = box.querySelector(".crate-got-0"); if (z) z.replaceWith(list); } const bad = list.querySelector(".bad"); if (bad) bad.before(e); else list.append(e); box.hidden = false; if (!r.note) snd("coin"); }).catch(() => {}));
  return box;
}
