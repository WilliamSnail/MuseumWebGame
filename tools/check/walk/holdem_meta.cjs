// 元宇宙眼鏡（決定 0288）兩人實打：精品部買、牌桌問、對手看得到什麼、擋不擋得住、傳統版。電腦和手機直拿各一個畫面。
// 要 NUM.casino.holdem.items.meta 的 on、sell 是 true 才跑得起來。
"use strict";
const { walk, screen, godTable, doc, save, rt, log, ck, sleep } = require("./lib.cjs");

walk(async () => {
  const A = await screen("鏡甲", 1366, 650), B = await screen("鏡乙", 360, 640);
  const st = async X => { const w = await X.wallet(); return { chips: w.chips, meta: (w.hdi || {}).meta || 0, buy: (w.hdi || {}).metaBuy, day: (w.hdi || {}).metaDay || null }; };
  const card = X => X.B.run(`(() => { const c = document.querySelector('.dn-card[data-food="tk-meta"]'); if (!c) return null; c.scrollIntoView({ block: "center" }); return c.innerText.replace(/\\s+/g, " "); })()`);
  const shop = async X => { await X.casino("精品部"); await X.B.run(`[...document.querySelectorAll(".dn-tab")].find(b => b.textContent === "牌桌用的")?.click()`); await sleep(900); };
  const buyBtn = `document.querySelector('.dn-card[data-food="tk-meta"] .dn-buy')`;

  // ---------- 1 精品部買 ----------
  for (const X of [A, B]) {
    await X.setWallet(w => { w.hdi = {}; }); await shop(X); const s0 = await st(X);
    await card(X); await sleep(600); await X.shot("01_精品部");
    await X.press(buyBtn, "買"); await sleep(300); await X.shot("02_確定嗎");
    ck(X.nick + " 按一下不扣錢", (await st(X)).chips === s0.chips);
    await X.press(buyBtn, "確定"); await sleep(6000); const s1 = await st(X); await card(X); await X.shot("03_買到");
    ck(X.nick + " 照價扣一次、拿到", s0.chips - s1.chips === 300000 && s1.meta === 1);
    const again = await X.call("casino", { act: "metaBuy", id: s1.buy }); ck(X.nick + " 同一下重送：不多扣", (await st(X)).chips === s1.chips && again.ok !== false, again.reason);
    const two = await X.call("casino", { act: "metaBuy", id: "other-" + X.nick }); ck(X.nick + " 第二次買不到", two.ok === false && (await st(X)).chips === s1.chips, two.reason);
    await shop(X); const t = await card(X); await X.shot("04_重新整理"); ck(X.nick + " 重新整理後還在", /你有了/.test(t || "") && !(await X.has(buyBtn)));
  }
  await A.setWallet(w => { delete w.hdi.meta; delete w.hdi.metaBuy; }); const r0 = await st(A);
  await Promise.all([1, 2, 3, 4].map(i => A.call("casino", { act: "metaBuy", id: "race" + i }))); const r1 = await st(A);
  ck("同一瞬間送四次只扣一次", r0.chips - r1.chips === 300000 && r1.meta === 1, `扣 ${r0.chips - r1.chips}`);
  await A.setWallet(w => { delete w.hdi.meta; delete w.hdi.metaBuy; w.chips = 100; });
  const poor = await A.call("casino", { act: "metaBuy", id: "poor" }); ck("籌碼不夠買不到、不扣", poor.ok === false && (await st(A)).chips === 100, poor.reason);
  await shop(A); await card(A); await A.shot("05_籌碼不夠");
  await A.setWallet(w => { w.hdi.meta = 1; w.chips = 5000000; });

  // ---------- 2 牌桌 ----------
  await A.setWallet(w => { w.hdi = { meta: 1 }; }); await B.setWallet(w => { w.hdi = { meta: 1 }; });
  let pid = await godTable(A, B);
  const H = (X, d) => X.call("casinoHoldem", Object.assign({ pid }, d));
  const view = async X => (await H(X, { act: "tick" })).view || {};
  const other = X => (X === A ? B : A);
  const who = v => (v.toAct === A.uid ? A : v.toAct === B.uid ? B : null);
  const passive = async (X, v) => H(X, { act: "act", a: v.toAct === X.uid && (v.curBet - (v.seats.find(s => s.me) || {}).bet) > 0 ? "call" : "check" });
  // 走到「輪到 X」；fresh＝要新的一手
  const turn = async (X, after = 0) => {
    for (let i = 0; i < 90; i++) {
      const v = await view(X);
      if (v.phase === "play" && v.hand > after && v.toAct === X.uid) return v;
      const Y = v.phase === "play" && who(v); if (Y) await passive(Y, await view(Y)); else await sleep(1500);
    }
    throw new Error("等不到輪到 " + X.nick);
  };
  const finish = async () => { for (let i = 0; i < 40; i++) { const v = await view(A); if (v.phase !== "play") return v; const Y = who(v); if (Y) await passive(Y, await view(Y)); else await sleep(1000); } throw new Error("這手打不完"); };
  const item = `document.querySelector(".hdi-item.meta")`;
  const leak = o => /"wrong"/.test(JSON.stringify(o || {}));
  const openCard = async X => {
    await X.until(`${item} && !${item}.classList.contains("off")`, "眼鏡那一格", 30000);
    if (await X.has(X.btn("/^看懂了/"))) await X.tap("/^看懂了/", "看懂了");
    await sleep(900); /* 那一格剛從後悔換成眼鏡的 0.6 秒故意不吃點擊 */ await X.press(item, "元宇宙眼鏡");
    for (let i = 0; i < 12 && !(await X.has(`document.querySelector(".hdm-card")`)); i++) await sleep(250);
    if (!(await X.has(`document.querySelector(".hdm-card")`))) { log("　小卡沒出來：", await X.B.run(`JSON.stringify({ item: ${item} && ${item}.outerHTML.slice(0, 160), card: [...document.querySelectorAll('[class*=hdi-card]')].map(e => e.className), turn: (document.body.innerText.match(/輪到[^\\n]*秒/) || [""])[0] })`)); await X.shot("小卡沒出來"); ck(X.nick + " 按一下就開小卡", false); await X.press(item, "再按一次"); }
    await X.until(`document.querySelector(".hdm-card")`, "小卡", 8000);
  };

  // 問勝算：兩個畫面各一次
  let hand = 0;
  for (const X of [A, B]) {
    const Y = other(X); let v = await turn(X, hand); hand = v.hand;
    const bb = v.level.bb, fee = Math.round(bb * 0.2), s0 = await st(X);
    ck(X.nick + " 道具資料：費用是大盲的兩成", v.hi.have.meta && v.hi.have.meta.fee === fee, `${v.hi.have.meta && v.hi.have.meta.fee}`);
    const early = await H(Y, { act: "item", item: "meta", ask: "odds", hand }); ck(Y.nick + " 沒輪到不能問、不扣", early.ok === false, early.reason);
    await openCard(X); await X.shot("10_小卡");
    await X.tap("/問勝算/", "問勝算"); await X.until(`document.querySelector(".hdm-say")`, "小助理"); await sleep(600); await X.shot("11_勝算");
    await sleep(4500); await X.shot("12_勝算_縮");
    const s1 = await st(X), mine = await view(X), m = mine.hi.meta;
    ck(X.nick + " 扣一份、只扣一次", s0.chips - s1.chips === fee && s1.day && s1.day.n === 1, `扣 ${s0.chips - s1.chips}`);
    const re = await H(X, { act: "item", item: "meta", ask: "odds", hand }), s2 = await st(X);
    ck(X.nick + " 重送回同一個答案、不多扣", re.ok && m && re.view.hi.meta.pct === m.pct && s2.chips === s1.chips && s2.day.n === 1);
    const hb = await H(X, { act: "item", item: "meta", ask: "habit", to: Y.uid, hand }); ck(X.nick + " 一手只能問一樣", hb.ok === false && (await st(X)).chips === s1.chips, hb.reason);
    for (const k of ["us", "west"]) { const r = await H(X, { act: "item", item: k, to: Y.uid, hand }); ck(`${X.nick} 問過眼鏡後同一手不能用 ${k}`, r.ok === false, r.reason); }
    const theirs = await H(Y, { act: "tick" }), pushed = await rt(`holdemView/${pid}/${Y.uid}`), own = await rt(`holdemView/${pid}/${X.uid}`);
    const seat = theirs.view.seats.find(s => s.uid === X.uid);
    ck(Y.nick + " 看得到對手名牌亮", seat.lit === true);
    const hit = JSON.stringify([theirs, pushed]).match(/.{40}"(k":"(odds|habit)|habit":|raises":|caught":).{40}/);
    ck(Y.nick + " 看不到問哪一樣和答案", !theirs.view.hi.meta && !(pushed && pushed.hi && pushed.hi.meta) && !hit, hit ? hit[0] : "");
    ck("伺服器給網頁的東西沒有 wrong（兩邊、回應和推送）", !leak(theirs) && !leak(pushed) && !leak(mine) && !leak(own) && !leak(re));
    await sleep(1500); await Y.shot("13_對手看到");
    await finish();
    const after = await view(Y); ck("打完名牌熄掉", !after.seats.some(s => s.lit));
  }

  // 打完那一句：問過又講錯、走到攤牌才有
  const tdoc = `casinoHoldem/${pid}`;
  for (const wrong of [true, false]) {
    const v = await turn(A, hand); hand = v.hand;
    await H(A, { act: "item", item: "meta", ask: "odds", hand });
    const t = await doc(tdoc); t.seats[A.uid].hi.meta.wrong = wrong; await save(tdoc, t);
    const end = await finish(), b = await view(B);
    ck(`攤牌、${wrong ? "講錯：打完有那一句，兩邊一樣" : "沒講錯：沒有那一句"}`, wrong ? !!end.hi.metaOops && b.hi.metaOops === end.hi.metaOops : !end.hi.metaOops && !b.hi.metaOops, `${end.res && end.res.how} ${end.hi.metaOops || ""}`);
    ck("打完後兩邊資料沒有 wrong", !leak(end) && !leak(b));
    if (wrong) { await sleep(1200); await A.shot("20_打完那句"); await B.shot("20_打完那句"); }
  }
  { const v = await turn(A, hand); hand = v.hand; ck("新的一手：上一手的答案清掉", !v.hi.meta);
    await H(A, { act: "item", item: "meta", ask: "odds", hand }); const t = await doc(tdoc); t.seats[A.uid].hi.meta.wrong = true; await save(tdoc, t);
    await H(A, { act: "act", a: "fold" }); const end = await view(A);
    ck("蓋牌結束（沒攤牌）：沒有那一句", !end.hi.metaOops && !(await view(B)).hi.metaOops);
  }

  // ---------- 看習慣 ----------
  const habit = async (X, Y, hand) => { const r = await H(X, { act: "item", item: "meta", ask: "habit", to: Y.uid, hand }); return r.ok ? r.view.hi.meta : r; };
  { // B 加注一次，湊成詐唬（高牌）被抓
    const v = await turn(B, hand); hand = v.hand;
    await H(B, { act: "act", a: "raise", to: v.legal.minTo });
    for (let i = 0; i < 20; i++) { const x = await view(A); if (x.phase !== "play" || x.street === "river") break; const Y = who(x); await passive(Y, await view(Y)); }
    const t = await doc(tdoc); t.seats[A.uid].hole = [0, 13]; t.seats[B.uid].hole = [1, 19]; t.board = [29, 47, 4, 23, 38]; await save(tdoc, t);
    const before = await doc(tdoc), end = await finish();
    const after = await doc(tdoc);
    log("　詐唬記帳：", JSON.stringify(after.seats[B.uid].habit), JSON.stringify(end.res && { winners: end.res.winners.map(u => (u === A.uid ? "甲" : "乙")), pots: end.res.pots.map(p => p.amount), board: end.res.board, cards: Object.values(end.res.cards || {}) }));
    log("　詐唬那手：", end.res && end.res.how, "河牌前", before.street, "加注記號", !!(before.seats[B.uid].hi || {}).raised, "贏家是甲", !!(end.res && end.res.winners.includes(A.uid)));
  }
  for (const X of [A, B]) {
    const Y = other(X), v = await turn(X, hand); hand = v.hand;
    const s0 = await st(X);
    await openCard(X); await X.tap("/看習慣/", "看習慣");
    const seat = `document.querySelector('.seats-seat.hdi-pick[data-uid="${Y.uid}"]')`;
    await X.until(seat, "選對手"); await X.shot("30_選對手"); await X.press(seat, "對手的位子");
    await X.until(`document.querySelector(".hdm-hab")`, "習慣卡"); await sleep(800); await X.shot("31_習慣卡");
    const m = (await view(X)).hi.meta, text = await X.B.run(`document.querySelector(".hdm-hab").innerText.replace(/\\s+/g, " ")`);
    log("　" + text);
    ck(X.nick + " 習慣卡扣一份", s0.chips - (await st(X)).chips === Math.round(v.level.bb * 0.2));
    ck(X.nick + " 打了幾手合理", m && m.hands >= 1 && m.hands <= hand, JSON.stringify(m));
    if (X === A) ck("加注次數和詐唬被抓到算得出來", m.raises === 1 && m.caught === 1, `加注 ${m.raises}、抓到 ${m.caught}`);
    await X.press(`document.querySelector(".hdm-hab .hdi-x")`, "收起來"); await sleep(600);
    ck(X.nick + " 收掉以後按那格打得開、不再扣", await (async () => { const c = (await st(X)).chips; await X.press(item, "元宇宙那格"); await X.until(`document.querySelector(".hdm-hab")`, "再打開", 8000).catch(() => {}); return (await X.has(`document.querySelector(".hdm-hab")`)) && (await st(X)).chips === c; })());
    ck(Y.nick + " 看不到習慣內容", !/"habit"|"raises"|"caught"/.test(JSON.stringify([await H(Y, { act: "tick" }), await rt(`holdemView/${pid}/${Y.uid}`)])));
    await finish();
  }

  // ---------- 擋 ----------
  const c0 = async () => (await st(A)).chips;
  { let v = await turn(A, hand); hand = v.hand; const day = (await st(A)).day.day;
    await A.setWallet(w => { w.hdi.metaDay = { day, n: 10 }; });
    let c = await c0(), x = await view(A), r = await H(A, { act: "item", item: "meta", ask: "odds", hand });
    ck("一天次數用完：擋、不扣", x.hi.why.meta === "今天問滿了。" && r.ok === false && (await c0()) === c, r.reason);
    await finish(); v = await turn(A, hand); hand = v.hand;
    await sleep(1500); if (await A.has(item)) { await A.press(item, "元宇宙那格"); await sleep(800); } await A.shot("40_問滿");
    ck("畫面寫今天問滿了", await A.has(`(document.querySelector(".hdm-card") || {}).textContent?.includes("今天問滿了")`));
    await finish(); v = await turn(A, hand); hand = v.hand;
    await A.setWallet(w => { w.hdi.metaDay = { day, n: 9 }; w.chips = 100; }); r = await H(A, { act: "item", item: "meta", ask: "odds", hand });
    ck("籌碼不夠：擋、不扣", r.ok === false && r.reason === "籌碼不夠。" && (await c0()) === 100, r.reason);
    await A.setWallet(w => { w.chips = 4000000; });
    r = await H(A, { act: "item", item: "us", to: B.uid, hand }); ck("先用漂亮國（偷看）", r.ok === true, r.reason);
    c = await c0(); r = await H(A, { act: "item", item: "meta", ask: "odds", hand }); ck("偷看過同一手不能問眼鏡、不扣", r.ok === false && (await c0()) === c, r.reason);
    await finish();
  }
  { // 換手後重送舊的那一下
    const v = await turn(A, hand); const c = await c0(), r = await H(A, { act: "item", item: "meta", ask: "odds", hand }); hand = v.hand;
    ck("舊那一手的要求：不做、不扣", r.ok === false && (await c0()) === c, r.reason);
    await finish();
  }
  // 離桌再回來：習慣重算
  { await B.call("partyAction", { pid, act: "leave" }); await sleep(2000);
    await rt("status/" + B.uid, "PUT", { nick: B.nick, state: "online", room: "casino", at: Date.now() });
    const inv = await A.call("invite", { to: B.uid, kind: "holdem" }), yes = inv.iid ? await B.call("inviteReply", { iid: inv.iid, accept: true, god: true, game: true }) : {};
    if (yes.pid) pid = yes.pid; await sleep(1500);
    const sat = await H(B, { act: "buyin", buy: 100000 });
    ck("離桌後邀得回來", sat.ok !== false, `${sat.reason || ""} ${inv.reason || ""} ${yes.reason || ""} 同一桌 ${yes.pid === pid}`);
    const x = await turn(A, hand); hand = x.hand; const m = await habit(A, B, hand);
    ck("對手離座回來：習慣重新算", m.k === "habit" && m.raises === 0 && m.caught === 0 && m.hands <= 2, JSON.stringify(m));
    await finish();
  }
  { const v = await turn(A, hand); hand = v.hand;
    await H(A, { act: "act", a: "allin" }); const b = await view(B);
    if (b.phase === "play" && b.toAct === B.uid) { const c = (await st(B)).chips, r = await H(B, { act: "item", item: "meta", ask: "odds", hand }); ck("有人全下了不能問、不扣", r.ok === false && (await st(B)).chips === c, r.reason); await H(B, { act: "act", a: "fold" }); }
    else ck("有人全下了不能問（沒走到）", false, b.phase);
  }

  // ---------- 傳統版 ----------
  for (const X of [A, B]) await X.call("partyAction", { pid, act: "leave" });
  await sleep(1500);
  await rt("status/" + A.uid, "PUT", { nick: A.nick, state: "online", room: "casino", at: Date.now() });
  const t = await A.call("casinoHoldem", { act: "open", lv: 0, buy: 100000, god: false });
  const tv = t.view || {}, r = await A.call("casinoHoldem", { pid: t.pid || tv.pid, act: "item", item: "meta", ask: "odds", hand: tv.hand || 0 });
  ck("傳統版：沒有道具資料", tv.ed === "trad" && !tv.hi, tv.ed);
  ck("傳統版：伺服器不給問", r.ok === false, r.reason);
  for (const X of [A, B]) { if (X === B) { const inv = await A.call("invite", { to: B.uid, kind: "holdem" }); if (inv.iid) await B.call("inviteReply", { iid: inv.iid, accept: true }); await B.call("casinoHoldem", { pid: t.pid || tv.pid, act: "buyin", buy: 100000 }); } }
  for (const X of [A, B]) { await X.casino("德州"); await sleep(3000); await X.shot("50_傳統版"); ck(X.nick + " 傳統版畫面沒有眼鏡", !(await X.has(`document.querySelector(".hdi-item.meta, .hdm-lit, .hdm-card")`))); }
  await A.call("partyAction", { pid: t.pid || tv.pid, act: "leave" });
});
