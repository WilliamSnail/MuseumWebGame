// ================================================================
//  館外地圖（圖書館的「地圖」頁籤，11-16；12-22 整個重畫；決定 0174、0209）
//  - 規則在 shared/world/map.js（哪些點看得到、亮到什麼程度），資料是 shared/world/map_data.js（content/map/館外.json 打包，揭露當天才寫進去）。
//  - 底圖是壹張畫好的城鎮圖（MAP_TOWN → web/public/map/town-*.svg，tools/content/pack/map_draw.cjs 畫的）；地點的圖示和名字在這裡疊上去，位置照資料的 x、y。
//  - 兩階亮度：日期到了＝灰的圖示寫「看不清」；拿到對應線索（need）＝看得到名字、現在這句和住的人。
//  - 不是地方的東西（place: "clip"，例如撿到的壹頁）收在左下角的「夾頁」。
//  - 手機：上面整張地圖，下面壹條「最近變的」；點了地點換成那裡的壹句話，「看更多」把抽屜拉上來。電腦：左地圖、右抽屜。都不用捲。
//  - 每日任務「去地圖上找哪裡變了」還沒找到的時候：不亮金點、不列「最近變的」，只放交代人那句提示；點錯跟你說不是這裡，點對了才亮。
//  - 沒有任何價格、數字、集團的錢，不寫別的館的名字和總數。
// ================================================================
import { nowMs, todayStr } from "../../../shared/core/logic.js";
import { taipeiHour } from "../../../shared/social/applause.js";
import { FRESH_KEY, isFresh } from "../../../shared/core/fresh.js";
import { mapBend, mapHallSplit, mapInHouse, mapMarkKey, mapPeople, mapSpots } from "../../../shared/world/map.js";
import { fetchMark } from "../../../shared/story/fetch.js";
import { giverName, taskCount } from "../../../shared/story/core.js";
import { MAP_TOWN } from "../../../shared/world/map_data.js";
import { NPC_ROSTER } from "../../../shared/npc/roster.js";
import { ADDONS, P, ROOM_NAMES, persist, updateStatus } from "../core/ui_core.js"; import { NET } from "../core/net_firebase.js"; import { UI, h, snd, sndFile } from "../core/ui_dom.js";
import { curWeek } from "../panels/ui_story.js";
import { npcBust } from "../panels/npc_bust.js";
import { giverChat, giverLoad, giverWatch, travelerCanChat } from "../panels/ui_giver_talk.js"; import { openNpcCard } from "../panels/ui_npc_card.js";

const IMG = n => `/map/${n}.webp`;
const ICONS = new Set(["lamp", "umbrella", "shop", "market", "bridge", "gate", "mailbox", "cup", "stop", "school", "signboard", "island", "harbour", "pawn", "netcafe", "blank"]);
const CLIP_ART = { L3: "stamp-ring3", L2: "stamp-square", L4: "stamp-header" }; // 夾頁裡每壹張蓋的章
const WATERY = new Set(["bridge", "harbour", "island"]); // 水邊的地點（點了有水波聲，Pixabay「Water Waves」）
const pic = (src, cls) => h("img", { class: cls || null, src, alt: "", "aria-hidden": "true", draggable: "false" });
const iconOf = s => (s.id === "m-hall" ? "/lobby/nav-lobby.webp" : "") || IMG(s.place === "clip" ? CLIP_ART[s.layer] || "stamp-ring3" : "icon-" + (ICONS.has(s.icon) ? s.icon : "blank"));
const isNew = s => isFresh(P, "origin", FRESH_KEY.map(s));
const nameOf = s => (s.lit ? s.short || s.name : "看不清");
const md = d => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const nowSpots = () => mapSpots(todayStr(), P);
const townOf = () => MAP_TOWN[String(mapBend(todayStr()))] || Object.values(MAP_TOWN).pop();

// 還沒找到的「哪裡變了」（今天的先，這週前幾天沒做的也算）
const mapJobs = () => { const W = curWeek(), t = todayStr(); return W && !W.past ? W.days.flatMap(d => d.daily || []).filter(x => x.kind === "map" && x.date <= t && !taskCount(P, W, x)).sort((a, b) => (a.date < b.date ? 1 : -1)) : []; };
function found(j) { fetchMark(P, [mapMarkKey(j.at, j.date)], todayStr()); persist(); snd("unlock", 0.6); setTimeout(updateStatus, 0); } // 任務完成的提示由 storyTick 出

// 頁籤上的數字（圖書館的頁籤用，ui_origin.js）：[幾個點, 0, 新的幾個]。「沒讀幾個」是書的說法，這裡不寫
export function mapTabCounts() {
  const v = nowSpots();
  return [v.length, 0, v.filter(isNew).length];
}
ADDONS.mapCounts = mapTabCounts;
// 這本書寫到地圖上的哪裡（書的最後面放「在地圖上看」用）；看不清的不給
ADDONS.mapOfBook = title => nowSpots().find(s => s.lit && [s].concat(s.old).some(l => (l.read || []).some(r => r.kind === "book" && r.title === title))) || null;

// 現在在館裡的旅客 { id: 房間 }：打開地圖時跟伺服器問壹次大廳那份名單，開著的時候不再問。沒登入、還沒問到、問不到都是空的，大家照平常那句；問到了，下壹次點地點才用，看到壹半的字不會自己換掉
let house = {};
async function askHouse() {
  house = {}; if (UI.mapHouse) { house = mapInHouse(UI.mapHouse); return; } /* mapHouse：測試畫面的假名單 */ if (!(UI.net && NET.loggedIn)) return; giverLoad(); /* 今天聊夠了沒，「可以聊聊」要看 */
  try { const r = await NET.call("casino", { act: "hallFeed" }), now = r && r.ok && r.in; if (now) house = mapInHouse(Object.assign({}, now.rooms, { casino: { ids: ((now.casino || {}).ids || []).concat((((now.rooms || {}).casino) || {}).ids || []) } })); } catch (e) { /* 問不到：照平常那句 */ }
}
const roomOf = room => (room === "hall" ? "展廳" : ROOM_NAMES[room] || "別的房間");
// 名字旁邊的「可以聊聊」：卡上按得到「聊聊」才寫。沒登入、不在、今天聊夠了、去館裡了都不寫；聊到壹半聊夠了會自己收掉
function talkTag(id, room) {
  const el = h("em", null, "可以聊聊"); el.paint = () => { el.hidden = UI.mapHouse ? !!room : !giverChat(id, !!room); }; el.paint();
  return giverWatch(el);
}
// 旅客的「可以聊聊」：人在館裡（不含地下）、今天還沒聊夠才寫
function travTag(id, room) {
  const el = h("em", null, "可以聊聊"); el.paint = () => { el.hidden = !(room && room !== "cellar" && travelerCanChat(id)); }; el.paint();
  return giverWatch(el);
}
// 壹位旅客壹行，整行可以按，打開他的卡。inn：館那壹格的「現在來館裡的人」，只寫在哪壹間
function who(p, inn) {
  const n = NPC_ROSTER.find(x => x.id === p.id), room = inn || (p.home ? "" : house[p.id]);
  if (!n) return h("li", null, h("p", { class: "map-who dim" }, "（還看不清）"));
  return h("li", null, h("button", { type: "button", class: "map-who" + (room && !inn ? " out" : ""), onClick: () => { snd("click"); openNpcCard(p.id, n.name); } }, npcBust(p.id, n.name, "map-bust"), h("span", null, h("b", null, n.name, p.talk ? talkTag(p.talk, room) : n.chat ? travTag(p.id, inn || house[p.id]) : null), h("small", null, inn ? `在${roomOf(room)}。` : room ? `去館裡了，在${roomOf(room)}。` : p.line)), h("i", { "aria-hidden": "true" }, "›")));
}
// 這個地方可以聊聊、送佩佩的人：[名冊的 id, 交代人的 id, 卡上寫的地方]（11-21）。名單排最前面，手機不會被收進「還有幾位」
const TALK = { "m-mailbox": ["c-postman", "postman", "巷口"], "m-nightmarket": ["v-scale", "scale", "夜市口"] };
const SHOW = 4; // 手機的抽屜先列幾位，其他的按「還有幾位」（電腦全部列）
const crew = l => h("ul", { class: "map-whos" }, l);
// 在哪裡讀到的：找得到那本書才做成可以按的
function readRow(r) {
  const open = r.kind === "book" && ADDONS.storyOpener ? ADDONS.storyOpener(r.title) : null, t = r.kind === "market" ? `市場新聞：${r.title}` : `《${r.title}》`;
  return open ? h("button", { type: "button", class: "map-row", onClick: open }, h("span", null, t), h("i", null, "打開這本")) : h("p", { class: "map-from" }, t, r.date ? h("small", null, md(r.date)) : null);
}
const block = (title, ...kids) => h("section", null, h("h4", null, title), ...kids);
// 這個地方的人，分好塊：[[標題, [壹行壹行]]]
function people(s) {
  const l = mapPeople(s.id, todayStr(), null, UI.mapHour || taipeiHour(nowMs())) /* mapHour：只有測試畫面會給 */, talk = (TALK[s.id] || [])[0]; l.sort((a, b) => Number(b.id === talk) - Number(a.id === talk));
  if (talk) l.forEach(p => { p.talk = p.id === talk ? TALK[s.id][1] : null; });
  if (s.id !== "m-hall") return l.length ? [["平常在這裡的人", l.map(p => who(p))]] : [];
  const { work, inn } = mapHallSplit(l, house), row = p => who(Object.assign({ home: true }, p), p.room);
  return [["在館裡做事的人", work.map(row)], ["現在來館裡的人", inn.filter(p => NPC_ROSTER.some(n => n.id === p.id)).map(row)]].filter(b => b[1].length);
}
// 壹個地方的全部：現在這句、以前的、住的人、在哪裡讀到
function detail(s, all) {
  if (!s.lit) return [h("p", { class: "map-hint" }, "這裡有東西，但你還沒有拿到關於這裡的線索。讀讀書、逛逛各個房間，再回來看。")];
  let n = 0; const here = people(s), sum = here.reduce((a, b) => a + b[1].length, 0);
  const t = TALK[s.id], giver = t && ADDONS.giverStrip ? ADDONS.giverStrip([t[1]], t[2]) : null;
  return [h("p", { class: "map-line" }, s.line),
    ...here.map(([t, l]) => { const from = n; n += l.length; l.forEach((e, i) => { if (from + i >= SHOW) e.className = "over"; }); const b = block(t, crew(l)); if (from >= SHOW) b.className = "over"; if (!from && sum > SHOW) b.firstChild.append(h("button", { type: "button", class: "map-rest", onClick: all }, `還有 ${sum - SHOW} 位`, h("i", { "aria-hidden": "true" }, "›"))); return b; }), giver,
    s.old.length ? block("以前寫的", h("ul", { class: "map-old" }, s.old.map(o => h("li", null, h("time", null, md(o.from)), h("span", null, o.line))))) : null,
    s.read && s.read.length ? block("在哪裡讀到的", s.read.map(readRow)) : null];
}

export function worldMap() {
  askHouse(); const at = UI.mapAt; let hit = UI.mapHit || null, all = nowSpots(); UI.mapAt = UI.mapHit = null; // UI.mapAt：從書裡點過來的那個地方；UI.mapHit：剛找到的那個任務
  const keyOf = s => (s.place === "clip" ? "clip" : s.id), keyAt = id => { const s = all.find(x => x.id === id); return s ? keyOf(s) : null; };
  const openJobs = () => mapJobs().filter(j => keyAt(j.at)), jobAt = key => jobs.find(j => keyAt(j.at) === key); let jobs = openJobs(); // 還沒找到的「哪裡變了」（同一週可能有兩題，點對哪一題都算）
  if (at && jobAt(keyAt(at))) { hit = jobAt(keyAt(at)); found(hit); jobs = openJobs(); all = nowSpots(); }
  const job = jobs[0] || null;
  const spots = all.filter(s => s.place !== "clip"), clips = all.filter(s => s.place === "clip").sort((a, b) => (hit ? Number(b.id === hit.at) - Number(a.id === hit.at) : 0)); // 剛找到的那張排第一
  const recent = all.slice().sort((a, b) => Number(isNew(b)) - Number(isNew(a)) || (a.changed < b.changed ? 1 : a.changed > b.changed ? -1 : 0)).slice(0, 3); // 還沒看過的先，再照日期
  const dots = new Set(job ? [] : all.filter(isNew).sort((a, b) => (a.changed < b.changed ? 1 : -1)).slice(0, 5).map(s => s.id)); // 金點最多五個：第壹次來的人全部都是新的，全標等於沒標
  const seen = new Set(), hitKey = hit ? keyAt(hit.at) : null;
  let sel = hitKey || (at ? keyAt(at) : null), open = !!hitKey, crowd = false; /* crowd：手機按了「還有幾位」，抽屜只放人 */ // 找到了：手機的抽屜直接拉開，看得到郵差怎麼說、以前寫什麼

  const btn = (key, cls, style, label, ...kids) => h("button", { type: "button", class: "map-spot" + cls, style, dataset: { id: key }, "aria-label": label, "aria-pressed": "false", onClick: () => pick(key) }, ...kids);
  const spotBtn = s => (s.id === "m-hall" ? btn(s.id, " hall" + (dots.has(s.id) ? " new" : ""), { left: s.x + "%", top: s.y + "%" }, "館", h("span", null, "館"))
    : btn(s.id, (s.lit ? "" : " dim") + (dots.has(s.id) ? " new" : ""), { left: s.x + "%", top: s.y + "%" }, s.lit ? s.name : "這裡有東西，還看不清", pic(iconOf(s)), h("span", null, nameOf(s))));
  const clipBtn = clips.length ? btn("clip", " clip" + (clips.some(s => dots.has(s.id)) ? " new" : ""), { left: "10.5%", top: "88%" }, `夾頁，${clips.length} 張`, pic(IMG("stamp-header")), h("span", null, `夾頁 ${clips.length}`)) : null;
  const paper = h("div", { class: "map-paper" }, h("img", { class: "map-town", src: townOf(), alt: "館外的地圖", draggable: "false" }), ...spots.map(spotBtn), clipBtn);
  const side = h("aside", { class: "map-side", "aria-live": "polite" }), page = h("div", { class: "map-page" + (job ? " map-asking" : "") }, h("div", { class: "map-stage" }, paper), side);

  const chip = s => h("button", { type: "button", class: "map-row" + (dots.has(s.id) && !seen.has(keyOf(s)) ? " new" : ""), onClick: () => pick(keyOf(s), true) }, pic(iconOf(s)), h("span", null, nameOf(s), h("small", null, s.lit ? s.line : "還沒有線索")));
  const list = () => h("section", { class: "map-all" }, h("h4", null, "全部的地方"), h("div", { class: "map-grid" }, spots.map(s => h("button", { type: "button", class: "map-row" + (s.lit ? "" : " dim") + (sel === s.id ? " on" : ""), onClick: () => pick(s.id, true) }, pic(iconOf(s)), h("span", null, nameOf(s)))).concat(clips.length ? h("button", { type: "button", class: "map-row" + (sel === "clip" ? " on" : ""), onClick: () => pick("clip", true) }, pic(IMG("stamp-header")), h("span", null, "夾頁")) : [])));
  const sayOf = (j, text) => text ? h("p", { class: "map-say" }, j.giver ? h("b", null, giverName(j.giver)) : null, text) : null; // 交代人那句（提示、找到以後的話）
  const asks = () => jobs.map(j => sayOf(j, j.says)); // 還沒找到的提示：今天的先
  function body() {
    const s = spots.find(x => x.id === sel), clip = sel === "clip";
    if (!s && !clip && job) return [h("h3", { class: "map-t" }, "哪裡變了？", h("small", null, "點點看地圖上的地方")), ...asks(), list()];
    if (!s && !clip) return [h("h3", { class: "map-t" }, recent.some(isNew) ? "有變的地方" : "最近變的"), all.length ? h("div", { class: "map-recent" }, recent.map(chip)) : h("p", { class: "map-hint" }, "地圖上還沒有任何標記。有消息的時候，會壹個壹個浮出來。"), list()];
    if (crowd && s && s.lit) return [h("button", { type: "button", class: "map-back", onClick: () => { crowd = false; draw(); } }, h("i", { "aria-hidden": "true" }, "‹"), `回到${nameOf(s)}`), ...people(s).map(([t, l]) => block(t, crew(l)))];
    const close = h("button", { type: "button", class: "map-x", "aria-label": "收起來", onClick: () => pick(null) }, "✕"), more = h("button", { type: "button", class: "map-more", "aria-expanded": String(open), onClick: () => { open = !open; crowd = false; draw(); } }, open ? "收起來" : "看更多");
    const head = h("div", { class: "map-h" }, pic(clip ? IMG("stamp-header") : iconOf(s)), h("h3", null, clip ? "夾頁" : s.lit ? s.name : "看不清", sel === hitKey ? h("small", { class: "yes" }, "就是這裡！") : job ? h("small", null, "不是這裡，再找找") : null), more, close);
    const ask = job && sel !== hitKey; // 點錯了：手機那一條留著提示，那個地方的句子收在「看更多」裡
    return [head, ask ? asks()[0] : null, h("p", { class: "map-brief" + (ask ? " map-off" : "") }, clip && sel === hitKey ? all.find(x => x.id === hit.at).line : clip ? `夾在地圖邊邊的 ${clips.length} 張紙。` : s.lit ? s.line : "這裡有東西，你還沒有線索。"),
      h("div", { class: "map-full" }, sel === hitKey ? sayOf(hit, hit.done) : null, ...(ask ? asks().slice(1) : []), ...(clip ? clips.map(c => h("article", { class: "map-clip" }, h("div", { class: "map-h" }, pic(iconOf(c)), h("h3", null, c.lit ? c.name : "看不清")), ...(c.lit ? detail(c) : [h("p", { class: "map-hint" }, "紙是有的，上面的字還看不懂。")]))) : detail(s, () => { crowd = true; draw(); }))), list()].filter(Boolean);
  }
  // 抽屜拉上來會蓋住地圖：被碰到的地點整顆收起來，不留半顆；抽屜收起來就回來。抽屜改高度沒有用：不管多高，選哪個地點都有別的被切到（12-25 量過）
  const cover = () => { if (!page.isConnected) return; const st = page.querySelector(".map-stage").getBoundingClientRect(), sd = side.getBoundingClientRect(), end = sd.left < st.right - 1 ? Math.min(st.bottom, sd.top) : st.bottom; paper.querySelectorAll(".map-spot").forEach(el => { const r = el.getBoundingClientRect(); el.classList.toggle("away", open && Math.min(r.bottom, end) - Math.max(r.top, st.top) < r.height - .5); }); };
  function draw() {
    if (!open) paper.querySelectorAll(".map-spot").forEach(el => el.classList.remove("away")); setTimeout(cover, 320); // 沒有滑的（減少動態）靠這個；有滑的，滑完再量壹次（下面的 transitionend），慢的手機 320 毫秒還沒滑完
    page.classList.toggle("sel", !!sel); page.classList.toggle("open", open); page.classList.toggle("crowd", crowd);
    side.replaceChildren(...body()); side.scrollTop = 0;
    const s = spots.find(x => x.id === sel); paper.style.setProperty("--at", s ? s.y : sel === "clip" ? 88 : 0); // 抽屜拉上來時，地圖往上移，選到的那個還看得到
    paper.querySelectorAll(".map-spot").forEach(el => { const on = el.dataset.id === sel; el.classList.toggle("on", on); el.classList.toggle("hit", el.dataset.id === hitKey); el.setAttribute("aria-pressed", String(on)); if (seen.has(el.dataset.id)) el.classList.remove("new"); });
  }
  function pick(key, keep) {
    const j = key && jobAt(key); if (j) { found(j); UI.mapHit = j; const p = worldMap(); page.replaceWith(p); const b = p.querySelector(".map-spot.on"); if (b) b.focus({ preventScroll: true }); return; } // 找到了：整張重畫，金點、看不清的都照新的
    sel = !key || (sel === key && !keep) ? null : key; open = crowd = false;
    if (sel) { seen.add(sel); const s = spots.find(x => x.id === sel); if (s && s.lit && WATERY.has(s.icon)) sndFile("waves-short", 0.35); } // 橋頭、碼頭、小島：水波聲（11-16 翊文）
    draw();
  }
  if (sel) seen.add(sel);
  draw(); new ResizeObserver(cover).observe(page); [paper, side].forEach(el => el.addEventListener("transitionend", e => { if (e.target === el) cover(); }));
  return page;
}
ADDONS.worldMap = worldMap;
