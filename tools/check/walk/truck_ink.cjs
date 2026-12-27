// 餐車賣隱形藥水：照價扣、一天一瓶、籌碼不夠、手機一樣。開關 truck.goods.ink.on 要先打開。
"use strict";
const path = require("path"), { pathToFileURL } = require("url");
const { walk, screen, log, ck, sleep } = require("./lib.cjs");

walk(async () => {
  const { NUM } = await import(pathToFileURL(path.resolve(__dirname, "../../../shared/core/config.js")).href);
  const price = NUM.casino.truck.goods.ink.price;
  const A = await screen("藥水客", 1366, 650), P = await screen("藥水客", 360, 640);
  const q = `document.querySelector('.dn-card[data-food="tk-ink"]')`;
  const card = X => X.B.run(`(() => { const c = ${q}; if (!c) return null; c.scrollIntoView({ block: "center" }); const b = c.querySelector(".dn-buy"); return { text: c.innerText.replace(/\\s+/g, " "), btn: b.innerText.replace(/\\s+/g, " "), off: b.disabled || b.getAttribute("aria-disabled") === "true" }; })()`);
  const snap = async () => { const x = await A.wallet(), h = x.hdi || {}; return { chips: x.chips, ink: h.ink || 0, had: (h.truck || {}).ink || 0, day: (h.truck || {}).day || "" }; };
  const truck = async X => { await X.casino("餐車"); await X.B.run(`[...document.querySelectorAll(".dn-tab")].find(b => b.textContent === "牌桌用的")?.click()`); await sleep(600); };
  const buy = async X => { await X.B.run(`${q}?.scrollIntoView({ block: "center" })`); await sleep(600); await X.press(`${q}.querySelector(".dn-buy")`, "買藥水"); await sleep(300); const ask = await X.B.run(`${q}.querySelector(".dn-buy").innerText`); ck("貴的要按兩次：第一下先問", /買壹瓶？|確定/.test(ask), ask); await X.press(`${q}.querySelector(".dn-buy")`, "確定買"); await sleep(5000); };

  await A.setWallet(x => { x.hdi = { gift: true, got: (x.hdi || {}).got }; x.chips = 5000000; });
  await truck(A); const s0 = await snap(); let c = await card(A); await A.shot("01_餐車");
  ck("餐車有隱形藥水", !!c, c && c.text);
  await buy(A); let s1 = await snap(); c = await card(A); await A.shot("02_買後");
  ck("照價扣一次、多一瓶", s0.chips - s1.chips === price && s1.ink === s0.ink + 1 && s1.had === 1, `扣 ${s0.chips - s1.chips}／價 ${price}｜瓶 ${s0.ink}→${s1.ink}`);
  ck("一天一瓶：按不下去", c.off, c.btn);
  const r2 = await A.call("casino", { act: "truckItem", k: "ink", had: 1, day: s1.day, id: "ink2" }); ck("第二瓶伺服器也不給", !r2.bought && (await snap()).chips === s1.chips, r2.reason);
  await truck(P); c = await card(P); await P.shot("03_手機_買過"); ck("手機看到一樣：今天買過了", c && c.off, c && c.btn);
  await A.setWallet(x => { delete x.hdi.truck; x.chips = price - 1; }); await truck(P); c = await card(P); await P.shot("04_手機_不夠");
  ck("籌碼不夠按不下去", c.off && /籌碼不夠/.test(c.btn), c.btn);
  const s2 = await snap(); await P.call("casino", { act: "truckItem", k: "ink", had: 0, day: s1.day, id: "p1" }); ck("籌碼不夠伺服器不扣", (await snap()).chips === s2.chips);
  await A.setWallet(x => { x.chips = price; }); await truck(P); await buy(P); const s3 = await snap(); await P.shot("05_手機_買一瓶");
  ck("手機剛好夠就買得到、扣到零", s3.chips === 0 && s3.had === 1, `剩 ${s3.chips}`);
});
