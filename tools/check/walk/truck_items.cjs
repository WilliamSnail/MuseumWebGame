// 餐車賣的牌桌道具（巧克力）：扣款、上限、籌碼不夠、重新整理、兩個畫面各買、原本的吃的、德州賭神版吃得到。
"use strict";
const { walk, screen, rt, log, ck, sleep } = require("./lib.cjs");

walk(async () => {
  const A = await screen("車客", 1366, 650), P = await screen("車客", 360, 640); // 同一個帳號、兩個畫面
  const card = X => X.B.run(`(() => { const c = document.querySelector('.dn-card[data-food="tk-choco"]'); if (!c) return null; c.scrollIntoView({ block: "center" }); const b = c.querySelector(".dn-buy"); return { text: c.innerText.replace(/\\s+/g, " "), btn: b.textContent.trim(), off: b.disabled }; })()`);
  const buy = async (X, food = "tk-choco") => { await X.B.run(`document.querySelector('.dn-card[data-food="${food}"]')?.scrollIntoView({ block: "center" })`); await sleep(600); await X.press(`document.querySelector('.dn-card[data-food="${food}"] .dn-buy')`, "買"); };
  const settle = () => sleep(5000);
  const snap = async () => { const x = await A.wallet(); return { chips: x.chips, choco: (x.hdi || {}).choco || 0, had: ((x.hdi || {}).truck || {}).choco || 0, day: ((x.hdi || {}).truck || {}).day || "" }; };
  const tab = (X, name) => X.B.run(`[...document.querySelectorAll(".dn-tab")].find(b => b.textContent === "${name}")?.click()`); // 戒指手錶開賣以後分頁，沒開賣沒有頁籤
  const truck = async X => { await X.casino("餐車"); await tab(X, "牌桌用的"); await sleep(600); };

  await A.setWallet(x => { x.hdi = { gift: true }; }); // 開幕禮當作領過了：沒領的人身上會先留位子，今天買不到第五塊
  await truck(A); const s0 = await snap(); let c = await card(A); await A.shot("01_餐車");
  ck("餐車有巧克力卡", !!c);
  ck("餐車看不到隱形藥水", !(await A.has(`/藥水/.test(document.querySelector(".nb-casino").textContent)`)));
  await buy(A); await sleep(900); await A.shot("02_刷卡中"); await settle();
  let s1 = await snap(); c = await card(A); await A.shot("03_買一塊後");
  ck("照價扣一次", s0.chips - s1.chips === 500);
  ck("你有多一、還可以買少一", c.text.includes("你有 " + s1.choco) && c.text.includes("還可以買 4 塊") && s1.had === 1, c.text.match(/還可以買 \d+ 塊 你有 \d+/)?.[0]);
  for (let i = 0; i < 6 && !(await card(A)).off; i++) { await buy(A); await settle(); }
  s1 = await snap(); c = await card(A); await A.shot("04_買滿");
  ck("買滿五塊按不下去", c.off && s1.had === 5 && s0.chips - s1.chips === 2500, c.btn);
  const r6 = await A.call("casino", { act: "truckItem", k: "choco", had: 5, day: s1.day, id: "x6" }); ck("第六塊伺服器也不給", !r6.bought);
  await truck(A); c = await card(A); ck("重新整理後數量還在", (await snap()).choco === s1.choco && c.text.includes("你有 " + s1.choco) && c.off);
  await truck(P); c = await card(P); await P.shot("05_手機_買滿"); ck("手機看到的一樣", c.off && c.text.includes("你有 " + s1.choco));
  await A.setWallet(x => { delete x.hdi.truck; x.chips = 300; }); await truck(P); c = await card(P); await P.shot("06_手機_籌碼不夠");
  ck("籌碼不夠按不下去", c.off && /籌碼不夠/.test(c.btn), c.btn);
  await P.call("casino", { act: "truckItem", k: "choco", had: 0, day: s1.day, id: "p1" }); ck("籌碼不夠伺服器不扣", (await snap()).chips === 300);
  await A.setWallet(x => { x.chips = 5000000; }); await truck(P); await P.shot("07_手機_可以買");
  await buy(P); await settle(); await P.shot("08_手機_買一塊後"); ck("手機買得到", (await snap()).had === 1);

  // 兩個畫面：先當成已經買了三塊，兩邊都打開再輪流按
  const day = (await snap()).day; await A.setWallet(x => { x.hdi.truck = { day, choco: 3 }; });
  await truck(A); await truck(P); const b0 = await snap();
  for (const X of [A, P, A, P]) { if (!(await card(X)).off) { await buy(X); await settle(); } const s = await snap(), k = await card(X); log(X.W < 760 ? "手機按完" : "電腦按完", "今天第", s.had, "塊｜鈕：", k.btn); }
  const b1 = await snap(); ck("兩個畫面合計不超過五塊、沒多扣", b1.had === 5 && b1.choco - b0.choco === 2 && b0.chips - b1.chips === 1000, `多了 ${b1.choco - b0.choco} 塊`);
  await A.setWallet(x => { x.hdi.truck = { day, choco: 4 }; }); const u0 = await snap();
  await Promise.all(["a", "b", "c"].map(i => A.call("casino", { act: "truckItem", k: "choco", had: 4, day, id: "race" + i })));
  const u1 = await snap(); ck("同一瞬間送三次只成一次", u1.had === 5 && u0.chips - u1.chips === 500);

  // 原本的吃的
  await truck(A); await tab(A, "吃的"); await sleep(600); const f0 = await snap();
  const food = await A.B.run(`(() => { const c = [...document.querySelectorAll(".dn-card:not(.dn-tkc)")].find(c => { const b = c.querySelector(".dn-buy"); return b && !b.disabled; }); return c && c.dataset.food; })()`);
  await buy(A, food); await sleep(400); await A.shot("09_吃的_刷卡1"); await sleep(900); await A.shot("10_吃的_刷卡2"); await settle(); await A.shot("11_吃的_買完");
  const f1 = await snap(), tray = await A.has(`[...document.querySelectorAll(".dn-tray img.dn-food")].some(i => i.src.includes("m-${food}") && i.naturalWidth > 0)`);
  ck("吃的照舊：扣錢、托盤上有、道具沒動", f0.chips > f1.chips && tray && f1.choco === f0.choco);

  // 德州賭神版吃得到
  await A.casino("德州");
  await A.press(`[...document.querySelectorAll(".hdi-ed")].find(e => /賭神版/.test(e.textContent))`, "賭神版"); await A.tap("/^坐下開桌/", "坐下開桌"); await A.until(`document.querySelector(".hdg") || document.querySelector(".hd-board")`, "坐好"); await sleep(1200);
  if (await A.has(`document.querySelector(".hdg")`)) await A.press(`document.querySelector(".hdg button")`, "收下");
  const pid = await rt("partyOf/" + A.uid);
  for (let n = 0; n < 2; n++) { const q = await A.call("casinoHoldem", { act: "npcWho", pid }); for (const x of q.who || []) { const r = await A.call("casinoHoldem", { act: "npcInvite", pid, npc: x.id }); if (r.invite && r.invite.accepted) break; } }
  const s3 = await snap(), item = `[...document.querySelectorAll(".hdi-item")].find(e => e.offsetParent && e.getAttribute("aria-label").startsWith("巧克力"))`;
  await A.until(`/輪到你\\s*[·・]/.test(document.body.innerText) && !/想壹下/.test(document.body.innerText) && ${item} && !${item}.classList.contains("off")`, "輪到我", 120000);
  if (await A.has(A.btn("/^看懂了/"))) await A.tap("/^看懂了/", "看懂了");
  const label = await A.B.run(`${item}.getAttribute("aria-label")`); ck("德州的巧克力數量對", label.includes("剩 " + s3.choco + " 次"), label.split("，").slice(0, 2).join("，"));
  await A.shot("12_德州"); await A.press(item, "巧克力"); await A.until(`document.querySelector(".hdi-card")`, "小卡"); await A.press(`document.querySelector(".hdi-card .hdi-go button.primary")`, "吃"); await sleep(2000); await A.shot("13_吃了");
  ck("吃得到、少一塊", (await snap()).choco === s3.choco - 1);
  await A.call("partyAction", { pid, act: "leave" });
});
