// 德州賭神版的隱形藥水，兩人同桌（電腦做記號、手機當別人）：誰看得到、別人那邊有沒有痕跡、到期、整桌上限。開關要先打開。
// 「別人拿到做過記號的牌」等不到（發牌是隨機的）：直接在模擬器的桌子資料上把記號指到對方手上那張。
"use strict";
const { walk, screen, godTable, doc, save, rt, log, ck, sleep } = require("./lib.cjs");

walk(async () => {
  const A = await screen("記號人", 1366, 650), B = await screen("旁觀人", 360, 640);
  const pid = await godTable(A, B);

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
    ck(name + "：別人收到的資料沒有記號", !(h.glow || []).length && !(c.glow || []).length && (h.marks || []).length === (o || 0) && (c.marks || []).length === (o || 0) && !/"inkN"|"ink":\[/.test(JSON.stringify(p.seats || [])),
      `推送 glow ${(h.glow || []).length} marks ${(h.marks || []).length}｜回應 glow ${(c.glow || []).length} marks ${(c.marks || []).length}｜座位裡像記號的 ${(JSON.stringify(p.seats || []).match(/"inkN"|"ink":\[/g) || []).join("；") || "無"}`);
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

  // 寫假牌（開關 ink.edit）：真的點完整個流程，A 在自己第壹張上寫別張，B 用隱形眼鏡看
  v = await go(x => myTurn(x) && x.hand > v.hand, "寫假牌的那壹手");
  let t2 = await tab(); const wrote = t2.deck[0], suit = Math.floor(wrote / 13), rank = wrote % 13, ink0 = v.hi.have.ink, seenB = JSON.stringify(await pushed(B)); // deck[0]：沒發出去、也不會翻到的牌
  await A.press(`document.querySelector(".hdi-item.ink")`, "藥水"); await A.press(A.btn("/^寫假牌$/"), "寫假牌");
  await A.press(`document.querySelector('.cas-card[data-pick="0"]')`, "要寫的牌"); await A.shot("05_寫成哪張");
  await A.press(`document.querySelectorAll(".hdi-suit")[${suit}]`, "花色"); await A.press(`document.querySelectorAll(".hdi-rank")[${rank}]`, "數字");
  await A.press(`document.querySelector(".hdi-write .hdi-go button.primary")`, "寫成"); await sleep(1000);
  v = await view(A); const h3 = v.hand; // 寫完馬上查：拖太久這壹手就過了
  let drew = false; for (let i = 0; i < 32 && !drew; i++) { drew = await A.has(`document.querySelector(".hdi-wrote")`); if (!drew) await sleep(250); } // 伺服器回得慢就多等壹下
  if (!drew) log("畫面狀態", await A.B.run(`JSON.stringify({ over: [...document.querySelectorAll(".hdi-over")].map(e => e.className), seats: [...document.querySelectorAll(".seats-seat.cas-seat")].map(e => [e.className, e.querySelectorAll(".seats-cards .cas-card").length]), ink: document.querySelector(".hdi-item.ink em")?.textContent, card: !!document.querySelector(".hdi-card"), errs: __errs.slice(0, 3) })`)); await A.shot("06_寫好");
  ck("改得成：少壹瓶、自己知道寫了什麼", v.hi.have.ink === ink0 - 1 && !!v.hi.relabel && v.hi.relabel.card === wrote && v.hi.relabel.idx === 0, `${ink0}→${v.hi.have.ink}`);
  ck("自己的牌上有「寫著」的字", drew, `手 ${h3}／${v.phase}`);
  ck("寫假牌那壹下，別人收到的資料壹個字都沒變", JSON.stringify(await pushed(B)) === seenB);
  await go(x => x.phase === "play" && x.hand === h3 && x.toAct === B.uid, "同壹手輪到看的人"); await sleep(1500); // 眼鏡輪到自己才能用
  await B.press(`document.querySelector(".hdi-item.west")`, "隱形眼鏡"); await B.press(`document.querySelector(".hdi-card .hdi-go button.primary")`, "用隱形眼鏡");
  await B.press(`document.querySelector(".seats-seat.hdi-pick")`, "選對手"); await sleep(2500);
  const hb = (await view(B)).hi || {}, got = (hb.seen && (hb.seen.cards || [hb.seen.card])) || []; await B.shot("07_看到寫的字");
  ck("戴眼鏡的看到寫的那張", got[0] === wrote, "看到 " + got.length + " 張");
  ck("別人的畫面看不出有寫字", !(await B.has(`document.querySelector(".hdi-wrote")`)));
  // 退藥水（決定 0285）：只有隱形眼鏡看過，打完退給寫的人
  v = await go(x => x.hand === h3 && x.phase === "over", "寫假牌那壹手打完"); await sleep(1500);
  ck("退：沒人用漂亮國眼鏡看，藥水回來、畫面有說", !!v.hi.inkBack && v.hi.have.ink === ink0 && /退你壹瓶/.test(await A.B.run("document.body.innerText")), `${ink0}→${v.hi.have.ink}`); await A.shot("08_退");
  ck("退：別人看不到退藥水的事", !((await view(B)).hi || {}).inkBack && !/退你壹瓶/.test(await B.B.run("document.body.innerText")));

  // 不退：換旁觀的人寫，記號人用有框看那一張
  await go(x => x.phase === "play" && x.hand > h3 && x.toAct === B.uid, "輪到旁觀人寫假牌"); await sleep(1500);
  const w2 = (await tab()).deck[0], inkB = (await view(B)).hi.have.ink;
  await B.press(`document.querySelector(".hdi-item.ink")`, "藥水"); await B.press(B.btn("/^寫假牌$/"), "寫假牌");
  await B.press(`document.querySelector('.cas-card[data-pick="0"]')`, "要寫的牌"); await B.shot("09_手機寫成哪張");
  await B.press(`document.querySelectorAll(".hdi-suit")[${Math.floor(w2 / 13)}]`, "花色"); await B.press(`document.querySelectorAll(".hdi-rank")[${w2 % 13}]`, "數字");
  await B.press(`document.querySelector(".hdi-write .hdi-go button.primary")`, "寫成"); await sleep(1500);
  const h4 = (await view(B)).hand;
  await go(x => x.phase === "play" && x.hand === h4 && x.toAct === A.uid, "同壹手輪到記號人"); await sleep(1500);
  await A.press(`document.querySelector(".hdi-item.us")`, "有框眼鏡"); await A.press(`document.querySelector(".hdi-card .hdi-go button.primary")`, "用有框眼鏡");
  await A.press(`document.querySelector(".seats-seat.hdi-pick")`, "選對手"); await sleep(2500);
  const seenAt = (((await view(A)).hi || {}).seen || {}).idx;
  // 有框看哪壹張是隨機的：看到另壹張就把寫的字搬到那張，才量得到「不退」
  if (seenAt === 1) await put(x => { const r = x.seats[B.uid].hi.relabel; r.idx = 1; r.on = x.seats[B.uid].hole[1]; x.seats[A.uid].hi.sawWrote = true; }); // 「看的時候有寫字」也要跟著補
  await go(x => x.hand === h4 && x.phase === "over", "第二次打完"); await sleep(1500);
  const vb = await view(B);
  ck("不退：有框看了那一張，藥水不回來、也不說", (seenAt === 0 || seenAt === 1) && !vb.hi.inkBack && vb.hi.have.ink === inkB - 1, `看第 ${seenAt} 張，${inkB}→${vb.hi.have.ink}`);
  ck("不退：只有寫的人知道誰看了", (vb.hi.inkSeen || []).length === 1 && /看了你寫 .{1,4} 的那張/.test(await B.B.run("document.body.innerText")) && !((await view(A)).hi || {}).inkSeen); await B.shot("10_被看了");

  // 到期：第 10 手還亮，下一手不亮也不列
  const h0 = (await tab()).hand; v = await go(x => myTurn(x) && x.hand > h0, "下一手");
  t = await tab(); const last = t.seats[B.uid].hole[0];
  await put(x => { x.seats[A.uid].ink = [{ card: last, hand: x.hand - 10, n: 91 }]; });
  await act(A); await sleep(2500); v = await view(A);
  ck("做完第十手還看得到", (v.hi.marks || []).some(m => m.card === last && m.left === 0) && (v.phase !== "play" || (v.hi.glow || []).some(g => g.card === last))); await A.shot("03_最後一手");
  const h1 = v.hand; v = await go(x => x.phase === "play" && x.hand > h1, "到期那一手");
  ck("過了十手就不列、不亮", !(v.hi.marks || []).some(m => m.card === last) && !(v.hi.glow || []).some(g => g.card === last));

  // 上限是每人自己算（兩個）：第三個做下去，自己最舊的下一手起悄悄不亮，做的人清單照列；別人的不受影響
  v = await go(myTurn, "放記號");
  await put(x => { const d = x.deck; x.seats[A.uid].ink = [101, 102, 103].map((n, i) => ({ card: d[i], hand: x.hand, n })); x.seats[B.uid].ink = [{ card: d[3], hand: x.hand, n: 104 }]; });
  const h2 = v.hand; v = await go(x => myTurn(x) && x.hand > h2, "上限生效的下一手");
  t = await tab(); const mine = t.seats[A.uid].ink || [];
  ck("超過每人上限：自己最舊的熄掉、其他的和別人的還亮", mine.filter(m => m.n === 101 && m.gone).length === 1 && mine.filter(m => !m.gone).length === 2 && (t.seats[B.uid].ink || []).some(m => m.n === 104 && !m.gone));
  ck("做的人清單三個都照列", (v.hi.marks || []).length === 3);
  const c0 = t.seats[B.uid].hole[0], c1 = t.seats[B.uid].hole[1];
  await put(x => { for (const m of x.seats[A.uid].ink) m.card = m.n === 101 ? c0 : m.n === 102 ? c1 : x.deck[5]; });
  await act(A); await sleep(2500); v = await view(A);
  if (v.phase === "play") { ck("熄掉的那張看不出來、亮著的看得到", (v.hi.glow || []).length === 1 && v.hi.glow[0].card === c1); await A.shot("04_上限"); await clean("上限", 1); }
  else ck("這一手提早結束，沒看到上限的框", false, v.phase);

  for (const X of [B, A]) await X.call("partyAction", { pid, act: "leave" });
});
