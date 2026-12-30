// ================================================================
//  「今天」清單（翊文 11-10：「先做『今天』清單」；整合的第 1 步，見 docs/規劃/介面/介面整合規劃.md）
//  今天能做、還沒做的事排在壹張清單：簽到、每週劇情的獎勵、Yuga Bot 交代的、每日任務、每週任務、信箱、賭場的大禮包和拚經濟。
//  每項有「前往」，直接帶到那個地方。做完的收到最下面，不見了也沒關係（各自的地方還在，這裡只是捷徑）。
//  資料不另外存：劇情從 ui_story.js（storyToday）、簽到從 ui_signin.js（signinToday）、信箱跟選單的數字同壹份；
//  賭場剩幾次是伺服器的（casino 的 peek 順便回傳 packs、econ），打開時讀壹次，記著給導覽列的數字用。
//  入口：導覽列「公佈欄」右邊的「今天」、右上角選單最上面。ui_core 不能 import 這個檔：這裡把自己登記進 PANELS、ADDONS。
//  介面文字照第 1 代用「壹」。
// ================================================================
import { syncMail, unclaimedCount } from "../../../shared/social/mailbox.js";
import { isUnread, markRead, noticeState, visibleNotices } from "../../../shared/game/notices.js";
import { dailyCommissions, isFree, realTodayStr, regularsView } from "../../../shared/core/logic.js";
import { trialRooms, trialState } from "../../../shared/core/shop.js";
import { npcWebSet } from "../../../shared/npc/core.js";
import { NET } from "../core/net_firebase.js";
import { ADDONS, P, PANELS, SAVE, go, navTo, persist, updateBoardBadges } from "../core/ui_core.js"; import { UI, btn, h, icon, snd, PHONE_Q } from "../core/ui_dom.js";
import { keepScroll } from "../core/quiet_render.js";
import { overlay } from "./ui_board.js";
import { openStory, storyToday, storyTodayNodes } from "./ui_story.js";
import { signinToday } from "./ui_signin.js";

// 伺服器上的（大禮包、拚經濟剩幾次）：上壹次讀到的。還沒讀過是 null，不算進數字
let CAS = null;
async function readCasino() {
  if (!NET.me || !P || isFree(P)) return null;
  try {
    const r = await NET.call("casino", { act: "peek" });
    if (r && typeof r.packs === "number") CAS = { packs: r.packs, econ: typeof r.econ === "number" ? r.econ : 0, swap: r.swap || null, day: realTodayStr() };
    if (ADDONS.workPeek) ADDONS.workPeek(r); // 欠款要送人下去（決定 0064，ui_work.js）
    if (r && r.npcc) npcWebSet(r.npcc); // 館內 NPC 故事線的全館進度（house.npcc，shared/npc/core.js）：展廳的故事留言、館內近況用
    if (r && "pool" in r && ADDONS.poolPeek) ADDONS.poolPeek(r.pool); // 館門口的池子（決定 0132，ui_pool.js）
    if (r && "now" in r) UI.hallNow = r.now || null; // 展廳現在幾位旅客、館裡共幾位（伺服器 PR 418；ui_hallnow.js 畫）
    if (r && "policy" in r) UI.policy = r.policy || null; // 本日政策（拚經濟抽到的，{ name, effect, day, until }；沒有是 null）：大廳右欄那塊畫
    if (r && Array.isArray(r.upcoming)) UI.upcoming = r.upcoming; // 預告（明天起 3 天內、可以公開說的事）：[{ text, date }]，大廳跑馬燈（ui_headline.js）放最多壹則
    if (r && "crowdMood" in r) UI.crowdMood = Array.isArray(r.crowdMood) ? r.crowdMood : null; // 展廳的散客氣氛（決定 0091）：[數字, 分級]；沒有是 null（ui_stat.js 的 crowdMoodBadge 畫）
    if (r && "npcSan" in r) UI.npcSan = r.npcSan && typeof r.npcSan === "object" ? r.npcSan : {}; // NPC 理智（決定 0090）：{ NPC id: [數字, 分級] }，只放不是 70 的；沒列的就是 70（ui_stat.js 的 npcSanBadge 畫）
    if (r && ADDONS.moodRedraw) ADDONS.moodRedraw(); // 房間效果跟著新的 peek 換（ui_mood.js）
    if (r && Array.isArray(r.reviews)) UI.reviews = r.reviews; // NPC 的即時評價，新的在前、最多 20 則
    if (r && ADDONS.hallNowDraw) ADDONS.hallNowDraw();
    if (r && ADDONS.audioState) ADDONS.audioState(); // 館內人數變了：大廳的音樂可能要換（11-16）
    if (r && typeof r.stockFresh === "number") { UI.bankFresh = r.stockFresh; if (ADDONS.bankFresh) ADDONS.bankFresh(); } // 銀行股票有幾支價格變過（導覽圖銀行的「新」，PR 353）
  } catch (e) { /* 讀不到就先不列賭場的，下次打開再讀 */ }
  return CAS;
}
ADDONS.peekAgain = readCasino; // 大廳的小區塊定時重抓（ui_hallnow.js）
const casNow = () => (CAS && CAS.day === realTodayStr() ? CAS : null);
const mailCount = () => {
  if (!P) return 0;
  const today = realTodayStr();
  syncMail(P, visibleNotices(P, today), today);
  return unclaimedCount(P, today) + (ADDONS.mailCount ? ADDONS.mailCount() : 0);
};

// 清單：{ key, ic, title, sub, todo（還沒做）, label, go }
export function todayItems() {
  const out = [];
  if (!P) return out;
  // chip：大廳那壹條上的短字
  const add = (key, ic, title, sub, todo, label, go, chip) => out.push({ key, ic, title, sub, todo: !!todo, label, go, chip });
  const sg = signinToday();
  if (sg) add("signin", "calendar", sg.done ? "今天簽到了" : "每日簽到", sg.text, !sg.done, sg.done ? "簽到日曆" : "蓋章簽到", () => (sg.done ? PANELS.calendar : PANELS.signin)(), "簽到");
  const st = storyToday();
  if (st) {
    if (st.claim) add("claim", "gift", "每週劇情有獎勵可以領", `${st.claim} 個`, true, "去領", () => openToday(), `領獎勵 ${st.claim}`);
    st.daily.filter(t => t.yuga && !t.done).forEach(t => add("yuga-" + t.id, "dice", "Yuga Bot 交代", `${t.yuga}（${t.text}，${t.n}／${t.tgt}）`, true, "打開任務", () => openToday(), "每日"));
    st.daily.filter(t => !t.yuga || t.done).forEach(t => add("daily-" + t.id, "book", t.done ? (t.claimed ? "每日任務（領過了）" : "每日任務做完了") : "每日任務", `${t.text}（${t.n}／${t.tgt}）`,
      !t.done || !t.claimed, t.done ? (t.claimed ? "看看" : "領獎勵") : "打開任務", () => openToday(), "每日"));
    add("weekly", "star", "每週任務", `〈${st.title}〉做完 ${st.weekly[0]}／${st.weekly[1]}`, st.weekly[0] < st.weekly[1], "打開每週劇情", () => openToday(), `每週 ${st.weekly[0]}／${st.weekly[1]}`);
  }
  // 公佈欄不再自己打開（決定 0286）：每週劇情有新的那天、週一換特展主題，列在這裡
  if (SAVE && !isFree(P)) {
    const seen = noticeState(SAVE), list = visibleNotices(P, realTodayStr());
    const news = list.find(n => n.story && n.today && isUnread(seen, n));
    if (news) add("news", "book", news.title, news.today, true, "看看", () => PANELS.board({ focus: news.id }), "地下新消息");
    const theme = list.find(n => n.weekly);
    if (theme) add("theme", "star", theme.title, "每週壹換主題", isUnread(seen, theme), "去展廳", () => { markRead(seen, theme); persist(); updateBoardBadges(); go("hall", { tab: "weekly" }); }, "本週特展");
  }
  // 老主顧今天在櫃台（翊文 11-13：「追蹤那些來參觀者的劇情應該更明顯」）
  const rv = !isFree(P) && P.day ? regularsView(P, dailyCommissions(P, P.day.date)) : null;
  const here = rv && rv.open ? rv.list.find(x => x.today === "here") : null;
  if (here) add("regular", "commission", "老主顧在委託櫃台", `${here.name}：第 ${here.step + 1}／${here.of} 段`, true, "去櫃台", () => navTo("commission"), "老主顧");
  const mails = mailCount();
  if (mails) add("mail", "mail", "信箱有東西沒領", `${mails} 封`, true, "打開信箱", () => PANELS.mail(), `信箱 ${mails}`);
  const vote = ADDONS.voteItem ? ADDONS.voteItem() : null; // 全館投票（ui_vote.js）：開投前壹天起才有。任務板和新大廳另外畫成壹張卡，這裡的給舊大廳的小牌子和導覽列的數字
  if (vote) out.push(vote);
  // 地下的試煉房間（每週一次一間）：還沒走到、沒技能、技能滿了的不算；一間都沒有就不列
  const trials = isFree(P) ? [] : trialRooms().map(r => trialState(P, r.id)).filter(x => x.state === "open" || x.state === "done"), open = trials.filter(x => x.state === "open").length;
  if (trials.length) add("trial", "stairs", "試煉房間", open ? `這週還剩 ${open} 間` : "這週的都打過了", open > 0, "去打", () => navTo("cellar"), `試煉 ${open}`);
  const c = casNow();
  if (c && PANELS.casino) {
    add("packs", "gift", "Hamachi 賭場的大禮包", c.packs ? `今天還能開 ${c.packs} 包` : "今天的開完了", c.packs > 0, "去開", () => PANELS.casino({ tab: "packs" }), `大禮包 ${c.packs}`);
    add("econ", "hammer", "拚經濟", c.econ ? `今天還能拚 ${c.econ} 次` : "今天的拚完了", c.econ > 0, "去拚", () => PANELS.casino({ tab: "econ" }), `拚經濟 ${c.econ}`);
    const sw = c.swap, by = matchMedia(PHONE_Q).matches ? "賭場，" : "賭場，用籌碼換，"; // 手機窄，少寫「用籌碼換」（美術統籌 12-27）
    if (sw) add("swap", "refresh", "換小獎", by + (!sw.left ? "這週換完了" : sw.can ? `這週還能換 ${sw.left} 次` : `籌碼不夠，這週還剩 ${sw.left} 次`), sw.can, "去換", () => PANELS.casino({ tab: "swap" }), `換小獎 ${sw.left}`);
  }
  return out;
}
// 導覽列「今天」上的數字：還沒做的有幾項（updateBoardBadges 每次都叫）
// 賭場的還沒讀過（或換日了）：背景讀壹次，讀到再更新數字。壹天最多試 3 次，不會壹直打伺服器
let tries = { day: null, n: 0 };
ADDONS.todayCount = () => {
  const day = realTodayStr();
  if (!casNow() && NET.me && P && !isFree(P)) {
    if (tries.day !== day) tries = { day, n: 0 };
    if (tries.n < 3 && !tries.busy) { tries.n++; tries.busy = true; readCasino().then(c => { tries.busy = false; if (c) updateBoardBadges(); }); }
  }
  const n = todayItems().filter(x => x.todo).length;
  const old = document.querySelector(".lobby-today"); // 大廳那壹條跟著換（做完壹件、賭場的讀到了）
  if (old) old.replaceWith(lobbyToday());
  if (ADDONS.lobbyTodoRedraw) ADDONS.lobbyTodoRedraw(); // 大廳右欄『今天要做的事』也跟著重畫（簽到後那列要馬上換，11-20 測試回報）
  if (ADDONS.hubRefresh) ADDONS.hubRefresh(); // 大廳的總覽（ui_hub.js）也跟著換
  return n;
};

// 大廳最上面壹條（翊文 11-10：「“今天” 在大廳裡也看得到應該比較好」「想辦法介面簡潔但資訊能都有，能一覽無遺」）
// 壹件事壹顆小牌子排成壹行：還沒做的亮著，做完的打勾變淡，按了直接過去。每日任務好幾條合成壹顆「每日 做完／全部」。
// 牌子：{ ic, text, todo, go, tip }。大廳的總覽（ui_hub.js）也用這壹份
export function todayChips() {
  const chips = [];
  todayItems().forEach(x => {
    if (x.chip !== "每日") return chips.push({ ic: x.ic, text: x.chip, todo: x.todo, go: x.go, tip: x.title + (x.sub ? "：" + x.sub : "") });
    let c = chips.find(k => k.daily);
    if (!c) chips.push(c = { daily: true, ic: "book", n: 0, of: 0, todo: false, go: null, tip: "每日任務" });
    c.of++; if (x.todo) { c.todo = true; if (!c.go) c.go = x.go; } else c.n++;
    if (!x.todo && !c.go) c.go = x.go;
    c.text = `每日 ${c.n}／${c.of}`;
  });
  chips.sort((a, b) => (b.todo ? 1 : 0) - (a.todo ? 1 : 0));
  return chips;
}
export function lobbyToday() {
  if (!P || isFree(P)) return h("span", { class: "lobby-today", hidden: true });
  const chips = todayChips(), todo = todayItems().filter(x => x.todo);
  return h("section", { class: "lobby-today" + (todo.length ? "" : " done"), "aria-label": "任務" },
    h("button", { type: "button", class: "lt-head", title: "打開任務板", onClick: () => openToday() }, icon("calendar"), h("b", null, "任務"),
      h("span", null, todo.length ? `還有 ${todo.length} 件` : "都做完了")),
    h("div", { class: "lt-chips" }, chips.map(c => h("button", { type: "button", class: "lt-chip" + (c.todo ? "" : " ok"), title: c.tip, onClick: () => c.go() }, icon(c.todo ? c.ic : "check"), h("span", null, c.text)))));
}
ADDONS.lobbyToday = lobbyToday;

// 其他要做的事（簽到、信箱、老主顧、週劇情獎勵、賭場…）：收成壹排小按鈕，放在任務板最上面（11-20 任務板；11-21 翊文：「其他要做的事放最底下未免也太不明顯了吧」）
// 簽到過了不變灰：按鈕改寫「簽到日曆」，日曆從這裡打得開（大廳的簽到條簽完會收起來，11-21 翊文：「原本簽到功能用的日曆呢？不見了嗎」）
const miniKeep = x => !x.todo && x.key === "signin";
// 還沒做的畫成跟任務卡壹樣的整條（11-21 翊文：「其他要做的事不能跟整個任務板整合在壹起嗎？之前比較明顯」）；做完的才收成小按鈕
function rowOf(x, m) {
  return h("li", { class: "td-row" },
    h("span", { class: "td-ic", "aria-hidden": "true" }, icon(x.ic)),
    h("span", { class: "td-main" }, h("b", null, x.title), x.sub ? h("small", null, x.sub) : null),
    btn([x.label, " ", h("span", { "aria-hidden": "true" }, "→")], () => { m.close(); x.go(); }, "primary small"));
}
function miniOf(x, m) {
  return h("button", { type: "button", class: "td-mini" + (x.todo ? "" : miniKeep(x) ? " keep" : " done"), title: x.title + (x.sub ? "：" + x.sub : ""), onClick: () => { m.close(); x.go(); } },
    h("span", { class: "td-mini-ic", "aria-hidden": "true" }, x.todo || miniKeep(x) ? icon(x.ic) : icon("check")), h("span", { class: "td-mini-t" }, miniKeep(x) ? x.label : x.chip || x.title),
    x.todo ? h("i", { class: "td-mini-dot", "aria-label": "還沒做" }) : null);
}
function bodyOf(m, draw) {
  const story = storyTodayNodes(m, draw), skip = x => story && /^(yuga-|daily-|weekly$)/.test(x.key); // 每日、每週任務改畫成任務卡（跟每週劇情同壹份零件），清單裡不重複列
  const all = todayItems().filter(x => x.key !== "vote" && !skip(x)); // 全館投票畫成最上面那張卡（下面的 vote），清單裡不重複列
  const vote = ADDONS.voteSlot ? ADDONS.voteSlot("board") : null;
  if (!all.length && !story) return h("div", { class: "td-body" }, vote, h("p", { class: "nb-empty" }, isFree(P) ? "自由模式沒有任務，隨便逛吧。" : "今天沒有要做的事。"));
  const todo = all.filter(x => x.todo), done = all.filter(x => !x.todo);
  const clerk = ADDONS.giverStrip ? ADDONS.giverStrip(["clerk"]) : null; // 店員在任務板（簽到、招領這類他交代的；11-21 翊文：「放在任務欄」）
  return h("div", { class: "td-body" }, vote, all.length ? null : clerk,
    all.length ? h("section", { class: "td-others" }, h("h3", null, todo.length ? "其他要做的事" : "其他的事都做完了"), clerk,
      todo.length ? h("ul", { class: "td-list" }, todo.map(x => rowOf(x, m))) : null,
      done.length ? h("div", { class: "td-minis" }, done.map(x => miniOf(x, m))) : null) : null,
    story,
    NET.me && !casNow() ? h("p", { class: "td-note" }, "賭場剩幾次還在讀……") : null);
}
export async function openToday() {
  const m = overlay("nb-today", "任務板", "任務板：今天和這週要做的事", "calendar");
  const draw = () => { if (m.layer.isConnected) keepScroll(m.surface, () => m.surface.replaceChildren(bodyOf(m, draw))); }; // 領完重畫：停在原本的地方
  snd("flip");
  draw();
  if (await readCasino()) { draw(); updateBoardBadges(); }
  else if (m.layer.isConnected) { const n = m.surface.querySelector(".td-note"); if (n) n.remove(); }
}
PANELS.today = openToday;
