// 賽馬三個館友加旅客同壹場，用畫面真的點：電腦、兩支手機。連跑三場，看扣錢、結算、三邊一樣、沒押的丟東西、斷線接得回來。
// 跑法：node tools/check/walk/race_three.cjs --set 7 --port 5507 --out 資料夾（開遊戲：npm run box -- game）
// 印出來的字不寫賺錢的細節。
"use strict";
const path = require("path"), { pathToFileURL } = require("url");
const { walk, screen, doc, save, log, ck, sleep } = require("./lib.cjs");
const ROOT = path.resolve(__dirname, "../../..");

walk(async () => {
  const load = p => import(pathToFileURL(path.join(ROOT, p)).href);
  const { casRaceStepAt, casRaceSettle } = await load("shared/casino/race.js");
  const { PILLOW_PARTS } = await load("shared/core/config.js");
  const A = await screen("甲騎手", 1366, 650), B = await screen("乙騎手", 375, 740), C = await screen("丙騎手", 360, 640), ALL = [A, B, C];
  const race = () => doc("casinoRace/main").catch(() => null), chips = async X => (await X.wallet()).chips;
  // 現在哪一步：照伺服器那一份算（場次照場上狀態走，決定 0306）
  const atNow = async () => { const r = await race(); return r && r.start ? casRaceStepAt(r.race, r.start, r.sec, Date.now()) : {}; };
  const till = async (f, ms = 60000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = await f(); if (v) return v; await sleep(400); } return null; };
  const freshBet = async () => {
    const t = await till(async () => { const at = (await atNow()), r = await race(); return at.step === "bet" && at.until - Date.now() > (at.sec.bet - 5) * 1000 && r && r.race === at.race && r.odds && r.odds.pair; }, 220000);
    if (!t) throw new Error("等不到新的押注時間");
    return race();
  };
  const stepIs = step => till(async () => (await atNow()).step === step, 200000);
  const settled = async n => { const r = await till(async () => { const x = await race(); return x && x.race === n && x.settled ? x : null; }, 180000); if (!r) throw new Error("這場沒結算"); return r; };
  const q = s => `document.querySelector(${JSON.stringify(s)})`;
  const horse = p => `document.querySelector(".race-runs").children[${p}]`;
  const tap = async (X, expr, what = "要按的東西") => X.press(expr, what, 10000);
  const text = (X, s) => X.B.run(`(document.querySelector(${JSON.stringify(s)}) || {}).innerText || ""`).then(x => x.replace(/\s+/g, " ").trim());
  const errs = async X => JSON.parse(await X.B.run("JSON.stringify((window.__errs || []).filter(m => !/^ResizeObserver/.test(m)).slice(0, 3))"));
  const betFirst = async (X, p) => { await tap(X, `[...document.querySelectorAll(".race-kind button")][0]`, "第壹"); await tap(X, horse(p), "馬"); await tap(X, q(".race-go"), "押"); };
  const mine = (r, X) => (r.bets || []).filter(b => b.uid === X.uid), total = l => l.reduce((a, b) => a + b.amt, 0);
  const enter = async X => { await X.casino("賽馬"); await sleep(1500); await X.clear(4); };
  const key = PILLOW_PARTS.map(c => c.options[0].name).join("|") + "|";
  const give = async X => { const sv = await doc("saves/" + X.uid).catch(() => null); if (!sv) return false; sv.profiles = sv.profiles || {}; const c = sv.profiles.challenge || { mode: "challenge" }; sv.profiles.challenge = Object.assign({}, c, { pillows: Object.assign({}, c.pillows, { [key]: 9 }) }); await save("saves/" + X.uid, sv); return true; };
  // 重新整理以後快快回到賽馬（X.casino 每次多等十幾秒，會錯過跑的那一段）
  const back = async X => {
    const t = Date.now(), tab = `[...document.querySelectorAll(".nb-casino button")].find(b => b.offsetParent && !b.disabled && /^賽馬/.test(b.textContent.trim()))`;
    await X.B.run("window.__old = 1; setTimeout(() => location.reload(), 50)");
    await X.until(`!window.__old && window.__qa`, "重新整理好", 90000);
    for (let k = 0; k < 40 && !(await X.has(q(".race-runs"))); k++) {
      if (await X.has(tab)) await X.B.run(`(${tab}).click()`);
      else await X.B.run(`__qa.enter('賭場', ${X.btn("/^繼續參觀/")} ? '繼續參觀' : '自由模式')`);
      await sleep(700);
    }
    await X.clear(1);
    return Math.round((Date.now() - t) / 1000);
  };
  const net = async (X, off) => { await X.B.send("Network.enable"); await X.B.send("Network.emulateNetworkConditions", { offline: off, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }); };
  const ONLY = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1] : ""; // 只補跑某一段時寫它開頭幾個字
  const section = async (name, f) => { if (ONLY && !name.startsWith(ONLY)) return; log("—— " + name); try { await f(); } catch (e) { ck(name + "：走完", false, e.message); } };
  // 橫的捲軸、蓋到賽道的東西
  const wide = X => X.B.run(`document.documentElement.scrollWidth > innerWidth + 1`);

  for (const X of ALL) await enter(X);
  for (const X of ALL) { ck(X.nick + " 有存檔放抱枕", !!(await till(() => give(X), 20000))); log(X.nick, "重新整理回到賽馬", await back(X), "秒"); }
  for (const X of ALL) ck(X.nick + " 進場沒有橫向捲軸", !(await wide(X)));

  // 邀一位旅客（沒有人自己來的話）
  await section("旅客到場", async () => {
    await stepIs("cheer");
    let got = await till(async () => Object.keys((await race()).npcs || {}).length, 5000);
    if (!got) {
      const who = await A.call("casinoRace", { act: "npcWho", nonce: "w" + Date.now() });
      const list = ((who.view || {}).guests || who.guests || []);
      for (let i = 0; i < 12 && !got; i++) {
        const w = await A.call("casinoRace", { act: "npcWho", nonce: "w" + i + Date.now() });
        const ids = (w.guests || list).map(x => x.id);
        for (const id of ids) { const r = await A.call("casinoRace", { act: "npcInvite", id, nonce: id + Date.now() }); if (r.ok !== false && r.accepted !== false) break; }
        got = await till(async () => Object.keys((await race()).npcs || {}).length, 8000);
      }
    }
    ck("至少一位旅客在場", !!got, got ? got + " 位" : "邀不到");
  });

  // 三邊看到的排名、橫幅一樣
  const podium = async X => X.B.run(`(document.querySelector(".race-podium") || {}).textContent || ""`);

  for (const [n, plan] of [[1, { bet: [[A, 0], [B, 1], [C, 2]], throwers: [] }], [2, { bet: [[A, 0]], throwers: [B, C] }], [3, { bet: [[B, 3]], throwers: [A, C] }]]) {
    await section(`第 ${n} 場`, async () => {
      const r0 = await freshBet(), before = {};
      for (const X of ALL) before[X.nick] = await chips(X);
      // 上壹場的東西清掉了
      ck(`第 ${n} 場開始時沒有上壹場的注和丟的東西`, !(r0.bets || []).some(b => !b.npc) && !(r0.things || []).length, `注 ${(r0.bets || []).filter(b => !b.npc).length}、東西 ${(r0.things || []).length}`);
      await Promise.all(plan.bet.map(async ([X, p]) => { try { await betFirst(X, p); } catch (e) { ck(`${X.nick} 押得到`, false, e.message); } }));
      await sleep(2500);
      const r1 = await race();
      for (const [X] of plan.bet) ck(`第 ${n} 場：${X.nick} 押了壹注`, mine(r1, X).length === 1, mine(r1, X).length + " 筆");
      const mid = {};
      for (const X of ALL) { mid[X.nick] = await chips(X); ck(`第 ${n} 場：${X.nick} 扣的對得上`, mid[X.nick] === before[X.nick] - total(mine(r1, X))); }
      // 第 3 場：押的人（乙）押完還沒開跑就斷線
      if (n === 3) {
        await net(B, true); await sleep(3000); await net(B, false);
        log("乙斷網再接上、重新整理", await back(B), "秒");
        ck("押完就斷線：注還在、沒有重扣", mine(await race(), B).length === 1 && (await chips(B)) === mid[B.nick]);
      }
      await stepIs("run"); await sleep(2500);
      for (const [X] of plan.bet) { const t = await text(X, ".race-lock"); ck(`第 ${n} 場：${X.nick}（押了）看到不能丟的說明`, /不能丟/.test(t), t.slice(0, 60)); ck(`第 ${n} 場：${X.nick}（押了）沒有丟的鈕`, !(await X.has(q(".race-toss.banana"))) && !(await X.has(q(".race-toss.pillow")))); }
      // 沒押的丟：第壹個丟香蕉皮，第貳個丟抱枕
      const targets = [0, 1];
      for (const [i, X] of plan.throwers.entries()) {
        const k = i ? "pillow" : "banana", p = n === 2 ? targets[i] : [3, 4][i];
        try {
          await tap(X, horse(p), "要丟的那隻");
          const btn = q(k === "pillow" ? ".race-pull .race-front" : ".race-toss.banana");
          ck(`第 ${n} 場：${X.nick}（沒押）有${k === "banana" ? "香蕉皮" : "抱枕"}鈕`, await X.has(btn), await text(X, ".race-tossrow"));
          await X.shot(`${n}_丟之前`);
          await tap(X, btn, k === "banana" ? "丟香蕉皮" : "丟抱枕");
          const got = await till(async () => ((await race()).things || []).find(t => t.by === X.uid), 6000);
          await sleep(700); await X.shot(`${n}_丟之後`);
          ck(`第 ${n} 場：${X.nick} 丟出去了`, !!got, got ? "" : await text(X, ".race-tossrow"));
          if (got) { await sleep(2500); for (const [Y] of plan.bet) await Y.shot(`${n}_押的人看到${k === "banana" ? "皮" : "枕"}`); }
        } catch (e) { ck(`第 ${n} 場：${X.nick} 丟得了`, false, e.message); }
      }
      // 第 2 場：甲跑到壹半重新整理；第 3 場：丙斷網再接回來
      if (n === 2) { const sec = await back(A), step = (await atNow()).step, t = await text(A, ".race-bottom"); ck("跑到壹半重新整理：接得回來、看得到自己的注", step === "run" && /不能丟/.test(t), `${sec} 秒回來、這時是 ${step}｜${t.slice(0, 60)}`); await A.shot("2_重整回來"); }
      if (n === 3) {
        await net(C, true); await sleep(6000); await C.shot("3_斷網中"); await net(C, false);
        await sleep(3000); const t = await text(C, ".race-bottom"); ck("跑到壹半斷網再接上：畫面接著走", !!t, `這時是 ${(await atNow()).step}｜${t.slice(0, 60)}`); await C.shot("3_接回來");
      }
      for (const X of ALL) await X.shot(`${n}_跑`);
      const r = await settled(r0.race), order = r.run.order;
      await sleep(4500);
      for (const X of ALL) await X.shot(`${n}_結算`);
      const banners = [];
      for (const X of ALL) { banners.push(await text(X, ".race-do")); log(X.nick, "結算｜", (await text(X, ".race-bottom")).slice(0, 200), "‖", (await text(X, ".race-over")).slice(0, 200)); }
      ck(`第 ${n} 場：三邊第壹名的字一樣`, new Set(banners).size === 1 && /第壹名/.test(banners[0]), [...new Set(banners)].join("／"));
      const ranks = []; for (const X of ALL) ranks.push(await podium(X));
      ck(`第 ${n} 場：三邊名次一樣`, new Set(ranks).size === 1 && !!ranks[0], ranks.join(" | "));
      for (const X of ALL) {
        const own = mine(r, X), pay = casRaceSettle(own, order).reduce((a, b) => a + b.pay, 0), now = await chips(X);
        ck(`第 ${n} 場：${X.nick} 結算拿回對得上`, now === mid[X.nick] + pay);
        ck(`第 ${n} 場：${X.nick} 整場前後對得上`, now === before[X.nick] - total(own) + pay);
      }
    });
  }

  // 離線結算：甲押完關掉頁面，結算後才回來
  await section("押完離開、結算後回來", async () => {
    const r0 = await freshBet(), before = await chips(A);
    await betFirst(A, 2); await sleep(2000);
    const mid = await chips(A);
    await A.B.send("Page.navigate", { url: "about:blank" });
    const r = await settled(r0.race), pay = casRaceSettle(mine(r, A), r.run.order).reduce((a, b) => a + b.pay, 0);
    await sleep(3000); await enter(A); await A.shot("4_回來");
    ck("離開時的注照樣結算、沒有多扣", mid === before - total(mine(r, A)) && (await chips(A)) === mid + pay);
  });

  // 喊加油：押了的、沒押的都能喊，另外兩邊看得到泡泡
  await section("喊加油", async () => {
    await freshBet(); await betFirst(A, 1); await stepIs("run"); await sleep(2000);
    for (const [X, p] of [[A, 1], [B, 2], [C, 3]]) {
      if (X !== A) await tap(X, horse(p), "要喊的那隻");
      await tap(X, q(".race-toss.yell"), "喊加油");
      const bub = `document.querySelector('.race-bub[data-uid="${X.uid}"]')`;
      const seen = await Promise.all(ALL.map(Y => till(() => Y.has(bub), 6000)));
      for (const Y of ALL) await Y.shot(`5_${X.nick}喊`);
      ck(`${X.nick} 喊了，三邊都看得到`, seen.every(Boolean), seen.map(v => (v ? "看得到" : "看不到")).join("、"));
      await sleep(5500);
    }
  });

  for (const X of ALL) { const e = await errs(X).catch(() => []); ck(X.nick + " 走完沒有網頁錯誤", !e.length, e.join("｜")); }
});
