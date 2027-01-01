// 賽馬四種押法（第壹、前兩名、連贏、照順序）兩個館友實打：扣錢、結算、三邊一樣、上限和不夠、最後一秒、換版退回、丟東西後賠率變。
// 要先打開 NUM.casino.race.combo.on（只在試跑分支開）。跑法：npm run cloud -- mid --screens 腳本:race_combo_bet --photos 資料夾
"use strict";
const path = require("path"), { pathToFileURL } = require("url");
const { walk, screen, doc, save, log, ck, sleep } = require("./lib.cjs");
const ROOT = path.resolve(__dirname, "../../..");

walk(async () => {
  const load = p => import(pathToFileURL(path.join(ROOT, p)).href);
  const { casRaceStepAt, casRaceSettle } = await load("shared/casino/race.js");
  const { PILLOW_PARTS } = await load("shared/core/config.js");
  const A = await screen("甲騎手", 1366, 650), B = await screen("乙騎手", 375, 740);
  const NAME = { first: "第壹", two: "前兩名", pair: "連贏", order: "照順序" };
  const race = () => doc("casinoRace/main").catch(() => null), chips = async X => (await X.wallet()).chips;
  // 現在哪一步：照伺服器那一份算（場次照場上狀態走，決定 0306）
  const atNow = async () => { const r = await race(); return r && r.start ? casRaceStepAt(r.race, r.start, r.sec, Date.now()) : {}; };
  const mine = (r, X) => (r.bets || []).filter(b => b.uid === X.uid), total = l => l.reduce((a, b) => a + b.amt, 0);
  const till = async (f, ms = 60000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = await f(); if (v) return v; await sleep(400); } return null; };
  // 等下一個「剛開始」的押注時間
  const freshBet = async () => {
    const t = await till(async () => { const at = (await atNow()), r = await race(); return at.step === "bet" && at.until - Date.now() > (at.sec.bet - 4) * 1000 && r && r.race === at.race && r.odds && r.odds.pair; }, 200000);
    if (!t) throw new Error("等不到新的押注時間");
    return race();
  };
  const settled = async n => { const r = await till(async () => { const x = await race(); return x && x.race === n && x.settled ? x : null; }, 150000); if (!r) throw new Error("這場沒結算"); return r; };
  const q = s => `document.querySelector(${JSON.stringify(s)})`;
  const kindBtn = k => `[...document.querySelectorAll(".race-kind button")].find(b => b.querySelector("b")?.textContent === ${JSON.stringify(NAME[k])})`;
  const horse = p => `document.querySelector(".race-runs").children[${p}]`;
  const tap = async (X, expr) => { await X.until(expr, "要按的東西", 8000); await X.B.run(`(${expr}).scrollIntoView({ block: "nearest" })`); const p = await X.B.run(`(() => { const r = (${expr}).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`); await X.touch(p); await sleep(250); };
  // 照畫面按一注：種類、馬、大按鈕
  const bet = async (X, k, p, x) => {
    await tap(X, kindBtn(k));
    if (x === undefined) await tap(X, horse(p));
    else { for (const h of [p, x]) await tap(X, horse(h)); }
    await tap(X, q(".race-go"));
    if (x !== undefined) await tap(X, horse(x)), await tap(X, horse(p)); // 取消選的兩隻，下一注重新點
  };
  const say = X => X.B.run(`(document.querySelector(".race-go") || {}).innerText || "沒有大按鈕"`);
  const errs = async X => JSON.parse(await X.B.run("JSON.stringify((window.__errs || []).filter(m => !/^ResizeObserver/.test(m)).slice(0, 2))"));
  const ONLY = []; // 只想補跑幾段時寫開頭幾個字
  const section = async (name, f) => { if (ONLY.length && !ONLY.some(x => name.startsWith(x))) return; log("—— " + name); try { await f(); } catch (e) { ck(name + "：走完", false, e.message); } };

  // 兩邊進賽馬
  for (const X of [A, B]) { await X.casino("賽馬"); await sleep(1500); await X.clear(4); }

  // 對帳：押完扣多少、結算拿回多少
  const check = async (tag, n, before, mid) => {
    const r = await settled(n), order = r.run.order;
    await sleep(3000);
    for (const X of [A, B]) {
      const own = mine(r, X), res = casRaceSettle(own, order), pay = res.reduce((a, b) => a + b.pay, 0), now = await chips(X);
      ck(`${tag}：${X.nick} 押下去扣的對得上`, mid[X.nick] === before[X.nick] - total(own), `扣 ${before[X.nick] - mid[X.nick]}／注 ${total(own)}（${own.length} 筆）`);
      ck(`${tag}：${X.nick} 結算拿回對得上`, now === mid[X.nick] + pay, `多 ${now - mid[X.nick]}／應拿 ${pay}`);
      ck(`${tag}：${X.nick} 每一注中的＝押的 × 倍數`, res.every(b => b.pay === (b.hit ? Math.round(b.amt * b.m) : 0) || Math.abs(b.pay - b.amt * b.m) < 1), res.filter(b => b.hit).map(b => `${b.k} ${b.amt}×${b.m}=${b.pay}`).join("、") || "全沒中");
    }
    return { r, order };
  };

  for (const [tag, round] of [["第壹場（畫面按四種）", { A: [["first", 0], ["two", 1], ["pair", 0, 1], ["order", 2, 3]], B: [["first", 2], ["two", 3], ["pair", 1, 4], ["order", 1, 0]] }]]) {
    await section(tag, async () => {
      const r0 = await freshBet(), before = { [A.nick]: await chips(A), [B.nick]: await chips(B) };
      await Promise.all([[A, round.A], [B, round.B]].map(async ([X, list]) => { for (const [k, p, x] of list) { try { await bet(X, k, p, x); } catch (e) { ck(`${X.nick} 押 ${NAME[k]} 按得到`, false, e.message + "｜" + await say(X)); } } }));
      await sleep(2500);
      const r = await race();
      for (const [X, list] of [[A, round.A], [B, round.B]]) {
        const own = mine(r, X);
        ck(`${tag}：${X.nick} 四注都收了`, own.length === list.length, own.map(b => `${b.k}:${b.p}${b.q === undefined ? "" : "-" + b.q} ${b.amt}×${b.m}`).join("、"));
        ck(`${tag}：${X.nick} 倍數跟押的時候賠率表一樣`, own.every(b => b.m === (b.q === undefined ? r.odds[b.k][b.p] : r.odds[b.k][b.p][b.q])));
      }
      await A.shot("1_甲押完"); await B.shot("1_乙押完");
      const mid = { [A.nick]: await chips(A), [B.nick]: await chips(B) };
      await till(async () => (await atNow()).step === "pay" && (await race()).settled, 150000); await sleep(4000);
      await A.shot("1_甲結算"); await B.shot("1_乙結算");
      for (const X of [A, B]) log(X.nick, "結算畫面｜", (await X.B.run(`((document.querySelector(".race-bottom") || {}).innerText || "") + " ‖ " + ((document.querySelector(".race-over") || {}).innerText || "")`)).replace(/\n+/g, " ").slice(0, 400));
      await check(tag, r0.race, before, mid);
    });
  }

  await section("第貳場（二十種順序、十種連贏全押）", async () => {
    const r0 = await freshBet(), before = { [A.nick]: await chips(A), [B.nick]: await chips(B) }, d = { race: r0.race, act: "bet", amt: 100 };
    const orders = [], pairs = [];
    for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) if (i !== j) { orders.push([i, j]); if (i < j) pairs.push([i, j]); }
    const send = async (X, k, list) => { const no = []; for (const [p, x] of list) { const res = await X.call("casinoRace", Object.assign({ nonce: `${k}${p}${x}${Date.now()}`, k, p, q: x }, d)); if (res.ok === false) no.push(res.reason); } return no; };
    const [noA, noB] = await Promise.all([send(A, "order", orders), send(B, "pair", pairs)]);
    const r = await race(), a = mine(r, A), b = mine(r, B);
    ck("照順序收了二十注、連贏收了十注", a.length === 20 && b.length === 10, `${a.length}、${b.length}${noA.length || noB.length ? "｜沒收：" + [...new Set(noA.concat(noB))].join("、") : ""}`);
    const mid = { [A.nick]: await chips(A), [B.nick]: await chips(B) };
    const { order } = await check("第貳場", r0.race, before, mid), res = casRaceSettle(a, order), rb = casRaceSettle(b, order);
    const hit = res.filter(x => x.hit), rev = res.find(x => x.p === order[1] && x.q === order[0]);
    ck("照順序只有一注中", hit.length === Math.min(1, a.filter(x => x.p === order[0] && x.q === order[1]).length), `中 ${hit.length}`);
    if (rev) ck("順序反過來的照順序不中", !rev.hit && rev.pay === 0);
    const ph = rb.filter(x => x.hit);
    ck("連贏中的那注兩隻就是前兩名（不管順序）", ph.length <= 1 && ph.every(x => [x.p, x.q].sort().join() === [order[0], order[1]].sort().join()), `中 ${ph.length}`);
  });

  await section("第參場（籌碼不夠、超過上限、最後一秒）", async () => {
    await freshBet();
    const r0 = await race(), d = { race: r0.race, act: "bet" }, call = (amt, extra) => A.call("casinoRace", Object.assign({ nonce: "x" + Math.random(), amt }, d, extra || { k: "pair", p: 0, q: 1 }));
    const was = await chips(A);
    await A.setWallet(x => { x.chips = 50; });
    const poor = await call(100);
    ck("籌碼不夠：伺服器說原因、不扣", poor.ok === false && /不夠/.test(poor.reason) && (await chips(A)) === 50, poor.reason);
    await A.B.run(`location.reload()`); await sleep(1500); await A.casino("賽馬"); await sleep(1000); await A.clear(4);
    await freshBet(); await sleep(1000);
    {
      await tap(A, kindBtn("first")); await tap(A, horse(0)); ck("籌碼不夠：大按鈕寫原因", /籌碼不夠/.test(await say(A)), (await say(A)).replace(/\n/g, " ")); await A.shot("3_不夠");
      await tap(A, q(".race-go")); await sleep(800); ck("籌碼不夠：按了也不扣", (await chips(A)) === 50);
    }
    await freshBet();
    const r1 = await race(); d.race = r1.race;
    await A.setWallet(x => { x.chips = 2000000000; });
    const big = await call(1000000000);
    ck("超過上限：說原因、不扣", big.ok === false && /最多|滿/.test(big.reason) && (await chips(A)) === 2000000000, big.reason);
    await A.B.run(`location.reload()`); await sleep(1500); await A.casino("賽馬"); await sleep(1000); await A.clear(4);
    await freshBet(); await sleep(1000);
    {
      // 先用伺服器把第壹那隻押到剩不到 10 萬，畫面再選 10 萬才會超過
      const r2 = (await race()).race;
      let filled = 0;
      for (; filled < 60; filled++) { const x = await A.call("casinoRace", { nonce: "fill" + filled + Date.now(), race: r2, act: "bet", k: "first", p: 0, amt: 100000 }); if (x.ok === false) break; }
      log("先押了", filled, "筆 10 萬");
      await tap(A, kindBtn("first")); await tap(A, `[...document.querySelectorAll(".blackjack-chips button")].at(-1)`); await tap(A, horse(0));
      ck("超過上限：大按鈕寫原因", /最多|超過|滿/.test(await say(A)), (await say(A)).replace(/\n/g, " ")); await A.shot("3_上限");
    }
    await A.setWallet(x => { x.chips = was; });
    // 最後一秒：時間過了才到的不收、不扣
    await freshBet();
    const at = (await atNow()), n = (await race()).race;
    await sleep(Math.max(0, at.until - Date.now() - 300)); await sleep(1500);
    const before = await chips(A), late = await A.call("casinoRace", { nonce: "late" + Date.now(), race: n, act: "bet", k: "order", p: 0, q: 1, amt: 100 });
    ck("時間過了才送到：說原因、不扣", late.ok === false && (await chips(A)) === before, late.reason);
    // 最後一秒按畫面：剩不到一秒按下去，不是收了就扣一次、就是說原因不扣
    await freshBet(); await sleep(1500);
    await tap(A, kindBtn("first")); await tap(A, `[...document.querySelectorAll(".blackjack-chips button")][0]`); await tap(A, horse(1));
    const c0 = await chips(A), at2 = (await atNow()), n2 = (await race()).race;
    await sleep(Math.max(0, at2.until - Date.now() - 500));
    if (await A.has(q(".race-go"))) await tap(A, q(".race-go"));
    await sleep(3000); await A.shot("3_最後一秒");
    const got = total(mine(await race(), A).filter(b => b.amt)), c1 = await chips(A);
    const now = await race();
    if (now.race === n2 && !now.settled) ck("最後一秒按：扣的等於收的", c0 - c1 === got, `扣 ${c0 - c1}／收 ${got}`); else log("最後一秒按：這場已經結掉，扣", c0 - c1);
  });

  await section("第肆場（換版沒結算的退回）", async () => {
    await freshBet();
    const before = await chips(A), r0 = await race();
    for (const [k, p, x] of [["pair", 0, 2], ["order", 3, 1], ["first", 4]]) await A.call("casinoRace", { nonce: k + Date.now(), race: r0.race, act: "bet", k, p, q: x, amt: 100 });
    ck("退回前：三注都收了", mine(await race(), A).length === 3 && (await chips(A)) === before - 300);
    const r = await race(); r.rules = 999; await save("casinoRace/main", r);
    await A.call("casinoRace", { act: "tick", nonce: "t" + Date.now() }); await sleep(2000);
    ck("換版：沒結算的注退回、清掉", (await chips(A)) === before && !mine((await race()) || {}, A).length, `少 ${before - (await chips(A))}`);
    await A.shot("4_退回後");
  });

  for (const [tag, X, Y] of [["第伍場（甲押乙丟）", A, B], ["第陸場（乙押甲丟）", B, A]]) await section(tag + "丟東西賠率變了以後結算", async () => {
    const sv = await doc("saves/" + Y.uid).catch(() => null), key = PILLOW_PARTS.map(c => c.options[0].name).join("|") + "|";
    if (sv) { // 抱枕要在挑戰模式的存檔裡
      sv.profiles = sv.profiles || {};
      const c = sv.profiles.challenge || { mode: "challenge" };
      sv.profiles.challenge = Object.assign({}, c, { pillows: Object.assign({}, c.pillows, { [key]: 9 }) });
      await save("saves/" + Y.uid, sv);
    }
    let done = false;
    for (let t = 0; t < 3 && !done; t++) {
      const r0 = await freshBet(), before = { [A.nick]: await chips(A), [B.nick]: await chips(B) };
      for (const [k, p, x] of [["first", 0], ["two", 1], ["pair", 2, 3], ["order", 4, 0]]) await X.call("casinoRace", { nonce: k + Date.now(), race: r0.race, act: "bet", k, p, q: x, amt: 100 });
      const mid = { [A.nick]: await chips(A), [B.nick]: await chips(B) }, first = mine(await race(), X).map(b => b.m).join();
      await till(async () => (await atNow()).step === "run", 30000); await sleep(4500);
      for (const [i, p] of [0, 2, 4, 1].entries()) {
        const kind = i === 0 && sv ? "pillow" : "banana", res = await Y.call("casinoRace", { nonce: "th" + i + Date.now(), race: r0.race, act: "throw", k: kind, p, key });
        log("丟", kind, p, res.ok === false ? res.reason : "收了");
        await sleep(1500);
      }
      const r = await settled(r0.race), after = mine(r, X), moved = after.filter(b => b.m0 !== undefined && b.m0 !== b.m);
      log("押的時候倍數", first, "｜結算時", after.map(b => b.m).join());
      if (moved.length) { ck(tag.slice(0, 3) + "：丟東西以後賠率有變", true, moved.map(b => `${b.k} ${b.m0}→${b.m}`).join("、")); await sleep(3000); await X.shot(tag.slice(0, 3) + "_押的人結算"); await Y.shot(tag.slice(0, 3) + "_丟的人結算"); await check(tag.slice(0, 3), r0.race, before, mid); done = true; }
    }
    if (!done) ck(tag.slice(0, 3) + "：丟東西以後賠率有變", false, "三場都沒變");
  });

  for (const X of [A, B]) { const e = await errs(X).catch(() => []); ck(X.nick + " 走完沒有網頁錯誤", !e.length, e.join("｜")); }
});
