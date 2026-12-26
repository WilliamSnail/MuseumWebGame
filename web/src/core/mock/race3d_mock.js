// 開發用：#race3d 只看佩佩賽跑的立體跑道（rooms/casino/race_3d.js），資料是假的。不用登入
//   #race3d 看馬（在閘門後面）、:half 跑到壹半、:finish 衝線、:photo 看照片判定、:win 第壹名、:wax 打蠟的、:play 從倒數演到完。後面加秒數可以停在別的時候，例如 #race3d:half:4.2
//   框的大小照真的畫面：手機看馬 328×140、跑 212×400；電腦看馬 875×180、跑 800×330。:big 是大螢幕跑的 900×520，:long、:short、:tall 是 36、20、28 格的看馬（:tall 用大螢幕的 990×340）
import { pepeKey, pillowKeyOf } from "../../../../shared/core/logic.js";
import { h } from "../ui_dom.js";

const KEY = pillowKeyOf({ 尺寸: "標準", 材質: "絨毛", 填充: "軟綿綿" }, "p:" + pepeKey({ 稀有度: "普通", 心情: "開心", 顏色: "綠", 帽子: "巫師帽", 姿勢: "站著" }));
const BEATS = [[3, 1, 2, 1, 2], [3, 2, 2, 1, 2], [2, 3, 3, 2, 3], [4, 2, 2, 1, 2], [2, 2, 3, 0, 3], [1, 3, 2, 3, 2], [2, 3, 3, 3, 2], [1, 2, 3, 4, 3], [2, 2, 3, 4, 2], [1, 3, 2, 3, 3], [2, 4, 4, 4, 2], [3, 3, 3, 3, 3], [2, 2, 2, 2, 2]];
const view = (step, more) => ({ race: 41, step, L: 28, wax: false, up: 1, tie: false, pepe: [1, 0, 1, 2, 1].map(form => ({ form, last: [] })), who: [{ uid: "me", name: "你" }, { uid: "mi", name: "阿咪" }, { uid: "lo", name: "名字很長的館友" }],
  things: [{ p: 3, at: 12, d: -1, by: "me" }, { p: 0, at: 17, d: 1, by: "mi", key: KEY }, { p: 1, at: 9, d: 1, by: "me", key: KEY }], run: step === "run" ? { start: Date.now() + 3000, beatMs: 850, beats: BEATS, order: [1, 2, 3, 4, 0], close: true, tie: false } : null, ...more });
const CASES = { start: ["bet"], cheer: ["cheer", { things: [0, 1, 2, 3, 4].flatMap(p => [1, -1].map(d => ({ p, at: null, d, by: ["me", "mi", "lo"][(p + (d > 0 ? 0 : 1)) % 3], key: d > 0 ? KEY : null }))) }], wax: ["cheer", { wax: true }], half: ["run", null, 5.2], big: ["run", null, 5.2], long: ["bet", { L: 36, things: [{ p: 1, at: 30, d: 1, by: "mi", key: KEY }] }], short: ["bet", { L: 20 }], tall: ["bet"], finish: ["run", null, 9.15], photo: ["run", { run: { start: 0, beatMs: 850, beats: BEATS, order: [1, 2, 3, 4, 0], close: true, tie: true } }, 13], win: ["run", null, 14.6], play: ["run"] };
export async function openRace3d(arg = "start", at) {
  const [step, more, sec] = CASES[arg] || CASES.start, phone = innerWidth < 700, run = step === "run", size = arg === "big" ? [900, 520] : phone ? (run ? [212, 400] : [328, 140]) : arg === "tall" ? [990, 340] : run ? [800, 330] : [875, 180], host = h("div", { class: "race3d-host" }), box = h("div", { class: "race3d-demo" }, host);
  document.body.append(h("style", null, `.race3d-demo { position: fixed; inset: 0; z-index: 79; display: grid; place-items: center; background: #2a1512; } .race3d-host { position: relative; width: ${size[0]}px; height: ${size[1]}px; overflow: hidden; }`), box);
  const { makeRace } = await import("../../rooms/casino/race_3d.js"), r = await makeRace({ host, hold: at ? Number(at) : sec || null }), bet = { bets: [{ k: "first", p: 1 }, { k: "first", p: 0 }] }; window.__race = r; if (!r) { host.textContent = "沒有顯示卡"; return; }
  window.__again = () => { const v = view("run", more); return r.play(v, bet); }; r.set(view(step === "run" ? "bet" : step, step === "run" ? null : more), bet); if (step === "run") window.__again().then(() => { box.dataset.done = "1"; });
}
