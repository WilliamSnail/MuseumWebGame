// ================================================================
//  地下的播放節奏（翊文 12-26：旅客動得太快，看不清誰做了什麼）。只管停多久，不碰規則：伺服器算好的照舊，演的時候中間插停頓。
//  整回合接成壹串演（分開演的話，每演完壹位，所有棋子就擺到最後的位置，後面幾位怎麼走的看不到）：
//    { t: "who", x }  接下來是這位旅客　　{ t: "foes" }  換牠們
//  paceList(npc, ev, ended)：接成那壹串　paceSteps(list)：哪幾個事件前面要停壹下（同壹位旅客的下壹件事；同壹件事裡的推、滑、痛不拆）
//  makeRest(el)：停頓，點壹下 el 就跳過。停的時候畫面是忙的，那壹點不會變成指令
// ================================================================
// 壹件事開頭的事件（shared/cellar/board.js 的 bdAct 每個指令第壹個吐的）
const START = { move: 1, push: 1, shove: 1, item: 1, cheer: 1, give: 1, used: 1, refuse: 1, roll: 1, see: 1 };
const MORE = { bulk: 1, blurt: 1, sorry: 1, notyet: 1, quake: 1, peak: 1, auto: 1 }; // 帽子跟著出現的，不算另壹件事
const starts = e => !!START[e.t] || (e.t === "trick" && !MORE[e.k]) || (e.t === "machine" && e.k === "pull") || (e.t === "up" && !!e.by);

export function paceList(npc, ev, ended) {
  const out = [];
  for (const x of npc || []) { const f = x.ev.find(e => e.id || e.by); out.push({ t: "who", x, id: f ? f.id || f.by : null }, ...x.ev); }
  if (ended && out.length) out.push({ t: "foes" });
  return out.concat(ev || []);
}
export function paceSteps(list) {
  const out = new Set(); let mine = false, done = false;
  for (const e of list) { if (e.t === "who") { mine = true; done = false; } else if (e.t === "foes") mine = false; else if (mine && starts(e)) { if (done) out.add(e); done = true; } }
  return out;
}
export const makeRest = el => ms => new Promise(r => { const t = setTimeout(done, ms); function done() { clearTimeout(t); el.removeEventListener("pointerdown", done); r(); } el.addEventListener("pointerdown", done); });
