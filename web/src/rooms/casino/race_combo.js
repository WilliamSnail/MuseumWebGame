// 賽馬押連贏、照順序（決定 0277、翊文 12-27）：點兩隻、卡片上寫什麼、大按鈕寫什麼。只算和畫小塊，狀態在 ui_casino_race.js。
import { casNum } from "../../../../shared/casino/core.js";
import { h } from "../../core/ui_dom.js";
import { BET_KINDS, betArrow, betMedal, betPairMark } from "./race_bet_icons.js";

export const KIND = Object.fromEntries(Object.entries(BET_KINDS).map(([k, [name]]) => [k, name]));
export const isCombo = k => k === "pair" || k === "order";
// 開關開著（伺服器有給兩隻的賠率）、正在押
export const comboOn = v => !!(v && v.step === "bet" && v.odds && v.odds.pair && v.odds.order);
export const shortPhone = () => window.matchMedia("(max-width: 999px) and (max-height: 700px)").matches;

// 點壹隻：點過的取消；滿兩隻時換掉第二隻
export function tapPick(two, p) {
  if (two.includes(p)) return two.filter(x => x !== p);
  return two.length < 2 ? [...two, p] : [two[0], p];
}
const times = m => (m ? "×" + m : "－");
export const betName = (b, nameOf) => (b.q === undefined ? `${nameOf(b.p)}${KIND[b.k]}` : `${nameOf(b.p)}${b.k === "order" ? "→" : "＋"}${nameOf(b.q)}${KIND[b.k]}`);
export const comboTitle = (kind, narrow) => (kind === "pair" ? "連贏：點兩隻" : narrow ? "先點第壹，再點第二" : "照順序：先點第壹，再點第二");

// 卡片：{ on 選上了, dim 淡壹點, pre 小記號和字, value 倍數或打勾, say 念給讀螢幕的人聽 }
export function comboCard(v, kind, two, p) {
  const at = two.indexOf(p), order = kind === "order", first = two[0];
  const tag = (mark, text, pick) => h("small", { class: "race-pre" + (pick ? " pick" : "") }, mark, text);
  const mark = n => (order ? betMedal(n) : betPairMark());
  const m = first === undefined ? null : v.odds[kind][first][at === 0 ? two[1] : p];
  if (at === 0) return { on: true, dim: false, pre: tag(mark(1), order ? "第壹" : "選好", true), value: "✓", say: order ? "你選的第壹" : "選好了" };
  if (at === 1) return { on: true, dim: false, pre: tag(mark(2), order ? "第二" : "選好", true), value: times(m), say: `${order ? "你選的第二" : "選好了"}，${m ? `賠 ${m} 倍` : "賠率太低不能押"}` };
  if (first === undefined) return { on: false, dim: false, pre: tag(mark(1), order ? "選第壹" : "選牠", false), value: "？", say: "還沒選" };
  return { on: false, dim: order, pre: tag(mark(2), order ? "跑第二" : "配牠", false), value: times(m), say: m ? `${order ? "選牠跑第二" : "配牠"}賠 ${m} 倍` : "賠率太低不能押" };
}

// 卡片下面那壹行
export function comboSay(kind, two, nameOf) {
  const [a, b] = two.map(nameOf), order = kind === "order";
  if (!a) return order ? "先點第壹，再點第二。" : "點兩隻。";
  if (!b) return order ? `${a}第壹，再點第二。` : `${a}選好了，再點壹隻。`;
  return `${order ? `${a}第壹、${b}第二` : `${a}＋${b}`}。點別隻換第二隻。`;
}

// 大按鈕：{ title, sub, why 按不下去的原因, full 兩隻都選了 }
export function comboGo(v, kind, two, unit, chips, nameOf, art) {
  const order = kind === "order", full = two.length === 2, m = full ? v.odds[kind][two[0]][two[1]] : 0;
  const face = p => (p === undefined ? h("i", { class: "race-face2 q" }, "？") : h("i", { class: "race-face2" }, art(p)));
  const title = !two.length ? "點兩隻" : h("span", { class: "race-pair" }, "押", face(two[0]), betArrow(kind), face(two[1]),
    full ? h("span", null, casNum(unit)) : null, full ? h("span", null, times(m)) : h("span", null, "再點壹隻"));
  const rule = order ? (full ? `${nameOf(two[0])}第壹、${nameOf(two[1])}第二才算` : "順序都要對才算") : "兩隻進前二就算，順序不管";
  const why = !full ? "" : !m ? "這個組合現在不能押：賠率太低" : unit > chips ? "籌碼不夠" : "";
  return { title, sub: rule, why, full };
}
