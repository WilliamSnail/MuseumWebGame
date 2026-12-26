// 開發用：#race3d 只看佩佩賽跑的立體跑道（rooms/casino/race_3d.js），資料是假的。不用登入
//   #race3d 起跑、:stack 疊三隻（停在跳上去那壹下）、:finish 衝線（停在彩帶飄起來那壹下）、:tower 五隻全疊、:wide 散得最開、:mine 館友自己的抱枕、:play 從頭演壹段。後面加秒數可以停在別的時候，例如 #race3d:stack:0.6
import { pepeKey, pillowKeyOf } from "../../../../shared/core/logic.js";
import { h } from "../ui_dom.js";

const base = (cells, things, runs) => { const c = Array.from({ length: 17 }, () => []); Object.entries(cells).forEach(([i, l]) => { c[i] = l; }); return { L: 16, cells: c, things, runs }; };
const one = (p, from, to, carry = [], hit = null) => ({ p, roll: to - from, up: 0, from, to, carry, hit });
export const RACE3D = {
  start: { a: base({ 0: [3], 1: [0, 2], 2: [1, 4] }, [{ at: 4, d: 1 }, { at: 6, d: -1 }], []) },
  stack: { a: base({ 5: [3], 6: [0, 4], 8: [2, 1] }, [{ at: 10, d: 1 }], []), b: base({ 5: [3], 8: [2, 1, 0, 4] }, [{ at: 10, d: 1 }], [one(0, 6, 8, [4])]), hold: 0.72 },
  finish: { a: base({ 11: [3], 13: [2], 14: [1, 4], 15: [0] }, [{ at: 12, d: -1 }], []), b: base({ 11: [3], 13: [2], 15: [0], 16: [1, 4] }, [{ at: 12, d: -1 }], [one(1, 14, 16, [4])]), hold: 1.12 },
  tower: { a: base({ 7: [3, 2, 0, 1, 4] }, [{ at: 9, d: 1 }], []) },
  wide: { a: base({ 1: [3], 5: [2], 8: [0], 11: [4], 14: [1] }, [{ at: 12, d: -1 }, { at: 9, d: 1 }], []) },
  mine: { a: base({ 3: [3], 4: [0, 2], 5: [1, 4] }, [{ at: 6, d: 1, key: pillowKeyOf({ 尺寸: "標準", 材質: "絨毛", 填充: "軟綿綿" }, "p:" + pepeKey({ 稀有度: "普通", 心情: "開心", 顏色: "綠", 帽子: "巫師帽", 姿勢: "站著" })) }, { at: 7, d: 1 }], []) },
  play: { a: base({ 0: [3], 1: [0, 2], 2: [1, 4] }, [{ at: 4, d: 1 }, { at: 6, d: -1 }], []), b: base({ 2: [1], 3: [3], 5: [4, 0, 2] }, [], [one(4, 2, 5, [], { at: 4, d: 1 }), one(3, 0, 3), one(0, 1, 5, [2], { at: 6, d: -1 })]) },
};
export async function openRace3d(arg = "start", at) {
  const d = RACE3D[arg] || RACE3D.start, host = h("div", { class: "race3d-host" }), box = h("div", { class: "race3d-demo" }, host);
  document.body.append(h("style", null, ".race3d-demo { position: fixed; inset: 0; z-index: 79; display: grid; place-items: center; background: #2a1512; } .race3d-host { position: relative; width: min(100vw, 1180px); height: min(100vh, 560px); overflow: hidden; } @media (max-width: 700px) { .race3d-host { width: calc(100vw - 124px); height: 300px; } }"), box);
  const { makeRace } = await import("../../rooms/casino/race_3d.js"), r = await makeRace({ host, hold: at ? Number(at) : d.hold || 0 }); window.__race = r; if (!r) { host.textContent = "沒有顯示卡"; return; }
  window.__again = () => { r.set(d.a); r.play(d.b); }; window.__cheer = () => { r.set(d.a); return r.cheer({ cheered: [2, 2, 0, 2, 0], up: 1, tie: true }); }; window.__throw = () => { r.set(d.a); r.throwAt("banana", 7, "a"); return r.throwAt("pillow", 6, "b", RACE3D.mine.a.things[0].key); }; r.set(d.a); if (d.b) r.play(d.b).then(() => { box.dataset.done = "1"; });
}
