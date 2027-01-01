// 賽馬邀館友（兩個館友兩個畫面），順便對照德州、21 點邀館友照舊。電腦 1366、手機 375 各一輪。
// 跑法：npm run cloud -- mid --screens 腳本:friend_race --photos 資料夾
"use strict";
const path = require("path"), { pathToFileURL } = require("url");
const { walk, screen, doc, rt, log, ck, sleep, BASE } = require("./lib.cjs");

walk(async () => {
  const { casRaceAt } = await import(pathToFileURL(path.resolve(__dirname, "../../..", "shared/casino/race.js")).href);
  const till = async (f, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await sleep(300); } return false; };
  const q = s => `document.querySelector(${JSON.stringify(s)})`;
  const text = s => `document.body.innerText.includes(${JSON.stringify(s)})`;
  const cards = `[...document.querySelectorAll(".inv-card.inv-in:not(.inv-note)")]`;
  const card = `${cards}.find(e => e.offsetParent || e.getClientRects().length)`;
  const cardBtn = t => `[...(${card})?.querySelectorAll("button") || []].find(b => b.textContent.trim() === ${JSON.stringify(t)})`;
  const row = nick => `[...document.querySelectorAll(".cas-ni-list li")].find(l => l.textContent.includes(${JSON.stringify(nick)}))`;
  const rowBtn = nick => `(${row(nick)})?.querySelector("button")`;
  const count = X => X.B.run(`${cards}.length`);
  // 停在大廳、人在線
  const lobby = async X => {
    await rt("status/" + X.uid, "PUT", { nick: X.nick, state: "online", room: "lobby", at: Date.now() });
    await X.B.goto(`${BASE}/?user=${encodeURIComponent(X.nick)}`);
    await X.until(`window.__qa || ${X.btn("/^自由模式/")} || ${X.btn("/^繼續參觀/")} || ${X.btn("/^登入$/")}`, "開頁", 120000);
    if (await X.has(X.btn("/^登入$/"))) await X.tap("/^登入$/", "登入");
    await sleep(2500); await X.until(`window.__qa`, "登入好了", 120000);
    for (const re of ["/^繼續參觀/", "/^自由模式/"]) if (await X.has(X.btn(re))) { await X.tap(re, "進館"); break; }
    await sleep(2500); await X.clear(4);
  };
  const away = async (...xs) => { for (const X of xs) { const p = await rt("partyOf/" + X.uid); if (p) await X.call("partyAction", { pid: p, act: "leave" }); await X.B.send("Page.navigate", { url: "about:blank" }); } await sleep(1500); };
  const errs = async X => JSON.parse(await X.B.run("JSON.stringify((window.__errs || []).filter(m => !/^ResizeObserver/.test(m)).slice(0, 2))"));
  const section = async (name, f) => { log("—— " + name); try { await f(); } catch (e) { ck(name + "：走完", false, e.message); } };

  for (const [tag, W, H] of [["電腦", 1366, 650], ["手機", 375, 740]]) {
    const A = await screen("甲" + tag, W, H), B = await screen("乙" + tag, W, H);
    const openSheet = async () => { if (!(await A.has(q(".race-invite"))) && !(await A.has(q(".race-sheet")))) { await A.casino("賽馬"); await sleep(1500); await A.clear(4); } // 單獨跑某一段時，甲還沒進賽馬
    await shut(); // 名單開著不會自己更新：每次重開
if (!(await A.has(q(".race-sheet")))) await A.press(q(".race-invite"), "邀人"); await till(() => A.has(row(B.nick)), 15000); };
    const shut = async () => { if (await A.has(q(".race-sheet"))) await A.press(`document.querySelector(".race-sheet-head button")`, "關掉"); };
    const state = () => A.B.run(`(() => { const t = s => [...document.querySelectorAll(s)].map(e => e.textContent.replace(/\\s+/g, " ").trim().slice(0, 80)).join("／"); const row = (${row(B.nick)}); const b = row && row.querySelector("button"), r = b && b.getBoundingClientRect(), top = r && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return JSON.stringify({ step: t(".race-step.on, .race-steps .on"), sheet: !!document.querySelector(".race-sheet"), row: row ? row.textContent : null, off: b ? b.disabled : null, over: top && b && !b.contains(top) ? top.className : null, cards: t(".inv-card"), toast: t(".toast, .toasts") }); })()`);
    // 比賽換階段時小視窗會自己收掉，按到一半會落空：沒看到該有的反應就重開再按，最多三次
    const pressUntil = async (done, what) => {
      for (let i = 1; i <= 3; i++) {
        const before = await state();
        await openSheet(); const ready = await state(); if (await A.has(rowBtn(B.nick))) await A.press(rowBtn(B.nick), what);
        const after = await state();
        if (await till(done, 7000)) { if (i > 1) log(what, "按了", i, "次"); return true; }
        log(what, "第", i, "次沒反應｜開窗前", before, "｜按之前", ready, "｜按之後", after, "｜七秒後", await state()); await A.shot("沒反應_" + what + i);
      }
      return false;
    };
    const sent = () => A.has(`(document.querySelector(".inv-out") || {}).textContent?.includes(${JSON.stringify(B.nick)})`);
    const inviteRace = async () => ck(tag + "：邀請送出", await pressUntil(sent, "邀他來看"));
    const clean = async () => { await A.B.run(`${cards}.forEach(c => c.remove())`); await shut(); };

    await section(tag + "｜1 大廳接受", async () => {
      await A.casino("賽馬"); await lobby(B); await sleep(1500);
      await openSheet(); ck(tag + "：名單上有乙", await A.has(row(B.nick))); await A.shot("1_名單");
      ck(tag + "：甲看得到「送出了」", await pressUntil(sent, "邀他來看"));
      ck(tag + "：乙在大廳收到卡", await till(() => B.has(card)) && (await B.has(`/壹起看賽馬/.test((${card}).textContent)`))); await B.shot("1_收到卡");
      await B.press(cardBtn("接受"), "接受");
      ck(tag + "：乙進到賽馬", await till(() => B.has(q(".race-invite")), 40000));
      await shut();
      const seen = async (X, Y) => X.has(`(document.querySelector(".nb-casino") || document.body).innerText.includes(${JSON.stringify(Y.nick)})`);
      ck(tag + "：乙看得到甲", await till(() => seen(B, A), 30000));
      ck(tag + "：甲看得到乙", await till(() => seen(A, B), 30000));
      await A.shot("1_甲看到乙"); await B.shot("1_乙在賽馬");
      await openSheet(); ck(tag + "：在場的不列在館友名單", !(await A.has(row(B.nick)))); await shut();
      await B.clear(4); // 第一次進賽馬的說明卡會蓋住右上角
      await B.press(`[...document.querySelectorAll(".nb-casino button")].find(b => b.offsetParent && /^回賭場/.test(b.textContent.trim()))`, "回賭場");
      const t = Date.now();
      const back = await till(async () => { await shut(); await A.press(q(".race-invite"), "邀人"); await sleep(1500); return A.has(row(B.nick)); }, 150000);
      ck(tag + "：乙離開，甲那邊跟著更新", back, back ? Math.round((Date.now() - t) / 1000) + " 秒後可以再邀" : "150 秒後名單還是沒有乙");
      await A.shot("1_乙離開後"); await shut();
    });

    await section(tag + "｜2 乙正在德州", async () => {
      await away(B); await B.casino("德州"); await B.tap("/^坐下開桌/", "坐下開桌"); await B.until(`document.querySelector(".hd-board") || document.querySelector(".hdg")`, "坐好"); await sleep(1500);
      if (await B.has(q(".hdg"))) { await B.press(`document.querySelector(".hdg button")`, "收下"); await sleep(900); }
      if (await B.has(B.btn("/^看懂了/"))) await B.tap("/^看懂了/", "看懂了");
      await inviteRace(); await shut();
      ck(tag + "：打牌時卡片有出現", await till(() => B.has(card)));
      await B.shot("2_打牌時收到");
      ck(tag + "：人還在牌桌上", await B.has(q(".hd-board")));
      await B.press(cardBtn("接受"), "接受（還在牌桌）"); await sleep(700);
      ck(tag + "：按接受會說走不開", await B.has(text("打完離桌以後再按接受")));
      ck(tag + "：卡片留著", await B.has(card));
      await B.tap("/^離桌/", "離桌"); await sleep(1500);
      if (await B.has(B.btn("/^(確定|離開|離桌)/")) && (await B.has(q(".hd-board")))) await B.tap("/^(確定|離開|離桌)/", "確定離桌");
      await sleep(1500);
      ck(tag + "：離桌以後卡片看得到", await B.has(card)); await B.shot("2_離桌以後");
      await B.press(cardBtn("接受"), "接受");
      ck(tag + "：離桌後按得到、進到賽馬", await till(() => B.has(q(".race-invite")), 40000));
    });

    await section(tag + "｜3 婉拒", async () => {
      await away(B); await lobby(B); await clean();
      await inviteRace(); await till(() => B.has(card));
      await B.press(cardBtn("婉拒"), "婉拒");
      ck(tag + "：甲看到婉拒", await till(() => A.has(text("婉拒了邀請")), 15000)); await A.shot("3_婉拒");
      ck(tag + "：乙的卡收掉", (await count(B)) === 0);
      await shut();
    });

    await section(tag + "｜3 連按兩次", async () => {
      await clean(); await inviteRace();
      ck(tag + "：按過的鈕變「邀請送出了」按不下去", await A.has(`(b => b && b.disabled && /送出/.test(b.textContent))(${rowBtn(B.nick)})`));
      await shut(); ck(tag + "：再邀會說已經邀過", await pressUntil(() => A.has(text("已經邀請")), "再邀一次")); await A.shot("3_再邀");
      await sleep(1500); ck(tag + "：乙只有一張卡", (await count(B)) === 1, (await count(B)) + " 張");
      await shut();
    });

    await section(tag + "｜3 過期", async () => {
      ck(tag + "：甲看到沒有回應、過期", await till(() => A.has(text("邀請過期了")), 80000)); await A.shot("3_過期");
      ck(tag + "：乙的卡收掉", await till(async () => (await count(B)) === 0, 10000));
      ck(tag + "：甲的「送出了」收掉", !(await A.has(q(".inv-out"))));
    });

    await section(tag + "｜5 小視窗開著跨到下一場", async () => {
      await away(B); await A.casino("賽馬"); await lobby(B); await clean(); await sleep(1500);
      await till(async () => casRaceAt(Date.now()).step === "pay", 150000);
      const n = casRaceAt(Date.now()).race;
      await openSheet(); ck(tag + "：結算時開得了名單", await A.has(row(B.nick)));
      await till(async () => { const r = await doc("casinoRace/main").catch(() => null); return r && r.race > n; }, 60000); await sleep(3000);
      ck(tag + "：換場以後小視窗還在", await A.has(q(".race-sheet")) && await A.has(row(B.nick))); await A.shot("5_換場後");
      if (await A.has(rowBtn(B.nick))) await A.press(rowBtn(B.nick), "邀他來看");
      ck(tag + "：換場以後按得出去", await till(sent, 10000));
      ck(tag + "：乙收到卡", await till(() => B.has(card))); if (await B.has(card)) await B.press(cardBtn("婉拒"), "婉拒");
      await shut();
    });

    await section(tag + "｜6 名單開著會自己更新", async () => {
      await away(B); await A.casino("賽馬"); await sleep(1500); await A.clear(4); await clean(); await lobby(B);
      // 甲開一次名單就不再動它
      await openSheet(); ck(tag + "：開窗時名單上有乙", await A.has(row(B.nick)));
      // 開跑那一刻名單本來就會收掉：收掉就重開，不算壞
      let reopened = 0;
      const keep = async () => { if (await A.has(q(".race-sheet"))) return; await sleep(1500); if (await A.has(q(".race-invite"))) { reopened++; await A.press(q(".race-invite"), "邀人"); await sleep(1500); } };
      const gone = async () => { await keep(); return (await A.has(q(".race-sheet"))) && !(await A.has(row(B.nick))); }, here = async () => { await keep(); return A.has(row(B.nick)); };
      await B.casino("賽馬"); await sleep(1000); await B.clear(4);
      ck(tag + "：乙進了賽馬，名單上自己拿掉", await till(gone, 60000)); ck(tag + "：名單開得著", await till(async () => { await keep(); return A.has(q(".race-sheet")); }, 30000)); await A.shot("6_乙進來後");
      await B.press(`[...document.querySelectorAll(".nb-casino button")].find(b => b.offsetParent && /^回賭場/.test(b.textContent.trim()))`, "回賭場");
      let t = Date.now(); const back = await till(here, 60000);
      ck(tag + "：乙按回賭場，名單自己加回來", back, Math.round((Date.now() - t) / 1000) + " 秒"); await A.shot("6_回賭場後");
      // 直接關分頁的：伺服器 90 秒內還算他在看
      await B.press(`[...document.querySelectorAll(".nb-casino button")].find(b => b.offsetParent && /^賽馬/.test(b.textContent.trim()))`, "再進賽馬").catch(async () => { await B.casino("賽馬"); });
      ck(tag + "：乙再進賽馬，名單拿掉", await till(gone, 60000));
      await away(B); await lobby(B); t = Date.now();
      const again = await till(here, 240000);
      ck(tag + "：乙直接關分頁再回大廳，名單最後加回來", again, Math.round((Date.now() - t) / 1000) + " 秒" + (reopened ? "（中間開跑收掉、重開了 " + reopened + " 次）" : ""));
      if (again) { await A.press(rowBtn(B.nick), "邀他來看"); ck(tag + "：更新出來的那一列按得出去", await till(() => B.has(card))); if (await B.has(card)) await B.press(cardBtn("婉拒"), "婉拒"); }
      await shut();
    });

    for (const [name, game, btnSel, seated] of [["德州", "德州", "邀請同桌", ""], ["21 點", "21", "邀請同桌", ".nb-table"]]) {
      await section(tag + "｜4 " + name + "邀館友（甲是自由模式）", async () => {
        await away(A, B);
        if (game === "德州") {
          await A.casino("德州"); await A.tap("/^坐下開桌/", "坐下開桌"); await A.until(`document.querySelector(".hd-board") || document.querySelector(".hdg")`, "坐好"); await sleep(1500);
          if (await A.has(q(".hdg"))) { await A.press(`document.querySelector(".hdg button")`, "收下"); await sleep(900); }
          if (await A.has(A.btn("/^看懂了/"))) await A.tap("/^看懂了/", "看懂了");
        } else {
          const r = await A.call("casinoTable", { act: "open" }); if (!r.pid) throw new Error("開不了桌：" + r.reason);
          await A.casino(); if (!(await A.has(q(".nb-table")))) await A.tap("/回到牌桌|開壹桌/", "回到牌桌");
          await A.until(q(".nb-table"), "牌桌");
        }
        const pid = await rt("partyOf/" + A.uid);
        await lobby(B); await sleep(1500);
        await A.press(`[...document.querySelectorAll(".seats-empty")].find(e => e.offsetParent)`, "空位邀人"); await till(() => A.has(row(B.nick)), 15000); await A.shot("4_" + game + "_名單");
        await A.press(rowBtn(B.nick), btnSel);
        ck(tag + "：" + name + "邀請乙收到", await till(() => B.has(card))); await B.shot("4_" + game + "_收到");
        await B.press(cardBtn("接受"), "接受");
        ck(tag + "：" + name + "乙進到同一桌", await till(async () => (await rt("partyOf/" + B.uid)) === pid, 30000));
        ck(tag + "：" + name + "乙的畫面是牌桌", await till(() => B.has(seated ? q(seated) : `document.querySelector(".hd-board") || ${B.btn("/^坐下$/")}`), 40000)); await B.shot("4_" + game + "_進桌");
      });
    }

    for (const X of [A, B]) ck(X.nick + " 走完沒有網頁錯誤", !(await errs(X).catch(() => [])).length, (await errs(X).catch(() => [])).join("｜"));
    await away(A, B);
  }
});
