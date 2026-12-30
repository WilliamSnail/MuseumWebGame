// ================================================================
//  交代人互動的畫面（決定 0151，11-21 翊文；規劃 docs/規劃/NPC/交代人互動規劃.md）：點他閒聊、熟識度、不在時的字條、臨時拜託、送佩佩。
//  規則在伺服器（casino act "giver"，shared/social/giver.js）：這裡只問「現在的樣子」（op info）、做動作（tap／ask／askDone／gift）、把聽過的句子 id 交給伺服器記（heard）。
//  句子挑哪壹句由畫面決定（台詞在 shared/npc/givers.js）；伺服器只記 id，圖書館的「交談紀錄」（ui_giver_log.js）再從 id 查字。
//  零件：giverTalk(id)＝壹張互動卡（giverNote 把它接在交代的那句後面）；giverLvTag(id)＝任務板用的壹小格熟識度。
//  句子 id：<交代人>:chat.<時段|annoyed|lowSan|named>:<序>、<交代人>:chat.mention.<對方>:<序>、pair:<a>-<b>:<段>（串門子，記在 a 名下）、<交代人>:away.<時段>:<序>、<交代人>:errands:<k>:ask|done、<交代人>:gift.<love|ok|off>:<序>。
//  樣式在 css/panels/tasks.css（前綴 gv-）。動畫都是壹次性的。
// ================================================================
import { GIVERS } from "../../../shared/npc/givers.js";
import { nowMs, todayStr } from "../../../shared/core/logic_base.js";
import { NET } from "../core/net_firebase.js";
import { needSaved } from "../core/save_wait.js";
import { ADDONS, P, PANELS } from "../core/ui_core.js"; import { btn, h, note, snd } from "../core/ui_dom.js";
import { tipOn } from "../core/ui_tip.js";

export const GV_LV = ["陌生", "認得", "熟悉", "信得過"];
const ANNOYED_AT = 4, TAP_MAX = 8; // 要跟 NUM.npcRel.tapAnnoyed、tapMax 壹樣（伺服器為準；這裡只決定畫面說哪壹句）
const TIP = { title: "熟識度", what: "做他交代的事、來看他、聊天、送他佩佩，都會讓他更認得你。只換說的話和稱號，不給籌碼。" };

// 時段（台灣時間）：早 5～11、午 11～17、晚 17～23、深夜 23～5
export function giverSlot(ms = nowMs()) {
  const hr = (Math.floor(ms / 3600000) + 8) % 24;
  return hr >= 5 && hr < 11 ? "morning" : hr >= 11 && hr < 17 ? "noon" : hr >= 17 && hr < 23 ? "evening" : "night";
}
export const giverDayNo = () => Math.max(0, Math.floor((Date.parse(todayStr() + "T00:00:00Z") - Date.parse("2026-01-01T00:00:00Z")) / 86400000)) || 0;
const nick = () => (NET.me && NET.me.nick) || "館友";
// 提到別人時，句子裡的稱呼（點了展開他的卡）
const MENTION_WORD = { yuga: "荷官", hall: "堂主", postman: "郵差", clerk: "店員", scale: "阿秤", number: "號碼機" };
export const giverFill = s => String(s).split("{name}").join(nick());
// 他現在不在嗎：這個時段沒有閒聊、但有字條
export function giverAway(id, slot = giverSlot()) {
  const G = GIVERS[id];
  return !!G && !((G.chat && G.chat[slot]) || []).length && !!((G.away && G.away[slot]) || []).length;
}
// 挑壹句：{ text, sid }。n＝今天點了幾下（伺服器回的）
export function giverPickLine(id, n, lv) {
  const G = GIVERS[id], slot = giverSlot(), day = giverDayNo();
  if (!G) return null;
  const from = (path, arr, mention) => { const a = arr || []; if (!a.length) return null; const i = (day + n * 2 + id.length) % a.length; return { text: giverFill(a[i]), sid: `${id}:${path}:${i}`, mention: mention || null }; };
  if (giverAway(id, slot)) return from(`away.${slot}`, G.away[slot]);
  if (n >= ANNOYED_AT) return from("chat.annoyed", G.chat.annoyed);
  if (typeof P.sanity === "number" && P.sanity < 30 && n % 3 === 1) { const r = from("chat.lowSan", G.chat.lowSan); if (r) return r; }
  if (lv >= 2 && n % 3 === 0 && G.chat.mention) { const ks = Object.keys(G.chat.mention).sort(), o = ks.length ? ks[(day + n) % ks.length] : null, r = o && from(`chat.mention.${o}`, G.chat.mention[o], o); if (r) return r; } // Lv2 起：提到別的交代人（chat.mention）
  if (lv >= 1 && n % 3 === 2) { const r = from("chat.named", G.chat.named); if (r) return r; }
  return from(`chat.${slot}`, G.chat[slot]) || from("chat.morning", G.chat.morning);
}

// ---------- 伺服器 ----------
let INFO = null, infoDay = "", loading = null; // infoDay：哪天問的
const info = () => (INFO && infoDay === todayStr() ? INFO : null); // 只認今天問的：網頁開著過了早上五點，昨天的「送過了」「聊夠了」不能再用（12-25）
const cards = new Set();
export const giverWatch = el => { cards.add(el); return el; }; // 讀回來要重畫的元素（要有 paint）
const paintAll = () => cards.forEach(c => (c.isConnected ? c.paint() : cards.delete(c)));
export function giverLoad(force) {
  if (!NET.loggedIn) return null;
  if (info() && !force) return info();
  const day = todayStr();
  if (!loading) loading = NET.call("casino", { act: "giver", op: "info" }).then(r => { const g = r && r.ok && (r.giver || r); if (g) { INFO = g; infoDay = day; } }).catch(() => {}).then(() => { loading = null; paintAll(); });
  return info();
}
async function ask(data) {
  try {
    if (data.op === "gift") await needSaved(NET); // 送東西、任務做完伺服器會讀存檔；別的只記在他那邊，不用等
    if (data.op === "taskDone") await NET.flush().catch(() => {}); // 存檔略過：背景送的，沒有按鈕在等；沒送成也照叫伺服器
    const r = await NET.call("casino", Object.assign({ act: "giver" }, data)); return r && r.giver ? Object.assign({}, r.giver, { ok: r.ok, rev: r.rev }) : r; } catch (e) { return { ok: false, reason: (e && e.message) || "沒辦法。" }; }
}
export const giverHeard = (id, ids) => { const l = ids.filter(Boolean); if (l.length && NET.loggedIn) NET.call("casino", { act: "giver", op: "heard", id, ids: l }).catch(() => {}); };
const visitSent = new Set(); // 今天已經報過「來了」的（哪天/哪位）：伺服器壹天只算壹次，這裡只是少打壹點 API
document.addEventListener("newday", () => { paintAll(); setTimeout(() => { if ([...cards].some(c => c.isConnected)) giverLoad(true); }, 3000); }); // 換日（boot.js 的 tick）：開著的卡先照今天畫，晚三秒再問（伺服器的五點可能慢壹點點）
const view = id => ((info() || {}).givers || []).find(g => g.id === id);
const chatted = id => { const v = view(id); return !!v && v.taps >= TAP_MAX; }; // 今天聊夠了
export const giverChat = (id, gone) => !!GIVERS[id] && !!NET.loggedIn && !gone && !giverAway(id) && !chatted(id); // 現在按得到「聊聊」（地圖的名單也問這支，ui_map.js；gone＝他去館裡了）
// 旅客的聊聊（決定 0262）今天還按得到嗎（伺服器的 info 只列有台詞的旅客）；在不在館裡由呼叫的人看
export const travelerCanChat = id => { const c = ((info() || {}).chats || []).find(x => x.id === id); return !!NET.loggedIn && !!c && c.taps < TAP_MAX; };
const offerOf = id => ((info() || {}).offers || []).find(o => o.id === id);
export const giverOffer = id => { const o = offerOf(id); return !!o && !o.done; }; // 他有臨時拜託還沒做完（房間頂上那顆鈕的小點用）

// 熟識度：四格（目前那格依這級已經漲了多少塗滿壹部分）＋級名＋「再 N 點」（11-21 qa：看不出同級內有漲）
const LV_FROM = [0, 10, 40, 100]; // 要跟 NUM.npcRel.giver.lv 壹樣
function pips(v) {
  const lv = v ? v.lv : 0, frac = v && v.next ? Math.max(0, Math.min(1, ((v.xp | 0) - LV_FROM[lv]) / Math.max(1, v.next - LV_FROM[lv]))) : 0;
  return h("span", { class: "gv-lv", title: v && v.next ? `再 ${v.left} 點到「${GV_LV[Math.min(3, lv + 1)]}」` : "" },
    [0, 1, 2, 3].map(i => h("i", { class: i < lv ? "on" : i === lv ? "cur" : "", style: i === lv && frac ? `--f:${Math.round(frac * 100)}%` : null })), h("small", null, GV_LV[lv] || GV_LV[0]),
    v && v.next ? h("small", { class: "gv-left" }, `再 ${v.left} 點`) : null);
}
export function giverLvTag(id) {
  const el = h("span", { class: "gv-lvtag" });
  el.paint = () => el.replaceChildren(pips(view(id)));
  cards.add(el); el.paint(); tipOn(el, TIP); giverLoad();
  return el;
}

// 句子裡他提到的那位的稱呼變成可以點的連結；句子裡找不到稱呼就接在後面
function mentionText(text, who, toggle, open) {
  const word = MENTION_WORD[who], i = word ? text.indexOf(word) : -1, link = txt => h("a", { class: "gv-mention", href: "#", role: "button", "aria-expanded": open ? "true" : "false", title: open ? "收起" : "看他的卡", onclick: e => { e.preventDefault(); toggle(); } }, txt);
  return i < 0 ? [text, " ", link("（看" + (word || "他") + "）")] : [text.slice(0, i), link(word), text.slice(i + word.length)];
}

// 小故事的第 i 段（0～2）：3 句壹次講完；第 3 段後面接那句括號。交談紀錄畫的是同壹份
export function giverStory(id, i) {
  const S = (GIVERS[id] || {}).story, p = S && S.parts && S.parts[i];
  return p ? p.concat(i === 2 && S.last ? [S.last] : []).map(giverFill).join("\n") : null;
}

// ---------- 互動卡 ----------
export function giverTalk(id) {
  const G = GIVERS[id];
  if (!G) return null;
  const box = h("div", { class: "gv-talk" });
  let said = null, busy = false, mention = null, open = false, day = todayStr(); // mention：這句提到的那位（點他的名字展開他的卡）
  const paint = () => {
    if (day !== todayStr()) { day = todayStr(); said = mention = null; } // 昨天說的話收掉
    const v = view(id), away = giverAway(id), came = `${day}/${id}`, over = chatted(id);
    if (v && !v.visited && !visitSent.has(came) && NET.loggedIn) { visitSent.add(came); ask({ op: "visit", id }).then(r => { if (r && r.ok) { stat(r); reload(); } }); } // 進他待的地方壹天 +1 熟識度（不在的時段看字條也算）
    const of = offerOf(id), er = of && G.errands && G.errands[of.k];
    const rows = [h("div", { class: "gv-talk-r" },
      h("span", { class: "gv-lvwrap" }, pips(v)),
      away ? h("small", { class: "gv-away" }, "他現在不在，留了字條") : null,
      h("span", { class: "gv-acts" },
        btn(over ? "改天再聊" : away ? "看字條" : "聊聊", () => chat(), "small gv-b", { disabled: (over || !NET.loggedIn || busy) ? true : null, title: over ? "今天聊夠了" : "點他說說話" }),
        btn("送佩佩", () => gift(), "small gv-b", { disabled: !NET.loggedIn || busy || (v && v.gifted) ? true : null, title: v && v.gifted ? "今天已經送過他了" : "送他壹隻佩佩" })))];
    if (said) rows.push(h("p", { class: "gv-say", role: "status" }, mention ? mentionText(said, mention, () => { open = !open; paint(); }, open) : said.includes("\n") ? said.split("\n").map(x => h("span", { class: "gv-s" + (x.startsWith("（") ? " aside" : "") }, x)) : said)); // 小故事：壹句壹段，括號那句淡壹點
    if (said && mention && open && ADDONS.giverStrip) { const c = ADDONS.giverStrip([mention]); if (c) rows.push(c); }
    else if (away) rows.push(h("p", { class: "gv-say gv-note", role: "status" }, giverFill(((G.away || {})[giverSlot()] || [""])[0])));
    if (of && er) rows.push(h("div", { class: "gv-ask" + (of.done ? " done" : "") },
      h("span", null, h("b", null, "臨時拜託："), giverFill(of.done ? er.done : er.ask)),
      of.done ? h("small", null, "做完了") : of.accepted ? btn("做完了", () => askDone(of), "small primary", { disabled: busy ? true : null }) : btn("接下", () => take(of), "small primary", { disabled: busy ? true : null })));
    box.replaceChildren(...rows);
  };
  const stat = r => { if (r && r.ok && r.up) note(`${G.name}更認得你了：${GV_LV[r.lv] || ""}。`, "good"); };
  const reload = () => { INFO = null; return giverLoad(true); };
  async function chat() {
    if (busy) return;
    busy = true; paint();
    const r = await ask({ op: "tap", id, story: 1 });
    busy = false;
    if (!r || !r.ok) { snd("error"); note((r && r.reason) || "現在聊不了。", "bad"); reload(); return; }
    if (r.over) { said = "改天再聊吧。"; reload(); return; }
    snd("flip");
    const told = r.story != null ? giverStory(id, r.story) : null, pick = told ? { text: told, mention: null, sid: `${id}:story:${r.story}` } : giverPickLine(id, r.n | 0, r.lv | 0);
    if (pick) { said = pick.text; mention = pick.mention; open = false; giverHeard(id, [pick.sid]); }
    stat(r); reload();
  }
  async function take(of) {
    busy = true; paint();
    const r = await ask({ op: "ask", id });
    busy = false;
    if (!r || !r.ok) { snd("error"); note((r && r.reason) || "沒辦法。", "bad"); } else { snd("flip"); giverHeard(id, [`${id}:errands:${of.k}:ask`]); }
    reload();
  }
  async function askDone(of) {
    busy = true; paint();
    const r = await ask({ op: "askDone", id });
    busy = false;
    if (!r || !r.ok) { snd("error"); note((r && r.reason) || "還沒做完。", "bad"); } else { snd("coin"); giverHeard(id, [`${id}:errands:${of.k}:done`]); stat(r); }
    reload();
  }
  function gift() {
    if (!PANELS.giftTo) { note("現在送不了。", "bad"); return; }
    PANELS.giftTo({ id, nick: G.name, intro: `${G.name}收下就不還了（壹天壹隻）。他喜歡什麼，自己猜。`, noAct: true, via: async item => {
      const r = await ask({ op: "gift", id, item });
      if (!r || !r.ok) throw new Error((r && r.reason) || "送不出去。");
      const key = r.react === "like" ? "love" : r.react === "off" ? "off" : "ok", list = (G.gift && G.gift[key]) || [], i = list.length ? (giverDayNo() + id.length) % list.length : 0;
      if (list.length) { said = giverFill(list[i]); giverHeard(id, [`${id}:gift.${key}:${i}`]); }
      stat(r); reload();
      return { rev: r.rev, text: (said || "收下了").replace(/。+$/, ""), close: true };
    } });
  }
  box.paint = paint; cards.add(box); paint(); giverLoad();
  return box;
}
// 領了他交代的每日任務的獎勵之後叫（ui_story.js 用 ADDONS.giverTaskDone）：伺服器壹天壹位 +4
ADDONS.giverTaskDone = async id => { if (!GIVERS[id] || !NET.loggedIn) return; const r = await ask({ op: "taskDone", id }); if (r && r.ok && r.up) note(`${GIVERS[id].name}更認得你了：${GV_LV[r.lv] || ""}。`, "good"); INFO = null; giverLoad(true); };
ADDONS.giverTalk = giverTalk;
ADDONS.giverLvTag = giverLvTag;
