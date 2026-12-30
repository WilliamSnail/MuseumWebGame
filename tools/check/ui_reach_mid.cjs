// 賭場、銀行、邀請、信箱這些要登入、按幾下才看得到的畫面：停在那裡，13 種大小真的點（只開一個瀏覽器）。
//   先：npm run local -- --set 3 --port 5393 和 npm run qa:user -- --set 3 --nick 甲,乙 --chips 50000000 --born 2026-01-01
//   （qa:user 要加 --extras：道具、自己的畫）
//   node tools/check/ui_reach_mid.cjs [--port 5393] [--set 3] [--only 賭場,銀行] [--out 資料夾]
// 地下走到一半的在 crate_party.cjs --users 甲 --fake-npc 2 --case reach。走不到的步驟會寫「沒走到」，不算過。
const fs = require("fs"), path = require("path"), os = require("os");
const { measure, report, resizeOpen } = require("./ui_reach_live.cjs");
const { open, sleep } = require("./crate_check.cjs");
const a = process.argv.slice(2), val = (k, d) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : d; };
const PORT = val("--port", "5393"), SET = +val("--set", 3), OUT = val("--out", path.join(os.tmpdir(), "ui_reach_mid")), ONLY = val("--only", ""), J = JSON.stringify, BACK = [1440, 960];

// 按畫面上看得到、字開頭是 t 的那顆（within：只找這個框裡的）
const tap = (t, within = "body") => `(()=>{const l=[...document.querySelectorAll(${J(within)}+' button, '+${J(within)}+' [role=tab], '+${J(within)}+' summary')].filter(e=>e.getBoundingClientRect().width>0&&!e.disabled&&e.textContent.trim().startsWith(${J(t)}));const e=l[0];if(!e)return false;e.scrollIntoView({block:'center'});e.click();return true})()`;
const type = (sel, v) => `(()=>{const e=[...document.querySelectorAll(${J(sel)})].find(x=>x.getBoundingClientRect().width>0);if(!e)return false;e.value=${J(String(v))};e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`;

(async () => {
  const H = require("../dev/heavy.cjs"); H.low(); await H.waitTurn("測試量畫面");
  const rows = [], missed = [], B = await open(`http://localhost:${PORT}/?user=${encodeURIComponent("甲")}`, ...BACK);
  const m = (name, ready) => measure(B, name, rows, { out: OUT, back: BACK, ready });
  // 電腦把視窗拉窄、拉矮（12-25）：平常那幾種大小只有 820 寬，761～1000 中間會換排法，每種都量、都照
  const NARROW = ["761x850", "d820", "899x700", "960x700", "820x560", "960x560", "1000x501"], narrow = (name, ready) => measure(B, name + "·窄視窗", rows, { out: OUT, back: BACK, ready, sizes: NARROW, photos: NARROW });
  const ASK = "(()=>{if(!document.querySelector('.crate-asks'))document.querySelector('.crate-ask, .crate-who')?.click()})()";
  const CARD = "document.querySelector('.inv-card.inv-in')?.setAttribute('data-only','1')"; // 邀請卡本來就浮在上面，按掉就好：只量那張卡裡面（跟 ui_states.cjs 的一樣）
  const step = async (label, code, wait = 1200) => { let ok = await B.run(code); for (let i = 0; !ok && i < 16; i++) { await sleep(500); ok = await B.run(code); } /* 慢的機器：資料還在拿，鈕晚幾秒才出來，等 8 秒（12-24） */ if (!ok) { missed.push(label); console.log("　沒走到：" + label); fs.mkdirSync(OUT, { recursive: true }); await B.shot(path.join(OUT, `沒走到_${label}.png`)); } await sleep(wait); return ok; };
  // 新帳號第壹次進館會跳「選職業」：不先選掉，它墊在別的畫面底下，量到的全是它（GitHub 上每次都是新帳號）
  const pickJob = async () => { for (let k = 0; k < 5; k++) { if (!(await B.run("(()=>{const m=[...document.querySelectorAll('.job-modal')].find(e=>e.getBoundingClientRect().width>0);if(!m)return false;const l=[...m.querySelectorAll('button')].filter(e=>e.getBoundingClientRect().width>0),o=l.find(x=>/知道了/.test(x.textContent))||l[Math.min(3,l.length-1)];if(!o)return false;o.click();return true})()"))) break; await sleep(900); } await B.run("__qa.NET.flush&&__qa.NET.flush()"); };
  // 分頁登入過以後只改 ?user= 換不了人（qa_hooks.js 開頭），換人前清掉分頁的登入
  let cur = "甲";
  const login = async who => { if (who !== cur) { await B.run("sessionStorage.clear()"); cur = who; } };
  // 沒登入進去就停：不要對著登入頁往下按、把它當成別的畫面量
  const loggedIn = async who => {
    if (await B.until("window.__qa&&__qa.NET.loggedIn", 60000)) return;
    const why = await B.run("(async()=>{if(!window.__qa)return '頁面沒載好';const box=(document.querySelector('#tLogin')||{}).textContent||'';let r;try{await __qa.NET.login({name:"+J(who)+"});r='再叫壹次登入成功'}catch(e){r='再叫壹次登入：'+(e.code||'')+' '+e.message}return '畫面寫：'+box.slice(0,80)+'；'+r})()");
    for (const e of B.errs.slice(-8)) console.log("　頁面錯誤：" + String(e).slice(0, 300));
    throw new Error(who + " 沒登入進去。" + why);
  };
  // 新的壹週第壹次進大廳會跳「本週幾件」蓋住整個畫面：照玩家按「看完了」。它排在公佈欄、簽到卡、信後面，前面的框也要收掉才等得到；
  // 按完馬上存檔，不然下壹次重新整理又跳。存檔記著看過了就直接過
  const PRESS = "(()=>{const see=e=>e.getBoundingClientRect().width>0,d=document.querySelector('.wkc-done');if(d){d.click();__qa.NET.flush&&__qa.NET.flush();return 'done'}const n=__qa.SAVE()&&__qa.SAVE().notices;if(n&&n.cards)return 'seen';const x=[...document.querySelectorAll('.nb-x')].find(see),i=[...document.querySelectorAll('.inv-note .inv-btns button')].filter(see).pop();if(x||i)(x||i).click();return ''})()";
  const weekCard = async () => { for (let k = 0; k < 30; k++) { const r = await B.run(PRESS); if (r) { if (r === "done") await sleep(2000); return; } await sleep(1000); } console.log("　每週卡片 30 秒沒跳出來"); };
  const fresh = async (room, who = "甲") => { await leaveParty(); await login(who); await B.send("Page.navigate", { url: `http://localhost:${PORT}/?user=${encodeURIComponent(who)}&r=${Date.now()}` }); await sleep(1500); await loggedIn(who); await sleep(800); await B.run("__qa.enter()"); await sleep(1500); await pickJob(); await weekCard(); await B.run(`__qa.enter(${J(room || "")})`); await sleep(2500); await B.run("[...document.querySelectorAll('button')].filter(e=>e.offsetParent&&e.textContent.trim()==='知道了').forEach(e=>e.click())"); await sleep(600); };
  const vp = async k => { const [w, h, mob] = require("./ui_reach.cjs").SIZES[k]; await B.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: !!mob }); await sleep(3500); };
  const sheet = async name => { const S = require("./ui_reach.cjs").SIZES, all = Object.keys(S);
    for (const g of [all.filter(k => S[k][0] < 900), all.filter(k => S[k][0] >= 900)]) { await B.run(tap("好了")); await vp(g[0]); await B.run(ASK); await sleep(1500); await measure(B, name, rows, { out: OUT, back: S[g[0]], sizes: g }); }
    await B.run(tap("好了")); await vp("d1440"); };
  // 真的伺服器：接受邀請的人一進來先拿畫面、還沒說要帶多少，不能回「買入要壹個整數。」（假伺服器永遠說好，看不出來；12-24 重看抓到的）
  const holdemJoin = async () => {
    const lib = require("../dev/emu/emu_lib.cjs"), un = async p => { const r = await p; return r.result || { ok: false, reason: (r.error || {}).message || JSON.stringify(r).slice(0, 120) }; }, [A, Y] = [await lib.asUser(SET, "甲"), await lib.asUser(SET, "乙")];
    const db = (at, method = "GET", body) => fetch(`http://127.0.0.1:${lib.ports(SET).rtdb}/${at}.json?ns=demo-pepe4`, { method, headers: { Authorization: "Bearer owner" }, body: body && JSON.stringify(body) }).then(r => r.json());
    for (const u of [A, Y]) { const old = await db("partyOf/" + u.uid); if (old) await u.call("partyAction", { pid: old.pid || old, act: "leave" }); }
    for (const [u, nick] of [[A, "甲"], [Y, "乙"]]) await db("status/" + u.uid, "PUT", { nick, state: "online", room: "casino", at: Date.now() }); // 只跑這一組時甲沒進過館，接受邀請會回「甲 已經離線了」
    const open = await un(A.call("casinoHoldem", { act: "open", lv: 0, buy: 100000 })), inv = open.pid ? await un(A.call("invite", { to: Y.uid, kind: "holdem" })) : {}, yes = inv.iid ? await un(Y.call("inviteReply", { iid: inv.iid, accept: true })) : {}, look = yes.pid ? await un(Y.call("casinoHoldem", { act: "buyin", pid: yes.pid })) : { ok: false, reason: "沒走到：" + JSON.stringify([open.reason, inv, yes]).slice(0, 200) };
    check("德州：剛接受邀請，看得到桌子、沒有紅字", look.ok === true && !!look.view); if (look.ok !== true) console.log("　　" + look.reason);
    const sat = yes.pid ? await un(Y.call("casinoHoldem", { act: "buyin", pid: yes.pid, buy: 100000 })) : {}; check("德州：說好帶多少就坐得下", sat.ok === true); if (sat.ok !== true) console.log("　　" + sat.reason);
    for (const u of [Y, A]) if (open.pid) await u.call("partyAction", { pid: open.pid, act: "leave" });
  };
  const failed = [], check = (name, ok) => { console.log(`${ok ? "✓" : "✗"} ${name}`); if (!ok) failed.push(name); };
  const crate = async () => { await B.send("Page.navigate", { url: `http://localhost:${PORT}/?user=${encodeURIComponent("甲")}&crate=1&qa=crate&r=${Date.now()}` }); await sleep(1500);
    if (!(await B.until("window.__qaReady&&window.__crate&&!__crate.busy", 90000))) throw new Error("木箱頁沒打開"); await sleep(1500); await B.run(tap("知道了")); await sleep(600); };
  const leaveParty = async () => { const lib = require("../dev/emu/emu_lib.cjs"), me = await lib.login(SET, "甲"), pid = await fetch(`http://127.0.0.1:${lib.ports(SET).rtdb}/partyOf/${me.uid}.json?ns=demo-pepe4`, { headers: { Authorization: "Bearer owner" } }).then(r => r.json()); if (pid) await lib.callFn(SET, "partyAction", { pid: pid.pid || pid, act: "leave" }, me.token); }; // 上一輪還在隊伍裡的話，一進館會被帶回地下
  // 館方不是天天有稀有畫：沒有場次就在模擬器裡放三場假的
  const seedLots = async force => {
    const lib = require("../dev/emu/emu_lib.cjs"), u = await lib.asUser(SET, "乙"), open = async () => (((await u.call("art", { act: "auctions" })).result || {}).auctions || {}).open || [];
    if (!force && (await open()).length) return;
    const now = Date.now(), day = new Date(now + 8 * 3600e3).toISOString().slice(0, 10), mk = (i, title, reserve) => ({ id: "h~qa" + i, kind: "house", work: "qa" + i, title, tier: 3, date: day, seller: null, reserve, ceil: 0, opens: day, closeAt: now + 2 * 86400e3, bids: {} }), pub = (a, cries) => { const hist = cries.map(([name, amt, npc], n) => ({ ...(npc ? { npc } : { u: "qa-" + name }), name, amt, at: now - (cries.length - n) * 3600e3 })); return { ...a, pub: true, ref: 0, base: a.closeAt, hist, top: hist[hist.length - 1] || null }; }; // 公開喊價（決定 0230）；ref 0：真的旅客不會來喊，每次結果才一樣。最高那位要是旅客：假館友沒有錢包，伺服器退不了錢就不收下一口。第三場留舊的封閉場
    const doc = { v: 1, seq: 0, open: [pub(mk(1, "測試：很長很長的畫名歪頭佩佩肖像", 400000), []), pub(mk(2, "雨夜的窗", 1200000), [["很長很長的暱稱十個字", 1200000], ["小明", 1260000, "qa-npc"]]), mk(3, "無名", 350000)], done: [] };
    const r = await fetch(`http://127.0.0.1:${lib.ports(SET).fs}/v1/projects/demo-pepe4/databases/(default)/documents/casinoAuction/main`, { method: "PATCH", headers: { Authorization: "Bearer owner", "Content-Type": "application/json" }, body: J({ fields: { data: { stringValue: J(doc) } } }) });
    console.log(`　放了三場假的拍賣（${r.status}）`);
  };
  // 開著改大小（翊文 12-24「adaptive design 到底成功了嗎」）：以前都是換一種大小量一次靜的畫面，這裡看開著的東西改完還在不在、關不關得掉
  const has = sel => B.run(`[...document.querySelectorAll(${J(sel)})].some(e=>e.getBoundingClientRect().width>0)`);
  const press = sel => `(()=>{const e=[...document.querySelectorAll(${J(sel)})].find(x=>x.getBoundingClientRect().width>0&&!x.disabled);if(!e)return false;e.scrollIntoView({block:'center'});e.click();return true})()`;
  const desk = async () => { await B.send("Emulation.setDeviceMetricsOverride", { width: 1707, height: 850, deviceScaleFactor: 1, mobile: false }); await B.send("Emulation.setTouchEmulationEnabled", { enabled: false }); };
  const grow = (name, box, only) => resizeOpen(B, name, box, { rows, out: OUT, check, only, end: [1707, 850, 0] });
  const known = () => B.run("[...document.querySelectorAll('button')].filter(e=>e.getBoundingClientRect().width>0&&e.textContent.trim()==='知道了').forEach(e=>e.click())");
  const want = g => !ONLY || ONLY.split(",").includes(g);
  const FLOWS = {
    賭場: async () => {
      await fresh("賭場");
      // 第一次進賭場的說明卡（「賭場換了擺法」「21 點」）照設計蓋住桌面，晚幾秒才跳：每次量之前按掉，不然量到的全是被卡蓋住（12-23）
      const mc = async name => { await B.run("[...document.querySelectorAll('.inv-card button')].filter(e=>e.getBoundingClientRect().width>0&&e.textContent.trim()==='知道了').forEach(e=>e.click())"); await sleep(800); await m(name); };
      await B.until("!!document.querySelector('#casBet')", 30000); // 賭場有載入畫面，GitHub 上 2.5 秒不一定進得去
      await step("21 點下注", type("input[aria-label='下注的籌碼']", 1000), 500);
      if (await step("發牌", tap("發牌"), 3500)) await mc("21點·輪到我");
      await B.run(tap("停牌")); await sleep(4000); await mc("21點·結算");
      if (await step("餐車頁籤", tap("精品部", ".nb-tabs"), 1500)) { await mc("餐車"); if (await step("餐車買", tap("買"), 1500)) await mc("餐車·按了買"); }
      if (await step("大禮包頁籤", tap("大禮包", ".nb-tabs"), 1500)) { await mc("大禮包"); if (await step("開壹包", tap("開壹包"), 4000)) await mc("大禮包·開完"); }
      if (await step("我的頁籤", tap("我的", ".nb-tabs"), 1500)) await mc("賭場·我的");
      // 坐在賭場時換日：「今天的心情」不能墊在牌桌底下，離開賭場才跳（12-24）
      const roll = "[...document.querySelectorAll('.fx-roll-title')].some(e=>/今天的心情/.test(e.textContent))"; await B.run("__qa.P().day.date='2026-01-01'"); await sleep(4000); check("換日：在賭場的時候心情先不跳", await B.run("__qa.P().day.date!=='2026-01-01'&&!!document.querySelector('.nb-casino')") && !(await B.run(roll)));
      await B.run("[...document.querySelectorAll('.nb-x')].filter(e=>e.getBoundingClientRect().width>0).forEach(e=>e.click())"); check("換日：離開賭場、回到大廳就跳出來", await B.until(roll, 15000) && await B.run("(()=>{const e=document.querySelector('.fx-roll-title'),r=e.getBoundingClientRect(),t=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return !!t&&!!t.closest('.fx-overlay')})()"));
    },
    德州: async () => { // 打牌中要好幾個人，用假伺服器的畫面（排版是同壹份）
      await holdemJoin();
      for (const [k, name] of [["open", "德州·還沒開桌"], ["wait", "德州·等人"], ["join", "德州·被邀請"], ["full", "德州·輪到我"], ["other", "德州·別人"], ["over", "德州·攤牌"], ["open&tables=three", "德州·開著的桌"], ["play&knock", "德州·有人想坐"], ["full&knock", "德州·滿桌有人想坐"]]) {
        await B.send("Page.navigate", { url: `http://localhost:${PORT}/?mock&holdem=${k}&r=${Date.now()}#${encodeURIComponent("casino:德州")}` }); await sleep(5000); await B.until("!!document.querySelector('.hd-felt')&&!document.querySelector('.cas-wait')", 30000); /* 慢機器上第一張 5 秒還沒長出來 */ await B.run("document.body.classList.add('orient-skip')"); if (k.includes("tables")) await B.run(tap("現在有")); await m(name);
        if (k === "full" && (await step("德州加注", tap("加注"), 1200))) await m("德州·加注");
      }
      // 手機坐滿六個人：旁邊的牌和字不蓋公共牌、自己的牌、底池、提示（12-28）。量法在 holdem_full.cjs
      for (const [w, h] of [[360, 640], [375, 740]]) for (const [k, q] of [["full", ""], ["full", "&god&ink&radio"], ["six", ""], ["six", "&god&ink"]]) {
        await B.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 2, mobile: true });
        await B.send("Page.navigate", { url: `http://localhost:${PORT}/?mock&holdem=${k}${q}&r=${Date.now()}#${encodeURIComponent("casino:德州")}` }); await sleep(6000);
        await B.until("!!document.querySelector('.hd-board .cas-card')", 30000);
        const bad = JSON.parse(await B.run(require("./holdem_full.cjs")));
        check(`德州坐滿不互蓋（${k === "six" ? "攤牌 " : ""}${w}×${h}${q ? " 賭神版" : ""}）`, bad.length === 0); if (bad.length) console.log("　　" + bad.join("、"));
      }
      await desk();
    },
    銀行: async () => {
      await fresh("銀行");
      if (await step("股票頁籤", tap("股票"), 2500)) {
        await m("銀行·股票");
        const shut = await B.run("[...document.querySelectorAll('.bank-stk, .bank-page, #room')].some(e=>/停盤中/.test(e.textContent))"); if (shut) console.log("　停盤中（23:30～05:00）：買進、賣出按不下去，這次不量"); if (!shut) await step("買幾股", type(".bank-sv-n", 10), 600); if (!shut && await step("買進", tap("▲ 買進"), 1500)) { await m("銀行·買進確認"); await step("確認買", "(()=>{const b=[...document.querySelectorAll('[aria-modal=true] button, .nb-layer button, .mini-layer button')].filter(e=>e.offsetParent&&/確|買/.test(e.textContent)).pop();if(!b)return false;b.click();return true})()", 3000); }
        if (!shut) await step("賣幾股", type(".bank-sv-n", 5), 600); if (!shut && await step("賣出", tap("▼ 賣出"), 1500)) { await m("銀行·賣出確認"); await B.run(tap("取消")); await B.run(tap("先不要")); await sleep(800); }
        if (await step("掛單", tap("掛單"), 1500)) await m("銀行·掛單");
      }
      for (const t of ["存貸與館債", "外匯"]) { await fresh("銀行"); if (await step(t, tap(t), 2500)) await m("銀行·" + t); }
    },
    地下小窗: async () => { // 找人、選佩佩、規矩開著時，視窗 1200 → 820 → 1200：單子要還在，關掉再按要打得開（12-23 的卡住）
      await crate(); const wid = async w => { await B.send("Emulation.setDeviceMetricsOverride", { width: w, height: 900, deviceScaleFactor: 1, mobile: false }); await sleep(4000); };
      for (const [name, btn, box] of [["找人", ".crate-ask", ".crate-asks"], ["選佩佩", ".crate-crew", ".crate-pickv"], ["規矩", ".crate-rules", ".crate-rl"]]) {
        const has = () => B.run(`!!document.querySelector('${box}')`), openIt = () => B.run(`(document.querySelector('${btn}')||{click(){}}).click()`);
        await wid(1200); await openIt(); await sleep(1500); check(name + "：打得開", await has());
        await wid(820); check(name + "：變窄以後單子還在", await has()); await wid(1200); check(name + "：變回寬的單子還在", await has());
        if (name === "選佩佩") await B.run("(()=>{if(document.querySelector('.crate-pick-go.lock'))document.querySelector('.crate-pick-top .crate-swap')?.click()})()"), await sleep(600);
        await B.run(`(()=>{const v=document.querySelector('${box}');const x=v&&v.querySelector('.crate-pick-go')||v&&[...v.querySelectorAll('button')].find(b=>/✕|×|好了|收起來|關|就帶/.test(b.textContent+(b.getAttribute('aria-label')||'')));if(x)x.click();else if(v)v.click()})()`); await sleep(1000);
        check(name + "：關得掉", !(await has())); await openIt(); await sleep(1500); check(name + "：關掉再按打得開", await has());
        await B.send("Page.reload", {}); await sleep(1500); await B.until("window.__qaReady&&window.__crate&&!__crate.busy", 90000); await sleep(1000);
      }
      await wid(1440);
    },
    地下多人: async () => { // 瀏覽器是隊員（甲）；隊長（乙）不開瀏覽器，直接叫伺服器
      await crate();
      await step("給道具", "(async()=>{const at=k=>performance.getEntriesByType('resource').map(e=>e.name).find(x=>x.includes(k)),u=await import(at('src/core/ui_core.js')),it=await import(at('shared/cellar/items.js'));u.P.cellar.floorsDone[1]=u.P.cellar.floorsDone[1]||'2026-12-01';for(let i=0;i<3;i++){it.pocketGain(u.P,'cocoa');it.pocketGain(u.P,'crib')}u.persistNow();await __qa.NET.flush();return true})()", 2000);
      const lib = require("../dev/emu/emu_lib.cjs"), u = await lib.asUser(SET, "乙"), rt = (p, method = "GET", body) => fetch(`http://127.0.0.1:${lib.ports(SET).rtdb}/${p}.json?ns=demo-pepe4`, { method, headers: { Authorization: "Bearer owner" }, body: body === undefined ? undefined : J(body) }).then(r => r.json());
      const online = () => rt("status/" + u.uid, "PUT", { state: "online", room: "cellar", nick: "乙", at: Date.now() });
      const call = async (fn, d) => { const r = await u.call(fn, d); if (r.error) throw new Error(fn + " " + r.error.message); return r.result || r; };
      await online(); const me = await B.run("__qa.me().id"), { pid } = await call("boardStep", { act: "open" });
      await call("invite", { to: me, kind: "board" }); await sleep(3000); await m("地下·邀請卡", CARD);
      // 量完那張卡，慢的機器上 60 秒的邀請已經快過期，按接受伺服器會回「邀請過期了」（12-28）。婉拒掉、重邀一張，馬上接
      await B.run(tap("婉拒", ".inv-card")); await sleep(1500);
      // 婉拒要等伺服器收到才算（剛開的模擬器第一次叫很慢）：還在就等一下再邀
      for (let k = 0; ; k++) { await online(); try { await call("invite", { to: me, kind: "board" }); break; } catch (e) { if (k >= 20 || !/已經邀請/.test(e.message)) throw e; await sleep(1000); } }
      await B.until("!!document.querySelector('.inv-card.inv-in')", 15000);
      await step("接受邀請", "(()=>{const b=[...document.querySelectorAll('.inv-card button')].find(x=>x.getBoundingClientRect().width>0&&/接受|好|去/.test(x.textContent));if(!b)return false;b.click();return true})()", 4000);
      check("接受邀請以後，隊員進了隊伍", await B.until("window.__crate&&!__crate.busy&&__crate.people.party", 30000)); await B.run(tap("知道了")); await sleep(600); await online(); await m("地下·隊員等出發");
      await step("準備好", tap("我準備好了"), 2500);
      await step("開找人", "(()=>{const e=document.querySelector('.crate-ask, .crate-who');if(!e)return false;e.click();return true})()", 2000);
      await m("地下·隊員開著找人"); await B.run("(()=>{if(!document.querySelector('.crate-asks'))document.querySelector('.crate-ask, .crate-who')?.click()})()"); await sleep(1000);
      check("隊長出發前，隊員的找人單子開著", await B.run("!!document.querySelector('.crate-asks')"));
      await online(); await call("partyAction", { pid, act: "pick", keys: [await B.run("__crate.team[0]")] }); // 鑰匙借甲的第壹隻（兩個假帳號的收藏是同一套）
      await call("partyAction", { pid, act: "ready", ready: true }); await sleep(1500); const go = await call("boardStep", { pid, act: "start" }); console.log("　隊長出發", J(go).slice(0, 100));
      if (!(await B.until("window.__board&&!__board.busy&&document.querySelector('.crate-scene')", 30000))) { missed.push("地下：隊員沒進場"); return; }
      await sleep(1000); await m("地下多人·棋盤");
      if (await step("說", tap("說"), 800)) { const T = "document.querySelector('.crate-talk')"; await B.run(T + ".setAttribute('data-only','1')"); await m("地下多人·短句"); /* 說的單子打開會蓋住旁邊的人，選了就收：只量那張單子 */ await B.run(T + ".removeAttribute('data-only')"); await step("壹起推", tap("壹起推"), 800); await m("地下多人·說完"); }
      if (await step("道具匣", "(()=>{const e=document.querySelector('.crate-act.k-item');if(!e)return false;e.click();return true})()", 1000)) { await B.run("document.querySelector('.crate-say-x')?.click()"); await sleep(500); await m("地下多人·道具匣"); } /* 敘述卡按 ✕ 就收掉，收掉再量（12-27） */
      const run = JSON.parse((await rt("boardRun/" + pid)).j); run.s.over = "win"; run.s.how = "find"; run.n++; run.ev = [];
      await rt("boardRun/" + pid, "PUT", { r: run.n, j: J(run) }); await rt(`parties/${pid}/phase`, "PUT", "done"); await sleep(8000);
      await m("地下多人·結果卡"); await step("回到地面", tap("回到地面"), 6000);
      await step("走完再按找人", "(()=>{const e=document.querySelector('.crate-ask, .crate-who');if(!e)return false;e.click();return true})()", 2000);
      check("走完回來，隊員再按「找人」打得開", await B.run("!!document.querySelector('.crate-asks')"));
      await m("地下多人·走完再找人", "(()=>{if(!document.querySelector('.crate-asks'))document.querySelector('.crate-ask, .crate-who')?.click()})()");
    },
    基金: async () => { // 館方基金：點第壹檔 → 打金額 → 申購小視窗；買到以後才有贖回
      await fresh("銀行"); if (!(await step("基金頁", tap("基金"), 2500))) return;
      await m("銀行·基金"); if (!(await step("挑壹檔", tap("佩佩館藏成長基金", "body"), 2000))) return;
      await m("銀行·基金·壹檔");
      await step("申購金額", type(".bk-in, input[inputmode=numeric]", 1000000), 800);
      if (await step("申購鈕", "(()=>{const b=[...document.querySelectorAll('button')].filter(e=>e.offsetParent&&!e.disabled&&/^申購 /.test(e.textContent.trim())).pop();if(!b)return false;b.click();return true})()", 2000)) { await m("銀行·申購小視窗"); await B.run(tap("取消")); await sleep(600); }
      if (await step("贖回分頁", tap("贖回"), 1200)) await m("銀行·贖回");
    },
    拍賣: async () => { // 先走完一場（只叫伺服器）；再量出價框、出價鈕、出過價以後、拿自己的畫去拍
      const W = require("./auction_walk.cjs"); await W.auctionWalk(SET, check); await W.shelfRaceWalk(SET, check); await W.npcCryWalk(SET, check); await W.npcLotWalk(SET, check); await W.reopenWalk(SET, check); await W.bookWalk(SET, check); await W.unlockWalk(SET, check); await seedLots(true);
      await fresh(""); await B.run("__qa.go('gallery',{tab:'auction'},{action:false})"); await sleep(4000);
      if (!(await B.until("!!document.querySelector('.gal-auction .gal-lot')", 60000))) { missed.push("拍賣：沒有看到場次"); fs.mkdirSync(OUT, { recursive: true }); await B.shot(path.join(OUT, "沒走到_拍賣.png")); return; }
      await B.run("[...document.querySelectorAll('.nb-x, .mini-x')].filter(e=>e.getBoundingClientRect().width).forEach(e=>e.click())"); await sleep(800); // 第一次進館的簽到卡
      await m("拍賣·場次");
      // 頁面開著不動，乙在別的地方喊：畫面要自己換成乙（伺服器寫 auctionLive，畫面聽到才重讀）
      const Y = await require("../dev/emu/emu_lib.cjs").asUser(SET, "乙"), yell = async (id, amt) => { const r = await Y.call("art", { act: "bid", id, amt, pub: true }), x = r.result || {}; if (!x.ok) console.log("　　乙喊不成：" + J(x.reason || r.error)); return !!x.ok; };
      const seen = (who, amt) => B.until(`[...document.querySelectorAll('.gc-now')].some(e=>e.querySelector('b').textContent===${J(amt)}&&e.querySelector('span').textContent.replace(/(喊的|超過你了)$/,'')===${J(who)})`, 15000);
      check("拍賣：頁面開著，乙一喊，畫面自己換成乙", (await yell("h~qa2", 1323000)) && !!(await seen("乙", "132.3 萬")));
      if (await step("出價", "(()=>{const b=[...document.querySelectorAll('.gc-main')].find(e=>e.offsetParent&&!e.disabled);if(!b)return false;b.scrollIntoView({block:'center'});b.click();return true})()", 3000)) { check("出價有成功", await B.run("!!document.querySelector('.gc-now.me')")); await m("拍賣·出過價");
        const CARD_BTN = "[...document.querySelectorAll('button')].find(e=>e.getBoundingClientRect().width>0&&e.textContent.trim()==='去看拍賣')"; // 這顆鈕只有提示卡上有；「超過你了」拍賣頁自己也會寫，不能拿來認
        await B.run("__qa.go('lobby')"); await sleep(1500); // 人在大廳，不在拍賣頁
        check("拍賣：人在大廳，被乙超過，跳提示卡", (await yell("h~qa1", 420000)) && !!(await B.until("!!(" + CARD_BTN + ")", 15000))); fs.mkdirSync(OUT, { recursive: true }); await B.shot(path.join(OUT, "看_拍賣·提示卡_d1440.png"));
        const BOX = "!!document.querySelector('.nb-layer')", box = await B.run("(()=>{const b=document.querySelector('.md-mail');if(b)b.click();return !!b})()") && !!(await B.until(BOX, 5000)); // 信箱開著的時候按提示卡
        check("拍賣：按提示卡的鈕，回到拍賣頁、最高是乙", (await B.run("(()=>{const b=" + CARD_BTN + ";if(!b)return false;b.click();return true})()")) && !!(await seen("乙", "42 萬"))); check("拍賣：信箱開著按提示卡，信箱有關掉", box && !(await B.run(BOX))); check("拍賣：被超過寫在那張卡上，上面沒有多壹塊", await B.run("!!document.querySelector('.gc-now.lost')&&!document.querySelector('.gal-auction > .gal-msg')")); await m("拍賣·被超過");
        // 乙兩場都已經最高，不能再喊；甲用另壹臺喊別幅，這壹頁壹樣整面重畫
        // 正在打金額，有人喊了畫面會重畫：打到壹半的字、焦點、游標都要在
        const INP = "document.querySelector('.gc-own input[data-lot=\"h~qa1\"]')";
        if (await step("自己打金額", "(()=>{const i=" + INP + ";if(!i)return false;i.closest('details').open=true;i.scrollIntoView({block:'center'});i.focus();i.select();return document.activeElement===i})()", 600)) {
          await B.send("Input.insertText", { text: "5000" }); await sleep(300); const X = await require("../dev/emu/emu_lib.cjs").asUser(SET, "甲"), got = !!((await X.call("art", { act: "bid", id: "h~qa2", amt: 1390000, pub: true })).result || {}).ok && !!(await seen("是你", "139 萬")); await B.send("Input.insertText", { text: "00" }); await sleep(300);
          const now = await B.run("(()=>{const i=" + INP + ";return i?i.value+'／'+(document.activeElement===i)+'／'+i.closest('details').open:'沒有這壹格'})()"); if (!got) console.log("　　畫面沒有重畫，這壹項不算");
          // 加價的鈕要按兩下：第壹下以後不理它，不能喊出去；第壹下以後別人先喊，再按也不能照舊的價錢喊
          const LOT = INP + ".closest('.gc-lot')", MORE = LOT + ".querySelector('.gc-more .btn')", one = () => B.run("(()=>{const b=" + MORE + ";b.scrollIntoView({block:'center'});b.click();return " + MORE + ".classList.contains('armed')})()"), top = () => B.run(LOT + ".querySelector('.gc-now').textContent"), armed = () => B.run("!!" + MORE + "&&" + MORE + ".classList.contains('armed')");
          const t0 = await top(), a1 = await one(); await B.shot(path.join(OUT, "看_拍賣·再按壹次_d1440.png")); await sleep(2700); check("喊價：加價按壹下，等兩秒，變回來、沒有喊出去", a1 && !(await armed()) && (await top()) === t0);
          const old = await B.run(MORE + ".querySelector('b').textContent"), a2 = await one(), Z = await require("../dev/emu/emu_lib.cjs").asUser(SET, "丙"), z = ((await Z.call("art", { act: "bid", id: "h~qa1", amt: 462000, pub: true })).result || {}); if (!z.ok) console.log("　　丙喊不成：" + J(z.reason || z));
          const saw = !!(await seen("丙", "46.2 萬")), a3 = await armed(); await sleep(1000); const a4 = await one(), t1 = await top(); await one().catch(() => 0); const MINE = "([...document.querySelectorAll('.gc-lot')].find(e=>/很長很長的畫名/.test(e.textContent))||document).querySelector('.gc-now.me b')"; await B.until("!!" + MINE, 15000); const me = await B.run("(" + MINE + "||{}).textContent||''");
          check("喊價：按壹下以後別人先喊，再按只是重新問壹次，不照舊的價錢喊（舊 " + old + "，喊出去 " + me + "）", a2 && z.ok && saw && !a3 && a4 && /46\.2 萬/.test(t1) && !!me && me !== old); check("喊價：打到壹半畫面重畫，字、焦點、游標都還在（" + now + "）", got && now === "500000／true／true"); } }
      if (await step("選自己的畫", "(()=>{const d=document.querySelector('.gal-sell');if(!d)return false;d.open=true;const s=d.querySelector('select');if(!s||s.options.length<2)return false;s.value=s.options[1].value;s.dispatchEvent(new Event('change',{bubbles:true}));return true})()", 1500)) { await m("拍賣·拿畫去拍", "(()=>{const d=document.querySelector('.gal-sell');if(d){d.open=true;d.scrollIntoView({block:'center'})}})()"); await narrow("拍賣·拿畫去拍", "(()=>{for(const d of document.querySelectorAll('.gal-sell,.gal-last'))d.open=true})()"); }
    },
    館藏名冊: async () => { // 真的買架上的壹幅（12-24）：丁買了，架上少壹幅、館友的多壹幅，戊看到的名冊寫著丁
      // 用自己的兩個帳號：跟「拍賣」同一台時，戊一天只能買兩幅的次數、丁收藏裡的記號才不會被前面的走法用掉（12-25）
      const made = require("../dev/child.cjs").spawnSync(process.execPath, [path.join(__dirname, "..", "dev", "qa", "qa_user.cjs"), "--set", String(SET), "--nick", "丁,戊", "--pepes", "8", "--chips", "50000000", "--born", "2026-01-01", "--extras"], { stdio: "inherit" });
      if (made.status !== 0) { missed.push("館藏名冊：建不出丁、戊兩個帳號"); return; }
      const lib = require("../dev/emu/emu_lib.cjs"), you = await lib.asUser(SET, "戊"), me = await lib.asUser(SET, "丁"), seen = async () => ((await you.call("art", { act: "catalog" })).result || {}).works || [], cash = async () => ((await me.call("art", { act: "quote" })).result || {}).chips;
      await fresh("", "丁"); await B.run("__qa.go('gallery',{tab:'book',cat:'buy'},{action:false})"); await sleep(3000);
      if (!(await B.until("!!document.querySelector('.gk-row')", 60000))) { missed.push("館藏名冊：沒有看到畫"); fs.mkdirSync(OUT, { recursive: true }); await B.shot(path.join(OUT, "沒走到_館藏名冊.png")); return; }
      await B.run("[...document.querySelectorAll('.nb-x, .mini-x')].filter(e=>e.getBoundingClientRect().width).forEach(e=>e.click())"); await known(); await sleep(800); await m("館藏名冊·買得到的");
      const BUY = "[...document.querySelectorAll('.gk-row')].find(r=>[...r.querySelectorAll('.gw-price button')].some(b=>!b.disabled&&/買下/.test(b.textContent)))", title = await B.run(`((${BUY}||document).querySelector('.gk-t b')||{}).textContent||''`);
      const cost = ((await seen()).find(w => w.title === title && w.where === "shelf") || {}).price, before = await cash();
      if (!(await step("買架上的畫", `(()=>{const r=${BUY};if(!r)return false;r.querySelector('.gw-price button').click();return true})()`, 4000))) return;
      check("名冊：買了以後，買得到的裡面沒有這幅了", await B.until(`![...document.querySelectorAll('.gk-row')].some(r=>r.querySelector('.gk-t b').textContent===${J(title)})`, 20000)); await m("館藏名冊·買完");
      const x = (await seen()).find(w => w.title === title && w.where === "player"); check(`名冊：戊看得到「${title}」在丁手上`, !!x && x.names.some(n => n.name === "丁") && x.history.some(h => h.how === "buy" && h.to === "丁"));
      const after = await cash(); check(`名冊：錢扣得對（${before} − ${cost} ＝ ${after}）`, cost > 0 && before - after === cost);
      await B.run("__qa.go('gallery',{tab:'book',cat:'mem'},{action:false})"); await sleep(2500); check("名冊：館友的裡面有丁", await B.run("[...document.querySelectorAll('.gk-tile b')].some(e=>e.textContent==='丁')")); await m("館藏名冊·館友的");
      if (await step("點丁", "(()=>{const b=[...document.querySelectorAll('.gk-tile')].find(e=>e.querySelector('b').textContent==='丁');if(!b)return false;b.click();return true})()", 1500)) check("名冊：丁那壹格裡有剛買的畫", await B.run(`[...document.querySelectorAll('.gk-t b')].some(e=>e.textContent===${J(title)})`));
      // 慢壹步：丁開著小卡，戊先買走，丁才按買下。丁不能扣錢，名冊要寫戊
      await B.run("__qa.go('gallery',{tab:'book',cat:'buy'},{action:false})"); await sleep(3000); const two = await B.run(`((${BUY}||document).querySelector('.gk-t b')||{}).textContent||''`), w2 = (await seen()).find(w => w.title === two && w.where === "shelf"), c1 = await cash();
      if (!w2 || !(await step("點開那幅", `(()=>{const r=${BUY};if(!r)return false;r.querySelector('.gk-open').click();return true})()`, 1200))) return;
      const fast = (await you.call("art", { act: "trade", op: "buy", id: w2.id })).result || {}; check("名冊：戊先買到", fast.ok === true); if (!fast.ok) console.log("　　" + fast.reason);
      await step("丁在小卡按買下", "(()=>{const b=document.querySelector('.gk-card .gw-price button');if(!b||b.disabled)return false;b.click();return true})()", 5000);
      check("名冊：慢壹步的沒有扣錢", (await cash()) === c1); check("名冊：小卡寫已賣給戊", await B.run("/已賣給 ?戊/.test((document.querySelector('.gk-card')||{}).textContent||'')"));
      // 我的收藏：看得到經過誰；丁賣回、戊買走以後，「以前是你的」標新，點開看過就拿掉（換頁回來也不會再標）
      const col = async () => { await fresh("", "丁"); await B.run("__qa.go('gallery',{tab:'collect'},{action:false})"); await B.until("!!document.querySelector('.gb-collect.on')", 20000); await B.until(`[...document.querySelectorAll('.gw .exhibit')].some(e=>(e.textContent||'').includes(${J(title)}))`, 20000); /* 買的那幅比存檔裡測試的那幅晚到：等它掛上去再點 */ await sleep(1500); await B.run(`(()=>{const e=[...document.querySelectorAll('.gw .exhibit')].find(e=>(e.textContent||'').includes(${J(title)}));if(e&&!e.classList.contains('on'))e.click()})()`); /* 已經選著的再按壹次會打開看畫 */ /* 先點真的買到的那幅：測試專用的那幅不在名冊裡，沒有經過 */ await B.until("!!document.querySelector('.gw-from, .gw-past')", 12000); await B.run("[...document.querySelectorAll('.nb-x, .mini-x')].filter(e=>e.getBoundingClientRect().width).forEach(e=>e.click())"); await sleep(1500); };
      await col(); check("收藏：寫得出經過誰（館方 → 你）", await B.run("/館方 → 你/.test((document.querySelector('.gw-from')||{}).textContent||'')")); check("收藏：自己買的不標新", await B.run("!document.querySelector('.gw .has-fresh')")); await m("我的收藏·經過誰");
      const s1 = (await me.call("art", { act: "trade", op: "sell", id: x.id })).result || {}, s2 = (await you.call("art", { act: "trade", op: "buy", id: x.id })).result || {}; check("收藏：丁賣回、戊買走", s1.ok === true && s2.ok === true); if (!s1.ok || !s2.ok) { console.log("　　" + (s1.reason || s2.reason)); return; }
      await col(); check("收藏：「以前是你的」標新，看板那張卡也標", await B.run("!!document.querySelector('.gw-past.has-fresh')&&!!document.querySelector('.gb-collect.has-fresh')"));
      if (!(await step("點以前是你的", "(()=>{const b=document.querySelector('.gw-past');if(!b)return false;b.click();return true})()", 1200))) return; check("收藏：列上寫最後發生什麼事", await B.run("/戊 跟館方買下/.test((document.querySelector('.gk-past')||{}).textContent||'')")); await m("我的收藏·以前是你的", "(()=>{if(!document.querySelector('.gk-past')){const b=document.querySelector('.gw-past');if(b)b.click()}})()");
      await step("點那幅", `(()=>{const b=[...document.querySelectorAll('.gk-past .gk-open')].find(e=>e.querySelector('.gk-t b').textContent.startsWith(${J(title)}));if(!b)return false;b.click();return true})()`, 1200);
      check("收藏：經過寫著戊買下", await B.run("/戊 跟館方買下/.test((document.querySelector('.gk-card')||{}).textContent||'')")); check("收藏：看過就不標了", await B.run("!document.querySelector('.gw-past.has-fresh')&&!document.querySelector('.gb-collect.has-fresh')")); await sleep(3000);
      await col(); check("收藏：重開也不會再標", await B.run("!!document.querySelector('.gw-past')&&!document.querySelector('.gw-past.has-fresh')"));
      await B.run("document.querySelector('.mini-layer')&&document.querySelector('.mini-layer').remove()"); check("名冊：架上那壹列也拿掉了", await B.until(`![...document.querySelectorAll('.gk-row')].some(r=>r.querySelector('.gk-t b').textContent===${J(two)})`, 15000));
    },
    送佩佩: async () => { // 館長室 → 選館友 → 大格子選壹隻 → 真的送給乙：收藏要少壹隻，底下要寫寄出去了
      const lib = require("../dev/emu/emu_lib.cjs"), you = await lib.asUser(SET, "乙"); // 乙沒開過瀏覽器，館友名單沒有他：在模擬器補一筆離線的狀態
      await fetch(`http://127.0.0.1:${lib.ports(SET).rtdb}/status/${you.uid}.json?ns=demo-pepe4`, { method: "PUT", headers: { Authorization: "Bearer owner" }, body: J({ nick: "乙", state: "offline", at: Date.now() }) });
      await fresh(""); await B.run("__qa.go('office')"); await sleep(1500);
      if (!(await step("送館友", tap("送館友"), 1200)) || !(await step("選館友", tap("選館友，送佩佩"), 1500))) return;
      if (!(await step("選乙", "(()=>{const b=[...document.querySelectorAll('.nf-pickcard')].find(e=>e.querySelector('.nf-nick').textContent==='乙');if(!b)return false;b.click();return true})()", 1500))) return;
      check("選館友的框關掉了", !(await B.run("!!document.querySelector('.nb-layer')")));
      const n = () => B.run("+(((document.querySelector('.pg-card .seg-btn')||{}).textContent||'').match(/\\d+/)||[0])[0]"), was = await n();
      if (!(await step("選壹隻", "(()=>{const b=document.querySelector('.pg-card .strip-item:not(:has(.used))');if(!b)return false;b.click();return true})()", 800))) return;
      // 每種大小都重新選一次：「在地下會什麼」收不收起來，是選的那一刻看視窗決定的。電腦大小選好再縮成手機，量到的是手機上不會有的樣子（12-25）
      await m("送佩佩·選好了", "(()=>{const l=()=>[...document.querySelectorAll('.pg-card .strip-item')],i=l().findIndex(e=>e.classList.contains('on'));if(i<0)throw new Error('沒有選著的');l()[i].click();l()[i].click();if(!document.querySelector('.gf-sel'))throw new Error('重新選沒選到')})()"); const last = await B.run("/最後壹隻/.test((document.querySelector('.gf-sel')||{}).textContent||'')");
      await step("送", tap("送給"), 6000);
      check("寄出去了", await B.run("/寄出去了/.test((document.querySelector('.gf-hint')||{}).textContent||'')"));
      const now = await n(); check(`收藏少了（${was} → ${now}，${last ? "最後壹隻" : "還有同樣的"}）`, last ? now === was - 1 : now === was);
    },
    邀請和信: async () => {
      await fresh("");
      const u = await require("../dev/emu/emu_lib.cjs").asUser(SET, "乙"); // 第二個人不開瀏覽器，直接叫伺服器
      const me = await B.run("__qa.me().id"), r = await u.call("invite", { to: me, kind: "board" });
      console.log("　乙邀請甲", J(r).slice(0, 160)); await sleep(4000); await m("大廳·邀請卡", CARD);
      await B.run(tap("婉拒", ".inv-card")); await sleep(1000);
      if (await step("選單", tap("選單"), 1200)) { await m("選單"); if (await step("信箱", tap("信箱"), 1500)) await m("信箱"); }
      await fresh("融合"); await m("fusion"); /* 跟不用登入那組同一個畫面名字，舊問題清單才對得上 */
    },
    改大小館內: async () => {
      // 畫廊：牆上的畫放大，開著改大小，再關掉
      await desk(); await fresh(""); await B.run("__qa.go('gallery',{tab:'main'},{action:false})"); await sleep(3000); await known(); await sleep(500);
      if (await step("畫放大", press("#room [data-pic]:not(.locked):not(:has(.ex-san)) .frame"), 2500)) { await grow("畫放大", ".focus-layer", ".focus-layer"); await sleep(600); if (await step("畫放大·關", press(".focus-actions .btn"), 2500)) check("畫放大：改完大小關得掉", !(await has(".focus-layer"))); }
      // 圖鑑室：放一隻傳說級的進收藏，看閃卡（手機寬度是另外開一張大的；電腦直接看右邊那張）
      await desk(); await fresh(""); const seeded = await B.run("(async()=>{const at=k=>performance.getEntriesByType('resource').map(e=>e.name).find(x=>x.includes(k)),u=await import(at('src/core/ui_core.js')),L=await import(at('shared/core/logic.js')),R=await import(at('src/rooms/ui_rooms_collect.js'));const p={稀有度:'傳說級稀有',心情:'開心',顏色:'綠',帽子:'巫師帽',姿勢:'站著'},k=L.pepeKey(p);u.P.pepes[k]=u.P.pepes[k]||{n:1};u.go('codex',{},{action:false});await new Promise(r=>setTimeout(r,1500));R.showCodexCell(document.querySelector('.cx-detail'),p);return true})()"); check("閃卡：圖鑑裡放得進去", !!seeded); await sleep(1500); await known();
      await B.send("Emulation.setDeviceMetricsOverride", { width: 375, height: 740, deviceScaleFactor: 1, mobile: true }); await sleep(2500);
      if (!(await has(".foil-open"))) { await B.run("(async()=>{const at=k=>performance.getEntriesByType('resource').map(e=>e.name).find(x=>x.includes(k)),L=await import(at('shared/core/logic.js')),R=await import(at('src/rooms/ui_rooms_collect.js'));R.showCodexCell(document.querySelector('.cx-detail'),{稀有度:'傳說級稀有',心情:'開心',顏色:'綠',帽子:'巫師帽',姿勢:'站著'})})()"); await sleep(1000); }
      await sleep(3000); await B.run("[...document.querySelectorAll('.nb-x')].filter(e=>e.getBoundingClientRect().width>0).forEach(e=>e.click())"); await sleep(800); // 公佈欄晚幾秒才自己跳；程式按得穿它，閃卡會開在它底下
      if (await step("看閃卡", press(".foil-open"), 2000)) { await grow("閃卡", ".foil-layer"); await sleep(600); if (await step("閃卡·好了", tap("好了", ".foil-layer"), 1200)) check("閃卡：改完大小關得掉", !(await has(".foil-layer"))); }
      // 銀行：打好股數、開著確認框改大小，再真的買
      await desk(); await fresh("銀行"); await known(); if (await step("股票頁籤", tap("股票"), 2500)) {
        const shut = await B.run("[...document.querySelectorAll('.bank-stk, .bank-page, #room')].some(e=>/停盤中/.test(e.textContent))"), CONFIRM = "[aria-modal=true], .nb-layer .mini-card, .mini-layer";
        if (shut) console.log("　停盤中（23:30～05:00）：買進按不下去，只改大小看股票頁");
        else if ((await step("買幾股", type(".bank-sv-n", 10), 600)) && (await step("買進", tap("▲ 買進"), 1500))) { await grow("買股票確認框", CONFIRM); const yes = "(()=>{const b=[...document.querySelectorAll('[aria-modal=true] button, .nb-layer button, .mini-layer button')].filter(e=>e.offsetParent&&/確|買/.test(e.textContent)).pop();if(!b)return false;b.click();return true})()"; if (await step("確認買", yes, 3500)) check("買股票：改完大小按得到確認、框收掉", !(await has(".mini-layer"))); }
        await grow("股票頁", ".bank-sv-n, .bank-stk, .bank-page");
        // 對照：同樣寬度重新打開量一次。這裡也有的＝本來就這樣，不是改大小弄壞的
        await B.send("Emulation.setDeviceMetricsOverride", { width: 820, height: 850, deviceScaleFactor: 1, mobile: false }); await fresh("銀行"); await known(); if (await step("重開·股票頁籤", tap("股票"), 2500)) await measure(B, "股票頁·重新打開", rows, { out: OUT, sizes: ["w820"], back: [820, 850, 0] }); await B.shot(path.join(OUT, "改_股票頁_重新打開820.png"));
      }
    },
    改大小賭場: async () => {
      // 每一桌：坐下（或下一注）→ 開著改大小 → 做完、離開
      const enter = async game => { await desk(); await fresh("賭場"); await B.until("!!document.querySelector('#casBet, .bj-nav')", 30000); await sleep(1500); await known(); if (game) { await step(game + "·選桌", tap(game, ".bj-nav"), 2000); await known(); await sleep(800); await known(); } };
      const leave = async name => { await B.run(tap("回賭場")); await sleep(1500); await B.run("[...document.querySelectorAll('.nb-x')].filter(e=>e.getBoundingClientRect().width>0).reverse().forEach(e=>e.click())"); await sleep(2000); check(name + "：改完大小離得開賭場", !(await has(".nb-casino"))); };
      await enter(); if ((await step("21 點下注", type("input[aria-label='下注的籌碼']", 1000), 500)) && (await step("發牌", tap("發牌"), 3500))) { await known(); await grow("21點打到一半", ".nb-casino .blackjack"); check("21點：改完大小，停牌按得到", await B.run(tap("停牌"))); check("21點：改完大小，這一手走得完", await B.until("!!document.querySelector('#casBet, input[aria-label=\"下注的籌碼\"]')", 20000)); await leave("21點"); }
      await enter("轉盤"); await grow("轉盤", ".nb-casino .cas-body"); await leave("轉盤");
      if (!require("../../test/load_shared.cjs").load().NUM.casino.race.on) { await enter("差壹畫"); await grow("差壹畫", ".nb-casino .cas-body"); await leave("差壹畫"); } // 開關打開就換成佩佩賽跑了
      await enter("德州"); if (await step("德州·坐下", tap("坐下", ".nb-casino"), 4000)) { await known(); await grow("德州坐著等人", ".nb-casino .seats-leave"); if (await step("德州·離桌", press(".seats-leave"), 3000)) { await B.run(tap("離桌")); await sleep(1500); check("德州：改完大小離得了桌", !(await B.run("[...document.querySelectorAll('.seats-leave')].some(e=>e.textContent.trim()==='離桌')"))); } } await leave("德州");
    },
  };
  try {
    for (const [g, f] of Object.entries(FLOWS)) if (want(g)) { try { await f(); } catch (e) { console.log(g, "出錯", e.message); missed.push(g + "：" + e.message); } await login("甲"); /* 下一組有直接開網址的，換回甲 */ }
  } finally {
    report(rows); console.log("\n沒走到：", missed.join("、") || "無"); console.log("沒過：", failed.join("、") || "無"); if (failed.length || missed.length) process.exitCode = 1; for (const x of missed) console.log("✗ 沒走到：" + x); for (const x of failed) console.log("✗ 沒過：" + x); fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, "rows.json"), J(rows));
    B.close(); setTimeout(() => process.exit(), 400);
  }
})();
