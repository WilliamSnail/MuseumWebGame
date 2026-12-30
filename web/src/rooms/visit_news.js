// ================================================================
//  伺服器剛送來的通知（來信、來參觀、按讚、請你去看展廳、拍賣）：要不要跳、跳哪一種。ui_visit.js 用。
//  不碰畫面，要做的事都從 ui 傳進來，才測得到（test/web/visit_news.test.cjs）。
//  只看「進館了沒、是不是剛剛的」，不看是哪一種大廳：以前要等舊的大廳畫出「館友來過」那一條才會開始跳，換成新的大廳以後就都不跳了（12-24 修）。
//  有按鈕的用共用的提示卡（ui_party.js 的 noticeCard，wait）：有框開著（賭場、信箱…）、在地下時先藏著，出來才看得到，不蓋住正在按的鈕。
// ================================================================
const NEWS_MS = 30000; // 只跳 30 秒內的
// m.at：伺服器寫的時間；since：這次登入（或打開網頁）的時間。離線、登入以前累積的不跳：信在信箱，進館有「館友來信」壹次說完
export const newsFresh = (m, now, since) => now - (m.at || 0) < NEWS_MS && (m.at || 0) >= since;

// ui：now()、since()、inside()（進館了、不在標題或黑房間）、refresh()（重讀信和訪客）、note、bell()、card（noticeCard）、toBank()、toAuction()、toMail()、toHall({ id, nick })
export function makeNews(ui) {
  const open = {}; // 同一種只留最新的那張：在牌桌坐很久，出來不會疊壹整排（信都在信箱）
  const card = (kind, who, text, sub, label, run) => { if (open[kind]) open[kind](); open[kind] = ui.card({ wait: true, who, text, sub, actions: [{ label, run, primary: true }, { label: "等等再看" }] }); };
  return m => {
    if (!m || (m.t !== "mail_new" && m.t !== "hall_news" && m.t !== "hall_call")) return;
    ui.refresh();
    if (m.t === "mail_new" && m.kind === "auction" && m.out) { // 被別人超過了（公開喊價，決定 0230）：在哪裡都馬上跳，才來得及再喊
      if (ui.now() - (m.at || 0) < NEWS_MS) { ui.bell(); ui.note(`${m.from}：${m.text}`, "", 20000, { label: "去看拍賣", short: "拍賣：你被超過了", run: ui.toAuction }); }
      return;
    }
    if (m.t === "mail_new" && m.kind === "auction" && m.soon) { // 快收標了：喊過的人和賣家，壹場壹次。跟被超過壹樣在哪裡都跳，不響
      if (ui.now() - (m.at || 0) < NEWS_MS) ui.note(`${m.from}：${m.text}`, "", 20000, { label: "去看拍賣", short: "拍賣：快收標了", run: ui.toAuction });
      return;
    }
    if (!ui.inside() || !newsFresh(m, ui.now(), ui.since())) return;
    if (m.t === "hall_call") { // 有人請我去看他的展廳（不在線的，下次進館在「館友來信」看到）
      if (typeof m.fromId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(m.fromId)) return;
      card("call", m.from, " 請你去看他的展廳", null, "去看看", () => ui.toHall({ id: m.fromId, nick: String(m.from || "館友") }));
    } else if (m.t === "mail_new" && m.kind === "advisor") card("advisor", m.from, " 寄了壹封信給你", m.text, "去銀行看計畫", ui.toBank); // 還款專員（決定 0093 第 3 件）：第壹次欠了不少錢；信也在信箱裡
    else if (m.t === "mail_new" && m.kind === "auction" && m.sell) card("sell", m.from, " 寄了壹封信給你", m.text, "去看拍賣", ui.toAuction); // 自己的畫有人喊價了（第壹口才跳）
    else if (m.t === "mail_new" && m.kind === "auction") card("auction", m.from, " 寄了壹封信給你", m.text, "去看信", ui.toMail);
    else if (m.t === "mail_new" && m.kind === "grp") card("auction", m.from, " 寄了壹封信給你", m.text, "去看信", ui.toMail); // 集團股的通知
    else if (m.t === "mail_new") card("gift", m.from, " 送你壹隻佩佩", `${m.text}。到信箱領。`, "去看信", ui.toMail);
    else if (m.what === "visit") ui.note(`${m.from} 來參觀你的展廳${m.insp ? `：信箱多了壹封謝禮（靈感 +${m.insp}）` : ""}。`);
    else if (m.what === "like") ui.note(`${m.from} 給你的展廳按了讚。`, "good");
    else if (m.what === "note") ui.note(`${m.from} 在你的展廳留話：「${m.text}」`, "good");
  };
}
