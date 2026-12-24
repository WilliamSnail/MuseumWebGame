// 開發用：把帽子的總開關打開，放幾頂剩不同 % 的帽子（只改這個分頁，不動設定檔）。#workshop:hats、#workshop:hats0（沒有素材）
import { LIMITED_ITEMS, NUM } from "../../../../shared/core/config.js";
import { HAT_MATS, hatAdd, hatList, hatLoad } from "../../../../shared/social/hatcraft.js";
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
  const worn = Object.keys(P.pepes).filter(k => k.includes("|皇冠|")).slice(0, 2);
  worn.forEach((k, i) => { P.hats.list.push({ id: ++P.hats.seq, hat: "皇冠", d: [45, 0][i], on: k }); });
  ["紳士帽", "漁夫帽"].forEach(n => { P.hats.list = P.hats.list.filter(x => x.hat !== n || x.on); delete P.limited.stock[n]; }); // 手上沒有的
}
