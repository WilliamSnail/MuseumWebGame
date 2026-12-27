// 三個館友：德州坐在桌上的人（不是開桌的）也能邀進同一桌、館友小卡的邀請鈕、滿桌時再邀誰都不會被動到。
// 跑法：npm run cloud -- mid --screens 腳本:holdem_invite3 --photos 資料夾
"use strict";
const { walk, screen, doc, rt, log, ck, sleep, BASE } = require("./lib.cjs");

walk(async () => {
  const till = async (f, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await sleep(300); } return false; };
  const q = s => `document.querySelector(${JSON.stringify(s)})`;
  const cards = `[...document.querySelectorAll(".inv-card.inv-in:not(.inv-note)")]`;
  const card = `${cards}.find(e => e.offsetParent || e.getClientRects().length)`;
  const cardBtn = t => `[...(${card})?.querySelectorAll("button") || []].find(b => b.textContent.trim() === ${JSON.stringify(t)})`;
  const row = nick => `[...document.querySelectorAll(".cas-ni-list li")].find(l => l.textContent.includes(${JSON.stringify(nick)}))`;
  const rowBtn = nick => `(${row(nick)})?.querySelector("button")`;
  const empty = `[...document.querySelectorAll(".seats-empty")].find(e => e.offsetParent)`;
  const seated = `document.querySelector(".hd-board") || document.querySelector(".hdg")`;
  const words = X => X.B.run(`[...document.querySelectorAll(".toast, .toasts, .fx-toasts, .inv-card")].map(e => e.innerText).join("／").replace(/\\s+/g, " ").slice(0, 300)`);
  const lobby = async X => {
    await rt("status/" + X.uid, "PUT", { nick: X.nick, state: "online", room: "lobby", at: Date.now() });
    await X.B.goto(`${BASE}/?user=${encodeURIComponent(X.nick)}`);
    await X.until(`window.__qa || ${X.btn("/^自由模式/")} || ${X.btn("/^繼續參觀/")} || ${X.btn("/^登入$/")}`, "開頁", 120000);
    if (await X.has(X.btn("/^登入$/"))) await X.tap("/^登入$/", "登入");
    await sleep(2500); await X.until(`window.__qa`, "登入好了", 120000);
    for (const re of ["/^繼續參觀/", "/^自由模式/"]) if (await X.has(X.btn(re))) { await X.tap(re, "進館"); break; }
    await sleep(2500); await X.clear(4);
  };
  const tidy = async X => { if (await X.has(q(".hdg"))) { await X.press(`document.querySelector(".hdg button")`, "收下"); await sleep(900); } if (await X.has(X.btn("/^看懂了/"))) await X.tap("/^看懂了/", "看懂了"); await X.clear(4); };
  const errs = async X => JSON.parse(await X.B.run("JSON.stringify((window.__errs || []).filter(m => !/^ResizeObserver/.test(m)).slice(0, 2))"));
  const ONLY = []; // 只想補跑幾段時寫開頭幾個字
  const section = async (name, f) => { if (ONLY.length && !ONLY.some(x => name.startsWith(x))) return; log("—— " + name); try { await f(); } catch (e) { ck(name + "：走完", false, e.message); for (const X of all) await X.shot("卡住_" + name.slice(0, 6)).catch(() => {}); } };
  const pidOf = X => rt("partyOf/" + X.uid);
  const members = async pid => Object.keys(((await rt("parties/" + pid)) || {}).members || {});
  const table = pid => doc("casinoHoldem/" + pid).catch(() => null);
  // 桌上每個人的籌碼＋這手已經放進去的
  const money = (t, uid) => { const s = t && t.seats && t.seats[uid]; return s ? { stack: s.stack, bet: s.put || 0 } : null; };

  const A = await screen("甲牌手", 1366, 650), B = await screen("乙牌手", 1366, 650), C = await screen("丙牌手", 375, 740), all = [A, B, C];
  const inviteFromSeat = async (X, to) => {
    for (let i = 0; i < 3; i++) {
      if (!(await X.has(row(to.nick)))) { await X.press(empty, "空位邀人"); await till(() => X.has(row(to.nick)), 15000); }
      await X.press(rowBtn(to.nick), "邀請同桌");
      if (await till(() => to.has(card), 10000)) return true;
      log("邀", to.nick, "沒看到卡｜", await words(X));
    }
    return false;
  };
  const closeSheet = async X => { const b = `[...document.querySelectorAll(".cas-npcinv button")].find(e => e.textContent.trim() === "關起來")`; if (await X.has(b)) await X.press(b, "關起來"); };
  const openCard = async (X, to) => { // 大廳 → 全部館友 → 那一位的小卡
    await X.press(`[...document.querySelectorAll(".lf-all, .lf-chip")].find(e => e.offsetParent) || [...document.querySelectorAll("button")].find(e => e.offsetParent && /位在線/.test(e.textContent))`, "全部館友");
    const it = `[...document.querySelectorAll(".nf-card")].find(e => e.textContent.includes(${JSON.stringify(to.nick)}))`;
    await X.until(it, "館友名單");
    return { it, acts: await X.B.run(`[...(${it}).querySelectorAll(".nf-acts button")].map(b => b.textContent.trim()).join("｜")`) };
  };
  let pid = null;

  await section("0 甲開桌、邀乙上桌", async () => {
    await A.casino("德州"); await A.tap("/^坐下開桌/", "坐下開桌"); await A.until(seated, "坐好"); await sleep(1500); await tidy(A);
    pid = await pidOf(A);
    await lobby(B); await sleep(1500);
    ck("甲邀乙收到卡", await inviteFromSeat(A, B)); await closeSheet(A);
    await B.press(cardBtn("接受"), "接受");
    await B.until(`${seated} || ${B.btn("/^坐下/")}`, "乙進到牌桌", 40000); await sleep(1000); await tidy(B);
    if (await B.has(B.btn("/^坐下/"))) { await B.tap("/^坐下/", "坐下"); await sleep(1500); await tidy(B); }
    ck("乙在甲那一桌", (await pidOf(B)) === pid);
  });

  await section("1 乙（不是開桌的）邀丙，乙打牌中", async () => {
    // 等兩個人都在一手牌裡
    const mid = await till(async () => { const t = await table(pid); if (t && t.phase === "play") return true; const b = [A, B].map(X => X.btn("/^(開始|下一手|發牌)/")); for (const [i, X] of [A, B].entries()) if (await X.has(b[i])) { await X.press(b[i], "下一手"); break; } return false; }, 45000);
    const t0 = await table(pid);
    log("乙邀的時候牌桌", mid ? "在打牌" : "沒在打牌", t0 && t0.phase, t0 && t0.hand);
    await lobby(C); await sleep(1500);
    ck("乙邀丙收到卡（乙打牌中）", await inviteFromSeat(B, C)); await closeSheet(B);
    await C.shot("1_丙收到卡");
    const before = await table(pid), was = [A, B].map(X => money(before, X.uid));
    await C.press(cardBtn("接受"), "接受");
    await C.until(`${seated} || ${C.btn("/^坐下/")}`, "丙進到牌桌", 40000); await sleep(1500);
    const after = await table(pid), now = [A, B].map(X => money(after, X.uid));
    ck("丙進了同一桌", (await pidOf(C)) === pid);
    ck("三個人都在隊伍裡", (await members(pid)).length === 3, (await members(pid)).length + " 人");
    ck("乙沒被拉下桌", (await pidOf(B)) === pid && (await B.has(q(".hd-board"))) && !!money(after, B.uid));
    ck("甲也沒被動到", (await pidOf(A)) === pid && !!money(after, A.uid));
    if (before && after && before.hand === after.hand) {
      ck("同一手牌沒重來、籌碼沒變（剩的＋放進去的）", [0, 1].every(i => was[i] && now[i] && was[i].stack + was[i].bet === now[i].stack + now[i].bet), JSON.stringify({ was, now }));
    } else log("接受前後換了一手：", before && before.hand, after && after.hand, JSON.stringify({ was, now }));
    await tidy(C); if (await C.has(C.btn("/^坐下/"))) { await C.tap("/^坐下/", "坐下"); await sleep(1500); await tidy(C); }
    await A.shot("1_甲桌面"); await B.shot("1_乙桌面"); await C.shot("1_丙桌面");
    ck("丙看得到牌桌", await C.has(seated));
  });

  await section("2 館友小卡", async () => {
    // 甲、乙坐在桌上（框關著也算），丙離桌回大廳
    if (await C.has(C.btn("/^離桌/"))) { await C.tap("/^離桌/", "離桌"); await sleep(1500); if (await C.has(C.btn("/^(確定|離開)/"))) await C.tap("/^(確定|離開)/", "確定"); }
    await till(async () => !(await pidOf(C)), 15000);
    await lobby(C); await sleep(1500);
    let c = await openCard(C, A);
    ck("沒坐在德州桌上：小卡沒有「邀請同桌打德州」", !/邀請同桌打德州/.test(c.acts), c.acts);
    ck("小卡有「邀請壹起看賽馬」", /邀請壹起看賽馬/.test(c.acts), c.acts); await C.shot("2_沒坐桌_小卡");
    await lobby(B); await sleep(2500);
    c = await openCard(B, C);
    ck("坐在德州桌上（框關著）：小卡有「邀請同桌打德州」", /邀請同桌打德州/.test(c.acts), c.acts); await B.shot("2_坐桌_小卡");
    await B.press(`[...(${c.it}).querySelectorAll(".nf-acts button")].find(b => /看賽馬/.test(b.textContent))`, "邀請壹起看賽馬");
    ck("小卡的賽馬邀請按得出去", await till(() => C.has(card)) && await C.has(`/壹起看賽馬/.test((${card}).textContent)`), await words(B));
    if (await C.has(card)) await C.press(cardBtn("婉拒"), "婉拒");
    await sleep(1500); await B.B.run(`${cards}.forEach(c => c.remove())`);
    await lobby(B); await sleep(2500);
    c = await openCard(B, C);
    await B.press(`[...(${c.it}).querySelectorAll(".nf-acts button")].find(b => /打德州/.test(b.textContent))`, "邀請同桌打德州");
    ck("小卡的德州邀請按得出去", await till(() => C.has(card)) && await C.has(`/德州/.test((${card}).textContent)`), await words(B));
    if (await C.has(card)) { await C.press(cardBtn("婉拒"), "婉拒"); await sleep(1500); }
  });

  await section("3 滿桌時再邀", async () => {
    const before = await rt("parties/" + pid), inParty = (await members(pid)).length;
    // 用假館友把隊伍佔滿（德州的旅客只在牌桌上、不算在隊伍裡，館友坐下會讓位）
    for (let i = inParty; i < 6; i++) await rt(`parties/${pid}/members/fake${i}`, "PUT", { nick: "假館友" + i, ready: false, joinedAt: Date.now() });
    // 丙自己開一桌：滿桌的邀請按了接受，丙不能被拉下自己的桌
    await C.casino("德州"); if (!(await C.has(seated))) { await C.tap("/^坐下開桌/", "坐下開桌"); await C.until(seated, "丙開桌"); }
    await sleep(1500); await tidy(C);
    const own = await pidOf(C); ck("丙坐在自己開的桌", !!own && own !== pid);
    const t0 = await table(own), m0 = money(t0, C.uid);
    const r = await A.call("invite", { to: C.uid, kind: "holdem" }).catch(e => ({ ok: false, reason: e.message }));
    log("滿桌時邀：", JSON.stringify(r).slice(0, 200), "｜甲看到", await words(A));
    if (await till(() => C.has(card), 10000)) {
      await C.press(cardBtn("接受"), "接受"); await sleep(4000);
      const said = await words(C);
      ck("滿桌：丙看得到原因", /滿/.test(said), said);
      await C.shot("3_丙接受滿桌");
    } else ck("滿桌：邀的時候就說原因", /滿/.test(JSON.stringify(r)), JSON.stringify(r).slice(0, 200));
    ck("滿桌：丙還在自己的桌", (await pidOf(C)) === own, `原本 ${own}、現在 ${await pidOf(C)}`);
    const m1 = money(await table(own), C.uid);
    ck("滿桌：丙的籌碼沒變", !!m0 === !!m1 && (!m0 || m0.stack + m0.bet === m1.stack + m1.bet), JSON.stringify({ m0, m1 }));
    ck("滿桌：原來那桌的人沒變", JSON.stringify((await members(pid)).sort()) === JSON.stringify(Object.keys(before.members).concat(Array.from({ length: 6 - inParty }, (_, i) => "fake" + (i + inParty))).sort()) && (await pidOf(A)) === pid && (await pidOf(B)) === pid);
    for (let i = inParty; i < 6; i++) await rt(`parties/${pid}/members/fake${i}`, "DELETE");
  });

  for (const X of all) { const e = await errs(X).catch(() => []); ck(X.nick + " 走完沒有網頁錯誤", !e.length, e.join("｜")); }
});
