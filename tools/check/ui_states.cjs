// 「玩到一半」的畫面清單（給 ui_reach 量按鈕）：要加新狀態，就在 STATES 加一行 { id（網址 # 後面）, q（網址參數）, as（名字）, js（畫好以後先跑的那一段）, show（照片要捲到哪一塊，可以不寫） }。
// 不用登入、不用模擬器：靠假伺服器（web/src/core/mock_net.js；?mock&play=1 是 mock/play_mock.js 的 21 點、轉盤、差壹畫、大禮包、餐車，?mock&holdem=… 是德州）。
// js 裡要按的東西一律用下面的 tap／byText／until：等不到就 throw，不可以默默量到別的畫面。最後用 until 寫一句「真的到了這個狀態」的條件。
// 會浮在別的東西上面、按掉就好的卡片（邀請卡）：加上 data-only，只量那張卡片裡面。不要自己先捲頁面（連不能捲的框都會被捲走，量到假的）。
const J = JSON.stringify;
const HELP = `const Z = ms => new Promise(r => setTimeout(r, ms));
  const seen = e => e.getBoundingClientRect().width > 0 && !e.disabled;
  const until = async (f, what) => { for (let i = 0; i < 60; i++) { const v = f(); if (v) return v; await Z(200); } throw new Error("等了 12 秒還沒有 " + what); };
  const tap = async (q, what) => { (await until(() => [...document.querySelectorAll(q)].find(seen), what || q)).click(); await Z(300); };
  const byText = async (q, re, what) => { (await until(() => [...document.querySelectorAll(q)].find(e => seen(e) && re.test(e.textContent.trim())), what || String(re))).click(); await Z(300); };
  const has = (q, re) => [...document.querySelectorAll(q)].some(e => e.getBoundingClientRect().width > 0 && (!re || re.test(e.textContent)));
  const type = async (q, v) => { const e = await until(() => [...document.querySelectorAll(q)].find(seen), q); e.value = String(v); e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); await Z(300); };`;
const run = (...lines) => `(async () => { ${HELP}\n${lines.join("\n")} })()`;
const ok = (cond, what) => `await until(() => ${cond}, ${J(what)});`;

// ---------- 賭場 ----------
const DEAL = [`await type("input[aria-label='下注的籌碼']", 1000);`, `await byText("button", /^發牌/);`];
const MINE = ok(`has("button", /^停牌/)`, "輪到我（停牌鈕）");
const WHEEL = [`await byText(".bj button", /^轉盤/);`, `await tap(".wh-board .wh-side", "顏色的押法");`, ok(`has(".sb-opt.on")`, "押下去了")];
const PLAY = "mock&play=1";

const BIG = "改到牌桌的名牌、字、下注圈時點名量（名字六個字以上、金額四位數；賭場一台最多四種）";
const TABLE = (mode, as, cond, js = [], named) => ({ id: "casino", ...(named ? { named } : {}), q: "mock&table=" + mode, as: "casino:同桌+" + as, js: run(`await byText("button", /開壹桌/);`, ...js, ok(cond, as)) }); // 同桌的假牌局在 mock/table_mock.js

const LINES = `[...document.querySelectorAll(".hd-felt .seats-line")].every(e => { const r = document.createRange(); e.style.textOverflow = "clip"; r.selectNodeContents(e); const w = r.getBoundingClientRect().width; e.style.textOverflow = ""; return w <= e.getBoundingClientRect().width + .05; })`; // scrollWidth 是整數，差不到 1 的看不出來，要量字真的多寬。名牌上的金額被切掉就擋（12-25，手機結算只看得到「-20…」）
const HOW_ASK = "改到德州右欄的「怎麼玩」時點名量（賭場一台最多四種）";
const HD_ASK = "改到德州桌上的字、按鍵、結算時點名量（賭場一台最多四種，12-25 位子滿了）。平常量最擠的：坐滿、大盲可以過牌、輸了、六個人攤牌";
// 新的壹手：自己的兩張先蓋著（12-27）。假裝伺服器推來下壹手
const NEXT = `const { NET } = await import("/src/core/net_firebase.js"), { holdemAnswer } = await import("/src/core/mock/holdem_mock.js"), me = NET.me.id; __mock.push("holdemView/mock-pid/" + me, { j: JSON.stringify(Object.assign(holdemAnswer("play", { act: "tick" }, me).view, { hand: 13, rev: 99, acts: 1, street: 0, board: [], talk: [] })) }); await until(() => document.querySelector(".hdq-tap"), "蓋著的牌"); await Z(900);`;
const GOD_ASK = "改到德州的底牌怎麼翻、賭神版的道具列、小卡、開幕禮時點名量（賭場一台最多四種）";
const YIELD = "改到滿桌讓位（決定 0246）的字和鈕時點名量";
// 右欄的「怎麼玩」：點開五條的最後壹條、捲到底；錢包更新重畫以後，點開的不可以自己收起來、捲到的位置不可以跳掉（12-25）
const HOW = `{ const s = document.querySelector(".seats-side[hidden]"); if (s) await tap(".seats-talk", "玩法的鈕"); await until(() => document.querySelector(".seats-side:not([hidden]) .seats-pane"), "右欄"); if (!document.querySelector(".seats-side .hd-how")) await byText(".seats-side button", /^這桌|^怎麼玩/, "這桌那頁"); /* 電腦打到壹半右欄停在「牌型」 */ const how = await until(() => document.querySelector(".seats-side .hd-how"), "怎麼玩"); if (!how.open) { await tap(".hd-how > summary", "怎麼玩"); await tap(".hd-how > summary", "怎麼玩"); if (how.open) throw new Error("怎麼玩收不回去"); await tap(".hd-how > summary", "怎麼玩"); } await tap(".hd-how-more:last-child > summary", "最後壹條"); const pane = how.closest(".seats-pane"), box = how.closest(".seats-side"); if (getComputedStyle(box).position === "absolute") box.setAttribute("data-only", "1"); pane.scrollTop = pane.scrollHeight; await Z(100); const at = pane.scrollTop, C = await import("/src/core/ui_core.js"); C.setChips(123456); await Z(900);
  if (!document.querySelector(".hd-how-more:last-child[open]")) throw new Error("重畫以後點開的那條自己收起來了"); if (Math.abs(pane.scrollTop - at) > 2) throw new Error("重畫以後捲到的位置跳掉了：" + at + " 變 " + pane.scrollTop); }`;
const RANKS = `if (!document.querySelector(".seats-side:not([hidden]) .hd-rk")) await tap(".hd-rankkey", "牌型的鈕");`; // 寬的進場就開著牌型表，再按會收起來
const RACE_ON = require("../../test/load_shared.cjs").load().NUM.casino.race.on; // 開關一開，賽跑平常就量、差壹畫改成點名才量
const RACE = RACE_ON ? undefined : "賽跑的開關沒開（NUM.casino.race.on），玩家看不到";
const MISCOUNT = RACE_ON ? "換成佩佩賽跑了（退役，開關關掉才看得到）" : undefined;
const RINGS = require("../../test/load_shared.cjs").load().NUM.casino.rings.on ? undefined : "戒指手錶的開關沒開（NUM.casino.rings.on），玩家看不到";
const HOLDEM = (mode, as, js, cond, named) => ({ id: "casino:德州", ...(named ? { named } : {}), q: "mock&holdem=" + mode, as: "casino:德州+" + as, js: run(ok(`has(".hd-felt .seats-rail button, .hd-felt .hd-clock")`, "德州的桌子"), ...js, ok(cond, as), `{ const C = await import("/src/core/ui_core.js"); C.setChips(49890000); const h = [...document.querySelectorAll(".seats-heap")].find(e => e.textContent.trim()); if (h) throw new Error("籌碼堆上面印了字：" + h.textContent); }`) }); // 德州的假牌局在 mock/holdem_mock.js。坐著打的時候錢包會再更新，數字只能寫在狀態列，不能印到籌碼堆上（12-24）

const FITS = `(()=>{const c=document.querySelector(".hdi-card");if(!c)return false;const r=c.getBoundingClientRect(),b=[...c.querySelectorAll(".hdi-go button")].find(x=>x.textContent==="先不要"),q=b.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight+1&&r.left>=0&&r.right<=innerWidth+1&&b.contains(document.elementFromPoint(q.x+q.width/2,q.y+q.height/2))&&!!c.querySelector(".hdi-x")})()`; // 整張在畫面裡、「先不要」沒被切掉或蓋住
const CARD = [`await tap(".hdi-item.west", "隱形眼鏡"); (await until(() => document.querySelector(".hdi-card"), "小卡")).dataset.only = "1";`];
// 德州右欄打開的樣子：牌型表要壹眼看完十種（矮到 599 以下的可以捲）；窄的是從桌緣上面拉出來的那張，不能壓到倒數和按鍵，只量那張裡面（12-25）
const SIDE = `await document.fonts.ready; const side = await until(() => document.querySelector(".seats-side:not([hidden])"), "右欄"), rk = side.querySelector(".hd-rk"), pane = side.querySelector(".seats-pane");
  if (rk && innerHeight >= 600 && pane.scrollHeight > pane.clientHeight + 1) throw new Error("牌型表要捲才看得完，多 " + (pane.scrollHeight - pane.clientHeight));
  if (getComputedStyle(side).position === "absolute") { if (side.getBoundingClientRect().bottom > document.querySelector(".hd-felt .seats-rail").getBoundingClientRect().top + 1) throw new Error("右欄壓到倒數和按鍵"); side.setAttribute("data-only", "1"); }`;
// 動作的回答晚到、不准、離桌以後才到（12-25）：桌上已經往下打又輪到我，鈕要能按；舊的回答不能把新的鎖打開；不准要寫原因；離桌了不能把舊桌子畫回來
const LATE = `const { NET } = await import("/src/core/net_firebase.js"), { holdemAnswer } = await import("/src/core/mock/holdem_mock.js"), call = NET.call, sent = [], me = NET.me.id;
  const view = (at, rev) => Object.assign(holdemAnswer("play", { act: "tick" }, me).view, { at, rev, acts: +at.split(".")[1] }), lock = () => [...document.querySelectorAll(".hd-felt .seats-rail button")].find(e => /^跟注/.test(e.textContent)).disabled, must = (v, what) => { if (!v) throw new Error(what); };
  NET.call = (name, d) => (name === "casinoHoldem" && d.act === "act" ? new Promise(go => sent.push(go)) : call(name, d));
  const go = () => byText("button", /^跟注/);
  await go(); must(sent.length === 1 && lock(), "送出去以後要鎖著"); __mock.push("holdemView/mock-pid/" + me, { j: JSON.stringify(view("12.8", 8)) }); await Z(300); must(!lock(), "又輪到我了，鈕還鎖著");
  await go(); must(sent.length === 2 && lock(), "第二次也要送得出去"); sent[0]({ ok: true, view: view("12.6", 6) }); await Z(300); must(lock(), "舊的回答把新的鎖打開了");
  sent[1]({ ok: false, reason: "最多加到 40 萬。", view: view("12.8", 8) }); await until(() => has(".hd-hint.warn", /最多加到 40 萬/), "不准的原因"); must(!has(".hd-hint", /沒送出去/), "不准也寫沒送出去");
  await go(); await byText("button", /^離桌/); await byText("button", /^蓋牌離桌/); await until(() => has("button", /^坐下開桌/), "離桌以後的樣子"); sent[2]({ ok: true, view: view("12.9", 9) }); await Z(500);`;
// 旅客來問「可以坐嗎？」的小卡（決定 0241）：不能蓋到牌、底池、下注的鈕、名牌、輸贏的牌子，也不能超出桌子；兩顆鈕至少 44 高、字不能切掉
const SA_ASK = "改到旅客來問「可以坐嗎？」的小卡（ui_seat_ask.js、seat_ask.css）、牌桌的位子時點名量";
const SA = `await until(() => has(".sa-card"), "來問的旅客"); await Z(600); { const box = e => e.getBoundingClientRect(), hit = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2, card = document.querySelector(".sa-card"), c = box(card), felt = box(document.querySelector(".seats.cas-felt"));
  for (const [q, name] of [[".seats .cas-card", "牌"], [".hd-pot > *", "底池"], [".seats-rail button, .seats-rail input", "桌緣的鈕"], [".seats-plate", "名牌"], [".seats-result", "輸贏的牌子"], [".seats-rail .cas-count", "倒數"], [".seats .blackjack-spot", "下注圈"], [".seats-score, .blackjack-score", "點數"], [".seats-state", "狀態"], [".seats-empty", "別的空位"]]) for (const x of document.querySelectorAll(q)) if (!card.contains(x) && box(x).width && getComputedStyle(x).visibility !== "hidden" && hit(c, box(x))) throw new Error("小卡蓋到" + name + "「" + x.textContent.slice(0, 12) + "」");
  if (c.left < felt.left || c.right > felt.right || c.top < felt.top) throw new Error("小卡超出桌子");
  const l = card.querySelector(".seats-line"); if (!l.textContent || l.scrollWidth > l.clientWidth + 1) throw new Error("他說的話不見了或被切掉：" + l.textContent);
  for (const b of card.querySelectorAll("button")) if (box(b).height < 43.5 || b.scrollWidth > b.clientWidth) throw new Error("鈕太小或字被切掉：" + b.textContent); }`;
const SA_NO = [SA, `await byText(".sa-card button", /^先不要/); await until(() => has(".sa-card button", /今天先不要有人來問/), "他的回話");`, SA], SA_YES = [`await byText(".sa-card button", /^好，請坐/); await until(() => !has(".sa-card"), "坐下了");`];
// 六個人坐滿、別人都在說話：泡泡不能蓋到公共牌、底池、按鈕、名牌、自己的牌，也不能互相蓋住（12-25）
const TALK = `const box = e => e.getBoundingClientRect(), hit = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2, bubs = [...document.querySelectorAll(".seats-bub")], felt = box(document.querySelector(".hd-felt"));
  for (const [q, name] of [[".hd-board > *", "公共牌"], [".hd-pot > span", "底池"], [".hd-felt .seats-rail button", "按鈕"], [".hd-felt .at-me .hd-row", "自己的牌"], [".hd-felt .seats-plate", "名牌"], [".seats-bub", "別的泡泡"]]) for (const x of document.querySelectorAll(q)) for (const b of bubs) if (b !== x && hit(box(b), box(x))) throw new Error("「" + b.textContent + "」蓋到" + name);
  for (const b of bubs) { const r = box(b); if (r.left < felt.left - 2 || r.right > felt.right + 2 || r.left < 0 || r.right > innerWidth) throw new Error("「" + b.textContent + "」超出桌子"); }`;

// ---------- 銀行 ----------
const TAB = t => `await byText("[role=tab], .bank-tabs button, button", ${t}, "分頁");`;
const OPEN = p => `(await import("/src/core/ui_core.js")).PANELS.${p}();`; // 選單裡的那幾張：直接打開
const MODAL = (re, what) => ok(`has(".mini-layer, [aria-modal=true], .nb-layer", ${re})`, what);
const FUND = [`await byText("button", /佩佩館藏成長基金/);`, `await type(".bk-in, input[inputmode=numeric]", 1000000);`];

// 銀行最上面那排：錢包切換、摘要、人數、規則、理專、回大廳要一樣高、同一條中線；切到基金帳戶也一樣，整排不能往下跳（翊文 12-25：「高度稍微沒有對齊的很好」）
const LEVEL = `{ const box = q => [...document.querySelectorAll(".bank-onescreen " + q)].map(x => [q, x.getBoundingClientRect()]).filter(x => x[1].width > 4), mid = r => (r.top + r.bottom) / 2;
  const level = who => { const pill = box(".rn-pill")[0][1], all = [".bank-lead-bar", ".bank-lead-sw", ".bank-lead-sum", ".rn-pill", ".head-tools > *", ".rh-back"].flatMap(box);
    const bad = all.filter(([q, r]) => r.height > pill.height + 1 || (q !== ".bank-lead-sw" && r.height < pill.height - 1) || all.some(([, o]) => Math.abs(mid(o) - mid(r)) > 1 && Math.abs(mid(o) - mid(r)) < 17)).map(([q, r]) => q + " 高 " + r.height.toFixed(1) + "、中線 " + mid(r).toFixed(1));
    if (bad.length) throw new Error(who + "：最上排沒有對齊（要 " + pill.height + " 高）：" + bad.join("；")); return pill.top; };
  await until(() => box(".bank-lead-bar").length && box(".rn-pill").length, "錢包切換和人數"); const was = level("我的錢包");
  await byText(".bank-lead-side", /基金/, "基金帳戶"); await until(() => box(".bank-lead-bar.on").length, "切到基金帳戶"); await Z(400); const now = level("基金帳戶");
  if (innerWidth > 1080 && Math.abs(now - was) > 1) throw new Error("切到基金帳戶，最上排跳了 " + (now - was).toFixed(1)); await byText(".bank-lead-side", /錢包/, "我的錢包"); await until(() => !box(".bank-lead-bar.on").length, "切回我的錢包");
  const nav = box(".bank-tabs")[0][1], body = box(".onescreen-main")[0][1]; if (innerWidth > 760 && innerHeight > 500 && nav.right > body.left + 1) throw new Error("電腦版的選單（首頁、金流、股票）要在左邊，不能跑到上面"); }`; // 翊文 12-25：「電腦版左邊選首頁、金流等等的可以保留回來」

// 展廳：點壹座以後多壹列、打開篩選多兩排，都不能蓋到名牌、擠小佩佩（12-24）
const hallGrow = (id, named) => [
  { id, as: id + "+點壹座", fresh: true, ...(named ? { named } : {}), js: run(`await tap(".xh-p.full", "有東西的展台");`, ok(`has(".xh-pick:not([hidden])") || has(".mini-layer")`, "換壹件、拿下來的列")) },
  { id, as: id + "+篩選", ...(named ? { named } : {}), js: run(`const tall = () => Math.min(...[...document.querySelectorAll(".xh-p.full .xh-a")].map(e => e.getBoundingClientRect().height));`, `await until(() => has(".xh-p.full .xh-a"), "展台上的佩佩"); const was = tall();`, `await tap(".xh-sift", "篩選");`, ok(`has(".xh-shelf.more .strip-filter")`, "篩選打開"), `await Z(500); if (tall() < was * .8) throw new Error("打開篩選以後，佩佩被擠小了：" + Math.round(was) + " → " + Math.round(tall()));`) },
];
// 地下的「三種過法」：真的走，不塞狀態。step 走壹步（離牠最近的地方；true 只走你），toTurn 走到牠發現你，wide 右邊有沒有直列的清單
const WAYS_ON = "改到地下最上面那排、第壹次的教學、紙條時點名量";
const WAYS = [`const B = () => window.__board; await until(() => B() && !B().busy, "棋盤");`, `const open = () => has(".crate-say.ways:not([hidden])"), wide = () => innerWidth >= 900 && innerHeight > 630, idle = () => until(() => !B().busy, "演完");`,
  `const step = async only => { const s = B().s, f = s.units.find(u => u.side === "foe" && !u.gone), us = s.units.filter(u => u.side === "us" && !u.gone && !u.moved), at = () => JSON.stringify(B().s.units.map(u => [u.x, u.y])), was = at(); const d = (x, y) => Math.abs(x - f.x) + Math.abs(y - f.y), cells = s.map.flatMap((r, y) => [...r].map((_, x) => [x, y])).sort((p, q) => d(...p) - d(...q)); for (const u of only || s.mode === "walk" ? us.filter(u => u.kind === "you") : us) for (const [x, y] of cells) { if (x === u.x && y === u.y) continue; await B().act(u.id, { k: "walk", x, y }); await idle(); if (at() !== was) return true; } return false; };`,
  `const again = async () => { const old = B(), C = await import("/src/core/ui_core.js"), D = await import("/src/core/ui_dom.js"); D.UI.crateShow = "board"; C.go("crate", {}, { action: false }); await until(() => B() && B() !== old && !B().busy, "重新進場"); }; const toTurn = async () => { for (let i = 0; i < 6 && B().s.mode === "walk"; i++) if (!await step()) break; };`];
const STATES = [
  TABLE("bet", "下注", `has(".seats button", /^下注/)`), TABLE("solo", "只有我", `has(".seats button", /邀人/)`), TABLE("play", "輪到我", `has(".seats button", /停牌/)`),
  TABLE("ask", "旅客來問", `has(".sa-card button", /^好，請坐/)`, [SA], SA_ASK), TABLE("ask", "旅客來問說先不要", `has(".sa-card")`, SA_NO, SA_ASK), TABLE("ask", "旅客來問請他坐", `has(".seats-plate", /小雨/)`, SA_YES, SA_ASK), TABLE("asksolo", "只有我旅客來問", `has(".sa-card button", /^好，請坐/)`, [SA], SA_ASK),
  TABLE("yield", "等旅客讓位", `has(".seats-rail button", /^不等了/) && has(".seats-rail", /阿茶打完這手就讓位/)`, [], YIELD),
  TABLE("other", "別人的回合", `has(".seats", /等其他人要牌/)`), TABLE("big", "最擠", `has(".seats button", /停牌/)`, [], BIG), TABLE("over", "結果", `has(".seats-result")`), TABLE("five", "每人五張", `has(".seats-result")`),
  HOLDEM("open", "還沒開桌", [], `has(".hd-felt button", /^坐下開桌/) && has(".hd-lv.on")`), HOLDEM("open", "自己打數字", [`await tap(".hd-buy", "帶多少的牌子");`], `has(".hd-type")`),
  HOLDEM("wait", "等人", [], `has(".hd-felt button", /邀人/) && has(".hd-clock", /再壹個人/)`), HOLDEM("wait", "邀人小視窗", [`await byText(".hd-felt button", /邀人/);`], `has(".cas-npcinv button", /邀他來打/)`), HOLDEM("wait", "邀人被拒絕", [`await byText(".hd-felt button", /邀人/);`, `await byText(".cas-npcinv button", /邀他來打/);`, `await until(() => has(".cas-ni-say", /拒絕了/), "拒絕了"); await Z(600); document.querySelectorAll(".cas-npcinv .cas-ni-list:not(.cas-ni-off) li:nth-child(n+2)").forEach(e => e.remove()); /* 照圖只留被拒絕的那一列，底下的灰色名單才進得了畫面 */`], `has(".cas-ni-say", /拒絕了/) && has(".cas-npcinv button", /邀他來打/) && has(".cas-ni-off")`, "改到邀旅客的小視窗時點名量（賭場一台最多四種）"), HOLDEM("join", "被邀請", [], `has(".hd-felt button", /^坐下$/)`),
  HOLDEM("play", "輪到我", [], `has("button", /^蓋牌/) && has("button", /^加注/)`), HOLDEM("full", "坐滿", [], `has("button", /^全下/) && has(".hd-felt", /阿咪/) && ${LINES}`), HOLDEM("other", "別人的回合", [], `has(".hd-clock", /老K/) && !has("button", /^蓋牌/)`), HOLDEM("over", "攤牌", [], `has(".hd-result", /三條/) && ${LINES}`),
  HOLDEM("talk", "旅客都在說話", [`await until(() => document.querySelectorAll(".seats-bub").length >= 5, "五個泡泡");`, TALK], `has(".seats-bub")`), HOLDEM("talk1", "壹位旅客說話", [`await until(() => document.querySelectorAll(".seats-bub").length === 1, "壹個泡泡");`, TALK], `has(".seats-bub")`), HOLDEM("overtalk", "攤牌後說話", [`await until(() => has(".seats-bub"), "贏的人說話");`], `has(".hd-result") && has(".seats-bub")`),
  HOLDEM("raised", "有人加注", [], `has(".hd-hint", /加到 4 萬，再放 2 萬才能跟/)`, HD_ASK), HOLDEM("bb", "大盲可以過牌", [], `has(".hd-hint", /你是大盲/) && has(".hd-stage", /翻牌前・(剩 )?3 人/)`), HOLDEM("check", "沒人下注", [], `has(".hd-hint", /還沒人下注/)`, HD_ASK), HOLDEM("check", "能過牌還要蓋牌", [`await byText("button", /^蓋牌/);`], `has("button", /^確定蓋牌/) && has(".hd-hint", /還是要蓋牌/)`, HD_ASK), HOLDEM("callall", "跟注要用光", [], `has("button", /^全下跟注/)`, HD_ASK),
  HOLDEM("folded", "我蓋牌了", [], `has(".hd-hint", /等這手打完/)`, HD_ASK), HOLDEM("allin", "我全下了", [], `has(".hd-hint", /打完就知道/)`, HD_ASK), HOLDEM("short", "籌碼不夠下壹手", [], `has(".hd-hint", /籌碼不到/) && has("button", /再帶籌碼/)`, HD_ASK), HOLDEM("short", "補籌碼", [`await byText("button", /再帶籌碼/);`], `has(".hd-ask", /桌上只剩/)`, HD_ASK),
  HOLDEM("lose", "輸了", [], `has(".hd-pots", /超過你放的/) && ${LINES}`), HOLDEM("six", "六個人攤牌", [], `has(".hd-result") && has(".hd-felt", /阿咪/) && ${LINES}`), HOLDEM("win", "大家都蓋牌", [], `has(".hd-pots", /退你/)`, HD_ASK),
  HOLDEM("play", "牌型表", [RANKS, SIDE], `has(".hd-rk .on", /三條/)`), HOLDEM("over", "結算看牌型", [RANKS, SIDE], `has(".hd-rk em", /阿福/)`, HD_ASK), { ...HOLDEM("first", "第壹次坐下", [SIDE], `has(".bj-how[open]") && (getComputedStyle(document.querySelector(".seats-side")).position !== "absolute" || has(".hd-got", /去邀人/))`, HD_ASK), show: ".hd-how h3" },
  HOLDEM("big", "最擠", [], `has("button", /^全下/) && has(".hd-felt", /穿黑衣服的人/) && ${LINES}`, BIG), { ...HOLDEM("first&how=end", "怎麼玩看到底", [SIDE, HOW], `has(".hd-how-more[open]")`, HOW_ASK), show: ".hd-how-acts" }, { ...HOLDEM("open&god", "出場曲坐下前", [`await byText("button", /^賭神版/);`, HOW], `has(".hd-tune")`, HOW_ASK), show: ".hd-tune" }, { ...HOLDEM("play&god", "出場曲坐下後", [HOW], `has(".hd-tune")`, HOW_ASK), show: ".hd-tune" }, { ...HOLDEM("play&how=1", "打到壹半看怎麼玩", [HOW], `has(".hd-how-more[open]")`, HOW_ASK), show: ".hd-how-more[open]" },
  HOLDEM("three", "三個人", [], `has("button", /^跟注/) && has(".at-lu", /阿福/) && has(".at-ru", /老K/)`, HD_ASK),
  HOLDEM("zero", "沒放籌碼就蓋牌", [], `has(".hd-result", /沒輸沒贏.*沒放籌碼/) && [...document.querySelectorAll(".hd-pots > span")].every(e => { const a = e.getBoundingClientRect(), b = e.closest(".seats-rail").getBoundingClientRect(); return a.left >= b.left && a.right <= b.right; }) && has(".hd-pots", /給阿福福$/)`, HD_ASK),
  HOLDEM("check", "沒人下注可以過牌", [], `has("button", /^過牌/) && has("button", /^蓋牌/)`, HD_ASK),
  HOLDEM("ask", "旅客來問", [SA], `has(".sa-card button", /^好，請坐/)`, SA_ASK), HOLDEM("ask", "旅客來問說先不要", SA_NO, `has(".sa-card")`, SA_ASK), HOLDEM("ask5", "五個人旅客來問", [SA], `has(".sa-card button", /^好，請坐/)`, SA_ASK), HOLDEM("askwait", "等人的時候旅客來問", [SA], `has(".sa-card button", /^好，請坐/)`, SA_ASK), HOLDEM("askplay", "打牌中旅客來問", [SA], `has(".sa-card button", /^好，請坐/) && has("button", /^蓋牌/)`, SA_ASK),
  HOLDEM("yield", "等旅客讓位", [], `has(".seats-rail button", /^不等了/) && has(".seats-rail", /阿茶打完這手就讓位/)`, YIELD),
  HOLDEM("play&god", "自己的牌先蓋著", [NEXT], `has(".hdq-tap", /翻開/) && has(".hd-rankkey", /^牌型表$/)`, GOD_ASK), HOLDEM("play&god", "自己的牌點壹下翻開", [NEXT, `await tap(".hdq-tap", "蓋著的牌"); await Z(900);`], `!has(".hdq-tap") && has(".hd-rankkey", /你有/)`, GOD_ASK),
  HOLDEM("play&god", "打開直接看牌", [NEXT, `await tap(".hdq-see", "直接看牌"); await Z(900);`], `!has(".hdq-tap") && has(".hdq-see.on") && has(".hd-rankkey", /你有/)`, GOD_ASK),
  HOLDEM("play&god", "牌還蓋著就按跟注", [NEXT, `await byText("button", /^跟注/); await Z(900);`], `!has(".hdq-tap") && has("button", /^跟注/) && has(".hd-rankkey", /你有/) && !has(".hd-hint", /沒送出去/)`, GOD_ASK),
  HOLDEM("play&god", "賭神版的道具小卡", [`await tap(".hdi-item.west", "隱形眼鏡"); (await until(() => document.querySelector(".hdi-card"), "小卡")).dataset.only = "1";`], `has(".hdi-card .hdi-turn") && has(".hdi-go button", /^戴上/) && document.querySelectorAll(".hdi-item .hdi-pic").length === 6`, GOD_ASK), HOLDEM("over&god&gift", "賭神版的開幕禮", [], `has(".hdg button", /^收下/) && document.querySelectorAll(".hdg .hdi-pic").length === 5`, GOD_ASK),
  ...[["wait&god", "等人時的道具小卡"], ["other&god", "別人回合的道具小卡"], ["over&god", "結果出來的道具小卡"]].map(([m, as]) => HOLDEM(m, "賭神版" + as, CARD, FITS, GOD_ASK)),
  HOLDEM("wait&god", "小卡點外面收起", [...CARD, `document.querySelector(".hd-felt").click(); await Z(300);`], `!has(".hdi-card")`, GOD_ASK),
  HOLDEM("play", "回答晚到", [LATE], `has("button", /^坐下開桌/) && !has(".hd-result, .hd-board > *")`, HD_ASK),
  HOLDEM("nosend&stuck=1", "全下沒送出去", [`await byText("button", /^全下/); await byText("button", /^確定全下/);`], `has("button", /^確定全下/) && has(".hd-hint.warn", /沒送出去，再按壹次「確定全下」/)`, HD_ASK), HOLDEM("play&hang=act", "全下還在送", [`await byText("button", /^全下/); await byText("button", /^確定全下/); await until(() => has(".hd-hint", /還在送/), "還在送");`], `document.querySelector(".hd-felt .blackjack-acts .btn").disabled`, HD_ASK),
  HOLDEM("full", "按了加注", [`await byText("button", /^加注/);`], `has(".hd-slide input[type=range]") && has("button", /^加半池/)`), HOLDEM("full", "全下確認", [`await byText("button", /^全下/);`], `has("button", /^確定全下/)`), HOLDEM("play", "離桌確認", [`await byText("button", /^離桌/);`], `has("button", /^蓋牌離桌/)`),
  { id: "casino", q: "mock&table=play&hang=join", as: "casino:同桌+正在入座", js: run(`await byText("button", /開壹桌/);`, ok(`has(".nb-table .cas-wait-mark")`, "大標誌")) },
  { id: "casino", q: PLAY, as: "casino:21點+輪到我", js: run(...DEAL, MINE) },
  { id: "casino", q: PLAY + "&last=1", as: "casino:21點+上次打完再進來", js: run(ok(`has("button", /^發牌/) && !has(".cas-result")`, "乾淨的桌子"), `await byText("[role=tab]", /餐車/);`, `await byText("button", /^買/);`, ok(`has(".cas-chips", /\\d/)`, "買好了"), `await Z(800);`, `await byText("[role=tab]", /牌桌/);`, ok(`has("button", /^發牌/) && !has(".cas-result")`, "買完東西回來還是乾淨的")) },
  { id: "casino", q: PLAY + "&last=half", as: "casino:21點+上次打到壹半", js: run(ok(`has("button", /^停牌/)`, "接著打")) },
  { id: "casino", q: PLAY, as: "casino:21點+結算", js: run(...DEAL, MINE, `await byText("button", /^停牌/);`, ok(`has(".cas-result")`, "21 點結果")) },
  { id: "casino", q: PLAY, as: "casino:我的+打過壹手", js: run(...DEAL, MINE, `await byText("button", /^停牌/);`, `await until(() => has(".cas-result"), "結算");`, `await byText("[role=tab]", /我的/);`, ok(`has(".cas-ach li.got") && has(".cas-meter i")`, "拿到的成就和進度條")) },
  { id: "casino", q: PLAY, as: "casino:轉盤+下注中", js: run(...WHEEL) },
  { id: "casino", q: PLAY, as: "casino:轉盤+轉完", js: run(...WHEEL, `await byText(".sb-go button", /^轉/, "轉的鈕");`, `await Z(9000);`, ok(`has(".sb-res")`, "轉盤結果"), ok(`has(".wh-board .sb-opt:enabled")`, "轉完還能再押"), ok(`has(".wh-board .sb-opt.on .sb-amt") && has(".sb-go button:enabled", /^轉/)`, "下注留著、能直接再轉")) },
  { id: "casino", q: PLAY, as: "casino+銀行打開", js: run(`await byText(".cas-bank.slim button", /銀行$|^展開/, "展開銀行");`, ok(`has(".cas-bank:not(.slim) .bk-tab")`, "整塊銀行")) },
  { id: "casino", q: PLAY, as: "casino+我的帳戶打開", js: run(`await until(() => has(".cas-acct-h"), "我的帳戶");`, `if (!has(".bank-acct")) await tap(".cas-acct-h", "我的帳戶");`, ok(`has(".bank-acct p.net")`, "帳戶的明細")) },
  { id: "casino", q: "mock&hang=open", as: "casino+正在入座", js: run(ok(`has(".cas-wait-mark")`, "大標誌")) },
  { id: "casino:差壹畫", named: MISCOUNT, q: PLAY + "&hang=sbInfo", as: "casino:差壹畫+翻開本子", js: run(ok(`has(".cas-wait-mark")`, "大標誌")) },
  { id: "casino:差壹畫", named: MISCOUNT, q: PLAY, as: "casino:差壹畫+數完", js: run(`await tap(".mc-main .sb-opt", "押法");`, ok(`has(".sb-opt.on")`, "押下去了"), `await byText(".sb-go button", /^數/, "數的鈕");`, ok(`has(".sb-res")`, "差壹畫結果"), ok(`has(".mc-main .sb-opt:enabled")`, "數完還能再押")) },
  { id: "casino:賽跑", named: RACE, q: "mock&race=cheer", as: "casino:賽跑+看馬點開", js: run(ok(`has(".race-pepe, .race-rank, .race-end")`, "賽跑的畫面"), `await tap(".race-pepe", "一隻");`, ok(`has(".race-card button", /加油/)`, "看馬點開")) },
  { id: "casino:賽跑", named: RACE, q: "mock&race=bet", as: "casino:賽跑+押", js: run(ok(`has(".race-pepe, .race-rank, .race-end")`, "賽跑的畫面"), ok(`has(".blackjack-chip")`, "押")) },
  { id: "casino:賽跑", named: RACE, q: "mock&race=run", as: "casino:賽跑+開跑", js: run(ok(`has(".race-pepe, .race-rank, .race-end")`, "賽跑的畫面"), ok(`has(".race-rk")`, "開跑")) },
  { id: "casino:賽跑", named: RACE, q: "mock&race=pay", as: "casino:賽跑+結算", js: run(ok(`has(".race-podium, .race-won")`, "賽跑的畫面"), ok(`has(".race-podium")`, "結算")) },
  { id: "casino:餐車", named: RINGS, show: ".dn-rgs h4", q: "mock&rings=on", as: "casino:餐車+戒指手錶", js: run(`await byText(".dn-tabs button", /戒指手錶/);`, ok(`has(".dn-rg")`, "戒指那一區")) },
  { id: "casino:餐車", named: RINGS, show: ".dn-card[data-food='tk-ring-gear']", q: "mock&rings=on", as: "casino:餐車+手錶那幾張", js: run(`await byText(".dn-tabs button", /戒指手錶/);`, ok(`has(".dn-rg")`, "戒指那一區")) },
  { id: "casino:餐車", named: RINGS, show: ".dn-card[data-food='tk-ring-seal']", q: "mock&rings=rich", as: "casino:餐車+戒指換戴", js: run(`await byText(".dn-tabs button", /戒指手錶/);`, `await tap(".dn-card[data-food='tk-ring-seal'] .dn-buy", "買金印戒");`, ok(`has(".dn-card[data-food='tk-ring-seal'].dn-on") && has(".dn-card[data-food='tk-ring-silver'] .dn-buy")`, "買了就戴上、舊的變換戴")) },
  { id: "casino:餐車", named: RINGS, show: ".dn-card[data-food='tk-ring-black']", q: "mock&rings=rich", as: "casino:餐車+戒指再問一次", js: run(`await byText(".dn-tabs button", /戒指手錶/);`, `{ const st = window.setTimeout; window.setTimeout = (f, ms, ...r) => ms === 3000 ? 0 : st(f, ms, ...r); try { await tap(".dn-card[data-food='tk-ring-black'] .dn-buy", "黑石戒"); } finally { window.setTimeout = st; } }` /* 三秒會收掉：拍照、量按鈕要停在確認的樣子 */, ok(`has(".dn-rg .dn-sure")`, "確定？不能賣回")) },
  { id: "casino:賽跑", named: RACE, q: "mock&race=pay", as: "casino:賽跑+能力表", js: run(ok(`has(".race-podium, .race-won")`, "賽跑的畫面"), `await byText(".race-nextline button", /看能力/);`, ok(`has(".race-sheet li")`, "能力表")) },
  { id: "casino:餐車", q: PLAY, as: "casino:餐車+按了買", js: run(`await byText("button", /^買/);`, ok(`has(".cas-chips", /999/)`, "扣了錢")) },
  { id: "casino:餐車", q: PLAY + "&notice", as: "casino:餐車+買完的提示", js: run(`await Z(1500); [...document.querySelectorAll(".inv-card button")].filter(e => e.textContent.trim() === "知道了").forEach(e => e.click());`, `await byText("button", /^買/);`, ok(`has(".fx-toast.is-in")`, "提示條出來了"),
    `if (innerWidth <= 760) { await Z(800); const w = document.querySelector(".fx-toasts"), up = innerHeight - w.getBoundingClientRect().top; if (up > 108) throw new Error("提示疊到離底 " + Math.round(up) + "，會蓋到 21 點的「發牌」（最多 108）"); w.style.display = "none"; }`) }, // 提示條不能擋住「買」（12-24）。手機是故意蓋在最下面「銀行、我的帳戶」那排上面（美術統籌定的），改查有沒有疊太高
  { id: "casino:大禮包", q: PLAY, as: "casino:大禮包+開完", js: run(`await byText("button", /^開壹包/);`, ok(`has(".cas-packs li")`, "剛剛開到的")) },
  { id: "casino:拚經濟", q: "mock", as: "casino:拚經濟+日報全部點開", show: ".rpt-cols", js: run(`await until(() => document.querySelector(".rpt-card"), "日報的小卡");`, `document.querySelectorAll(".rpt details").forEach(d => { d.open = true; }); await Z(400);`, ok(`document.querySelectorAll(".rpt-card[open] .rpt-rows").length > 5`, "小卡都點開了")) }, // 12-24
  // ---------- 銀行：確認窗、掛單、申購 ----------
  { id: "bank:股票", q: "mock", as: "bank:股票+買進確認", js: run(`await type(".bank-sv-n", 10);`, `await byText("button", /^▲ 買進/);`, MODAL("/確認買進/", "買進確認窗")) },
  { id: "bank:股票:sell", q: "mock", as: "bank:股票+賣出確認", js: run(`await byText("button", /^賣出 [0-9,.]+ 股$/);`, MODAL("/確認賣出/", "賣出確認窗")) },
  { id: "bank:股票", q: "mock", as: "bank:股票+掛單", js: run(LEVEL, TAB("/^掛單/"), ok(`has("button", /^限價買/)`, "掛單的表單")) },
  { id: "bank:股票", q: "mock", as: "bank:股票+槓桿", js: run(TAB("/^槓桿/"), ok(`has(".bank-segs.side .bank-seg")`, "做多、放空")), show: ".bk-ticket > .bk-go" },
  // 1920 寬時右邊前三塊被撐到跟圖壹樣高，送出鈕掉到畫面外（12-24）：切換鈕那排不能超過 60px
  { id: "bank:股票:us", q: "mock", as: "bank:股票+美股下單", js: run(ok(`has(".bk-ticket > .bk-go", /^買進/)`, "美股的下單框"), `const s = document.querySelector(".bank-segs.kind.bk-kinds"), t = s ? s.getBoundingClientRect().height : 0; if (t > 60) throw new Error("現股、槓桿、掛單那排被撐開：" + Math.round(t) + "px");`), show: ".bk-ticket > .bk-go" },
  // 外資帳戶的現貨換匯：按下去先排隊，之前要過確認窗（12-24 路線圖：玩到一半的畫面還沒有的）
  { id: "bank:外資帳戶", q: "mock", as: "bank:外資帳戶+換匯確認", js: run(`await type(".bank-fxa-ticket input", 1000000);`, `await byText(".bank-fxa-ticket button", /籌碼 → /, "換匯鈕");`, MODAL("/確認換匯/", "換匯確認窗")) },
  { id: "bank:基金", q: "mock", as: "bank:基金+申購小視窗", js: run(...FUND, `await byText("button", /^申購 /, "申購 金額");`, MODAL("/確認/", "申購小視窗")) },
  // 基金的單在等除權息資料（12-23，留倉補算）：三個地方都要寫清楚在等什麼
  { id: "bank:基金", q: "mock&copy=ex", as: "bank:基金+等資料清單", js: run(`await until(() => has(".bank-fg-notes"), "要注意的"); if (has(".bank-fg-noteflip")) await tap(".bank-fg-noteflip", "手機點開全部");`, ok(`has(".bank-fg-row", /2 筆等資料・2 筆等開盤/) && has(".bank-fg-notes", /等資料/)`, "清單和要注意的寫等資料")), show: ".bank-fg-notes.open, .bank-fg-row:has(.spark)" },
  { id: "bank:基金", q: "mock&copy=ex", as: "bank:基金+等資料櫃台", js: run(`await byText(".bank-fg-row", /阿福/, "阿福的基金");`, ok(`has("*", /等除權息資料（最久 65 分鐘）/) && has("*", /贖回 300,000/)`, "櫃台寫等資料")), show: ".bank-fg-pend" },
  // 帳上好幾千萬、窄的電腦視窗（12-23，1024 寬時四格數字黏在一起、清單名稱只剩一個字）：數字要在自己那格裡，名稱至少放得下五個字
  { id: "bank:基金", q: "mock&copy=big", as: "bank:基金+經理人大數字", js: run(`await byText(".bank-fg-row.me", /Mock/, "我管的基金");`, ok(`has(".bank-fg-stats", /30,000,000|3,000 萬/)`, "經理人的四格"), `const out = [...document.querySelectorAll(".bank-fg-stats > *")].find(c => c.scrollWidth > c.clientWidth + 1); if (out) throw new Error("數字超出自己那格：" + out.textContent);`, `const cut = [...document.querySelectorAll(".bank-fg-row .who b")].find(b => b.clientWidth && b.scrollWidth > b.clientWidth + 1 && b.clientWidth < 70); if (cut) throw new Error("基金名稱被擠到只剩幾個字：" + cut.textContent);`), show: ".bank-fg-stats" },
  { id: "bank:股票", q: "mock&copy=ex", as: "bank:股票+基金等資料", js: run(`if (!has(".bank-row.stock, .bank-grp-btn")) await byText("button", /^行情$/, "手機的行情");`, `if (!has(".bank-cp-fund")) await byText(".bank-grp-btn", /基金/, "基金那壹組");`, `await byText(".bank-cp-fund", /阿福/, "阿福的基金");`, ok(`has("*", /等除權息資料對過才成交/)`, "持有那塊寫等資料")), show: ".bank-fd-pend" },
  // ---------- 大廳：邀請卡 ----------
  { id: "lobby", q: "mock&notice", as: "lobby+剛寄到的信", js: run(`const v = await import("/src/rooms/ui_visit.js"); v.onNews({ t: "mail_new", kind: "advisor", from: "還款專員 梁安", text: "（測試）還款計畫寫好了。", at: Date.now() });`, ok(`has(".inv-note", /去銀行看計畫/)`, "剛寄到的信，提示卡"), `document.querySelector(".inv-note").setAttribute("data-only", "1");`) }, // 12-24：換成新的大廳以後，這種卡都沒有跳
  { id: "lobby", q: "mock", as: "lobby+邀請卡", js: run(`const u = await import("/src/panels/ui_party.js"); u.inviteCard({ t: "invited", iid: "mock-inv", kind: "board", from: { id: "u-fu", nick: "阿福" }, expires: Date.now() + 90000 });`, ok(`has(".inv-card", /阿福/)`, "邀請卡"), `document.querySelector(".inv-card").setAttribute("data-only", "1");`) },
  // ---------- 地下 ----------
  { id: "crate:board", as: "crate:board+帽盒", js: run(`await until(() => window.__board && !window.__board.busy, "棋盤");`, `document.querySelector(".crate-hatb").click();`, `await Z(500);`, `document.querySelector(".crate-hats .crate-bagone").click();`, ok(`has(".crate-hats .on")`, "帽盒")) },
  { id: "crate:board", as: "crate:board+第壹次的過法", named: WAYS_ON, js: run(...WAYS, `localStorage.removeItem("pm4_crate_tips"); await again(); await toTurn();`, `if (wide()) { if (open() || has(".crate-waysb")) throw new Error("右邊有清單，還放了鈕或紙條"); return; }`, `if (!open()) throw new Error("輪到你了，過法的紙條沒有自己打開：" + B().s.mode);`,
    `{ const y = B().s.units.find(u => u.kind === "you"), p = B().view.at(y.x, y.y), r = document.querySelector(".crate-say").getBoundingClientRect(); if (p[0] > r.left && p[0] < r.right && p[1] > r.top && p[1] < r.bottom) throw new Error("紙條蓋住你站的地方"); }`, `await step(); if (open()) throw new Error("走了壹步，紙條沒有收");`,
    `await again();`, `await toTurn(); await Z(500); if (B().s.mode !== "turn" || open()) throw new Error("第二場又自己打開了");`, `document.querySelector(".crate-waysb").click();`, ok("open()", "按鈕再打開")) },
  { id: "crate:board", as: "crate:board+走不通的過法", named: WAYS_ON, js: run(...WAYS, `await toTurn();`, `const you = () => B().s.units.find(u => u.kind === "you"), foe = () => B().s.units.find(u => u.side === "foe" && !u.gone), near = () => Math.abs(you().x - foe().x) + Math.abs(you().y - foe().y) === 1;`,
    `const talk = () => B().s.ways.find(w => w.kind === "talk"); for (let n = 0; n < 6 && !talk().shut && !B().s.over && !B().s.settled; n++) { if (!near()) { for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { if (near()) break; await B().act(you().id, { k: "walk", x: foe().x + x, y: foe().y + y }); await idle(); } if (!near()) await step(true); } if (near()) { if (!foe().known) await B().act(you().id, { k: "look", to: foe().id }); else { for (let r = 0; r < 60; r++) { const c = B().trial(you().id, { k: "talk", to: foe().id }, r); if (c.over || c.settled || (c.units.find(u => u.id === foe().id).heard || 0) !== (foe().heard || 0)) continue; const n = JSON.parse(JSON.stringify(B().s)); n.rng = (n.rng + r) | 0; B().s = n; break; } /* 先在副本上試，挑壹個會說不通的，再真的說 */ const roll = B().act(you().id, { k: "talk", to: foe().id }); for (let q = 0; q < 40 && B().busy; q++) { document.querySelector(".crate-stage").dispatchEvent(new Event("pointerdown")); await Z(200); } await roll; } await idle(); } if (talk().shut) break; await B().endTurn(); await B().endTurn(); await idle(); }`,
    `if (!talk().shut) throw new Error("走了六回合，說話那條還沒有走不通：" + JSON.stringify([B().s.round, B().s.mode, foe() && foe().known, near()]));`, `if (wide()) return; if (!open()) document.querySelector(".crate-waysb").click();`, ok(`open() && has(".crate-say.ways .crate-knowr.shut") && !has(".crate-res")`, "走不通的那條變淡")) },
  // 體力變了：牠演完，隊伍卡才寫「1→0」，過壹下變回「0／3」；演的時候不能先偷跑
  { id: "crate:hurt", as: "crate:hurt+被撞到", named: "改到地下的體力時點名量", js: run(`await until(() => window.__board && !window.__board.busy && window.__board.s.mode === "turn" && has(".crate-mate.down"), "擺成受傷的樣子");`, `const wrote = [], note1 = () => { const e = document.querySelectorAll(".crate-mate .crate-hp b")[1], t = e ? e.textContent : ""; if (t && t !== wrote[wrote.length - 1]) wrote.push(t); }; note1(); const o = new MutationObserver(note1); o.observe(document.querySelector(".crate-team"), { childList: true, subtree: true, characterData: true });`, `window.__board.endTurn(); await Z(300); if (document.querySelectorAll(".crate-mate").length && window.__board.busy === false) window.__board.endTurn();`, `await until(() => wrote.some(t => t.includes("→")), "寫出從幾變成幾"); await Z(2600); o.disconnect(); if (wrote.length !== 3 || !/^1→0$/.test(wrote[1]) || !/^0／/.test(wrote[2])) throw new Error("數字變的順序不對：" + wrote.join("、"));`) },
  { id: "crate:board", as: "crate:board+結果卡", js: run(`const B = await until(() => window.__board && !window.__board.busy && window.__board, "棋盤");`, `await Z(2500);`, `const s = JSON.parse(JSON.stringify(B.s)); s.over = "win"; s.how = "find"; B.s = s; B.finish();`, ok(`has(".crate-res")`, "結果卡")) },
  // ---------- 每天都會按的：選單、公佈欄、館友證後面的頁、展廳（12-24，「做了某件事才長出來」的樣子） ----------
  { id: "lobby", as: "lobby+選單", js: run(`await tap(".menu-btn, .tb-menu", "選單");`, ok(`has("#navDrawer .md-item")`, "選單打開")) },
  { id: "lobby", as: "lobby+更多", js: run(`if (!has(".st-toggle")) return; await tap(".st-toggle", "更多");`, ok(`has("#status.open")`, "狀態列展開"), `document.querySelector("#status").setAttribute("data-only", "1");`) },
  { id: "lobby", as: "lobby+公佈欄", js: run(`(await import("/src/core/ui_core.js")).PANELS.board();`, ok(`has(".nb-board .nb-slip")`, "公告的清單")) },
  { id: "lobby", as: "lobby+公佈欄內文", js: run(`(await import("/src/core/ui_core.js")).PANELS.board();`, `await tap(".nb-board .nb-slip", "壹則公告");`, ok(`has(".nb-board .nb-read:not(.empty)")`, "公告的內文")) },
  // 旅客的頭像（12-25）：旅客卡、展廳留言（看全部）、圖書館的留言簿。沒登入就用示範資料
  { id: "lobby", as: "lobby+旅客卡", js: run(`(await import("/src/panels/ui_npc_card.js")).openNpcCard("c-tourist", "迷路的觀光客");`, ok(`has(".npk-head .npc-face svg")`, "旅客卡的頭像")) },
  // 旅客卡的收藏（12-26）：收著、按了看剩下的。沒登入時名冊是示範資料
  { id: "gallery:book:npc", as: "gallery:book:npc+旅客收藏", js: run(`(await import("/src/panels/ui_npc_card.js")).openNpcCard("v-jie", "杰哥"); await Z(1500); document.querySelector(".npk-art").scrollIntoView({ block: "center" }); await Z(200);`, ok(`has(".npk-arts li")`, "旅客卡的收藏")) },
  { id: "gallery:book:npc", as: "gallery:book:npc+旅客收藏全開", js: run(`(await import("/src/panels/ui_npc_card.js")).openNpcCard("v-jie", "杰哥"); await Z(1500); document.querySelector(".npk-more").click(); await Z(200); document.querySelector(".npk-art").scrollIntoView({ block: "center" }); await Z(200);`, ok(`has(".npk-arts li + li + li + li")`, "旅客卡的收藏")) },
  { id: "lobby", as: "lobby+聊聊前", named: "旅客卡的聊聊，改到才點名量（決定 0262）", js: run(`(await import("/src/panels/ui_npc_card.js")).openNpcCard("v-jie", "杰哥"); await Z(600); for (let i = 0; i < 0; i++) { [...document.querySelectorAll(".npk-chat button")].find(b => b.textContent === "聊聊").click(); await Z(150); }`, ok(`has(".npk-chat button")`, "聊聊鈕")) },
  { id: "lobby", as: "lobby+聊聊", named: "旅客卡的聊聊，改到才點名量（決定 0262）", js: run(`(await import("/src/panels/ui_npc_card.js")).openNpcCard("v-jie", "杰哥"); await Z(600); for (let i = 0; i < 1; i++) { [...document.querySelectorAll(".npk-chat button")].find(b => b.textContent === "聊聊").click(); await Z(150); }`, ok(`has(".npk-say p")`, "他回的話")) },
  { id: "lobby", as: "lobby+拜託接下", named: "旅客卡的聊聊，改到才點名量（決定 0262）", js: run(`(await import("/src/panels/ui_npc_card.js")).openNpcCard("v-jie", "杰哥"); await Z(600); for (let i = 0; i < 0; i++) { [...document.querySelectorAll(".npk-chat button")].find(b => b.textContent === "聊聊").click(); await Z(150); } for (let i = 0; i < 1; i++) { document.querySelector(".npk-ask button").click(); await Z(200); }`, ok(`has(".npk-ask .npk-how")`, "拜託")) },
  { id: "lobby", as: "lobby+拜託做完", named: "旅客卡的聊聊，改到才點名量（決定 0262）", js: run(`(await import("/src/panels/ui_npc_card.js")).openNpcCard("v-jie", "杰哥"); await Z(600); for (let i = 0; i < 0; i++) { [...document.querySelectorAll(".npk-chat button")].find(b => b.textContent === "聊聊").click(); await Z(150); } for (let i = 0; i < 2; i++) { document.querySelector(".npk-ask button").click(); await Z(200); }`, ok(`has(".npk-ask .npk-how")`, "拜託")) },
  { id: "lobby", as: "lobby+聊聊接話", named: "旅客卡的聊聊，改到才點名量（決定 0262）", js: run(`(await import("/src/panels/ui_npc_card.js")).openNpcCard("v-jie", "杰哥"); await Z(600); for (let i = 0; i < 3; i++) { [...document.querySelectorAll(".npk-chat button")].find(b => b.textContent === "聊聊").click(); await Z(150); }`, ok(`has(".npk-say p + p")`, "他回的話")) },
  { id: "lobby", as: "lobby+展廳的評價", js: run(`(await import("/src/rooms/ui_hallnow.js")).openAll();`, ok(`has(".hn-layer .hn-rv .npc-face svg")`, "留言前面的頭像")) },
  { id: "origin:guestbook", as: "origin:guestbook+留言", show: ".hn-gb .hn-list", js: run(ok(`has(".hn-gb .hn-rv .npc-face svg")`, "留言簿的頭像")) },
  ...["背包", "佩佩與書", "展廳", "賭場", "參觀者"].map(n => ({ id: "pass", as: "pass+" + n, js: run(`await byText(".nb-pass .nb-tab", /^${n}/);`, ok(`has(".nb-pass .nb-tab.on", /^${n}/)`, n + "那頁")) })),
  ...hallGrow("hall"), ...["silver", "low"].flatMap(c => hallGrow("hall:deco:" + c, "寶箱展台跟平常的展台同壹套樣式，改展廳的版面時點名量")), // 寶箱比較高，牆變矮時容易擠到
  { id: "hall", as: "hall+拿著壹件", js: run(`const c = await until(() => [...document.querySelectorAll(".xh-shelf .strip-item")].find(e => seen(e) && !e.querySelector(".used, .no")), "沒有展出的收藏"); c.click(); await Z(300);`, ok(`document.body.classList.contains("holding")`, "拿起來"), `await until(() => !document.querySelector(".fx-toast"), "提示走掉");`) },
  { id: "hall", as: "hall+牆上的畫", js: run(`if (has(".xh-tiles button")) await byText(".xh-tiles button", /牆上的畫|畫和裝飾/); else return;`, ok(`has(".mini-layer")`, "牆上的東西")) },
  { id: "settings", as: "settings+壹般" }, ...["聲音", "存檔", "怎麼玩"].map(n => ({ id: "settings", as: "settings+" + n, js: run(`await byText(".set-tabs [role=tab]", /^${n}/);`, ok(`has(".set-tabs .on", /^${n}/)`, n + "那頁")) })),
  { id: "commission", as: "commission+壹鍵交件", js: run(`await byText("button", /壹鍵交/, "壹鍵交件");`, ok(`has(".ask .ad-list")`, "要交哪幾件"), `document.querySelector(".ask").setAttribute("data-only", "1");`) },
  { id: "ending:curator", as: "ending+演完", js: run(ok(`has(".end-actions button")`, "結局演完的鈕"), `await Z(800);`) }, { id: "darkroom", js: run(ok(`has(".dark-door")`, "那扇門")) },
  // 圖庫每種心情都有圖（12-24）：手機上下面三列被對準卡蓋住，空的列沒有按鈕所以量不到；放了圖就有「拿掉這張」可以量
  { id: "library", q: "mock", as: "library+每種心情都有圖", js: run(`await until(() => document.querySelector("input[type=file]"), "圖庫");`,
    `const dt = new DataTransfer(); for (const n of ["a", "happy", "sad", "angry", "俄"]) { const c = document.createElement("canvas"); c.width = c.height = 80; c.getContext("2d").fillRect(10, 10, 60, 60); dt.items.add(new File([await new Promise(r => c.toBlob(r, "image/png"))], n + ".png", { type: "image/png" })); }`,
    `const i = document.querySelector("input[type=file]"); if (document.querySelectorAll(".img-x").length < 5) { i.files = dt.files; i.dispatchEvent(new Event("change")); }`,
    ok(`document.querySelectorAll(".img-x").length >= 5`, "五列都有圖")) },
  // 從選單打開的（12-25）：每週劇情四頁、本週榜單、館友、帳號、兌換所買完。館友和榜單的假資料在 mock/people_mock.js
  ...[["本週", ".sp-sec"], ["劇情線", ".sp-body > *"], ["疑點簿", ".cb-lead, .nb-empty"], ["劇情回顧", ".sp-body > *"]].map(([n, q]) => ({ id: "lobby", as: "lobby+每週劇情・" + n, js: run(`(await import("/src/core/ui_core.js")).P.story.stamps = 128;` /* 三位數最擠 */, OPEN("story"), ok(`has(".nb-story .sp-stamps", /128/)`, "週章 128 枚"), `await byText(".nb-story [role=tab]", /^${n}/);`, ok(`has(".nb-story .nb-tab.on", /^${n}/) && has(".nb-story :is(${q})")`, n + "那頁")) })),
  { id: "lobby", q: "mock&people=1", as: "lobby+本週榜單", js: run(OPEN("rank"), ok(`document.querySelectorAll(".nb-rank .rk-card .rk-row").length > 20`, "有名字的榜")) },
  { id: "lobby", q: "mock&people=1", as: "lobby+館友", js: run(OPEN("friends"), ok(`document.querySelectorAll(".nb-friends .nf-card").length === 6 && has(".nf-acts button")`, "六位館友和他們的鈕")) },
  { id: "lobby", q: "mock&people=1", as: "lobby+帳號", show: ".na-row", js: run(OPEN("account"), ok(`has(".na-row", /暱稱/) && has(".nb-cta button", /登出/)`, "暱稱那列和登出")) },
  { id: "shop", as: "shop+買完", js: run(`await byText(".shp-gear button", /^換/, "換裝備的鈕");`, ok(`has(".sp-top button", /馬上穿上/)`, "換到了的卡"), `document.querySelector(".sp-top").setAttribute("data-only", "1");`) },
  { id: "shop", as: "shop+買完收著", js: run(`await byText(".shp-gear button", /^換/, "換裝備的鈕");`, `await byText(".sp-top button", /馬上穿上/);`, ok(`!has(".sp-top") && has(".shp-gear.own.worn button", /脫下來/)`, "穿上了，鈕變成脫下來")) },
  ...["提升技能", "這週限定", "材料"].map(n => ({ id: "shop", as: "shop+" + n, js: run(`await byText(".nb-shop [role=tab]", /^${n}/);`, ok(`has(".nb-shop .nb-tab.on", /^${n}/)`, n + "那頁")) })),
];

module.exports = { STATES };
