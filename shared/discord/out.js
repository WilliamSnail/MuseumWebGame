// ================================================================
//  Discord 聯動第二步：遊戲大事發到頻道的規則（決定 0051，docs/規劃/多人/Discord聯動規劃.md「第二步」）
//  純函式：不碰網路、資料庫、時鐘（時間從參數來）。Functions（functions/discord/out.js）負責寫 discordOutbox、發送。
//  流程：遊戲裡的交易成功之後，把事件寫進 discordOutbox/{id}（只有 Functions 碰得到，firestore.rules 最後壹條擋住瀏覽器）；
//        onDocumentCreated 的 Function 檢查冷卻，發到頻道。Discord 掛掉、沒 token、發失敗，都不影響遊戲。
//  事件（kind）：broke 莊家破產、breaker 有人壹把把莊家打到破產、rescued 莊家被救回來、join 有人靠 /pepe-加入 成為館友、
//               liveOn 實況開播、donate 斗內感謝。（第三步再加 bj：在 Discord 打完的 21 點，每人 5 分鐘併成壹則。）
//  公開的字：只有遊戲暱稱（過 dcNick：沒有 @、markdown、連結）；沒有 email、理智、怪癖、靈感；不公開誰沒錢、誰最後壹名。
//  壹則也不 @ 任何人：送出去的 body 壹定帶 allowed_mentions: { parse: [] }。
//  所有名字都用 dcOut／DC_OUT 開頭（shared 的檔接在壹起跑，頂層名字不能重複）。文字是草稿，Yuga 可以改。
// ================================================================
import { NUM } from "../core/config.js";
import { dcNick, dcNum } from "./core.js";

export const DC_OUT_KINDS = ["broke", "breaker", "rescued", "join", "liveOn", "donate", "bj"]; // 館訊（kind "digest"：11-28 起只剩手動的 digest-now；每天的是 18:17 那則 kind "evening"）不是遊戲事件，不列在這裡
export const DC_OUT_TEXT = {
  broke: "💸 莊家破產了。Yuga 正在翻抽屜找零錢。想幫忙的人，到賭場的「拚經濟」。",
  breaker: "💥 {nick} 壹把把莊家打到破產了！荷官的手在抖。",
  rescued: "🩹 {nick} 把莊家拚回來了！莊家又有錢了，Yuga 鬆了壹口氣。",
  join: "🚪 {nick} 加入了博物館。歡迎！",
  liveOn: "📺 {nick} 開播了！想看的人到賭場的「實況」，也可以斗內。",
  donate: "🎁 感謝 {from} 對 {to} 的斗內：{n} 籌碼！",
  bj: "🃏 {nick} 打了壹手 21 點，{res}（{tail}）",
  bjMany: "🃏 {nick} 連打了 {hands} 手 21 點：{wins} 勝 {losses} 敗 {pushes} 平（{tail}）",
};
const OUT_FILL = (t, v) => String(t).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? String(v[k]) : m));
const OUT_ID = /^[A-Za-z0-9_-]{1,80}$/;

// 組壹個要發的事件：kind 要是上面那幾種；d：{ nick, from, to, n, key }。key 是「這件事」的身分（同壹件事不管叫幾次，文件的名字都壹樣，只會有壹份）。
// 回傳 { id, kind, text } 或 null（kind 不認得、key 不合）。字壹律只有暱稱
export function dcOutEvent(kind, d) {
  if (!DC_OUT_KINDS.includes(kind) || !d || typeof d !== "object") return null;
  const key = String(d.key == null ? "" : d.key).replace(/[^A-Za-z0-9_-]/g, "");
  const id = `${kind}-${key}`;
  if (!key || !OUT_ID.test(id)) return null;
  const v = { nick: dcNick(d.nick), from: dcNick(d.from), to: dcNick(d.to), n: dcNum(d.n) };
  if (kind === "bj") { // 在 Discord 打完的 21 點：同壹個人 5 分鐘內併成壹則（Functions 發的時候併），所以事件要記這手的輸贏
    const b = d.bj && typeof d.bj === "object" ? d.bj : {}, bk = ["win", "blackjack", "charlie", "lose", "push"].includes(b.kind) ? b.kind : "push", net = Math.trunc(Number.isFinite(+b.net) ? +b.net : 0);
    return { id, kind, text: dcOutBjText(d.nick, dcOutBjAdd(null, bk, net)), bj: { kind: bk, net } };
  }
  return { id, kind, text: OUT_FILL(DC_OUT_TEXT[kind], v) };
}
// ---------- 21 點的併單 ----------
// agg：這個人這個 5 分鐘視窗裡累計的 { hands, wins, losses, pushes, net }。dcOutBjAdd 加壹手（agg 是 null 就從零開始），回傳新的，不改原本的
export function dcOutBjAdd(agg, kind, net) {
  const a = agg && typeof agg === "object" ? agg : {}, c = x => Math.max(0, Math.floor(+x || 0));
  const win = kind === "win" || kind === "blackjack" || kind === "charlie";
  return { hands: c(a.hands) + 1, wins: c(a.wins) + (win ? 1 : 0), losses: c(a.losses) + (kind === "lose" ? 1 : 0), pushes: c(a.pushes) + (kind === "push" ? 1 : 0), net: Math.trunc((+a.net || 0) + (Number.isFinite(+net) ? +net : 0)) };
}
// 壹手就說這手，多手就說「連打 N 手」。只有暱稱和輸贏，沒有籌碼餘額
export function dcOutBjText(nick, agg) {
  const net = agg.net || 0, tail = net > 0 ? `淨賺 ${dcNum(net)}` : net < 0 ? `輸了 ${dcNum(-net)}` : "不賺不賠";
  if (agg.hands <= 1) return OUT_FILL(DC_OUT_TEXT.bj, { nick: dcNick(nick), res: agg.wins ? "贏了" : agg.losses ? "輸了" : "平手", tail });
  return OUT_FILL(DC_OUT_TEXT.bjMany, { nick: dcNick(nick), hands: agg.hands, wins: agg.wins, losses: agg.losses, pushes: agg.pushes, tail });
}
// 這個視窗還在嗎：state 是 { since, messageId }。在 outBjMin 分鐘內、而且第壹則已經發出去（有 messageId）才併；沒有 messageId（第壹則還在發）不併
export function dcOutBjWindow(state, nowMs) {
  if (!state || typeof state !== "object" || !Number.isFinite(+state.since) || !Number.isFinite(nowMs)) return "new";
  if (nowMs - +state.since >= NUM.discord.outBjMin * 60000) return "new";
  return typeof state.messageId === "string" && state.messageId ? "merge" : "busy";
}
// 這種事件的冷卻（毫秒）：預設 outCooldownMin 分鐘最多壹則；斗內用 outDonateMin
export function dcOutCooldownMs(kind) {
  const m = kind === "donate" ? NUM.discord.outDonateMin : NUM.discord.outCooldownMin;
  return Math.max(0, +m || 0) * 60000;
}
// 冷卻判斷：state 是 { at }（上次發出的時間，沒有＝沒發過）。回傳 { send, waitMs }
export function dcOutGate(state, kind, nowMs) {
  const at = state && Number.isFinite(+state.at) ? +state.at : null;
  const cd = dcOutCooldownMs(kind);
  if (at == null || !Number.isFinite(nowMs)) return { send: true, waitMs: 0 };
  const left = at + cd - nowMs;
  return left > 0 ? { send: false, waitMs: left } : { send: true, waitMs: 0 };
}
// 太舊的事件不發（Function 被延遲了，半小時前的事不要突然跳出來）
export const dcOutStale = (atMs, nowMs) => !(Number.isFinite(+atMs) && Number.isFinite(nowMs) && nowMs - +atMs <= NUM.discord.outMaxAgeMin * 60000);
// 送給 Discord 的 body：壹定不 @ 任何人
export function dcOutBody(text) {
  const t = String(text == null ? "" : text);
  return { content: [...t].length > 1900 ? [...t].slice(0, 1899).join("") + "…" : t, allowed_mentions: { parse: [] } };
}

// ---------- 每天 20:00 的更新彙整（翊文 11-15：「Discord更新太洗板了」→ 每天壹則、「晚上8點發」） ----------
// 11-17 起由伺服器排程發（functions/discord/digest.js）：GitHub 的定時會晚好幾個小時（11-16 的 20:00 那則隔天 05:32 才發）。
// list：館方公告（NOTICES）；day：台灣日期；areaOf、areas：分段（noticeArea、NOTICE_AREAS）。今天沒有公告回 ""（不發）
export const DC_DIGEST_MAX = 1800; // Discord 壹則 2000 字，後面還要放連結
export const DC_DIGEST_SITE = "https://pepe-museum.web.app";
// 11-21 翊文：「把八點的 discord 公告做的精彩一點」→ 開頭壹句、「今天的重點」挑三則配壹句說明、其他照分段加圖示
const DC_AREA_IC = { "股票與銀行": "📈", "NPC 與展廳": "🖼", "畫廊與拍賣": "🔨", "賭場": "🎲", "各廳新介面": "🪟", "地下與劇情": "🕯", "其他": "📌" };
const DC_HOT = /多了|新的|換新|重新設計|有歌詞|可以|開放|上線/;
// 11-29 翊文：「段落好像沒寫完」→ 原本硬切 42 字加「…」。改成：第壹句放得下就整句；太長就停在括號外最後壹個「，；：、」，停在逗號（沒有才停在頓號），不從句子中間切
export const DC_ONE_MAX = 60;
export function dcOneLine(n) {
  const sec = n && Array.isArray(n.sections) && n.sections[0] && Array.isArray(n.sections[0][1]) ? n.sections[0][1][0] : "";
  const s = String(sec || "").split("。")[0].trim();
  if (s.length <= DC_ONE_MAX) return s;
  let cut = -1, soft = -1, depth = 0;
  for (let i = 0; i < DC_ONE_MAX; i++) {
    const c = s[i];
    if (c === "（" || c === "(") depth++;
    else if (c === "）" || c === ")") depth = Math.max(0, depth - 1);
    else if (depth === 0 && "，；：".includes(c)) cut = i;
    else if (depth === 0 && c === "、") soft = i;
  }
  if (cut < 8) cut = soft; // 沒有逗號才退而停在頓號
  return cut >= 8 ? s.slice(0, cut) : s.slice(0, DC_ONE_MAX - 1) + "…";
}
// pick：已經挑好的公告（18:17 合併那則用 dcDigestPick 挑「還沒發過的」）；沒給就照舊挑今天發布的。max：這段最多幾個字（合併時要讓位給傍晚行情）
export function dcDigestText(list, day, areaOf, areas, pick, max) {
  const items = Array.isArray(pick) ? pick : (list || []).filter(n => n && n.title && n.publish === day && n.cat !== "特展活動");
  const MAX = max > 0 ? max : DC_DIGEST_MAX;
  if (!items.length) return "";
  const md = day.slice(5).replace("-", () => "/"), clean = n => n.title.replace(/\s+/g, " ").trim();
  const rank = n => (n.level === "主打" ? -2 : n.level === "搬家" ? -1 : n.importance === "important" ? 0 : n.importance === "low" ? 2 : 1) - (DC_HOT.test(n.title) ? 0.5 : 0); // 分了級的（決定 0286）照級別，主打最前面
  const hot = items.slice().sort((x, y) => rank(x) - rank(y)).slice(0, Math.min(3, items.length > 3 ? 3 : 1));
  const head = `## 📰 今天的館訊（${md}）`, intro = `今天館裡改了 ${items.length} 件事。`, tail = "完整內容在館內公佈欄，進館點「公告」。";
  const lines = [head, intro, ""];
  let used = head.length + intro.length + tail.length + 8, shown = 0;
  if (items.length > 3) {
    lines.push("✨ **今天的重點**"); used += 12;
    for (const n of hot) { const one = dcOneLine(n), l = `**${clean(n)}**${one ? "\n　" + one : ""}`; lines.push(l); used += l.length + 1; shown++; }
    lines.push(""); used += 1;
  }
  const rest = items.filter(n => !(items.length > 3 && hot.includes(n)));
  const by = new Map(areas.map(a => [a, []]));
  for (const n of rest) { const a = areaOf(n); (by.get(a) || by.get("其他") || []).push(clean(n)); }
  for (const [a, ts] of by) { // 壹行壹行加，放不下就停（不會因為某壹段太長整段都不見）
    if (!ts.length) continue;
    const h = `${DC_AREA_IC[a] || "📌"} 【${a}】`;
    if (used + h.length + 1 > MAX) break;
    lines.push(h); used += h.length + 1;
    let full = false;
    for (const t of ts) { const l = `・${t}`; if (used + l.length + 1 > MAX) { full = true; break; } lines.push(l); used += l.length + 1; shown++; }
    if (full) break;
  }
  if (shown < items.length) lines.push(`…還有 ${items.length - shown} 則`);
  lines.push("", tail);
  return lines.join("\n");
}
// 18:17 合併那則（11-27 翊文：館訊和傍晚行情「整合壹起 就18:17發壹次」）：挑最近 3 天發布、還沒發過的公告（seen：發過的 id）。晚上才上線的更新，隔天那則會補上
export const DC_DIGEST_BACK_DAYS = 3;
// 發過的 id 記在 discordDigest/seen（{ ids }）。還沒有這份的第一次：這天以前發布的都當發過（11-27 以前每天 20:00 那則發過了）
export const DC_SEEN_BEFORE = "2026-11-28";
export const DC_SEEN_MAX = 400;
export function dcSeenStart(list, seenDoc) {
  if (seenDoc && Array.isArray(seenDoc.ids)) return seenDoc.ids.slice();
  return (list || []).filter(n => n && n.id && typeof n.publish === "string" && n.publish < DC_SEEN_BEFORE).map(n => n.id);
}
// 把這次發的 id 加進發過的：不重複，只留最後 DC_SEEN_MAX 個
export function dcSeenAdd(seen, ids) {
  const out = (Array.isArray(seen) ? seen : []).slice(), have = new Set(out);
  for (const id of ids || []) if (id && !have.has(id)) { out.push(id); have.add(id); }
  return out.slice(-DC_SEEN_MAX);
}
// 手動提早發的館訊（固定動作 digest-now，12-18 翊文「修掉」）列了哪些公告：跟 dcDigestText 沒給 pick 時挑的一樣（今天發布的）
export function dcDigestTodayIds(list, day) {
  return (list || []).filter(n => n && n.title && n.id && n.publish === day && n.cat !== "特展活動").map(n => n.id);
}
export function dcDigestPick(list, day, seen) {
  const from = new Date(Date.parse(day + "T00:00:00Z") - DC_DIGEST_BACK_DAYS * 86400000).toISOString().slice(0, 10), S = new Set(Array.isArray(seen) ? seen : []);
  return (list || []).filter(n => n && n.title && n.id && typeof n.publish === "string" && n.publish >= from && n.publish <= day && n.cat !== "特展活動" && !S.has(n.id));
}
// 真的發出去的那則：彙整＋入館連結（跟 tools/content/discord/discord_post.cjs 的公告壹樣的尾巴）。沒有公告回 ""
export function dcDigestPost(list, day, areaOf, areas) {
  const t = dcDigestText(list, day, areaOf, areas);
  return t ? `${t}\n\n🎟 入館：${DC_DIGEST_SITE}` : "";
}
