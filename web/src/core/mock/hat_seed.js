// 開發用：把帽子的總開關打開，放幾頂剩不同 % 的帽子（只改這個分頁，不動設定檔）。#workshop:hats、#workshop:hats0（沒有素材）、#workshop:hats4（巫師帽是別人送的，自己沒解開，要自己點）、#workshop:hats5（限定的大多還沒拿到）
import { LIMITED_ITEMS, NUM } from "../../../../shared/core/config.js";
import { finishMake, pepeKey } from "../../../../shared/core/logic.js";
import { HAT_MATS, hatAdd, hatList, hatLoad } from "../../../../shared/social/hatcraft.js";
import { UI } from "../ui_dom.js";
import { capItems, capNote } from "../../../../shared/social/caps.js";
import { grantLimited } from "../../../../shared/social/signin.js";

export function seedHats(P, kind) {
  NUM.hats.open = true;
  const caps = LIMITED_ITEMS.filter(x => x.from === "deed").slice(0, 5);
  caps.forEach(x => grantLimited(P, x.id));
  hatLoad(P); // 解開過的各送壹頂
  const bag = P.story.bag, set = (hat, ds) => { while (hatList(P, hat).filter(r => !r.on).length < ds.length) hatAdd(P, hat); P.hats.list.filter(x => x.hat === hat && !x.on).forEach((x, i) => { x.d = ds[i] === undefined ? 100 : ds[i]; }); };
  bag[HAT_MATS.cloth] = kind === "hats0" ? 0 : 5; bag[HAT_MATS.clasp] = kind === "hats0" ? 0 : 2;
  if (kind === "hats1") { bag[HAT_MATS.cloth] = 0; bag[HAT_MATS.clasp] = 2; } // 只剩帽扣
  set("皇冠", [100, 60, 0]); set("巫師帽", [60]); set("毛帽", [30]);
  caps.forEach((x, i) => { if (i < 4) set(x.opt, [[20], [85], [100], [0]][i]); });
  if (kind === "hats2") caps.slice(0, 2).forEach((x, i) => { const own = P.hats.list.filter(y => y.hat === x.opt && !y.on); P.hats.list = P.hats.list.filter(y => !own.slice(1).includes(y)); own[0].d = [45, 1][i]; if (i) own[0].last = 1; P.limited.stock[x.opt] = 1; }); // 九頂：45%、剩最後壹次
  const worn = Object.keys(P.pepes).filter(k => k.includes("|皇冠|")).slice(0, 2);
  worn.forEach((k, i) => { P.hats.list.push({ id: ++P.hats.seq, hat: "皇冠", d: [45, 0][i], on: k }); });
  if (kind === "hats3") { // 沒有素材、手上沒有皇冠，都戴在頭上：可以拿下來
    bag[HAT_MATS.cloth] = bag[HAT_MATS.clasp] = 0; P.hats.list = P.hats.list.filter(x => x.hat !== "皇冠"); delete P.limited.stock.皇冠;
    ["綠", "紅"].forEach((c, i) => { const id = hatAdd(P, "皇冠").id, it = finishMake(P, { 稀有度: "稀有", 心情: "開心", 顏色: c, 帽子: "皇冠", 姿勢: "站著" }, { natural: 30, hat: id }); P.hats.list.filter(x => x.on === it.key).forEach(x => { x.d = [100, 70][i]; }); });
  }
  if (kind === "hats4") { // 巫師帽自己沒解開，別人送了兩隻戴著的：只能修
    P.unlocked.帽子 = P.unlocked.帽子.filter(x => x !== "巫師帽"); P.hats.list = P.hats.list.filter(x => x.hat !== "巫師帽"); delete P.limited.stock.巫師帽;
    ["綠", "紅"].forEach((c, i) => { const k = pepeKey({ 稀有度: "稀有", 心情: "開心", 顏色: c, 帽子: "巫師帽", 姿勢: "站著" }); P.pepes[k] = { n: 1 }; P.hats.list.push({ id: ++P.hats.seq, hat: "巫師帽", d: [0, 40][i], on: k }); });
  }
  if (kind === "hats5") { // 限定的只拿到兩頂鴨舌帽：看「還沒拿到」那組（決定 0284）
    const off = LIMITED_ITEMS.filter(x => x.cat === "帽子" && !caps.slice(0, 2).includes(x)).map(x => x.opt); P.unlocked.帽子 = P.unlocked.帽子.filter(x => !off.includes(x));
    P.hats.list = P.hats.list.filter(x => !off.includes(x.hat)); off.forEach(x => { delete P.limited.stock[x]; }); capNote(P, "sea");
  }
  ["紳士帽", "漁夫帽"].forEach(n => { P.hats.list = P.hats.list.filter(x => x.hat !== n || x.on); delete P.limited.stock[n]; }); // 手上沒有的
}

// #crate:hatpick、:hathome：帶三隻，帽子剩 85%、20%、壞了。:hatpick1、:hathome1：第壹隻戴的是九頂的，剩最後壹次
export function seedCrew(P, once) {
  seedHats(P);
  const keys = [["生氣", "紅", once ? capItems()[0].opt : "巫師帽", 85], ["傷心", "黑", "巫師帽", 20], ["開心", "綠", "皇冠", 0]].map(([m, c, hat, d]) => {
    const it = finishMake(P, { 稀有度: "稀有", 心情: m, 顏色: c, 帽子: hat, 姿勢: "站著" }, { natural: 30, hat: hatAdd(P, hat).id }), w = P.hats.list.filter(x => x.on === it.key);
    w.forEach(x => { x.d = d; if (once && d === 85) { x.d = 1; x.last = 1; } }); return it.key;
  });
  localStorage.setItem("pm4_crate_team", JSON.stringify(keys));
}

// #codex:hats：取名旁邊有「換帽子」。#codex:hats:away 做過、後來換走的格子；:swapped 換帽子換來的格子；:stack 有兩隻的；:open 打開視窗（有壹頂不能換）
export async function seedCodex(P, kind) {
  seedHats(P);
  const mk = (m, c, hat, n) => finishMake(P, { 稀有度: "稀有", 心情: m, 顏色: c, 帽子: hat, 姿勢: "站著" }, { natural: 30, hat: n ? hatAdd(P, hat).id : undefined }).key;
  const { swapHat } = await import("../../../../shared/social/hatswap.js");
  let at = mk("開心", "綠", "皇冠", 1); P.pepes[at].nm = "小綠";
  if (kind === "stack") { mk("開心", "綠", "皇冠", 1); }
  if (kind === "open") { const k = mk("開心", "綠", "棒球帽"); P.injured = Object.assign({}, P.injured, { [k]: "2099-01-01" }); }
  if (kind !== "open") UI.codexFilter = { 心情: "開心", 顏色: "綠" };
  if (kind === "away" || kind === "swapped") { const r = swapHat(P, at, "棒球帽", {}); if (kind === "swapped") at = r.key; }
  return at;
}

// #pass:capsall：九頂都拿過。手上剩 100、45、20、壞了…，兩頂戴在頭上（壹頂壞了），最後壹頂送走了
export function seedCaps(P) {
  const at = capItems(), D = [100, 45, 20, 0, 0, 85, 100, 100]; P.limited.stock = {}; D.forEach((d, i) => hatAdd(P, at[i].opt, d));
  [6, 7].forEach(i => { const it = finishMake(P, { 稀有度: "普通", 心情: "開心", 顏色: "綠", 帽子: at[i].opt, 姿勢: "站著" }, { natural: 30, hat: hatList(P, at[i].opt)[0].id }); if (i === 7) P.hats.list.filter(x => x.on === it.key).forEach(x => { x.d = 0; delete x.last; }); });
}
