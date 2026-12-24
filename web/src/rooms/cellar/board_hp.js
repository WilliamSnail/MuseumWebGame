// 地下的體力和理智怎麼顯示（翊文 12-25：「每隻佩佩和玩家目前的體力等等數值好像不是顯示的很明顯」）：隊伍卡、場地上的腳邊、隊友的牌子、理智都從這裡畫，壹份樣子
//   hpKeep(後來重畫)  記著上次畫的是幾：演的時候先不換數字，演完才跳「3→2」，過壹下變回「2／4」
//   hpTag(u, v)       隊伍卡和場地腳邊的那顆；hpMini 隊友牌子上的小顆；hpTone 剩壹點、蹲著的分別。樣子在 crate_hp.css
import { h } from "../../core/ui_dom.js";

const SHOW_MS = 1800;
export const hpTone = u => (u.down || u.hp <= 0 ? "squat" : u.hp === 1 && u.hpMax > 1 ? "low" : u.hp < u.hpMax ? "hurt" : "");
export function hpKeep(again) {
  const was = {}, moved = {}; let t = 0;
  // 現在要寫幾：{ n, from 剛剛是幾（剛變的時候才有） }
  const of = (id, n, busy) => {
    if (!(id in was)) was[id] = n; if (busy) return { n: was[id] };
    if (was[id] !== n) { moved[id] = { from: was[id], at: Date.now() }; was[id] = n; clearTimeout(t); t = setTimeout(again, SHOW_MS + 60); }
    const m = moved[id]; return m && Date.now() - m.at < SHOW_MS ? { n, from: m.from } : { n };
  };
  return { of, stop: () => clearTimeout(t) };
}
const heart = () => h("i", { class: "crate-heart", "aria-hidden": "true" });
const said = (n, max, v) => (v.from != null ? [h("s", null, String(v.from)), h("i", { class: "crate-hp-to" }, "→"), String(n)] : [String(n), h("small", null, "／" + max)]);
export function hpTag(u, v, cls = "") {
  const tone = v.n <= 0 ? "squat" : v.n === 1 && u.hpMax > 1 ? "low" : v.n < u.hpMax ? "hurt" : "", ch = v.from == null ? "" : v.n < v.from ? " less" : " more";
  return h("span", { class: `crate-hp ${tone}${ch} ${cls}`, style: { "--hp": Math.max(0, v.n) / u.hpMax } }, heart(), h("b", null, said(v.n, u.hpMax, v)));
}
const mini = u => h("span", { class: "crate-hpm " + hpTone(u), title: `體力 ${Math.max(0, u.hp)}／${u.hpMax}`, style: { "--hp": Math.max(0, u.hp) / u.hpMax } }, u.down ? "蹲" : String(u.hp), u.down ? null : h("small", null, "／" + u.hpMax));
export const hpMini = l => h("span", { class: "crate-hpms" }, heart(), l.map(mini)); // 隊友牌子上：愛心壹顆，後面壹隻壹塊
