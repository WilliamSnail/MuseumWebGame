// 開發用：#race3d 只看佩佩賽跑的立體跑道（rooms/casino/race_3d.js），資料是假的。不用登入
//   #race3d 看馬（在閘門後面）、:half 跑到壹半、:finish 衝線、:photo 看照片判定、:win 第壹名、:wax 打蠟的、:play 從倒數演到完。後面加秒數可以停在別的時候，例如 #race3d:half:4.2
//   :bet 押（看馬是 :cheer）、:pay 結算站上頒獎台、:paid 彩帶落完、:walk 跑完接著走上頒獎台、:dash、:dash2 有人喊到衝壹下（壹隻、兩隻壹起）、:toss 跑到壹半丟的東西飛過來、:live 分段給（照伺服器的時間壹段壹段來，演到完）、:long、:short 是 36、20 格的看馬
//   :at:第幾格 隨機賽道（決定 0270）停在第三名跑到那壹格的時候，0 是看馬、-1 是從頭演到完；網址加 &seed=種子、&len=幾格（沒加是 2、105），&plus=再過幾秒
//   框的大小照新排法甲（12-26）的四種畫面（SIZE）；上面的虛線是要讓給頭像、牌子的地方，網址加 ?box 才畫
import { pepeKey, pillowKeyOf } from "../../../../shared/core/logic.js";
import { h } from "../ui_dom.js";
import { trackMock } from "./race_track_mock.js";

const KEY = pillowKeyOf({ 尺寸: "標準", 材質: "絨毛", 填充: "軟綿綿" }, "p:" + pepeKey({ 稀有度: "普通", 心情: "開心", 顏色: "綠", 帽子: "巫師帽", 姿勢: "站著" }));
const BEATS = [[3, 1, 2, 1, 2], [3, 2, 2, 1, 2], [2, 3, 3, 2, 3], [4, 2, 2, 1, 2], [2, 2, 3, 0, 3], [1, 3, 2, 3, 2], [2, 3, 3, 3, 2], [1, 2, 3, 4, 3], [2, 2, 3, 4, 2], [1, 3, 2, 3, 3], [2, 4, 4, 4, 2], [3, 3, 3, 3, 3], [2, 2, 2, 2, 2]];
const view = (step, more) => ({ race: 41, step, L: 28, sky: new URLSearchParams(location.search).get("sky") || undefined, wax: false, up: 1, tie: false, pepe: [1, 0, 1, 2, 1].map(form => ({ form, last: [] })), who: [{ uid: "me", name: "你" }, { uid: "mi", name: "阿咪" }, { uid: "lo", name: "名字很長的館友" }],
  things: [{ p: 3, at: 12, d: -1, by: "me" }, { p: 0, at: 17, d: 1, by: "mi", key: KEY }, { p: 1, at: 9, d: 1, by: "me", key: KEY }], run: step === "run" || step === "pay" ? { start: Date.now() + 3000, beatMs: 850, beats: BEATS, order: [1, 2, 3, 4, 0], close: true, tie: false } : null, ...more });
const TOSS = [{ p: 0, at: null, d: 1, by: "mi", key: KEY, beat: 4 }, { p: 3, at: null, d: -1, by: "lo", beat: 4 }, { p: 2, at: null, d: 1, by: "me", key: KEY, beat: 8 }];
const DASH = surge => ({ run: { start: Date.now() + 3000, beatMs: 850, beats: BEATS, order: [1, 2, 3, 4, 0], close: false, tie: false, surge } });
const CASES = { dash: ["run", DASH([{ p: 2, beat: 5, by: ["mi"] }]), 4.65], dash2: ["run", DASH([{ p: 1, beat: 7, by: ["lo", "mi", "me"] }, { p: 3, beat: 7, by: ["lo"] }]), 6.4], toss: ["run", { things: TOSS }, 2.95], live: ["run", { things: TOSS }], start: ["bet"], cheer: ["cheer", { things: [0, 1, 2, 3, 4].flatMap(p => [1, -1].map(d => ({ p, at: null, d, by: ["me", "mi", "lo"][(p + (d > 0 ? 0 : 1)) % 3], key: d > 0 ? KEY : null }))) }], wax: ["cheer", { wax: true }], half: ["run", null, 5.2], long: ["bet", { L: 36, things: [{ p: 1, at: 30, d: 1, by: "mi", key: KEY }] }], short: ["bet", { L: 20 }], bet: ["bet"], pay: ["pay", null, 2.2], paid: ["pay", null, 9], walk: ["pay"], finish: ["run", null, 9.15], photo: ["run", { run: { start: 0, beatMs: 850, beats: BEATS, order: [1, 2, 3, 4, 0], close: true, tie: true } }, 13], win: ["run", null, 14.6], play: ["run"] };
function onTrack(at) {
  const { base, run, when } = trackMock(); if (!at) return ["bet", { ...base, things: [] }];
  const more = { ...base, up: null, run: { start: Date.now() + 3000, ...run } }; if (at > 0 && /[?&]dash\b/.test(location.search)) more.run.surge = [{ p: 1, beat: Math.floor(when(at) / (more.run.beatMs / 1000)), by: ["lo"] }]; // &dash：那時候剛好有人喊到衝壹下，看那行字擋到誰
  return at < 0 ? ["run", more] : ["run", more, when(at) + Number(new URLSearchParams(location.search).get("plus") || 0)];
}
export async function openRace3d(arg = "start", at) {
  const SIZE = { 360: { cheer: [322, 211], bet: [322, 211], run: [322, 346], pay: [322, 311] }, 375: { cheer: [337, 380], bet: [337, 380], run: [337, 500], pay: [337, 470] }, 1366: { cheer: [1250, 232], bet: [1250, 275], run: [1250, 322], pay: [1250, 412] }, 1707: { cheer: [1590, 430], bet: [1590, 475], run: [1590, 520], pay: [1590, 610] } }; // 1707 和 375 是照螢幕多出來的高推的
  const [step, more, sec] = (arg === "at" ? onTrack(Number(at || 0)) : CASES[arg] || CASES.start), phone = innerWidth < 700, size = SIZE[innerWidth >= 1600 ? 1707 : phone ? (innerWidth >= 375 ? 375 : 360) : 1366][step], hud = !location.search.includes("box") ? [] : step !== "pay" ? [phone ? "0 0 auto 0;height:90px" : "0 auto auto 0;width:540px;height:85px"] : phone ? ["0 0 auto 0;height:33.3%"] : ["0 auto 0 0;width:380px", "0 0 0 auto;width:380px"], host = h("div", { class: "race3d-host" }), box = h("div", { class: "race3d-demo" }, host); host.append(...hud.map(p => h("i", { style: `position:absolute;z-index:3;border:2px dashed #fff;background:#0003;inset:${p}` })));
  document.body.append(h("style", null, `.race3d-demo { position: fixed; inset: 0; z-index: 79; display: grid; place-items: center; background: #2a1512; } .race3d-host { position: relative; width: ${size[0]}px; height: ${size[1]}px; overflow: hidden; }`), box);
  const { makeRace } = await import("../../rooms/casino/race_3d.js"), r = await makeRace({ host, hold: arg !== "at" && at ? Number(at) : sec || null }), bet = step === "cheer" ? null : { bets: [{ k: "first", p: 1 }, { k: "first", p: 0 }] }; window.__race = r; if (!r) { host.textContent = "沒有顯示卡"; return; }
  if (step === "pay") { const v = view("pay", more); if (arg === "walk") { let n = 41; window.__again = async () => { const w = { ...v, race: ++n, step: "run", run: { ...v.run, start: Date.now() - 60000 } }; await r.play(w, bet); r.set({ ...w, step: "pay" }, bet); }; await window.__again(); } else r.set(v, bet); return; }
  window.__again = async () => {
    const v = view("run", more); if (arg !== "live") return r.play(v, bet);
    for (let n = 0; ; n += 4) { const all = n >= BEATS.length, w = { ...v, race: v.race + (window.__n || 0), things: v.things.filter(c => c.beat < n), run: { ...v.run, seg: 4, beats: BEATS.slice(0, n), ...(all ? {} : { order: null, close: null, tie: null }) } }, p = r.play(w, bet); if (all) { window.__n = (window.__n || 0) + 1; return p; } await new Promise(ok => setTimeout(ok, Math.max(0, v.run.start + n * 850 - 2000 + 300 - Date.now()))); }
  }; r.set(view(step === "run" ? "bet" : step, step === "run" ? more && { ...more, run: null } : more), bet); if (step === "run" && arg !== "live") window.__again().then(() => { box.dataset.done = "1"; });
}
