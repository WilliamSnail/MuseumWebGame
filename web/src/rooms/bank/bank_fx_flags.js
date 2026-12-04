// 外匯貨幣對前面的小國旗（翊文 12-04：「FX幣值的部分可以再增加國旗嗎」）。
// 不用國旗 emoji：Windows 的瀏覽器不畫，會變成「US」兩個字母。改成自己畫的簡化小 SVG（18×12），當成圖片放。
// 台灣是青天白日滿地紅，歐元是歐盟旗（12 顆星的圈），都畫簡化版。
import { h } from "../../core/ui_core.js";

const W = 18, H = 12;
const svg = body => "data:image/svg+xml;utf8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${body}</svg>`);
const stripes = () => Array.from({ length: 7 }, (_, i) => `<rect y="${(i * 2 * H) / 13}" width="${W}" height="${H / 13}" fill="#B22234"/>`).join("");
const stars = () => Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return `<circle cx="${(9 + 3.6 * Math.sin(a)).toFixed(2)}" cy="${(6 - 3.6 * Math.cos(a)).toFixed(2)}" r=".7" fill="#FFCC00"/>`; }).join("");
const FLAG = {
  usd: svg(`<rect width="${W}" height="${H}" fill="#fff"/>${stripes()}<rect width="7.6" height="${(7 * H) / 13}" fill="#3C3B6E"/>`),
  twd: svg(`<rect width="${W}" height="${H}" fill="#FE0000"/><rect width="9" height="6" fill="#000095"/><circle cx="4.5" cy="3" r="1.9" fill="#fff"/>`),
  jpy: svg(`<rect width="${W}" height="${H}" fill="#fff"/><circle cx="9" cy="6" r="3.6" fill="#BC002D"/>`),
  eur: svg(`<rect width="${W}" height="${H}" fill="#003399"/>${stars()}`),
};
const NAME = { usd: "美國", twd: "台灣", jpy: "日本", eur: "歐盟" };
// id 像 fx_usdtwd：前三個字母是買賣的那個貨幣，後三個是報價的貨幣
export function fxFlags(id) {
  const s = String(id || ""), a = s.slice(3, 6), b = s.slice(6, 9);
  if (!FLAG[a] || !FLAG[b]) return null;
  const one = k => h("img", { class: "bank-fx-flag", src: FLAG[k], alt: NAME[k], width: W, height: H, draggable: "false" });
  return h("span", { class: "bank-fx-flags", "aria-hidden": "true" }, one(a), one(b));
}
