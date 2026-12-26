// 德州賭神版的隱形藥水，兩人同桌（電腦做記號、手機當別人）：誰看得到、別人那邊有沒有痕跡、到期、整桌上限。開關要先打開。
// 「別人拿到做過記號的牌」等不到（發牌是隨機的）：直接在模擬器的桌子資料上把記號指到對方手上那張。
"use strict";
const { walk, screen, doc, save, rt, log, ck, sleep } = require("./lib.cjs");

walk(async () => {
  const A = await screen("記號人", 1366, 650), B = await screen("旁觀人", 360, 640);
  const hdg = async X => { if (await X.has(`document.querySelector(".hdg")`)) { await X.press(`document.querySelector(".hdg button")`, "收下"); await sleep(900); } };
  const seated = `document.querySelector(".hdg") || document.querySelector(".hd-board")`;
  await A.casino("德州");
  await A.press(`[...document.querySelectorAll(".hdi-ed")].find(e => /賭神版/.test(e.textContent))`, "賭神版"); await A.tap("/^坐下開桌/", "坐下開桌"); await A.until(seated, "坐好"); await sleep(1200); await hdg(A);
  const pid = await rt("partyOf/" + A.uid);
  await B.casino("德州"); if (await B.has(B.btn("/^現在有/"))) { await B.tap("/^現在有/", "現在有幾桌"); await sleep(800); }
  await B.tap("/^要求入桌/", "要求入桌");
  await A.press(`[...document.querySelectorAll("button")].find(b => b.offsetParent && !b.disabled && /^(好|讓他|同意|請坐|讓.*坐)/.test(b.textContent.trim()))`, "同意加入", 30000);
  await B.until(`${seated} || ${B.btn("/^坐下/")}`, "手機被讓進去"); await sleep(1000); await hdg(B);
  if (await B.has(B.btn("/^坐下/"))) { await B.tap("/^坐下/", "坐下"); await sleep(1500); await hdg(B); }
  for (const X of [A, B]) if (await X.has(X.btn("/^看懂了/"))) await X.tap("/^看懂了/", "看懂了");

  const tab = () => doc("casinoHoldem/" + pid), put = async f => { const t = await tab(); f(t); await save("casinoHoldem/" + pid, t); };
  const view = X => X.view("casinoHoldem", pid);
  const pushed = async X => JSON.parse(((await rt(`holdemView/${pid}/${X.uid}`)) || {}).j || "{}"); // 網頁實際收到的那一份
  const act = async X => { const q = X.btn("/^(過牌|跟注)/"); if (await X.has(q)) { await X.press(q, "過牌或跟注"); await sleep(700); return true; } return false; };
  // 一路過牌／跟注，走到 ok(view) 為止
  const go = async (ok, what, ms = 120000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      const v = await view(A); if (ok(v)) return v;
      if (v.toAct === A.uid) await act(A); else if (v.toAct === B.uid) await act(B); else await sleep(800);
    }
    throw new Error("走不到：" + what);
  };
  const myTurn = v => v.phase === "play" && v.toAct === A.uid && v.seats.filter(s => s.st === "in").length >= 2;
  const inked = X => X.B.run(`document.querySelectorAll(".hdi-inked").length`);
  const clean = async (name, o) => { // 別人那邊：收到的資料和畫面都不能有記號的痕跡
    const p = await pushed(B), h = p.hi || {}, c = (await view(B)).hi || {};
    ck(name + "：別人收到的資料沒有記號", !(h.glow || []).length && !(c.glow || []).length && (h.marks || []).length === (o || 0) && (c.marks || []).length === (o || 0) && !/"inkN"|"ink":\[|記號/.test(JSON.stringify(p.seats || [])),
      `推送 glow ${(h.glow || []).length} marks ${(h.marks || []).length}｜回應 glow ${(c.glow || []).length} marks ${(c.marks || []).length}｜座位裡像記號的 ${(JSON.stringify(p.seats || []).match(/"inkN"|"ink":\[|.{0,12}記號.{0,6}/g) || []).join("；") || "無"}`);
    ck(name + "：別人的畫面沒有記號的框", (await inked(B)) === 0);
  };

  let v = await go(myTurn, "輪到做記號的人");
  ck("賭神版看得到藥水", await A.has(`document.querySelector(".hdi-item.ink")`));
  await sleep(1500);
  const before = JSON.stringify(await pushed(B)), have0 = v.hi.have.ink;
  await A.press(`document.querySelector(".hdi-item.ink")`, "藥水"); await A.press(`document.querySelector(".hdi-card .hdi-go button.primary")`, "用藥水");
  await A.press(`document.querySelector('.cas-card[data-pick="0"]')`, "選第一張牌"); await sleep(2500);
  v = await view(A); await A.shot("01_做完記號"); await B.shot("01_別人");
  ck("做得成：少一瓶、清單多一筆", v.hi.have.ink === have0 - 1 && (v.hi.marks || []).length === 1, `${have0}→${v.hi.have.ink}`);
  ck("做記號那一下，別人收到的資料一個字都沒變", JSON.stringify(await pushed(B)) === before);
  await clean("剛做完");

  // 對方手上那張是我做過記號的
  v = await go(myTurn, "再輪到我");
  let t = await tab(); const b0 = t.seats[B.uid].hole[0];
  await put(x => { x.seats[A.uid].ink = [{ card: b0, hand: x.hand, n: 90 }]; });
  await act(A); await sleep(2500);
  v = await view(A);
  if (v.phase === "play") {
    ck("只有我看得到那張", (v.hi.glow || []).some(g => g.uid === B.uid && g.idx === 0 && g.card === b0));
    ck("我的畫面上有框", (await inked(A)) === 1); await A.shot("02_看到記號"); await B.shot("02_別人"); await clean("對方拿到");
  } else ck("這一手提早結束，沒看到框", false, v.phase);

  // 到期：第 10 手還亮，下一手不亮也不列
  const h0 = (await tab()).hand; v = await go(x => myTurn(x) && x.hand > h0, "下一手");
  t = await tab(); const last = t.seats[B.uid].hole[0];
  await put(x => { x.seats[A.uid].ink = [{ card: last, hand: x.hand - 10, n: 91 }]; });
  await act(A); await sleep(2500); v = await view(A);
  ck("做完第十手還看得到", (v.hi.marks || []).some(m => m.card === last && m.left === 0) && (v.phase !== "play" || (v.hi.glow || []).some(g => g.card === last))); await A.shot("03_最後一手");
  const h1 = v.hand; v = await go(x => x.phase === "play" && x.hand > h1, "到期那一手");
  ck("過了十手就不列、不亮", !(v.hi.marks || []).some(m => m.card === last) && !(v.hi.glow || []).some(g => g.card === last));

  // 整桌上限：三個記號，最舊的下一手起悄悄不亮，做的人清單照列
  v = await go(myTurn, "放三個記號");
  await put(x => { const d = x.deck; x.seats[A.uid].ink = [{ card: d[0], hand: x.hand, n: 101 }, { card: d[1], hand: x.hand, n: 102 }]; x.seats[B.uid].ink = [{ card: d[2], hand: x.hand, n: 103 }]; });
  const h2 = v.hand; v = await go(x => myTurn(x) && x.hand > h2, "上限生效的下一手");
  t = await tab(); const mine = t.seats[A.uid].ink || [];
  ck("超過整桌上限：最舊的那個熄掉、其他兩個還亮", mine.filter(m => m.n === 101 && m.gone).length === 1 && mine.some(m => m.n === 102 && !m.gone) && (t.seats[B.uid].ink || []).some(m => m.n === 103 && !m.gone));
  ck("做的人清單兩個都照列", (v.hi.marks || []).length === 2);
  const c0 = t.seats[B.uid].hole[0], c1 = t.seats[B.uid].hole[1];
  await put(x => { for (const m of x.seats[A.uid].ink) m.card = m.n === 101 ? c0 : c1; });
  await act(A); await sleep(2500); v = await view(A);
  if (v.phase === "play") { ck("熄掉的那張看不出來、亮著的看得到", (v.hi.glow || []).length === 1 && v.hi.glow[0].card === c1); await A.shot("04_上限"); await clean("上限", 1); }
  else ck("這一手提早結束，沒看到上限的框", false, v.phase);

  for (const X of [B, A]) await X.call("partyAction", { pid, act: "leave" });
});
