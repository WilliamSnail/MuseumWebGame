// ================================================================
//  旅客的聊聊（決定 0262）和專屬的拜託（0263，errandBox）：挑哪壹句、問伺服器、旅客卡上的泡泡。台詞在 content/npc 的 chat、chatPairs（打包進 shared/npc/roster.js）。
//  次數和好感度由伺服器記（casino act giver op tap，shared/social/giver.js），規矩跟交代人壹樣。
//  同桌（德州、21 點）：牌桌把自己放進 CHAT_TABLES，那句從他座位的泡泡冒出來，卡收起來；這時只用牌桌版的句子。
// ================================================================
import { NUM } from "../../../shared/core/config.js";
import { NPC_ROSTER } from "../../../shared/npc/roster.js";
import { nowMs, todayStr } from "../../../shared/core/logic_base.js";
import { NET } from "../core/net_firebase.js";
import { P } from "../core/ui_core.js"; import { btn, h, note, snd } from "../core/ui_dom.js";
import { travelerName } from "./ui_traveler_talk.js";

const LOW_SAN = 30; // 跟交代人壹樣
// 牌桌登記的地方：每個是 旅客 id => (句子) => void；他沒跟我同桌就回 null
export const CHAT_TABLES = [];
const tableOf = id => CHAT_TABLES.reduce((got, f) => got || f(id), null);
const dev = () => !!(import.meta.env.DEV && !NET.me);
const roster = id => NPC_ROSTER.find(x => x.id === id);
// 挑壹段：{ lines: [{ who, text }], sid }。o：n 今天點第幾下、lv 好感度、table 同桌、others 現在也在館裡、有接話的旅客 id、hr 台灣幾點、low 你理智很低
export function travPick(id, o) {
  const C = (roster(id) || {}).chat;
  if (!C) return null;
  const day = Math.floor((Date.parse(todayStr() + "T00:00:00Z")) / 86400000) || 0, n = o.n | 0, hr = o.hr | 0;
  // 平常話一天用掉幾句：隔天不重播昨天的
  const one = (kind, sid = kind) => { const a = C[kind] || []; if (!a.length) return null; const i = (kind === "normal" ? day * 3 + n + id.length : day + n + id.length) % a.length; return { lines: [{ who: id, text: a[i] }], sid: `chat.${sid}:${i}` }; };
  if (o.table) return one("table");
  if (n >= NUM.npcRel.tapAnnoyed) return one("annoyed");
  if (o.low && n % 3 === 1) return one("lowSan", "low");
  if (n % 3 === 0) {
    const pairs = [];
    for (const a of NPC_ROSTER) for (const b of Object.keys(a.chatPairs || {})) if ((a.id === id && (o.others || []).includes(b)) || (b === id && (o.others || []).includes(a.id))) pairs.push([a.id, b, a.chatPairs[b]]);
    if (pairs.length) {
      const [a, b, talks] = pairs[day % pairs.length], i = Math.floor(day / pairs.length) % talks.length; // 先換人、輪完一圈再換段，每一段都輪得到
      return { lines: [{ who: a, text: talks[i][0] }, { who: b, text: talks[i][1] }], sid: `chat.pair.${a}.${b}:${i}` };
    }
  }
  if ((o.lv | 0) >= 2 && n % 3 === 2) { const r = one("close"); if (r) return r; }
  if (n === 1 && (hr === 19 || hr === 20)) return one("arrive");
  if (n === 1 && (hr >= 23 || hr < 5)) return one("leave");
  return one("normal");
}
const heard = (id, sid) => { if (NET.loggedIn) NET.call("casino", { act: "giver", op: "heard", id, ids: [sid] }).catch(() => {}); };

// 旅客卡上的聊聊：回 { button, say }；這位沒有台詞、或現在不在館裡（也包含下地下了）回 null
export function chatBox(id, c, close, onRel) { // onRel(伺服器回的)：卡上的熟識度條跟著更新
  if (!(roster(id) || {}).chat || !c.where || c.where.at === "cellar") return null;
  let taps = c.taps | 0, lv = (c.bond || {}).lv | 0, busy = false;
  const say = h("div", { class: "npk-say", role: "status", hidden: true });
  const button = btn("聊聊", () => go(), "primary");
  const paint = () => {
    const over = taps >= NUM.npcRel.tapMax;
    button.textContent = over ? "今天聊夠了" : "聊聊";
    button.disabled = over || busy || !(NET.loggedIn || dev());
  };
  async function go() {
    busy = true; paint();
    let r = null;
    if (dev()) r = { ok: true, n: taps + 1, lv: 2 }; // 開發沒登入：只看版面
    else try { const x = await NET.call("casino", { act: "giver", op: "tap", id }); r = x && x.giver ? x.giver : x; } catch (e) { r = { ok: false, reason: e && e.message }; }
    busy = false;
    if (!r || !r.ok) { snd("error"); note((r && r.reason) || "現在聊不了。", "bad"); paint(); return; }
    taps = r.n | 0;
    if (!r.over) {
      lv = r.lv | 0;
      if (onRel) onRel(r);
      const table = tableOf(id), hr = (Math.floor(nowMs() / 3600000) + 8) % 24;
      const pick = travPick(id, { n: taps, lv, table: !!table, others: c.with || [], hr, low: typeof P.sanity === "number" && P.sanity < LOW_SAN });
      if (r.up) note(`${travelerName(id)}更認得你了。`, "good");
      if (pick) {
        heard(id, pick.sid);
        if (table) { close(); table(pick.lines[0].text); return; }
        snd("flip");
        say.hidden = false;
        say.replaceChildren(...pick.lines.map(l => h("p", null, h("b", null, travelerName(l.who) + "："), l.text.split("｜").join(""))));
      }
    }
    paint();
  }
  paint();
  return { button, say };
}

// 每種拜託怎麼做（台詞看不出來，另外寫一行；好玩審查）
const HOW = {
  visit: () => "到別的館友開著的展廳參觀壹下。",
  eat: () => "在餐車買東西吃或喝。",
  tell: to => `打開${travelerName(to)}的卡，按「聊聊」。`,
  cellar: () => "下壹趟地下再回來。",
  read: () => "到圖書館讀壹頁。",
  board: () => "去看壹下公佈欄。",
};
// 讀書、公佈欄、下地下伺服器看不到：畫面記「接下以後有沒有做」，沒做就不送交差
const SEEN = ["read", "board", "cellar"];
// 記號分帳號：同壹台電腦換人登入，不算到別人的
const key = k => `pm_npc_${(NET.me && NET.me.id) || ""}_${k}`;
const stamp = k => { try { return +localStorage.getItem(key(k)) || 0; } catch (e) { return 0; } };
const mark = k => { try { localStorage.setItem(key(k), String(nowMs())); } catch (e) { /* 存不了就算了 */ } };
document.addEventListener("pm-did", e => mark("did_" + e.detail));
const didSince = (id, kind) => { const at = stamp("ask_" + id), did = stamp("did_" + kind); return did > 0 && (at ? did >= at : nowMs() - did < 86400000); }; // at 沒有＝在別台接的：今天做過就算

// 旅客卡上的專屬拜託（決定 0263）：今天那件由伺服器跟著卡片給（c.errand）。沒有回 null；他不在的時候，接下了的還留著
export function errandBox(id, c, onRel) {
  const list = (roster(id) || {}).errands, o = c.errand;
  if (!list || !o) return null;
  const here = !!c.where && c.where.at !== "cellar";
  if (!here && !o.accepted && !o.done) return null;
  const er = o.alt && list[o.k] && list[o.k].alt ? list[o.k].alt : list[o.k];
  if (!er) return null;
  let accepted = !!o.accepted, done = !!o.done, busy = false, full = false;
  const box = h("div", { class: "gv-ask npk-ask" });
  const how = () => (!here ? "他現在不在，晚上再來交。"
    : (HOW[er.kind] || (() => ""))(er.to) + (er.to && !(c.with || []).includes(er.to) ? `（${travelerName(er.to)}現在不在，晚上八點以後找得到。）` : "") + `做完熟識度 +${NUM.npcRel.traveler.src.ask.xp}。`);
  const paint = () => {
    box.classList.toggle("done", done);
    box.replaceChildren(h("span", null, h("b", null, "拜託："), done ? er.done : er.ask),
      done ? h("small", { class: "npk-how" }, full ? "做完了。今天的好感滿了。" : "做完了") : h("small", { class: "npk-how" }, how()),
      done ? null : btn(accepted ? "交差" : "接下", () => go(), "small primary", { disabled: busy || !here || !(NET.loggedIn || dev()) ? true : null }));
  };
  async function go() {
    if (accepted && SEEN.includes(er.kind) && !dev() && !didSince(id, er.kind)) { snd("error"); note("還沒做喔。", "bad"); return; }
    busy = true; paint();
    let r = null;
    if (dev()) r = { ok: true };
    else try { const x = await (accepted ? NET.call("casino", { act: "giver", op: "askDone", id }) : NET.call("casino", { act: "giver", op: "ask", id })); r = x && x.giver ? x.giver : x; } catch (e) { r = { ok: false, reason: e && e.message }; }
    busy = false;
    if (!r || !r.ok) { snd("error"); note((r && r.reason) || "還沒做完。", "bad"); paint(); return; }
    heard(id, `errand.${o.k}${o.alt ? "a" : ""}.${accepted ? "done" : "ask"}`);
    if (accepted && onRel) onRel(r);
    if (accepted) { done = true; full = r.gained === 0; snd("coin"); if (r.up) note(`${travelerName(id)}更認得你了。`, "good"); }
    else { accepted = true; mark("ask_" + id); snd("flip"); }
    paint();
  }
  paint();
  return box;
}
