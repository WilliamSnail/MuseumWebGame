// 銀行「基金」頁籤（翊文 12-22「重造」：照投資首頁的排法；決定 0213）：
//  上面：我的基金總值、賺賠、四格（我管的、館方、館友、做高放空，點了只看那一類）＋「要注意的」。
//  下面：左邊壹張清單放全部的基金（自己管的排最上面），右邊是選中那壹檔的明細（bank_funddesk.js）。手機點壹檔開整頁，← 回清單。
// 這裡只整理資料和排版；拿資料、送動作在 bank_copy.js。kit（面板、數字欄）由 ui_bank.js 傳進來，不 import ui_bank.js（不准繞圈）。
import { rerender } from "../../core/ui_core.js"; import { $, UI, btn, h } from "../../core/ui_dom.js";
import { casFundPendWhy } from "../../../../shared/casino/fund.js";
import { scrollBack, scrollMarks } from "../../core/quiet_render.js"; import { shell } from "../../core/quiet_patch.js";
import { copyBox, dayChg, load, loggedIn, navLast, navLine, ownFund, setHallView, stale, moneyTone } from "./bank_copy.js";
import { chgTag, fundDesk, navSvg, stay } from "./bank_funddesk.js";
import { lvOf, lvRoom, lvWait, sideName } from "./bank_fund_lv.js";
import { fundShort, fundWorth, holdsOf, pendOf, riskTag, waitText } from "./bank_fundinfo.js";
import { short } from "./bank_home.js";
import { isWide } from "./bank_save.js";

const fmt = n => (n == null ? "—" : Number(n).toLocaleString("en-US"));
const signed = n => `${n > 0 ? "▲ +" : n < 0 ? "▼ −" : "－ "}${fmt(Math.abs(Math.round(n)))}`;
const rate = (gain, base) => (base > 0 ? gain / base : 0);
// 四類：代號、名字、顏色、記號（色盲也分得出來）
const CATS = [["me", "我管的", "#A98BEB", "◆"], ["mf", "館方", "#E8C778", "●"], ["user", "館友", "#7F9FD1", "■"], ["lv", "做高放空", "#FF9F7A", "▲"]];
const GROUPS = ["我管的", "我持有的", "還沒買的"];

// ---------- 資料：每壹檔都包成同壹個形狀 ----------
// { key, cat, group 0 我管的／1 持有／2 沒買, name, tags, sub, nav 淨值, day 今天漲跌, line 淨值線, value 市值, put 本錢, gain, uid, x 公開資料, f 我的持有, mf 館方基金, lv 做高放空, end }
function fundItems(R, m) {
  const wide = isWide(); // 手機第二行放不下人數
  const tag = (t, cls) => h("em", { class: "bank-fg-tag " + (cls || "") }, t), out = [], me = ownFund(R), lvs = new Map(lvOf(R).map(f => [f.uid, f]));
  if (me) out.push({ key: "me", cat: "me", group: 0, name: fundShort(me), tags: [tag("我管的", "me"), riskTag(me)], rowTags: tag("我管的", "me"), sub: `${me.on ? "開放申購" : "還沒開放申購"}${wide ? `・${fmt(me.followers)} 人持有` : ""}`, nav: navLast(me), day: dayChg(me), line: navLine(me), value: me.value, put: me.put, gain: me.value - me.put });
  for (const f of m ? m.funds : []) {
    const has = !!f.hold, q = m.q.filter(o => o.f === f.id).length;
    out.push({ key: "mf:" + f.id, cat: "mf", group: has || q ? 1 : 2, name: f.name, tags: tag("館方", "mf"), rowTags: tag("館方", "mf"), sub: q ? `${q} 筆${f.held ? "暫停中" : "等開盤"}` : `${f.kind}・${f.mkName}`, nav: f.nav, day: f.chg, line: [], value: has ? f.hold.value : 0, put: has ? f.hold.put : 0, gain: has ? f.hold.value - f.hold.put : 0, held: has, mf: f });
  }
  const mine = new Map(holdsOf(R).map(f => [f.uid, f])), seen = new Set();
  const user = (uid, x) => {
    if (seen.has(uid)) return; seen.add(uid);
    const f = mine.get(uid) || null, lv = lvs.get(uid) || null, one = x || f || lv, ps = f ? pendOf(f) : [], end = !!f && (!!f.end || (!x && ps.some(p => p.auto && p.k === "red"))), data = ps.filter(p => ["data", "held"].includes(casFundPendWhy(p))).length, wait = ps.length - data + (lv ? lv.pend.length : 0), pos = lv ? lv.pos[0] : null;
    const sub = end ? "正在結束，等開盤賣完" : [data ? `${data} 筆等資料` : "", wait ? `${wait} 筆等開盤` : "", pos ? `${sideName(pos.side)} ${pos.lev}×${lv.pos.length > 1 ? `等 ${lv.pos.length} 筆` : ""}` : "", !x ? "不開放申購了" : ""].filter(Boolean).join("・") || `${fmt(x.followers)} 人持有`;
    out.push({ key: uid, uid, cat: "user", group: f || lv ? 1 : 2, name: fundShort(one), tags: riskTag(x || f || {}), rowTags: riskTag(x || f || {}), sub, nav: x && navLast(x) != null ? navLast(x) : one.nav != null ? +one.nav : null, day: x ? dayChg(x) : null, line: x ? navLine(x) : [], value: f ? fundWorth(f) : 0, put: f ? f.put : 0, gain: f ? fundWorth(f) - f.put : 0, held: !!f, x, f, lv, end });
  };
  for (const x of R.leads) user(x.uid, x);
  for (const uid of [...mine.keys(), ...lvs.keys()]) user(uid, null); // 還持有、但對方已經關掉的
  return out;
}
// 四類各有多少、總共多少。做高放空只算開著的部位（還在等開盤的保證金另外寫）
function totals(items, R, m) {
  const T = Object.fromEntries(CATS.map(c => [c[0], { value: 0, put: 0, today: 0 }])), add = (k, v, p, d) => { T[k].value += v; T[k].put += p; T[k].today += d; };
  for (const x of items) if (x.value) add(x.cat, x.value, x.put, x.value * (x.day || 0) / (1 + (x.day || 0)));
  const days = new Map(items.filter(x => x.uid).map(x => [x.uid, x.day]));
  let wait = 0;
  for (const f of lvOf(R)) {
    const d = days.get(f.uid) || 0;
    for (const p of f.pos) add("lv", p.value, p.margin, (p.side === "short" ? -1 : 1) * p.margin * p.lev / p.entry * f.nav * d / (1 + d));
    wait += f.pend.reduce((a, o) => a + (o.k === "open" ? o.margin : 0), 0);
  }
  for (const f of holdsOf(R)) wait += pendOf(f).reduce((a, o) => a + (o.k === "sub" ? o.amt : 0), 0);
  for (const o of m ? m.q : []) wait += o.k === "red" ? 0 : o.amt || 0;
  const all = Object.values(T).reduce((a, c) => ({ value: a.value + c.value, put: a.put + c.put, today: a.today + c.today }), { value: 0, put: 0, today: 0 });
  return { T, all, wait };
}
// 要注意的：危險的排最前面
function notices(items, R, m) {
  const out = [], name = uid => (items.find(x => x.uid === uid) || {}).name || "基金";
  for (const f of lvOf(R)) {
    for (const p of f.pos) if (!p.closing && lvRoom(p, f.nav) < 0.1) out.push({ bad: true, t: "危險", s: `${name(f.uid)} ${sideName(p.side)} ${p.lev}×，再${p.side === "short" ? "漲" : "跌"} ${(lvRoom(p, f.nav) * 100).toFixed(1)}% 就強制平倉`, key: f.uid, act: "lv" });
    for (const o of f.pend) out.push({ t: "等開盤", s: `${o.k === "open" ? `${sideName(o.side)} ${name(f.uid)} ${fmt(o.margin)}` : `平倉 ${name(f.uid)}`}，${lvWait(o)}`, key: f.uid, act: "lv" });
  }
  for (const f of holdsOf(R)) for (const p of pendOf(f)) if (p.k !== "red" || !(items.find(x => x.uid === f.uid) || {}).end) out.push({ t: casFundPendWhy(p) === "held" ? "暫停中" : casFundPendWhy(p) === "data" ? "等資料" : "等開盤", s: `${p.k === "red" ? "贖回" : "申購"} ${name(f.uid)}${p.k === "red" ? "" : ` ${fmt(p.amt)}`}，${casFundPendWhy(p) === "held" ? "有股票暫停買賣，先等等" : casFundPendWhy(p) === "data" ? "等除權息資料（最久 65 分鐘）" : casFundPendWhy(p) === "open" ? `等${waitText(p.wait)}開盤` : "快成交了"}`, key: f.uid });
  for (const o of m ? m.q : []) { const f = m.funds.find(x => x.id === o.f); if (f) out.push({ t: f.held ? "暫停中" : "等開盤", s: `${o.k === "red" ? "贖回" : "申購"} ${f.name}${o.k === "red" ? "" : ` ${fmt(o.amt)}`}，等${f.mkName}開盤`, key: "mf:" + f.id }); }
  const due = m ? m.due.reduce((a, d) => a + d.amt, 0) : 0;
  if (due) out.push({ t: "入帳", s: `贖回的 ${fmt(due)}，下壹次 05:00 進你的籌碼` });
  for (const x of items) if (x.end) out.push({ t: "結束", s: `${x.name}正在結束，等開盤賣完`, key: x.key });
  return out;
}

// ---------- 選壹檔、回清單 ----------
function open(key, act) {
  const phone = !isWide();
  if (phone && !UI.fundSel) UI.fundMarks = scrollMarks($("#room")); // 回來的時候捲回原本看的那壹列
  UI.fundSel = key; UI.fundAct = act || "sub";
  if (phone) { rerender(); return; }
  stay();
  const d = document.querySelector(".bank-fg-desk"); if (d) d.scrollTop = 0;
}
function back() { UI.fundSel = null; rerender(); scrollBack($("#room"), UI.fundMarks); UI.fundMarks = null; }
// 從「要注意的」或「開壹檔」過去：那壹檔可能不在現在篩的那壹類，先看全部
const jump = (key, act) => { UI.fundCat = null; open(key, act); };
const inCat = x => !UI.fundCat || (UI.fundCat === "lv" ? !!x.lv : x.cat === UI.fundCat);
const only = cat => { UI.fundCat = UI.fundCat === cat ? null : cat; stay(); };

// ---------- 上面兩張卡 ----------
function hero(sum, v, me) {
  const { T, all, wait } = sum, gain = all.value - all.put, sumPos = CATS.reduce((a, c) => a + Math.max(0, T[c[0]].value), 0);
  const line = (k, n, tail) => h("span", null, h("small", null, k), h("i", { class: "bank-fg-chg " + moneyTone(Math.round(n)) }, signed(n), tail || ""));
  return h("section", { class: "bank-fg-card bank-fg-hero" },
    h("header", null, h("h3", null, "我的基金"), h("small", null, `手上可用 ${short(v.cash)}${wait ? `・等成交 ${short(wait)}` : ""}`)),
    h("div", { class: "bank-fg-total" }, h("b", null, fmt(all.value)), all.value ? [line("總賺賠", gain, all.put > 0 ? `（${Math.abs(rate(gain, all.put) * 100).toFixed(1)}%）` : ""), line("今天", all.today)] : h("span", null, h("small", null, "還沒有基金，從下面挑壹檔。"))),
    h("div", { class: "bank-fg-bar", "aria-hidden": "true" }, sumPos ? CATS.filter(c => T[c[0]].value > 0).map(c => h("i", { style: `flex-grow:${(T[c[0]].value / sumPos * 100).toFixed(2)};background:${c[2]}` })) : null),
    h("div", { class: "bank-fg-tiles" }, CATS.map(([k, name, color, mark]) => { const t = T[k], add = k === "me" && !me; return h("button", { type: "button", class: UI.fundCat === k ? "on" : "", "aria-pressed": String(UI.fundCat === k), "aria-label": add ? "開壹檔自己的基金" : `${name} ${short(t.value)}，只看這壹類`, onClick: () => (add ? jump("me") : only(k)) },
      h("small", null, h("u", { style: `color:${color}`, "aria-hidden": "true" }, mark), name), h("b", null, add ? "開壹檔 ›" : t.value ? short(t.value) : "—"), t.value && t.put > 0 ? h("i", { class: "bank-fg-chg " + moneyTone(t.value - t.put) }, `${t.value >= t.put ? "+" : "−"}${Math.abs(rate(t.value - t.put, t.put) * 100).toFixed(1)}%`) : null); })));
}
const noteBody = n => [h("em", { class: n.bad ? "bad" : "" }, n.t), h("span", null, n.s)];
const noteRow = n => (n.key ? h("button", { type: "button", onClick: () => jump(n.key, n.act) }, noteBody(n), h("u", { "aria-hidden": "true" }, "›")) : h("p", null, noteBody(n)));
const noteCard = list => h("section", { class: "bank-fg-card bank-fg-notes" }, h("header", null, h("h3", null, "要注意的"), list.length ? h("small", null, `${list.length} 則`) : null),
  h("div", { class: "bank-fg-notelist" }, list.length ? list.map(noteRow) : h("p", { class: "none" }, "沒有等開盤的單，也沒有要處理的事。")));
// 手機：平常只露最要緊的壹則，點開看全部
function notePhone(list) {
  if (!list.length) return null;
  const more = list.length - 1, on = !!UI.fundNote && more > 0;
  if (!more) return h("section", { class: "bank-fg-card bank-fg-notes one" }, h("div", { class: "bank-fg-notelist" }, noteRow(list[0])));
  const flip = () => { UI.fundNote = !on; stay(); };
  return h("section", { class: "bank-fg-card bank-fg-notes one" + (on ? " open" : "") }, h("button", { type: "button", class: "bank-fg-noteflip", "aria-expanded": String(on), onClick: flip }, on ? h("span", null, `要注意的（${list.length} 則）`) : noteBody(list[0]), h("b", null, on ? "收起 ▴" : `還有 ${more} 則 ▾`)),
    on ? h("div", { class: "bank-fg-notelist" }, list.map(noteRow)) : null);
}

// ---------- 清單 ----------
// 篩「做高放空」時右邊寫部位的市值，跟上面那壹格對得起來；手機千萬以上寫「1,684 萬」
function worth(x) {
  const pos = x.lv ? x.lv.pos : [], sum = k => pos.reduce((a, p) => a + p[k], 0);
  const big = n => (!isWide() && n >= 1e7 ? short(n) : fmt(n));
  if (UI.fundCat === "lv" && pos.length) return [h("b", null, big(sum("value"))), chgTag(sum("value") / sum("margin") - 1)];
  if (x.value && UI.fundCat !== "lv") return [h("b", null, big(x.value)), x.put > 0 ? chgTag(x.gain / x.put) : null];
  if (pos.length) return [h("b", null, big(sum("value"))), h("small", null, "做高放空")];
  return h("small", null, x.group === 1 ? "等成交" : x.cat === "me" ? "還沒撥錢" : "還沒買");
}
function row(x, on) {
  return h("li", null, h("button", { type: "button", class: "bank-fg-row" + (on ? " on" : "") + (x.cat === "me" ? " me" : "") + (x.end ? " end" : ""), "aria-pressed": String(on), onClick: () => open(x.key) },
    h("span", { class: "who" }, h("b", null, x.name), h("small", null, x.rowTags, x.sub)),
    h("span", { class: "spark" }, navSvg(x.line)),
    h("span", { class: "nav" }, h("b", null, x.nav != null ? x.nav.toFixed(1) : "—"), x.day != null ? chgTag(x.day) : null),
    h("span", { class: "val" }, worth(x)),
    h("u", { "aria-hidden": "true" }, "›")));
}
function list(items, sel, me) {
  const cat = UI.fundCat, C = CATS.find(c => c[0] === cat), show = items.filter(inCat);
  const blocks = GROUPS.map((g, i) => { const xs = show.filter(x => x.group === i), add = i === 0 && !me && !cat; return xs.length || add ? [h("h4", { class: "g" + i }, g), h("ul", null, add ? h("li", null, h("button", { type: "button", class: "bank-fg-row add" + (sel === "me" ? " on" : ""), onClick: () => open("me") }, h("span", { class: "who" }, h("b", null, "開壹檔自己的基金"), h("small", null, "館友可以申購，你來操作")), h("u", { "aria-hidden": "true" }, "›"))) : null, xs.map(x => row(x, x.key === sel)))] : null; });
  return shell(h("section", { class: "bank-fg-card bank-fg-list" },
    h("header", { class: C ? "cut" : null }, h("h3", null, C ? C[1] : "全部的基金"), C ? h("button", { type: "button", class: "bank-fg-clear", onClick: () => only(cat) }, "看全部 ✕") : null, h("small", { class: "k1" }, "淨值・今天"), h("small", { class: "k2" }, cat === "lv" ? "部位市值・賺賠" : "我的市值・賺賠")),
    shell(h("div", { class: "bank-fg-rows" }, show.length || (!cat && !me) ? blocks : h("p", { class: "bank-fg-none" }, cat === "lv" ? "還沒有做高或放空。點壹檔館友的基金，選「做高・放空」。" : cat === "user" ? "現在還沒有館友開放申購。" : "這壹類現在沒有基金。")), "rows")), "list");
}

export function copyPane(v, kit) {
  setHallView(kit.bankHallView);
  const msg = (t, again) => h("div", { class: "bank-cols" }, kit.panel("基金", "", h("p", { class: "bank-empty-dark" }, t), again ? h("div", { class: "bank-cp-acts" }, btn("再試壹次", () => { copyBox().at = 0; copyBox().err = null; load(); rerender(); }, "bank-btn gold")) : null));
  if (!loggedIn()) return msg("登入之後才看得到基金。");
  const C = copyBox();
  if (stale()) load();
  const R = C.r;
  if (!R || !R.copy || !R.leads) return msg(C.err || "正在拿基金資料……", !!C.err);
  const m = R.mf && R.mf.on ? R.mf : null, items = fundItems(R, m), me = items.find(x => x.key === "me"), wide = isWide();
  const c = { v, kit, R, cfg: R.copy.cfg, m, holds: holdsOf(R).length, back: wide ? null : back };
  const make = { key: "me", cat: "me", name: "開壹檔自己的基金" }, picked = UI.fundSel === "me" && !me && !UI.fundCat ? make : items.find(x => x.key === UI.fundSel && (!wide || inCat(x)));
  if (!wide && picked) return shell(h("div", { class: "bank-fg phone one" }, fundDesk(c, picked)), "fund");
  const sel = picked || items.filter(inCat).sort((a, b) => a.group - b.group)[0] || items[0] || make, sum = totals(items, R, m), notes = notices(items, R, m);
  if (!wide) return shell(h("div", { class: "bank-fg phone" }, hero(sum, v, me), notePhone(notes), list(items, null, me)), "fund");
  return shell(h("div", { class: "bank-fg" }, h("div", { class: "bank-fg-top" }, hero(sum, v, me), noteCard(notes)), shell(h("div", { class: "bank-fg-main" }, list(items, sel.key, me), fundDesk(c, sel)), "main")), "fund"); // 會捲的框都是外框：背景更新時留著，捲動不會斷
}
