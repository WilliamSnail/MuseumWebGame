// ================================================================
//  館友的展廳（多人版 M2，11-09；12-23 跟我的展廳排成同壹面牆）：go("hall", { friend: { id, nick } })。
//  左邊：館主名牌、按讚、留壹句話、館友留言；右邊：他的牆和展台，沒有收藏櫃。
//  只畫內建的樣子，不套我圖庫裡的圖，也不看我的收藏（玩家自己的圖不上傳）。玩家打的字只當文字，不用 html。
//  規則在 shared/social/gifts.js、shared/social/visit.js；伺服器在 functions/social/visit.js。
//  還有「跟館友比本週特展」（ADDONS.weeklyVs）：唯讀，不算來訪、不寄信。
// ================================================================
import { HALL_THEME_TEXT } from "../../../../shared/core/content.js";
import { WEEKLY_TEXT } from "../../../../shared/core/systems_text.js";
import { FAILED, ROLLED, describePepe, describePillow, fromKey, parsePillowKey } from "../../../../shared/core/logic.js";
import { SOCIAL, cleanHallNote } from "../../../../shared/social/gifts.js";
import { gearInfo, learnText } from "../../../../shared/core/shop.js";
import { ART } from "../../core/art.js";
import { NET } from "../../core/net_firebase.js";
import { ADDONS, PANELS, gearArt, go, rdot, rerender } from "../../core/ui_core.js";
import { UI, btn, h, icon, note, snd } from "../../core/ui_dom.js";
import { reloadSave } from "../../panels/ui_login.js";
import { hallPlate } from "../../panels/ui_signin.js";
import { actDone } from "../../panels/ui_story.js";
import { posterWall } from "../../panels/ui_themeshow.js";
import { ART_HOOKS } from "../ui_art.js";
import { seenCallsFrom } from "../ui_visit.js";
import { card, flag, hallPed, hallRow, hallShell, hallTab, hallWall, paper, picture, plateText, say, scoreBadge, sheet } from "./hall_parts.js";

const md = d => (d ? `${+d.slice(5, 7)}/${+d.slice(8, 10)}` : ""); // "2026-11-09" → "11/9"
const stillHere = params => UI.screen === "hall" && UI.params === params;

// 別人展台上的那壹件
function friendItem(s) {
  if (!s) return null;
  if (s.kind === "pillow") {
    const pp = parsePillowKey(s.key), d = describePillow(s.key);
    return { soft: true, html: ART.pillow(pp.pick, pp.print ? pp.print.pick : null, { failed: !!(pp.print && pp.print.kind === "failed"), perfect: !!s.printPerfect }), name: d.title, title: d.title, sub: d.printed };
  }
  const pick = fromKey(s.key), d = describePepe(pick, { failed: s.kind === "failed" }), r = s.kind === "failed" ? FAILED : s.kind === "repaired" ? "修復品" : pick[ROLLED];
  const name = (s.title ? `「${s.title}」` : "") + d.title;
  return { lie: pick.姿勢 === "躺平", html: ART.frog(pick, { failed: s.kind === "failed", perfect: !!s.perfect, fx: s.kind === "pepe" }), name: s.nm || name, title: s.nm || plateText(name), sub: [rdot(r), " ", r, s.perfect ? "・完美作品" : ""] };
}
const friendRow = (slots, deco) => hallRow(slots.map((s, i) => hallPed(i, friendItem(s), { deco: s || ART.standBox(deco) ? deco : null, friend: true })));

async function loadVisit(f, params) {
  const st = f.st;
  st.loading = true;
  st.err = null;
  try {
    if (!(await NET.saved())) throw new Error("剛剛玩的還沒存好，等壹下再試。"); // 跟館友學可能改到我的存檔：先把我的送上去
    const r = await NET.call("visitHall", { owner: f.id });
    st.data = r;
    if (r.rev) await reloadSave(r.rev);
    if (r.open) actDone("visit"); // 每日任務：參觀壹位館友的展廳（決定 0146）
    seenCallsFrom(f.id); // 他請我來看，我來了：那則通知不用再留
  } catch (e) { st.err = e.message || "走不進去，等壹下再試。"; }
  st.loading = false;
  if (stillHere(params)) rerender();
}
async function hallAct(f, params, kind, text) {
  const st = f.st;
  if (st.busy) return;
  st.busy = kind;
  if (stillHere(params)) rerender(); // 按鈕先變成「……」，伺服器可能要等幾秒
  try {
    const r = await NET.call("hallAct", { owner: f.id, kind, text });
    Object.assign(st.data, { likes: r.likes, notes: r.notes, mine: r.mine });
    if (kind === "note") { st.draft = ""; st.noteErr = ""; }
    snd(kind === "like" ? "coin" : "submit");
    note(kind === "like" ? `你給 ${st.data.owner.nick} 的展廳按了讚。` : "留言留好了。", "good");
  } catch (e) {
    snd("error");
    if (kind === "note") st.noteErr = e.message || "留不了。"; else note(e.message || "沒辦法。", "bad");
  }
  st.busy = false;
  if (stillHere(params)) rerender();
}

// 公開版館友證（翊文 11-22）：裝備、收藏數、最深樓層、簽到天數、徽章數。沒有錢和籌碼
function passFacts(p) {
  const gear = p.gear.map(id => gearInfo(id)).filter(Boolean), stat = (t, n) => h("div", null, h("small", null, t), h("b", null, n));
  return h("div", { class: "xh-pass" }, h("div", { class: "xh-pass-n" }, stat("收藏", `${p.have}／${p.total}`), stat("最深", p.best ? `B${p.best}` : "還沒下去"), stat("簽到", `${p.signins} 天`), stat("徽章", String(p.badges))),
    h("div", { class: "xh-pass-g" }, h("small", null, "隨身物"), gear.length ? gear.map(g => h("span", { title: `${g.name}：${g.desc}` }, gearArt(g.id), g.name)) : "沒帶東西"));
}
// 館主：頭像是他展出的第壹件，名字、稱號直接寫，不再各套壹塊牌子（12-24，翊文：太複雜、占空間）；買了名牌框的，框照樣在。手機是細細壹條，電腦下面多三格館友證上的數字
function ownerCard(v, nick, openAll) {
  const star = friendItem(v.slots.find(Boolean)), p = v.pass, deep = v.report && v.report.floors && v.report.floors.length ? Math.max(...v.report.floors) : 0, best = Math.max(deep, (p && p.best) || 0);
  const fact = (img, t, n) => h("div", null, h("img", { src: img, alt: "", width: "38", height: "38" }), h("b", null, n), h("small", null, t));
  return card("xh-own", h("div", { class: "xh-own-h" }, h("div", { class: "xh-face", "aria-hidden": "true", html: star ? star.html : "" }),
    h("div", { class: "xh-own-n" }, hallPlate(nick, v.frame), v.title ? h("span", { class: "xh-ttl" }, v.title.name) : null)),
    p ? h("div", { class: "xh-facts" }, fact("/lobby/nav-codex.webp", "收藏", `${p.have}／${p.total}`), fact("/lobby/nav-cellar.webp", "最深", best ? `B${best}` : "還沒下去"), fact("/badges/badge_hall.webp", "徽章", `${p.badges} 枚`)) : null,
    h("button", { type: "button", class: "xh-passb", onClick: openAll }, h("img", { src: "/lobby/nav-pass.webp", alt: "", width: "36", height: "36" }), h("span", null, "看館友證", h("span", { class: "xh-tw" }, "和收藏"))));
}
function likeCard(f, params, d) {
  const st = f.st, nick = d.owner.nick;
  const like = h("button", { type: "button", class: "xh-heart" + (d.mine.liked ? " done" : ""), disabled: d.mine.liked || st.busy ? true : null, onClick: () => hallAct(f, params, "like") },
    icon("heart"), h("b", null, d.mine.liked ? "按過讚了" : st.busy === "like" ? "按讚中……" : "按讚"), h("span", null, `${d.likes} 個讚`));
  if (d.mine.noted) return card("xh-like", like, h("p", { class: "xh-done" }, `你今天留的話：「${d.mine.noted}」`), h("small", null, "明天可以再按讚、再留壹句。"));
  const count = h("span", null, `${[...st.draft].length}／${SOCIAL.noteMax}`), err = h("p", { class: "xh-err", role: "alert" }, st.noteErr || "");
  const input = h("input", { class: "t-input", maxlength: String(SOCIAL.noteMax * 2), "aria-label": `給 ${nick} 留壹句話`, placeholder: "留壹句話" });
  input.value = st.draft;
  input.addEventListener("input", () => { st.draft = input.value; count.textContent = `${[...st.draft].length}／${SOCIAL.noteMax}`; });
  const form = h("form", { class: "xh-in" }, input, h("button", { type: "submit", disabled: st.busy ? true : null }, st.busy === "note" ? "留言中……" : "留言"));
  form.addEventListener("submit", e => {
    e.preventDefault();
    const c = cleanHallNote(st.draft);
    if (!c.ok) { err.textContent = c.reason; st.noteErr = c.reason; snd("error"); return; }
    hallAct(f, params, "note", c.text);
  });
  return card("xh-like", like, form, err, h("small", null, d.mine.liked ? "明天再按讚。今天還能留壹句話" : "每天每間可以按讚、留話各壹次", count));
}

export function friendHall(root, params) {
  const f = params.friend, st = f.st || (f.st = { loading: false, data: null, err: null, draft: "", noteErr: "", busy: false });
  if (!st.data && !st.err && !st.loading) loadVisit(f, params);
  const d = st.data, nick = d ? d.owner.nick : f.nick;
  const tabs = [hallTab({ t: "回我的展廳", ic: "arrowLeft", run: () => go("hall", {}, { action: false }) }), PANELS.friends ? hallTab({ t: "別的館友", ic: "users", run: () => PANELS.friends() }) : null];
  const closed = (...kids) => hallShell(root, `${nick} 的展廳`, tabs, "friend shut", card("xh-shut", kids));
  if (!d) { if (st.err) closed(h("p", null, st.err), btn("再試壹次", () => { st.err = null; rerender(); }, "primary")); else closed(h("p", null, "正在走進去……")); return; }
  if (!d.open) { closed(h("p", null, `${nick} 的展廳還沒開館：還沒有用挑戰模式進過館。`), h("p", { class: "sub" }, "等開館了再來看看。")); return; }
  const v = d.view, T = v.theme ? HALL_THEME_TEXT[v.theme] : null, art = Array.isArray(v.art) ? v.art : [], posters = v.posters || [];
  const pic = x => picture({ title: x.title || x.id, html: ART_HOOKS.art ? ART_HOOKS.art(x.id) : "", foot: x.lock || x.auction ? "拍賣中" : null, frame: v.artFrame });
  const part = (t, ...k) => h("section", { class: "xh-part" }, h("h3", null, t), k);
  const shelf = ADDONS.casinoShelf ? ADDONS.casinoShelf(v) : null;
  const openAll = () => sheet(`${nick} 的館友證和收藏`, v.pass ? passFacts(v.pass) : null, art.length ? part("他收藏的畫", h("div", { class: "xh-gal" }, art.map(pic))) : null, v.report && ADDONS.reportSheet ? part("探險報告", ADDONS.reportSheet(v.report)) : null, posters.length ? part("辦過的展覽", posterWall(posters)) : null, shelf ? part("賭場的紀念品", shelf) : null);
  const wall = hallWall({ badge: scoreBadge(v.score, "滿分 100"), room: friendRow(v.slots, v.deco),
    mid: T ? flag({ on: true, tag: "本廳主題", name: T.name, text: T.wall }) : flag({ tag: "", name: v.slots.some(Boolean) ? "牆上還沒有主題" : "展台上還沒有東西" }),
    pics: h("div", { class: "xh-pics-in" }, art.slice(0, 3).map(pic), posters.length ? paper("辦過的展", `${posters.length} 場`, openAll) : null) });
  const learn = d.learn ? h("p", { class: "xh-learn" + (d.learn.gained ? " got" : "") }, learnText(d.learn, nick)) : null; // 跟館友學（決定 0032）：今天第壹次走進來，伺服器算好
  const gift = d.first && d.gain ? h("p", { class: "xh-learn" }, `你今天第壹次來：${nick} 的信箱多了壹封謝禮（靈感 +${d.gain}）。`) : null;
  const notes = card("xh-book", h("h3", null, "館友留言"), h("div", { class: "xh-book-b" }, learn, gift, d.notes.length ? d.notes.map(n => say(`「${n.text}」`, `${n.nick}　${md(n.day)}`)) : h("p", { class: "empty" }, "還沒有人留話。")));
  hallShell(root, `${nick} 的展廳`, tabs, "friend", h("aside", { class: "xh-side" }, ownerCard(v, nick, openAll), likeCard(f, params, d), notes), h("div", { class: "xh-main" }, wall));
}

// ---------- 跟館友比本週特展 ----------
// friend＝{ id, nick }，W＝我的這週（weeklyState），box＝放結果的地方（hall_ui.js 的整頁卡）
ADDONS.weeklyVs = async (friend, W, box) => {
  const tell = t => box.replaceChildren(h("p", { class: "xh-lead" }, t));
  tell(`正在看 ${friend.nick} 這週的特展……`);
  let r;
  try { r = await NET.call("visitWeekly", { owner: friend.id }); }
  catch (e) { snd("error"); if (box.isConnected) tell(e.message || "看不到，等壹下再試。"); return; }
  if (!box.isConnected) return;
  const nick = r.owner.nick;
  if (!r.open) { tell(`${nick} 還沒用挑戰模式開館，沒有特展可以比。`); return; }
  if (!r.started) { tell(`${nick} 這週的特展還沒開始：他還沒擺過作品。`); return; }
  const T = WEEKLY_TEXT[r.theme] || { name: r.theme };
  box.replaceChildren(h("p", { class: "xh-lead" }, `對方的特展「${T.name}」：最高 ${r.best} 分。你這週最高 ${W.best} 分。${r.best > W.best ? "對方贏了。" : r.best < W.best ? "你贏了。" : "平手。"}`), h("div", { class: "xh-vs-w" }, friendRow(r.slots, null)));
};
