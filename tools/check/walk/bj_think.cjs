// 21 點兩人同桌（電腦＋手機）：旅客一位一位動作、超時、點桌子跳過、關掉網頁再回來。
"use strict";
const { walk, screen, rt, log, ck, sleep } = require("./lib.cjs");
const REC = `(() => { window.__rec = []; let last = ""; clearInterval(window.__iv); window.__iv = setInterval(() => {
  const think = (document.body.innerText.match(/([^\\n·・]{1,8}?) ?想壹下/) || [])[1] || "";
  if (think !== last) { last = think; __rec.push({ t: Date.now(), think }); }
}, 100); })()`;

walk(async () => {
  const A = await screen("電腦甲", 1366, 650), B = await screen("手機乙", 360, 640);
  const txt = X => X.B.run(`document.body.innerText`);
  const thinking = async X => ((await txt(X)).match(/([^\n·・]{1,8}?) ?想壹下/) || [])[1] || "";
  const mine = async X => +(((await txt(X)).match(/輪到你：還有 ?(\d+)/) || [])[1] || 0);
  const atTable = `[...document.querySelectorAll("button")].some(b => b.offsetParent && b.textContent.trim() === "離桌")`;
  await A.casino(); await B.casino();
  const inv = await A.call("invite", { to: B.uid, kind: "table" }); ck("邀得出去", !!inv.iid);
  await sleep(3000); await B.tap("/^(好|接受|加入|一起|去看看|過去)/", "接受邀請"); await sleep(4000);
  if (!(await B.has(atTable)) && await B.has(B.btn("/回到牌桌/"))) await B.tap("/回到牌桌/", "回到牌桌");
  const pid = await rt("partyOf/" + B.uid); if (!pid) throw new Error("沒有桌子");
  for (let k = 0; k < 4 && !(await A.has(atTable)); k++) { if (await A.has(A.btn("/開壹桌|回到牌桌/"))) await A.tap("/開壹桌|回到牌桌/", "回到牌桌"); await sleep(3000); await A.clear(2); }
  await B.until(atTable, "手機上桌"); ck("兩人同桌", (await A.has(atTable)) && (await rt("partyOf/" + A.uid)) === pid);
  await A.shot("01_上桌"); await B.shot("01_上桌");
  let guests = 0;
  for (let n = 0; n < 6 && guests < 2; n++) { // 兩邊各帶一位；旅客可能婉拒，多問幾輪
    const X = n % 2 ? B : A, w = await X.call("casinoTable", { act: "npcWho", pid }); log("邀得動", (w.who || []).length, "位｜邀不到的原因", [...new Set((w.off || []).map(x => x.why))].join("、") || "無", w.ok === false ? w.reason : "");
    for (const x of w.who || []) { const r = await X.call("casinoTable", { act: "npcInvite", pid, npc: x.id }); if (r.invite && r.invite.accepted) { guests++; break; } log("沒坐下：", r.invite ? "婉拒" : r.reason); }
    if (!guests) await sleep(5000);
  }
  ck("至少壹位旅客坐下", guests >= 1, guests + " 位");
  await A.B.run(REC); await B.B.run(REC);
  const view = () => A.view("casinoTable", pid);
  let shots = 0, closed = false; const did = {};
  for (let round = 1; round <= 7; round++) {
    let v = await view(), s0 = Date.now();
    while (v.phase !== "bet" && Date.now() - s0 < 60000) { await sleep(700); v = await view(); }
    await sleep(600);
    for (const X of [B, A]) { const r = await X.call("casinoTable", { act: "bet", pid, text: "1000" }); if (!r.ok) ck(X.nick + " 下得了注", false, r.reason); }
    log("—— 第", round, "局");
    s0 = Date.now(); let pressed = 0;
    while (Date.now() - s0 < 90000) {
      const th = await thinking(B);
      if (th) {
        if (shots < 4) {
          shots++; await B.shot("想_" + shots); await A.shot("想_" + shots);
          const o = await B.B.run(`(() => { const e = [...document.querySelectorAll("*")].find(e => !e.children.length && e.textContent.trim() === "…" && e.offsetParent); if (!e) return null; const b = (e.closest("[class*=bub]") || e).getBoundingClientRect(); const hit = [...document.querySelectorAll(".cas-card, .seats-plate, [class*=total]")].filter(c => !c.contains(e)).filter(c => { const y = c.getBoundingClientRect(); return Math.min(b.right, y.right) - Math.max(b.left, y.left) > 2 && Math.min(b.bottom, y.bottom) - Math.max(b.top, y.top) > 2; }).map(c => c.className.split(" ")[0]); return { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height), hit }; })()`);
          log("手機「…」", JSON.stringify(o), "跳過提示", (await txt(B)).includes("直接看結果"));
        }
        if (round === 3 && !did.skip) {
          did.skip = 1;
          const p = await B.B.run(`(() => { for (let y = 200; y < 360; y += 10) { const e = document.elementFromPoint(180, y); if (e && !e.closest("button, .seats-plate")) return { x: 180, y }; } return null; })()`);
          if (p) { await B.touch(p); await sleep(500); ck("手機點桌子可以跳過", !(await thinking(B))); await B.shot("跳過後"); }
        }
        if (round === 5 && !did.close) {
          did.close = 1; closed = true; await B.B.send("Page.navigate", { url: "about:blank" }); // 等於關掉網頁（goto 只准開 localhost）
          await sleep(8000); await B.casino();
          if (!(await B.has(atTable)) && await B.has(B.btn("/回到牌桌/"))) await B.tap("/回到牌桌/", "回到牌桌");
          await B.until(atTable, "回到牌桌"); await B.B.run(REC); await sleep(800); await B.shot("回來後"); ck("關掉網頁再回來沒卡住", true);
        }
        await sleep(150); continue;
      }
      const who = (await mine(A)) ? A : (await mine(B)) ? B : null;
      if (who && await who.has(who.btn("/^停牌/"))) {
        const sec = await mine(who), since = pressed ? ((Date.now() - pressed) / 1000).toFixed(1) : "-";
        log("輪到", who.nick, "剩", sec, "秒｜上次按完", since, "秒前"); if (!closed) ck("輪到真人時倒數沒被吃掉", sec >= 21, sec + " 秒"); closed = false;
        if (who === B && round === 2 && !did.timeout) {
          did.timeout = 1; const t = Date.now(); let x = await view(); while (x.turn === B.uid && x.phase === "play" && Date.now() - t < 45000) { await sleep(1000); x = await view(); }
          ck("放著不按會自己往下走", x.turn !== B.uid || x.phase !== "play", ((Date.now() - t) / 1000).toFixed(0) + " 秒"); await B.shot("超時後"); pressed = 0; continue;
        }
        if (who === A && !did.hit && await who.has(who.btn("/^要牌/"))) { did.hit = 1; await who.tap("/^要牌/", "要牌"); } else await who.tap("/^停牌/", "停牌");
        pressed = Date.now(); await sleep(500); continue;
      }
      v = await view();
      if (v.phase === "result" && !(await thinking(A)) && !(await thinking(B))) break;
      await sleep(300);
    }
    v = await view(); log("這局旅客每下停（秒）", (v.slow || []).map(x => (x.think / 1000).toFixed(1)).join("、") || "沒有動作");
    if (round === 1) { await sleep(2500); await A.shot("結果"); await B.shot("結果"); }
  }
  const seq = X => X.B.run(`(window.__rec || []).map(r => r.think).filter((x, i, a) => x && x !== a[i - 1])`), sa = await seq(A), sb = await seq(B), n = Math.min(sa.length, sb.length, 8);
  ck("最後幾位兩邊順序一樣", n > 0 && sa.slice(-n).join() === sb.slice(-n).join(), n + " 下");
  log("連著想最久（秒）", await A.B.run(`(() => { let s = 0, m = 0; for (const r of window.__rec) { if (r.think) s = s || r.t; else if (s) { m = Math.max(m, r.t - s); s = 0; } } return m / 1000; })()`));
  await B.call("partyAction", { pid, act: "leave" }); await A.call("partyAction", { pid, act: "leave" });
});
