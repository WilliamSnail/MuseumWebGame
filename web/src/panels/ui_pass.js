// ================================================================
//  館友證和典藏冊（決定 0058；介面整合的第 2 步，見 docs/規劃/介面/介面整合規劃.md）
//  館友證是封面：暱稱、稱號、入館日、籌碼和週章、紀錄，最下面是帳號的設定（登入了才有，原本的「我的帳號」）。
//  11-21 重新設計（翊文選方向 A）：左邊證件常駐（證件、紀錄、帳號），右邊冊子 5 個頁籤：總覽、佩佩與書、賭場、參觀者、裝飾（12-12 改成背包，加上技能書、急救箱）。手機證件縮成壹條，紀錄和帳號放進「總覽」。
//  賭場頁用伺服器的只讀摘要 casino act pass（shared/casino/pass_view.js）：成就、本週收藏、財產、換小獎這週次數；每塊有「前往」帶到賭場的對應頁。
//  只讀現有的資料（shared/social/pass.js 的 passView），每壹頁有「前往」帶到原本的房間；原本的房間都留著。
//  賭場全部的紀念品、賭場成就在伺服器：這裡只列掛在展廳的和戴著的稱號，其他連到賭場。
//  入口：導覽列「今天」右邊的「館友證」、右上角選單。ui_core 不能 import 這個檔：這裡把自己登記進 PANELS。
//  介面文字照第 1 代用「壹」。
// ================================================================
import { casNum } from "../../../shared/casino/core.js";
import { FAILED, ROLLED, describePepe, describePillow, fromKey, isFree, num, parsePillowKey, todayStr } from "../../../shared/core/logic.js";
import { NUM } from "../../../shared/core/config.js";
import { PASS_TABS, PASS_TIPS, avatarChoices, passAvatar, passView, setPassAvatar } from "../../../shared/social/pass.js";
import { signStreak, signinState } from "../../../shared/social/signin.js";
import { VOTE_SCREEN_TEXT } from "../../../shared/story/vote_text.js";
import { voteUiSay } from "../../../shared/story/vote_screen.js";
import { NET } from "../core/net_firebase.js";
import { ART } from "../core/art.js";
import { CELLAR_HOW } from "../../../shared/cellar/board_text.js";
import { ADDONS, P, PANELS, SAVE, frogHTML, gearArt, go, itemTitle, navTo, persist, rdot, rerender, titleTag } from "../core/ui_core.js"; import { UI, btn, cicon, h, icon, note, snd } from "../core/ui_dom.js";
import { tipOn } from "../core/ui_tip.js";
import { overlay } from "./ui_board.js";
import { accountRows } from "./ui_login.js";
import { relicItem, retireWords, whoOf } from "../rooms/ui_rooms_play.js";
import { itemArt, originNode, useNow } from "./ui_signin.js";
import { capsContext, capsTick } from "./ui_caps.js";
import { bagRows, casePane } from "./ui_story.js";
import { gearCard } from "./ui_shop.js";
import { posterWall } from "./ui_themeshow.js";
import { hatsPane } from "./ui_pass_hats.js"; import { hatList, mendHat } from "../../../shared/social/hatcraft.js"; import { capOut } from "../../../shared/social/caps.js"; import { HAT_LAST, hatSay } from "../core/ui_hat.js";

const sec = (title, ...kids) => h("section", { class: "sp-sec" }, title ? h("h3", null, title) : null, ...kids);
const secT = (title, tip, ...kids) => { const el = sec(title, ...kids); const t = el.querySelector("h3"); if (t && PASS_TIPS[tip]) tipOn(t, PASS_TIPS[tip]); return el; }; // 帶說明牌的區塊（滑鼠移到標題、手機長按）
const SWAP_NAME = { insp: "壹點靈感", canvas: "壹張舊畫布", foil: "壹片金箔" };
const stat = (label, value) => h("div", { class: "ps-stat" }, h("b", null, value), h("span", null, label));
const bar = (a, b) => h("div", { class: "ps-bar", role: "img", "aria-label": `${a}／${b}` }, h("i", { style: { width: Math.round((b ? Math.min(1, a / b) : 0) * 100) + "%" } }));

export function openPass(o = {}) {
  if (!P) return;
  capsTick(); // 打開前先看有沒有帽子做到了
  const m = overlay("nb-story nb-pass", "館友證", "館友證和典藏冊", "user");
  let tab = PASS_TABS.some(t => t[0] === o.tab) ? o.tab : "card", seat = null, focusGear = false; // seat：參觀者頁看哪個位子（null＝現在在場的）
  const leave = fn => () => { m.close(); fn(); };
  const goBtn = (label, fn, ic) => btn([ic ? (ic.endsWith(":c") ? cicon(ic.slice(0, -2)) : icon(ic)) : null, ic ? " " : null, label, " ", h("span", { "aria-hidden": "true" }, "→")], leave(fn), "small");
  const nick = () => (UI.net && NET.me && NET.me.nick) || "館友";

  // 證件（左邊常駐；手機縮成壹條）
  const certCard = v => {
    const c = v.card;
    return h("div", { class: "ps-card" },
      h("div", { class: "ps-card-top" }, h("span", null, "PEPE MUSEUM"), h("span", null, "館友證")),
      h("div", { class: "ps-card-main" },
        h("div", { class: "ps-photo", "aria-hidden": "true", html: c.photo ? frogHTML(fromKey(c.photo)) : "" }, c.photo ? null : icon("user")),
        h("div", { class: "ps-id" },
          h("h3", null, c.frame
            ? h("span", { class: "ps-nick lim-" + c.frame }, h("span", { class: "lim-c tl", html: ART.nameCorner(c.frame), "aria-hidden": "true" }), h("span", { class: "lim-c br", html: ART.nameCorner(c.frame), "aria-hidden": "true" }), nick())
            : nick(), c.title ? titleTag(c.title, "ps-ttl") : null), // 名牌框（11-22 翊文）：戴著的名牌框也套在館友證的名字上
          h("dl", null,
            h("dt", null, "入館日"), h("dd", null, c.created),
            h("dt", null, "今天是"), h("dd", null, `第 ${c.dayNo} 天`),
            v.visitor ? [h("dt", null, "參觀者"), h("dd", null, `${v.visitor.name || `第 ${v.visitor.n} 位`}・${v.visitor.jobName}`)] : null,
            typeof UI.chips === "number" && UI.net ? [h("dt", null, "籌碼"), h("dd", null, casNum(UI.chips))] : null,
            c.stamps !== null ? [h("dt", null, "週章"), h("dd", null, `${c.stamps} 枚`)] : null))),
      gearStrip(v),
      h("div", { class: "ps-card-foot" }, v.free ? "自由模式" : `收藏 ${num(v.pepe.have)}／${num(v.pepe.total)}`),
      h("div", { class: "ps-card-act" }, btn([icon("user"), h("span", { class: "ps-av-t" }, " 換頭像")], () => pickAvatar(), "small ps-av-btn")));
  };
  // 隨身物（11-22）：封面兩格。穿了顯示裝備圖，沒穿是虛線空格；點了到參觀者頁，滑鼠移上去、手機長按看效果
  const gearStrip = v => {
    const g = v.gear;
    if (!g) return null;
    const toVisitor = () => { tab = "visitor"; seat = null; focusGear = true; draw(); snd("flip"); };
    return h("div", { class: "ps-gear" }, h("b", { class: "ps-gear-t" }, "隨身物"),
      Array.from({ length: g.max }, (_, i) => {
        const it = g.worn[i] ? g.items.find(x => x.id === g.worn[i]) : null;
        const el = h("button", { type: "button", class: "ps-slot" + (it ? "" : " empty"), "aria-label": it ? `${it.name}：${it.desc}` : "隨身物的空格", onClick: toVisitor }, it ? gearArt(it.id) : h("span", { "aria-hidden": "true" }, "＋"));
        return tipOn(el, it ? { title: `${it.name}（${it.tierName}）`, what: it.desc, how: PASS_TIPS.gear.how } : PASS_TIPS.gear);
      }), h("span", { class: "ps-gear-n" }, `${g.worn.length}／${g.max}`));
  };
  const recordsSec = v => sec("紀錄", h("div", { class: "ps-stats" }, v.records.map(([l, x]) => stat(l, x))));
  const accountSec = () => UI.net ? sec("帳號", accountRows(draw, m.close)) : sec("帳號", h("p", { class: "sp-note" }, "現在沒有登入：存檔只放在這個瀏覽器。"));

  // 賭場的摘要（伺服器的只讀 casino act pass；進到有用的頁籤才問，回來再畫）
  let cas = null, casBusy = false;
  const loadCas = v => {
    if (cas || casBusy || v.free || !UI.net || !NET.loggedIn) return;
    casBusy = true;
    NET.call("casino", { act: "pass" }).then(r => { cas = r && r.ok ? r : { failed: true }; }).catch(() => { cas = { failed: true }; }).then(() => { casBusy = false; if (m.layer.isConnected) draw(); });
  };
  // 全館投票：自己寫在帳上的名字、投了什麼、館史（只有自己的館友證有；資料是 ui_vote.js 跟伺服器問的，開投前壹天起才有）
  const voteSec = v => {
    const x = v.vote, T = VOTE_SCREEN_TEXT.pass;
    if (!x || !PANELS.vote) return null;
    return sec(T.title,
      x.name ? [h("p", { class: "sp-note" }, T.name), h("p", { class: "vote-pass-name" }, x.name)]
        : x.choice ? h("p", { class: "vote-pass-chose" }, voteUiSay(T.chose, { choice: x.choice })) : null,
      h("div", { class: "sp-go" }, x.history ? goBtn(T.history, () => PANELS.vote({ tab: "history" }), "book") : null, goBtn(T.open, () => PANELS.vote(), "scroll")));
  };
  // 每個區塊壹行摘要＋「前往」。tab：點了換到冊子的哪壹頁
  const tile = (id, title, big, line, tabId) => {
    const el = h("button", { type: "button", class: "ps-tile", onClick: () => { tab = tabId; draw(); snd("flip"); } },
      h("b", { class: "ps-tile-t" }, title, h("span", { class: "ps-go", "aria-hidden": "true" }, "看全部 →")), h("span", { class: "ps-tile-n" }, String(big).split("・").map((x, i) => [i ? "・" : null, h("span", { class: "ps-nb" }, x)])), line ? h("small", null, line) : null);
    return tipOn(el, PASS_TIPS[id]);
  };
  const casOff = v => v.free || !UI.net || !NET.loggedIn; // 自由模式、沒登入：賭場在伺服器，看不到
  const casLine = () => cas && cas.ok ? `${cas.risk ? cas.risk.name + "・" : ""}${cas.copy && cas.copy.on ? "開放申購中・" : ""}${cas.copy && cas.copy.follows ? `持有 ${cas.copy.follows} 檔基金・` : ""}成就${cas.ach.have}／${cas.ach.total}${cas.wk ? `・本週收藏 ${cas.wk.got}／${cas.wk.total}` : ""}` : cas ? "現在讀不到" : "讀取中……";
  // 廳徽章（12-10 翊文：九枚貼紙）：拿到的是彩色，沒拿到的灰；點壹下看條件。賭場那枚還不知道（沒登入、還沒讀到）畫問號
  let badge = null;
  const roomSec = v => {
    const R = v.roomBadges;
    if (!R) return null;
    const cur = R.list.find(b => b.id === badge);
    const state = b => (b.got ? (b.got === true ? "拿到了" : `${b.got} 拿到`) : b.known ? "還沒拿到" : "登入進過賭場才看得到");
    return sec(`${R.title}　${R.have}／${R.total}`,
      h("div", { class: "ps-rb" }, R.list.map(b => h("button", { type: "button", class: "ps-rb-i" + (b.got ? " got" : b.known ? "" : " unknown") + (b.id === badge ? " on" : ""), "aria-pressed": String(b.id === badge), "aria-label": `${b.name}：${state(b)}。${b.need}`, title: `${b.name}：${b.need}`, onClick: () => { badge = b.id === badge ? null : b.id; draw(); } },
        h("img", { src: `/badges/badge_${b.id}.webp`, alt: "", width: "64", height: "64" }), h("span", null, b.name)))),
      h("p", { class: "sp-note", role: "status" }, cur ? `${cur.name}：${cur.need}。（${state(cur)}）` : R.hint));
  };
  const overviewPane = v => {
    loadCas(v);
    const x = v.visitor;
    return [
      voteSec(v), roomSec(v),
      h("div", { class: "ps-tiles" },
        tile("deco", "背包", v.bag ? `道具 ${v.bag.total}・材料 ${v.mats.total}` : "自由模式", `限定的收藏 ${v.deco.have}／${v.deco.total}・鴨舌帽 ${v.caps.have}／${v.caps.total}`, "deco"),
        tile("pepe", "佩佩與書", v.free ? "自由模式" : `收藏 ${num(v.pepe.have)}／${num(v.pepe.total)}`, `圖書館的書 ${v.books.origin.text.replace(/^(✓ )?讀過 /, "")}・徽章 ${v.ach.have}／${v.ach.total}`, "pepe"),
        tile("casino", "賭場", casOff(v) ? (v.free ? "自由模式沒有" : "要登入") : cas && cas.ok ? `籌碼 ${casNum(cas.chips)}` : "…", casOff(v) ? (v.free ? "" : "賭場在伺服器上，登入才看得到") : casLine(), "casino"),
        tile("visitor", "參觀者", x ? `${x.name || `第 ${x.n} 位`}・${x.jobName}` : "還沒選職業", x ? [v.visitors ? `第 ${v.visitors.cur + 1} 位／共 ${v.visitors.count} 位在館` : "", x.gear.length ? x.gear.map(g => g.name).join("、") : "還沒穿裝備"].filter(Boolean).join("・") : "", "visitor")),
      h("div", { class: "ps-narrow" }, recordsSec(v), accountSec())]; // 手機：左邊的證件縮成壹條，紀錄和帳號放這裡
  };

  // 地下收藏庫的紀錄（11-22）：每層通關日、怪物圖鑑、結局。沒打贏過的怪、沒看過的結局不寫名字
  const cellarSecs = v => {
    const C = v.cellar;
    if (!C) return [];
    return [
      sec(`地下收藏庫　走到 B${C.best || 0}／B${C.floors}`, h("ul", { class: "pv-gear" }, C.floorList.map(f => h("li", { class: f.d ? "" : "ps-miss" }, icon(f.d ? "star" : "lock"), h("span", null, h("b", null, `B${f.n}`), h("small", null, f.d ? `通關・${f.d}` : "還沒通關"))))),
        h("div", { class: "sp-go" }, goBtn("地下收藏庫", () => go("cellar"), "stairs"))),
      sec(`怪物圖鑑　${C.foesGot}／${C.foes.length}`, h("ul", { class: "pv-gear" }, C.foes.map(f => h("li", { class: f.d ? "" : "ps-miss" }, icon(f.d ? "eye" : "lock"), h("span", null, h("b", null, f.name), h("small", null, `B${f.floor}${f.boss ? "・守門" : ""}${f.how && f.how.length ? "・" + f.how.map(k => ({ push: "推過", find: "還過東西", talk: "說過話" })[k]).join("、") : ""}${f.d ? `・第壹次過了 ${f.d}` : "・還沒過"}`))))),
        h("p", { class: "sp-note" }, CELLAR_HOW.foes)),
      sec("結局", h("ul", { class: "pv-gear" }, C.endings.map(e => h("li", { class: e.d ? "" : "ps-miss" }, icon(e.d ? "star" : "lock"), h("span", null, h("b", null, e.name), h("small", null, e.d ? (e.d === "有" ? "看過" : `看過・${e.d}`) : "還沒看過")))))), ];
  };
  // 簽到的摘要（11-22）：累計、連續、補簽
  const signSec = v => (v.sign ? sec("簽到", h("div", { class: "ps-stats" }, stat("累計", `${v.sign.count} 天`), stat("連續", `${v.sign.cur} 天`), stat("最長連續", `${v.sign.best} 天`), stat("補簽", `${v.sign.makeups} 次`)),
    h("div", { class: "sp-go" }, PANELS.calendar && !v.free ? goBtn("簽到日曆", () => PANELS.calendar(), "calendar") : null)) : null);

  // 現在這位參觀者（翊文 11-10：「把館友證補齊」）：館長室名片上有的這裡都看得到；要改（脫裝備、退休）還是去館長室
  const visitorPane = v => {
    const x = v.visitor;
    if (!x) return [h("p", { class: "nb-empty" }, v.free ? "自由模式沒有職業，也不擲骰。" : "還沒選職業。到館長室選。"), ...gearPane(v), upgradeSec(v), ...legacySecs(v), ...cellarSecs(v), v.free ? null : h("div", { class: "sp-go" }, goBtn("館長室", () => go("office"), "info"))]; // 還沒選職業也能穿裝備（裝備是博物館的、跟職業無關）
    return [
      sec(null, h("div", { class: "pv-head" },
        h("div", { class: "pv-badge", html: ART.jobBadge(x.job), "aria-hidden": "true" }),
        h("div", { class: "pv-who" }, h("b", null, `${whoOf(x.n, x.name)}・${x.jobName}`), x.desc ? h("span", null, x.desc) : null, x.motto ? h("i", null, `「${x.motto}」`) : null)),
        x.traits.length ? h("div", { class: "pv-traits" }, x.traits.map(t => h("span", { class: "cand-trait " + t.kind }, h("b", null, `${t.kind === "perk" ? "小優點" : "小缺點"}・${t.name}`), h("span", null, t.desc)))) : null),
      sec("現在的狀態", h("div", { class: "ps-stats" }, x.stats.map(([l, n]) => stat(l, n)))),
      sec("技能", h("div", { class: "pv-skills" }, x.skills.map(k => h("div", { class: "pv-skill" + (k.main ? " main" : "") },
        h("span", null, k.s, k.main ? "（拿手）" : "", k.gear.length ? h("small", { class: "pv-skill-gear", title: k.gear.map(g => `${g.name} ${g.v > 0 ? "+" : "−"}${Math.abs(g.v)}`).join("、") }, ` 裝備 ${k.gear.reduce((a, g) => a + g.v, 0) > 0 ? "+" : "−"}${Math.abs(k.gear.reduce((a, g) => a + g.v, 0))}`) : null), h("span", { class: "ps-bar", "aria-hidden": "true" }, h("i", { style: { width: k.v + "%" } })), h("b", null, String(k.v)), h("span", { class: "pv-tick", title: "今天用成功過，明天會擲成長" }, k.tick ? "✓" : ""))))),
      ...gearPane(v),
      x.quirks.length ? sec("怪癖", h("ul", { class: "pv-quirks" }, x.quirks.map(q => h("li", null, icon("eye"), h("b", null, q.name), h("small", null, q.type === "mania" ? "狂熱" : "恐懼症")))),
        h("p", { class: "sp-note" }, "怎麼治好、還剩多久，寫在館長室的名片上。")) : null,
      upgradeSec(v), ...legacySecs(v), ...cellarSecs(v),
      h("div", { class: "sp-go pv-go" }, goBtn("館長室的名片", () => go("office"), "info"))];
  };

  // 別位參觀者的狀態（11-22 R6）：職業、心情、理智、神話、小優缺點；只讀，要換人才能動他
  const seatStatus = (v, sel) => {
    const x = sel && v.visitors && v.visitors.seats.find(q => q && q.slot === sel.slot);
    if (!x) return null;
    return sec(`${x.name}的狀態`, h("div", { class: "ps-stats" }, stat("職業", x.picking ? "還沒選" : x.jobName), stat("心情", `${x.mood}／99`), stat("理智", `${x.sanity}／${x.maxSan}`), stat("佩佩神話", String(x.myth))),
      x.perk || x.flaw ? h("p", { class: "sp-note" }, [x.perk ? `小優點・${x.perk}` : "", x.flaw ? `小缺點・${x.flaw}` : ""].filter(Boolean).join("　")) : null,
      x.dark || x.working ? h("p", { class: "sp-note" }, [x.dark ? "燈熄了（理智用完）" : "", x.working ? "在地下室工作" : ""].filter(Boolean).join("・")) : null);
  };

  // 裝備（11-22）：三個位子切換；在場的這位分「穿著／有的、還沒穿／兌換所還能換」三段，穿脫和買都在這裡（用兌換所同壹張卡）；別位只讀
  const gearPane = v => {
    const g = v.gear;
    if (!g) return [];
    const seats = g.seats.filter(Boolean), sel = seats.find(s => (seat === null ? s.current : s.slot === seat)) || seats.find(s => s.current) || seats[0];
    const chips = seats.length > 1 ? h("div", { class: "pv-seats", role: "tablist", "aria-label": "參觀者的位子" }, seats.map(s => h("button", { type: "button", role: "tab", "aria-selected": String(s === sel), class: "pv-seat" + (s === sel ? " on" : ""), onClick: () => { seat = s.current ? null : s.slot; draw(); snd("flip"); } },
      h("b", null, s.name), h("small", null, s.picking ? "還沒選職業" : s.jobName), s.current ? h("i", null, "在場") : null))) : null;
    const list = arr => h("ul", { class: "shp-list" }, arr.map(it => gearCard(it, draw)));
    if (!sel || !sel.current) {
      const own = (sel ? sel.gear : []).map(id => g.items.find(x => x.id === id)).filter(Boolean);
      return [chips, seatStatus(v, sel), sec(`${sel ? sel.name : ""}穿著　${own.length}／${g.max}`, own.length
        ? h("ul", { class: "pv-gear" }, own.map(it => h("li", null, gearArt(it.id), h("span", null, h("b", null, it.name), h("small", null, it.desc)))))
        : h("p", { class: "sp-note" }, "還沒有穿東西。"), h("p", { class: "sp-note" }, "這位現在不在場，要換人（標題畫面）才能改他穿的。"))];
    }
    const worn = g.items.filter(it => it.worn), spare = g.items.filter(it => it.own && !it.worn), shop = g.items.filter(it => !it.own);
    return [chips,
      sec(`裝備・穿著　${worn.length}／${g.max}`, worn.length ? list(worn) : h("p", { class: "sp-note" }, "還沒有穿東西。有裝備的話從下面挑壹件穿上。"), worn.length >= g.max ? h("p", { class: "sp-note" }, `已經穿了 ${g.max} 件，要穿別件先脫下壹件。`) : null),
      spare.length ? sec("有的、還沒穿", list(spare)) : null,
      shop.length ? sec(`兌換所還能換　（你有 ${g.stamps} 枚週章）`, list(shop), h("div", { class: "sp-go" }, PANELS.shop ? goBtn("到兌換所看全部", () => PANELS.shop({ tab: "gear" }), "shop:c") : null))
        : sec("兌換所還能換", h("p", { class: "sp-note" }, `全部 ${g.items.length} 件都換齊了。`))];
  };

  // 工坊升級、遺物、歷任參觀者（11-22）：只讀；要買、要看整面牆去館長室
  const upgradeSec = v => {
    const u = v.upgrades;
    if (!u) return null;
    return sec(`工坊升級　${u.have}／${u.list.length}`,
      h("ul", { class: "pv-up" }, u.list.map(x => h("li", { class: x.state === "owned" ? "got" : "" }, icon(x.state === "owned" ? "check" : "hammer"),
        h("span", null, h("b", null, x.name), h("small", null, x.desc)),
        h("span", { class: "pv-up-st" }, x.state === "owned" ? (x.date || "已有") : x.state === "req" ? x.text : `${x.cost} 靈感${x.ok ? "" : `（還差 ${x.cost - u.insp}）`}`)))),
      h("p", { class: "sp-note" }, `你現在有 ${u.insp} 靈感。升級在館長室買。`),
      h("div", { class: "sp-go" }, goBtn("館長室的升級", () => go("office", { tab: "upgrades" }), "plus")));
  };
  const legacySecs = v => {
    const L = v.relics;
    if (!L || (!L.relics.length && !L.history.length)) return [];
    const wall = h("div", { class: "sp-go" }, goBtn("歷任參觀者牆", () => go("office", { tab: "history" }), "hourglass"));
    return [
      L.relics.length ? sec(`遺物　${L.relics.length} 件`, h("ul", { class: "pv-gear" }, L.relics.map(r => { const it = relicItem(r); return h("li", null, icon("medal"), h("span", null, h("b", null, it ? itemTitle(it) : "？"), h("small", null, `${whoOf(r.n, r.name)} 留下的${r.d ? `・${r.d}` : ""}`))); })), wall) : null,
      L.history.length ? sec(`歷任參觀者　${L.history.length} 位`, h("ul", { class: "pv-gear" }, L.history.slice(0, 5).map(x => h("li", null, icon("hourglass"), h("span", null, h("b", null, `${whoOf(x.n, x.name)}${x.jobName ? `・${x.jobName}` : ""}`),
        h("small", null, [x.made != null ? `做了 ${x.made} 隻` : null, x.deepest ? `走到 B${x.deepest}` : null, x.understood ? `看懂 ${x.understood} 件` : null, retireWords(x.endedBy)].filter(Boolean).join("・") || "沒有留下紀錄"))))),
        L.history.length > 5 ? h("p", { class: "sp-note" }, `只列最近 5 位，全部 ${L.history.length} 位在館長室的牆上。`) : null, wall) : null];
  };

  const thumbN = x => h("span", { class: "ps-thumb", title: x.n > 1 ? `×${x.n}` : "", html: frogHTML(fromKey(x.key)), "aria-hidden": "true" }, x.n > 1 ? h("i", { class: "ps-thumb-n" }, `×${x.n}`) : null);
  const pepePane = v => {
    const p = v.pepe;
    return [
      sec("圖鑑", h("p", { class: "ps-big" }, `${num(p.have)}／${num(p.total)}`), bar(p.have, p.total),
        h("div", { class: "ps-rar" }, p.byRarity.map(x => h("span", { class: "ps-rar-i" }, rdot(x.r), ` ${x.r} ${x.n}`))),
        h("div", { class: "sp-go" }, goBtn("圖鑑室", () => go("codex"), "codex"), goBtn("展廳", () => navTo("hall"), "hall"))),
      p.recent.length ? sec("最近收進來的", h("div", { class: "ps-recent" }, p.recent.map(k => h("span", { class: "ps-thumb", html: frogHTML(fromKey(k)), "aria-hidden": "true" })))) : null,
      p.failedTotal || p.repairedTotal ? sec(`失敗作與修復品`,
        p.failedTotal ? [h("p", { class: "sp-note" }, `失敗作 ${p.failedTotal} 件（${p.failed} 種）`), h("div", { class: "ps-recent" }, p.failedList.map(x => thumbN(x)))] : null,
        p.repairedTotal ? [h("p", { class: "sp-note" }, `修好的 ${p.repairedTotal} 件（${p.repaired} 種）`), h("div", { class: "ps-recent" }, p.repairedList.map(x => thumbN(x)))] : null,
        p.failed + p.repaired > 12 ? h("p", { class: "sp-note" }, "只列前 12 種，全部在圖鑑室。") : null,
        h("div", { class: "sp-go" }, goBtn("圖鑑室", () => go("codex", { tab: "failed" }), "codex"))) : null,
      p.pillowTotal ? sec(`抱枕　${p.pillowTotal} 個`, h("ul", { class: "pv-gear" }, p.pillowList.map(x => h("li", null, icon("pillow"), h("span", null, h("b", null, x.title), x.n > 1 ? h("small", null, `×${x.n}`) : null)))), h("div", { class: "sp-go" }, goBtn("抱枕工作台", () => navTo("pillow")))) : null,
      sec(`隱藏配方　${p.recipes[0]}／${p.recipes[1]}`, h("ul", { class: "pv-gear" }, p.recipeList.map(r => h("li", { class: r.found ? "" : "ps-miss" }, icon(r.found ? "star" : "lock"), h("span", null, h("b", null, r.name), h("small", null, r.found ? (r.date ? `${r.hint}（${r.date}）` : r.hint) : r.hint))))), h("div", { class: "sp-go" }, goBtn("配方", () => go("codex", { tab: "recipes" })), goBtn("融合室", () => navTo("fusion")))),
      sec("其他的收藏", h("div", { class: "ps-stats" },
        stat("融合配方", `${p.recipes[0]}／${p.recipes[1]}`), stat("失敗作", `${p.failed} 種`), stat("修好的", `${p.repaired} 種`),
        stat("抱枕", p.pillow.text.replace(/^(✓ )?抱枕 /, "")), stat("展台", p.hall.text.replace(/^(✓ )?展台 /, ""))),
        h("div", { class: "sp-go" }, goBtn("配方", () => go("codex", { tab: "recipes" })), goBtn("融合室", () => navTo("fusion")), goBtn("抱枕工作台", () => navTo("pillow"))))];
  };

  const booksPane = v => {
    const b = v.books;
    return [
      sec("書", h("div", { class: "ps-stats" },
        stat("圖書館的書", b.origin.text.replace(/^(✓ )?讀過 /, "")),
        b.week !== null ? stat("每週的書", `讀過 ${b.week} 本`) : null,
        stat("看懂的事", `${b.understood[0]}／${b.understood[1]}`)),
        h("p", { class: "sp-note" }, "《看懂的事》放在圖書館的「紀錄」那壹頁。"),
        h("div", { class: "sp-go" }, goBtn("圖書館", () => go("origin"), "book"), goBtn("看懂的事", () => go("origin", { tab: "log" })), !v.free ? goBtn("每週的書", () => go("origin", { tab: "weekly" })) : null)),
      sec(`看懂的事　${b.understood[0]}／${b.understood[1]}`, b.understoodLayers.map(L => [h("p", { class: "sp-note pv-layer" }, h("b", null, `${L.layer}　${L.have}／${L.total}`)),
        h("div", { class: "ps-chips" }, L.list.map(x => h("span", { class: "ps-chip" + (x.got ? " hung" : ""), title: x.got ? x.where : "還沒看懂" }, x.name)).concat(b.blank && L.layer === "你" ? [h("span", { class: "ps-chip ps-blank", "aria-hidden": "true" })] : []))]),
        h("p", { class: "sp-note" }, "分成東西、人、規矩、跟你有關的四種。沒看懂的先不寫名字。每週特展的看懂另外算，不在這裡。")),
      b.forbidden ? sec(`禁書　${b.forbidden.have}／${b.forbidden.total}`,
        h("ul", { class: "pv-gear" }, b.forbidden.list.map(x => h("li", { class: x.read ? "" : "ps-miss" }, icon(x.read ? "book" : "lock"), h("span", null, h("b", null, x.title), h("small", null, x.read ? (x.read === "讀過" ? "讀過" : `讀過・${x.read}`) : "還沒讀"))))),
        h("p", { class: "sp-note" }, "禁書每位參觀者各自讀：這裡寫現在這位讀過的。"), b.forbidden.seats > 1 ? h("p", { class: "sp-note" }, `${b.forbidden.seats} 位參觀者合起來，讀過 ${b.forbidden.allSeats} 本。`) : null,
        h("div", { class: "sp-go" }, goBtn("圖書館的禁書", () => go("origin", { tab: "forbidden" }), "book"))) : null,
      v.free ? null : h("h3", { class: "ps-h" }, "疑點簿"),
      v.free ? null : casePane()];
  };

  // 賭場：成就、本週收藏、財產、換小獎（資料是伺服器的摘要）。每塊「前往」帶到賭場的對應頁
  const casGo = (label, t) => (PANELS.casino && UI.net ? goBtn(label, () => PANELS.casino({ tab: t }), "dice") : null);
  const casinoPane = v => [ADDONS.copyPass ? ADDONS.copyPass({ redraw: draw, alive: () => m.layer.isConnected, leave: m.close }) : null, casinoBody(v)].flat(); // 跟單的開關放最上面（bank_copy.js；自由模式也能跟單，所以不看下面那些條件）
  const casinoBody = v => {
    if (v.free) return h("p", { class: "nb-empty" }, "紀念品和賭場成就是 Hamachi 賭場的東西，自由模式沒有。");
    if (casOff(v)) return h("p", { class: "nb-empty" }, "賭場在伺服器上，登入才看得到成就和紀念品。");
    loadCas(v);
    if (!cas) return h("p", { class: "nb-empty" }, "讀取賭場的紀錄……");
    if (!cas.ok) return [h("p", { class: "nb-empty" }, "現在讀不到賭場的紀錄。"), h("div", { class: "sp-go" }, casGo("去賭場", "table"))];
    if (!cas.entered) return [h("p", { class: "nb-empty" }, "還沒進過賭場。進去走壹趟，成就和紀念品就會出現在這裡。"), h("div", { class: "sp-go" }, casGo("去賭場", "table"))];
    const A = cas.ach, Pp = cas.props, S = cas.swap, W = cas.wk, chip = (t, cls, tip) => h("span", { class: "ps-chip" + (cls ? " " + cls : ""), title: tip || "" }, t);
    const ST = cas.st || {}, KIND_NAME = { base: "賭場成就", npc: "旅客給的", wk: "每週收藏集滿", old: "以前帶來的" };
    const stLine = [["hands", "打過幾手"], ["wins", "贏"], ["losses", "輸"], ["pushes", "平手"], ["blackjacks", "21 點"], ["bestWin", "最長連贏"], ["bestLose", "最長連輸"], ["allinWins", "梭哈贏過"], ["dealerBusts", "荷官爆牌"], ["tables", "坐過幾桌"], ["star5", "五星餐點"], ["finds", "撿到東西"], ["jobs", "打工"], ["reliefs", "向 Yuga 借"]].filter(([k]) => Number.isFinite(ST[k]));
    return [
      secT(`成就　${A.have}／${A.total}`, "ach", bar(A.have, A.total),
        A.extra ? h("p", { class: "sp-note" }, `另外還有 ${A.extra} 個（每週收藏集滿、旅客給的、以前 Discord 帶來的）。`) : null,
        A.list && A.list.length ? ["base", "npc", "wk", "old"].map(k => { const xs = A.list.filter(a => a.kind === k); return xs.length ? [h("p", { class: "sp-note" }, `${KIND_NAME[k]}　${xs.length}`), h("div", { class: "ps-chips" }, xs.map(a => chip(a.name, "", `${a.desc || ""}${a.d ? `（${a.d}）` : ""}`)))] : null; }) : h("p", { class: "sp-note" }, "還沒有成就。在賭場打牌、吃東西就會拿到。"),
        h("p", { class: "sp-note" }, A.title ? ["現在戴著的稱號：", titleTag(A.title.name, "ps-ttl")] : "還沒有戴稱號。在賭場挑壹個成就當稱號，展廳和館友名單都看得到。"),
        h("div", { class: "sp-go" }, casGo("賭場的成就", "ach"), PANELS.rank ? goBtn("本週榜單", () => PANELS.rank(), "star") : null)),
      W ? secT(`本週收藏　${W.got}／${W.total}`, "week", bar(W.got, W.total), h("p", { class: "sp-note" }, W.claimed ? "集滿了，週章領過了。" : W.done ? "集滿了！到賭場領週章、讀集滿的故事。" : `還差 ${W.total - W.got} 件集滿。`),
        W.items ? h("div", { class: "ps-chips" }, W.items.map(it => chip(it.got ? it.name : "？？？", it.got ? "hung" : "", it.got ? it.desc : "還沒拿到"))) : null,
        cas.wkPast && cas.wkPast.length ? [h("p", { class: "sp-note" }, "過去幾週"), h("ul", { class: "pv-gear" }, cas.wkPast.slice(0, 8).map(x => h("li", { class: x.done ? "" : "ps-miss" }, icon(x.done ? "star" : "lock"), h("span", null, h("b", null, x.week), h("small", null, `收了 ${x.got} 件${x.done ? "・集滿" : ""}${x.claimed ? "・領過週章" : ""}`)))))] : null,
        h("div", { class: "sp-go" }, casGo("本週收藏", "week"))) : null,
      secT(`財產（紀念品）　${Pp.have} 種・${Pp.copies} 件`, "props", h("p", { class: "sp-note" }, `掛在展廳 ${Pp.hung}／${Pp.hungMax} 件，來參觀的館友看得到。`),
        Pp.list && Pp.list.length ? h("div", { class: "ps-chips" }, Pp.list.map(p => chip(p.name + (p.n > 1 ? ` ×${p.n}` : ""), p.hung ? "hung" : "", `${p.desc || ""}${p.d ? `（${p.d}）` : ""}`))) : h("p", { class: "sp-note" }, "還沒有財產。到餐車買壹份東西，就是第壹件紀念品。"),
        h("div", { class: "sp-go" }, casGo("賭場的財產", "props"), goBtn("展廳", () => navTo("hall"), "hall"))),
      cas.meals ? sec(`餐車　吃過 ${cas.meals.total} 份・${cas.meals.kinds} 種`, cas.meals.rows.length ? h("div", { class: "ps-chips" }, cas.meals.rows.map(m => chip(`${m.name} ×${m.n}`))) : h("p", { class: "sp-note" }, "還沒吃過。到賭場的餐車買壹份。"),
        cas.meals.left ? h("p", { class: "sp-note" }, `今天吃東西還能補 心情 ${cas.meals.left.mood}、理智 ${cas.meals.left.san}。`) : null, h("div", { class: "sp-go" }, casGo("餐車", "diner"))) : null,
      cas.risk ? sec(`投資人風險屬性　${cas.risk.name}`, h("p", { class: "sp-note" }, `${cas.risk.tag}。${cas.risk.desc}`), h("p", { class: "sp-note" }, "這份測驗只是好玩，不影響任何事。想重做，到銀行找阿利。")) : null,
      cas.packs ? sec("大禮包和券", h("div", { class: "ps-stats" }, stat("今天還能開", `${cas.packs.left} 包`), stat("今天開了", `${cas.packs.opened} 包`), stat("手上的券", `${cas.packs.tickets} 張`)), h("div", { class: "sp-go" }, casGo("大禮包", "packs"))) : null,
      secT(`換小獎　這週換了 ${S.used} 次`, "swap", h("div", { class: "ps-stats" }, S.rows.map(r => stat(SWAP_NAME[r.id] || r.id, `還剩 ${r.left}／${r.perWeek}`))),
        S.tot ? h("p", { class: "sp-note" }, `從有紀錄以來，換過 ${S.tot.n} 次：${S.tot.rows.filter(r => r.n).map(r => `${SWAP_NAME[r.id] || r.id} ${r.n} 次`).join("、") || "還沒換過"}。`) : null,
        h("p", { class: "sp-note" }, "籌碼換壹點點小東西，每週有上限（週壹 05:00 重算）。"),
        h("div", { class: "sp-go" }, casGo("去換小獎", "swap"))),
      stLine.length ? sec("戰績", h("div", { class: "ps-stats" }, stLine.map(([k, n]) => stat(n, num(ST[k]))))) : null,
      cas.bond && cas.bond.length ? sec(`認得的人　${cas.bond.length} 位`, h("ul", { class: "pv-gear" }, cas.bond.map(b => h("li", null, icon("users"), h("span", null, h("b", null, b.name), h("small", null, `${b.kind === "giver" ? "交代人" : "旅客"}・熟識度 ${b.lv}${b.next != null ? `（${b.xp}／${b.next}）` : "（滿了）"}`)))))) : null];
  };
  // 圖鑑室的徽章（原本的「成就」頁）
  const badgesSec = v => { const a = v.ach; return secT(`徽章　${a.have}／${a.total}`, "badge", bar(a.have, a.total),
    h("div", { class: "ps-badges" }, a.list.map(b => h("span", { class: "ps-badge" + (b.got ? " got" : ""), title: b.got ? `拿到了・${b.got}` : "還沒拿到" }, icon(b.got ? "star" : "lock"), b.name))),
    h("div", { class: "sp-go" }, goBtn("圖鑑室的徽章", () => go("codex", { tab: "badges" }), "star"))); };

  // 換週章的材料（11-22）：背包裡的舊畫布、金箔、金線；3 份換 1 枚週章，到兌換所換
  const matsSec = v => {
    const M = v.mats;
    if (!M) return null;
    return sec(`換週章的材料　${M.total} 份`, h("ul", { class: "pv-gear" }, M.list.map(x => h("li", { class: x.n ? "" : "ps-miss" }, icon("star"), h("span", null, h("b", null, x.name), h("small", null, x.n ? `${x.n} 個${x.worth > 1 ? `（每個算 ${x.worth} 份）` : ""}` : "沒有"))))),
      h("p", { class: "sp-note" }, `${M.need} 份材料換 1 枚週章；現在夠換 ${M.stamps} 枚。`),
      h("div", { class: "sp-go" }, PANELS.shop ? goBtn("兌換所換週章", () => PANELS.shop({ tab: "mat" }), "shop:c") : null));
  };
  // 背包的道具（12-12，原本在每週劇情最下面）：技能書、急救箱，直接用
  const bagSec = v => !v.bag ? null : sec(`道具　${v.bag.total} 個`, v.bag.list.length ? bagRows(v.bag.list, draw) : h("p", { class: "sp-note" }, "還沒有。任務的獎勵（技能書、急救箱）會放在這裡。"));
  // 九頂鴨舌帽（決定 0223、0226）：九頂都列，沒有的看得到名字和圖（調淡），寫怎麼拿、做到哪。拿過的寫材料還有沒有；用完了寫怎麼再拿壹份
  const capSteps = c => [c.need > 1 && c.n !== null ? h("small", { class: "cap-n" }, `做到 ${c.n}／${c.need}`) : null, c.note ? h("small", { class: "cap-n" }, c.note) : null];
  const capLeftRow = c => c.left > 0 ? [h("small", { class: "cap-n" }, `材料 ${c.left} 份：夠做壹隻`), c.ready ? h("small", { class: "sg-item-desc" }, "下壹份也備好了，用掉就補上。") : h("small", { class: "sg-item-desc" }, `下壹份：${c.how}${c.need > 1 && c.n !== null ? `（${c.n}／${c.need}）` : ""}`), btn("去手作坊戴上", () => useNow(c.id, m.close), "small")]
    : [h("small", { class: "cap-n cap-out" }, `材料用完了。${c.how}，就有下壹份。`), capSteps(c)];
  // 帽子打開以後（決定 0231）：手上的、頭上的各剩多少；能做就放鈕，不能就說為什麼；都壞了才寫怎麼再拿
  const capHatRow = c => {
    const rows = hatList(P, c.opt), hand = rows.filter(x => x.on === null), worn = rows.filter(x => x.on !== null), say = l => l.map(x => (x.last ? HAT_LAST : hatSay(x.d))).join("、"), out = capOut(P, c.opt);
    return [rows.length ? h("small", { class: "cap-n" + (c.alive ? "" : " cap-out") }, [hand.length ? `手上：${say(hand)}` : "", worn.length ? `戴在頭上：${say(worn)}` : ""].filter(Boolean).join("；")) : null,
      out ? h("small", { class: "sg-item-desc" }, out + "。") : btn("去手作坊戴上", () => useNow(c.id, m.close), "small"), c.alive ? null : capSteps(c)];
  };
  const capsSec = v => sec(`鴨舌帽　${v.caps.have}／${v.caps.total}`,
    h("div", { class: "ps-items" }, v.caps.list.map(c => h("div", { class: "sg-item cap-i" + (c.own ? "" : " cap-miss") },
      h("span", { class: "sg-item-art", html: itemArt(c.id), "aria-hidden": "true" }),
      h("div", { class: "sg-item-body" }, h("b", null, c.name),
        c.own ? [h("small", { class: "sg-item-desc" }, c.desc), c.fx.length ? h("small", { class: "cap-fx" }, "在地下：" + c.fx.join("；")) : null, v.free ? null : NUM.hats.open ? capHatRow(c) : capLeftRow(c)]
          : [h("small", { class: "sg-item-desc" }, c.how), capSteps(c)])))),
    h("p", { class: "sp-note" }, NUM.hats.open ? "靠買賣股票，或去地下收藏庫拿，每頂拿法不同。這九頂也會磨損，不能修：手上和頭上的都壞了，才能再拿壹頂。帽子的本事只在地下有用。" : "材料靠買賣股票，或去地下收藏庫拿，每頂拿法不同。做壹隻戴著它的佩佩用掉壹份，用完要再拿到才能再做。每頂手上最多壹份。帽子的本事只在地下有用。"));
  // 帽布、帽扣、手上的帽子（決定 0231）：還沒打開時 v.hats 是空的，什麼都不畫
  const hatsSec = v => hatsPane(v.hats, { redraw: draw, onMend: mendOne, toCraft: leave(() => navTo("workshop")), toWorn: leave(() => go("codex")) });
  const mendOne = (r, pay) => { const x = mendHat(P, r.id, r.on, pay === "button" ? "clasp" : "cloth"); if (!x.ok) { note(x.reason, "bad"); return; } snd("unlock"); note(`${r.hat}修好了`, "good"); persist(); draw(); };
  const decoPane = v => {
    const d = v.deco;
    return [
      bagSec(v), hatsSec(v), matsSec(v), capsSec(v),
      sec(`限定的收藏　${d.have}／${d.total}`,
        h("div", { class: "ps-items" }, d.items.map(it => h("div", { class: "sg-item k-" + it.kind + (it.own ? "" : " ps-miss") },
          h("span", { class: "sg-item-art", html: it.own ? itemArt(it.id) : "", "aria-hidden": "true" }, it.own ? null : icon("lock")),
          h("div", { class: "sg-item-body" }, h("b", null, it.own ? it.name : "？？？"), h("span", { class: "sg-item-kind" }, it.kindName + (it.worn ? "・用著" : "") + (it.own && it.n !== null && it.n !== Infinity ? `・剩 ${it.n} 份` : "")), it.own && it.desc ? h("small", { class: "sg-item-desc" }, it.desc) : null, it.own ? originNode(it.origin) : null,
            it.own && !v.free ? btn("拿去用", () => useNow(it.id, m.close), "small") : null)))),
        h("p", { class: "sp-note" }, "這些從每日簽到、兌換所、主題展、每週特展和地下守門拿。"),
        h("div", { class: "sp-go" }, PANELS.calendar && !v.free ? goBtn("簽到日曆", () => PANELS.calendar(), "calendar") : null, PANELS.shop && !v.free ? goBtn("兌換所", () => PANELS.shop({ tab: "limited" }), "shop:c") : null)),
      signSec(v)];
  };

  // 換頭像（11-13）：小視窗，列出收藏過的佩佩，點壹隻就設成頭像；「不用頭像」清掉。小視窗掛在這個框上，框關了它也跟著沒了
  function pickAvatar() {
    const layer = m.surface.closest(".nb-layer");
    if (!layer || layer.querySelector(".ps-pick")) return;
    const list = avatarChoices(P), cur = passAvatar(P);
    const choose = k => { if (!setPassAvatar(P, k)) return; persist(); pop.remove(); draw(); snd("flip"); if (UI.screen === "lobby") rerender(); };
    const pop = h("div", { class: "ps-pick", role: "dialog", "aria-modal": "true", "aria-label": "換頭像", onClick: e => { if (e.target === pop) pop.remove(); } },
      h("div", { class: "ps-pick-box" },
        h("h3", null, "挑壹隻當頭像"),
        list.length
          ? h("div", { class: "ps-pick-grid" }, list.map(k => h("button", { type: "button", class: "ps-pick-i" + (k === cur ? " on" : ""), "aria-pressed": String(k === cur), title: k.split("|").join("・"), onClick: () => choose(k), html: frogHTML(fromKey(k)) })))
          : h("p", { class: "sp-note" }, "還沒有收藏的佩佩。去手作坊捏壹隻，就能拿來當頭像。"),
        h("div", { class: "ps-pick-foot" }, btn("不用頭像", () => choose(""), "small"), btn("關掉", () => pop.remove(), "small primary"))));
    layer.append(pop);
    const first = pop.querySelector(".ps-pick-i.on") || pop.querySelector(".ps-pick-i") || pop.querySelector(".btn");
    first && first.focus();
  }
  // 展廳（11-22 新加的頁籤）：展台、評分和主題、收藏的畫、海報、掛出的紀念品、掛在牆上的報告、來參觀的人
  const slotArt = s => (s.kind === "pillow" ? (() => { const pp = parsePillowKey(s.key); return ART.pillow(pp.pick, pp.print ? pp.print.pick : null, { failed: !!(pp.print && pp.print.kind === "failed") }); })() : frogHTML(fromKey(s.key), { failed: s.kind === "failed", perfect: !!s.perfect }));
  const slotName = s => (s.kind === "pillow" ? describePillow(s.key).title : (s.title ? `「${s.title}」` : "") + describePepe(fromKey(s.key), { failed: s.kind === "failed" }).title);
  const slotNote = s => (s.kind === "pillow" ? "抱枕" : s.kind === "failed" ? FAILED : s.kind === "repaired" ? "修復品" : fromKey(s.key)[ROLLED] + (s.perfect ? "・完美" : ""));
  const hallPane = v => {
    const H = v.hall;
    if (v.free || !H) return h("p", { class: "nb-empty" }, "展廳是挑戰模式的東西，自由模式沒有。");
    const goHall = h("div", { class: "sp-go" }, goBtn("展廳", () => navTo("hall"), "hall"));
    return [
      secT(`展台　${H.have}／${H.size}`, "hall", bar(H.have, H.size),
        h("div", { class: "ps-hall" }, H.slots.map((s, i) => h("div", { class: "ps-hall-i" + (s ? "" : " empty"), title: s ? slotName(s) : `展台 ${i + 1}：空的` },
          s ? h("span", { class: "ps-thumb", html: slotArt(s), "aria-hidden": "true" }) : h("span", { class: "ps-thumb ps-empty", "aria-hidden": "true" }, icon("lock")),
          h("small", null, s ? slotName(s) : "空展台"), s ? h("small", { class: "ps-hall-n" }, slotNote(s)) : null))),
        h("p", { class: "sp-note" }, H.ups.map(([id, own], i) => `第 ${7 + i} 個展台：${own ? "已經蓋好" : "還沒升級"}`).join("・") + "（在館長室蓋）。"), goHall),
      sec(`評分　${H.score} 分`, h("div", { class: "ps-stats" }, stat("主題", H.themeName || "還沒有"), stat("掛畫加分", H.artBonus ? `+${H.artBonus}` : "0"), stat("看過的主題", `${H.themesSeen}／${H.themesTotal}`)),
        H.themes.length > 1 ? h("p", { class: "sp-note" }, `這次湊到的主題：${H.themes.map(t => t.name).join("、")}（算分數最高的那個）`) : null,
        h("p", { class: "sp-note" }, H.theme ? "同壹個主題的佩佩擺在壹起會加分。" : "展台上壹樣的心情、顏色湊滿，就會出現主題。"), goHall),
      secT(`收藏的畫　${H.art.length}`, "art", H.art.length ? h("ul", { class: "pv-gear" }, H.art.map(a => h("li", null, icon("star"), h("span", null, h("b", null, a.title || a.id), h("small", null, (a.tierName || "") + (a.auction ? "・拍賣中" : "")))))) : h("p", { class: "sp-note" }, "還沒有買過畫。在拍賣行買到的畫，持有就會替展廳加分。"),
        h("div", { class: "sp-go" }, UI.net ? goBtn("畫廊的畫", () => go("gallery", { tab: "auction" }), "star") : null)),
      H.posters.length ? sec(`海報　${H.posters.length}／${H.postersTotal}`, posterWall(H.posters), h("div", { class: "sp-go" }, goBtn("展廳的海報牆", () => navTo("hall"), "hall"))) : sec("海報", h("p", { class: "sp-note" }, "還沒辦過主題展。展廳的主題湊到分數，就會辦成壹場。"), goHall),
      v.souvenirs.length ? sec(`掛在展廳的紀念品　${v.souvenirs.length} 件`, h("div", { class: "ps-chips" }, v.souvenirs.map(p => h("span", { class: "ps-chip hung", title: p.desc || "" }, p.name))), h("p", { class: "sp-note" }, "來參觀的館友看得到。到賭場掛上或拿下。"), h("div", { class: "sp-go" }, PANELS.casino && UI.net ? goBtn("賭場的財產", () => PANELS.casino({ tab: "props" }), "dice") : null)) : null,
      H.report && ADDONS.reportSheet ? sec("掛在牆上的探險報告", ADDONS.reportSheet(H.report)) : null,
      sec(`來參觀的人　累計 ${H.visitors} 位`, H.log.length ? h("ul", { class: "pv-gear" }, H.log.map(x => h("li", null, icon("users"), h("span", null, h("b", null, x.who), h("small", null, x.text + (x.gain ? `（靈感 +${x.gain}）` : "")))))) : h("p", { class: "sp-note" }, "還沒有人來逛。展台上擺了東西，參觀者就會來。"),
        H.log.length ? h("p", { class: "sp-note" }, `最近 ${H.log.length} 位替你帶來 ${H.log.reduce((a, x) => a + x.gain, 0)} 點靈感。每天的靈感有上限。`) : null, goHall)];
  };
  const PANES = { card: overviewPane, pepe: v => [...pepePane(v), badgesSec(v), ...booksPane(v)], hall: hallPane, casino: casinoPane, visitor: visitorPane, deco: decoPane };
  let drawn = null; // 現在畫著哪壹頁：換頁從開頭看起，同壹頁重畫留在原來的地方
  function draw() {
    const turned = drawn !== null && drawn !== tab; drawn = tab;
    const vote = ADDONS.votePass ? ADDONS.votePass(() => { if (m.layer.isConnected) draw(); }) : null; // 還沒問到就先不畫，問到了再重畫
    const v = passView(P, { today: todayStr(), vote, capCtx: capsContext(), casinoSt: cas && cas.ok ? cas.st || {} : undefined, signins: SAVE && !isFree(P) ? signinState(SAVE).count : undefined, streak: SAVE && !isFree(P) ? signStreak(SAVE, todayStr()) : undefined });
    if (import.meta.env.DEV && o.hats) v.hats = o.hats(); // #pass:hats：假的收藏，規則是真的。passView 的 hats 等規則二的清單
    const tabs = h("div", { class: "nb-tabs", role: "tablist", "aria-label": "典藏冊" }, PASS_TABS.map(([id, name]) => {
      const b = h("button", { type: "button", role: "tab", "aria-selected": String(id === tab), class: "nb-tab" + (id === tab ? " on" : "") }, name);
      tipOn(b, PASS_TIPS[id]); b.addEventListener("click", () => { tab = id; draw(); snd("flip"); }); // 先接說明牌、再接點擊（長按顯示說明那壹下不算點擊）
      return b;
    }));
    const keepY = [".ps-body", ".ps-layout"].map(s => (m.surface.querySelector(s) || {}).scrollTop || 0); // 矮的手機是整張捲（ps-layout）
    m.surface.replaceChildren(h("div", { class: "ps-layout" },
      h("aside", { class: "ps-side", "aria-label": "館友證" }, certCard(v), h("div", { class: "ps-side-more" }, recordsSec(v), accountSec())),
      h("div", { class: "ps-right" }, tabs, h("div", { class: "sp-body ps-body ps-pane-" + tab }, PANES[tab](v)))));
    const body = m.surface.querySelector(".ps-body"); if (body) { const box = m.surface.querySelector(".ps-layout"), top = body.parentElement.getBoundingClientRect().top - box.getBoundingClientRect().top; body.scrollTop = turned ? 0 : keepY[0]; box.scrollTop = turned ? Math.min(keepY[1], top) : keepY[1]; } // top：頁籤剛好黏住的地方
    const on = tabs.querySelector(".nb-tab.on"); if (on && tabs.scrollWidth > tabs.clientWidth) tabs.scrollLeft = on.offsetLeft - (tabs.clientWidth - on.offsetWidth) / 2; // 手機頁籤可以左右滑：選中的自動捲到中間
    if (focusGear) { focusGear = false; const e = body && body.querySelector(".pv-seats, .shp-list, .pv-gear"); if (e) (e.closest(".sp-sec") || e).scrollIntoView({ block: "start" }); } // 從封面的隨身物點進來：直接捲到裝備那段
  }
  draw();
  snd("flip");
}

PANELS.pass = openPass;
