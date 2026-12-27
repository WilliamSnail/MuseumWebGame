// 餐車賣的戒指、手錶，兩人實打（電腦買來戴、手機當別人）：買和扣款、重送、兩個畫面、換戴、別人看不看得到、
// 手錶多的秒數、每天算幾次、旅客接不接話、重新整理。開關（NUM.casino.rings.on）要先打開。
"use strict";
const path = require("path"), { pathToFileURL } = require("url");
const { walk, screen, godTable, doc, rt, log, ck, sleep, save } = require("./lib.cjs");

walk(async () => {
  const src = f => import(pathToFileURL(path.resolve(__dirname, "../../../shared", f)).href);
  const { NUM } = await src("core/config.js"), { HD_ITEM_OPEN } = await src("casino/holdem_items_say.js");
  const R = NUM.casino.rings.list, DAY = NUM.casino.holdem.items.ringPerDay, TURN = NUM.casino.holdem.turnMs / 1000;
  if (!NUM.casino.rings.on) throw new Error("戒指的開關沒打開");

  const A = await screen("戒客", 1366, 650), P = await screen("戒客", 360, 640), B = await screen("對座人", 360, 640); // 前兩個是同一個帳號
  const RICH = 2000000000;
  await A.setWallet(x => { x.chips = RICH; x.hdi = { gift: true, giftSeen: true, ring: true }; }); // 開幕禮當作領過了
  const chips = async () => (await A.wallet()).chips, hdi = async () => (await A.wallet()).hdi || {};
  const settle = () => sleep(5000);
  const tabName = X => X.B.run(`[...document.querySelectorAll(".dn-tab")].map(b => b.textContent).join("／")`);
  const rings = async X => { await X.casino("餐車"); await X.B.run(`[...document.querySelectorAll(".dn-tab")].find(b => b.textContent === "戒指手錶")?.click()`); await sleep(800); };
  const q = k => `document.querySelector('.dn-card[data-food="tk-ring-${k}"]')`;
  const card = (X, k) => X.B.run(`(() => { const c = ${q(k)}; if (!c) return null; c.scrollIntoView({ block: "center" }); const b = c.querySelector(".dn-buy"); return { worn: !!c.querySelector(".dn-worn"), btn: b ? b.textContent.trim() : "", off: !!(b && b.disabled), has: /你有了/.test(c.textContent) }; })()`);
  const press = async (X, k) => { await card(X, k); await sleep(400); await X.press(`${q(k)}.querySelector(".dn-buy")`, "戒指卡的鈕 " + k); };

  await rings(A);
  ck("三個頁籤", (await tabName(A)) === "吃的／牌桌用的／戒指手錶", await tabName(A));
  ck("六款戒指、四款手錶都在架上", await A.has(`${JSON.stringify(Object.keys(R).filter(k => k !== "jade"))}.every(k => document.querySelector('.dn-card[data-food="tk-ring-' + k + '"]'))`));
  await A.shot("01_餐車");

  // 便宜的按一下
  let c0 = await chips(); await press(A, "silver"); await settle();
  let h = await hdi(), k = await card(A, "silver"); await A.shot("02_買了第一只");
  ck("便宜的按一下就買、照價扣、直接戴上", c0 - (await chips()) === R.silver.price && h.wear === "silver" && k.worn);
  // 貴的要按兩下
  c0 = await chips(); await press(A, "ruby"); await sleep(400); k = await card(A, "ruby"); await A.shot("03_問一次");
  ck("貴的第一下只問、不扣", (await chips()) === c0 && /確定/.test(k.btn), k.btn);
  await A.press(`${q("ruby")}.querySelector(".dn-buy")`, "確定"); await settle();
  h = await hdi(); ck("第二下才扣、照價", c0 - (await chips()) === R.ruby.price && h.wear === "ruby");

  // 錢不夠
  await A.setWallet(x => { x.chips = 500; }); await rings(P); k = await card(P, "wood"); await P.shot("04_手機_錢不夠");
  ck("錢不夠按不下去、寫原因", k.off && !!k.btn && k.btn !== "買", k.btn);
  const r0 = await P.call("casino", { act: "ringBuy", k: "wood", id: "poor1" });
  ck("錢不夠伺服器不賣", !r0.bought && (await chips()) === 500 && !((await hdi()).rings || []).includes("wood"));
  await A.setWallet(x => { x.chips = RICH; });

  // 同一次重送
  c0 = await chips(); const r1 = await A.call("casino", { act: "ringBuy", k: "wood", id: "same1" }), r2 = await A.call("casino", { act: "ringBuy", k: "wood", id: "same1" });
  ck("同一次重送只扣一次", !!r1.bought && !!(r2.bought && r2.bought.again) && c0 - (await chips()) === R.wood.price);
  c0 = await chips(); await Promise.all(["x", "y", "z"].map(i => A.call("casino", { act: "ringBuy", k: "seal", id: "race" + i })));
  ck("同一瞬間送三次只扣一次", c0 - (await chips()) === R.seal.price && ((await hdi()).rings || []).filter(x => x === "seal").length === 1);
  // 兩個畫面：兩邊都先打開再各按一次
  await rings(A); await rings(P); c0 = await chips();
  await press(A, "gold"); await A.press(`${q("gold")}.querySelector(".dn-buy")`, "確定"); await settle();
  k = await card(P, "gold"); if (!k.has) { await press(P, "gold"); await sleep(400); k = await card(P, "gold"); if (/確定/.test(k.btn)) await P.press(`${q("gold")}.querySelector(".dn-buy")`, "確定"); await settle(); }
  k = await card(P, "gold"); await P.shot("05_手機_另一邊買過");
  ck("兩個畫面各買一次只扣一次、舊畫面換成已經有了", c0 - (await chips()) === R.gold.price && k.has);

  // 其餘的用指令買齊（要用到的）
  for (const x of ["pepe", "gear"]) { const r = await A.call("casino", { act: "ringBuy", k: x, id: "buy-" + x }); if (!r.bought) ck("買得到 " + x, false, r.reason); }
  await rings(A); await press(A, "silver"); await settle(); k = await card(A, "silver"); await A.shot("06_換戴");
  ck("餐車上換戴", k.worn && (await hdi()).wear === "silver");
  await A.B.run(`location.reload()`); await sleep(2000); await rings(A);
  h = await hdi(); k = await card(A, "silver");
  ck("重新整理後買的、戴的都在", ["silver", "ruby", "wood", "seal", "gold", "pepe", "gear"].every(x => (h.rings || []).includes(x)) && k.worn && (await card(A, "ruby")).has);
  await P.B.send("Page.navigate", { url: "about:blank" });

  await A.setWallet(x => { delete x.hdi.watch; }); // 買了就自動戴上：上桌前先拿下手錶，才量得到沒戴錶的倒數
  // ---------- 上桌 ----------
  await A.setWallet(x => { x.chips = RICH; });
  const pid = await godTable(A, B);
  const tab = () => doc("casinoHoldem/" + pid), view = X => X.view("casinoHoldem", pid);
  // 只有這四位有戒指、手錶的台詞（HD_ITEM_OPEN）：只請他們，別的客人不請
  const four = Object.keys(HD_ITEM_OPEN.watch), off = new Set(); let told = false;
  const seatedFour = async () => Object.keys((await tab()).seats).filter(x => four.some(id => x === "npc:" + id)).length;
  const invite = async () => { for (let n = 0; n < 3 && (await seatedFour()) < 3; n++) for (const X of [A, B]) { const w = await X.call("casinoHoldem", { act: "npcWho", pid }); for (const y of w.off || []) if (four.includes(y.id)) off.add(y.why); if (!told) { told = true; log("這時邀得動", (w.who || []).map(y => y.id).join(",") || "沒有", "｜回應", w.ok === false ? w.reason : "ok"); } for (const y of (w.who || []).filter(y => four.includes(y.id))) { const r = await X.call("casinoHoldem", { act: "npcInvite", pid, npc: y.id }); if (r.invite && r.invite.accepted) break; log("沒坐下", y.id, r.invite ? "婉拒" : r.reason); } } };
  await invite();
  ck("有接話的旅客坐下", (await seatedFour()) > 0, (await seatedFour()) + " 位" + (off.size ? "｜請不到的原因 " + [...off].join("、") : ""));

  const talk = new Map(); // 這張桌上說過的話：手號＋內容
  const note = async () => { const t = await tab(); for (const y of t.talk || []) talk.set(y.hand + "|" + y.text, y); return t; };
  const lines = scene => new Set(Object.values(HD_ITEM_OPEN[scene]).flat().flatMap(x => x.split("｜")));
  const heard = (scene, hand) => [...talk.values()].filter(y => (!hand || hand.includes(y.hand)) && String(y.text).split("｜").some(p => lines(scene).has(p))).length;
  const act = async X => { const b = X.btn("/^(過牌|跟注)/"), f = X.btn("/^蓋牌/"); if (await X.has(b)) await X.press(b, "過牌或跟注"); else if (await X.has(f)) await X.press(f, "蓋牌"); await sleep(700); };
  const go = async (ok, what, ms = 180000) => {
    const t0 = Date.now(), trail = []; let last = "";
    while (Date.now() - t0 < ms) {
      const v = await view(A); await note(); if (ok(v)) return v;
      // 只會跟注，桌上的錢會輸光（不到兩個大盲不發牌）：兩手中間補上
      if (v.phase !== "play") { const t = await tab(), low = [A, B].filter(X => (t.seats[X.uid] || {}).stack < 100000); if (low.length) { low.forEach(X => { t.seats[X.uid].stack = 500000; }); await save("casinoHoldem/" + pid, t); } }
      // 走不到的時候要看得出是牌局停住，還是戴的人一直沒進到手裡
      const now = v.hand + " " + v.phase + " " + (v.seats || []).map(x => (x.uid === A.uid ? "戴:" : x.uid === B.uid ? "對:" : "") + x.st).join(",") + " →" + (v.toAct === A.uid ? "戴" : v.toAct === B.uid ? "對" : v.toAct ? "客" : "沒人");
      if (now !== last) { last = now; trail.push(Math.round((Date.now() - t0) / 1000) + "秒 " + now); }
      if (v.toAct === A.uid) await act(A); else if (v.toAct === B.uid) await act(B); else await sleep(700);
      for (const X of [A, B]) if (await X.has(X.btn("/^看懂了/"))) await X.tap("/^看懂了/", "看懂了");
    }
    const v = await view(A);
    console.log("經過：" + trail.slice(-30).join(" ｜ "));
    console.log("戴的人那台：" + await A.B.run(`JSON.stringify({ hash: location.hash, vis: document.visibilityState, up: Math.round(performance.now() / 1000), kids: document.body.children.length, text: document.body.innerText.slice(0, 300), errs: (window.__errs || []).slice(0, 3) })`).catch(e => "讀不到：" + e.message));
    console.log("戴的人座位：" + JSON.stringify(((await tab()).seats || {})[A.uid] || "沒有座位"));
    throw new Error(`走不到：${what}｜${v.phase} 手 ${v.hand}｜輪到 ${v.toAct === A.uid ? "戴的人" : v.toAct === B.uid ? "對座" : v.toAct ? "旅客" : "沒人"}｜${v.waitWhy || ""}｜座位 ${(v.seats || []).map(x => x.st).join(",")}`);
  };
  const myTurn = v => v.phase === "play" && v.toAct === A.uid && v.seats.filter(s => s.st === "in").length >= 2;
  const nextTurn = after => go(v => myTurn(v) && v.hand > after, "下一手輪到戴的人");
  const think = async () => { let s = 0; for (const e of ((await tab()).log || []).slice().reverse()) { if (!e.uid || !e.uid.startsWith("npc:")) break; s += e.think || 0; } return s / 1000; };
  // 畫面要把旅客那幾下演完才出現某段字
  const shows = async (X, c, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await X.has(c)) return true; await sleep(200); } return false; };
  const secsText = X => X.B.run(`+((document.body.innerText.match(/輪到[^\\n]{0,12}?[·・]\\s*(\\d+)\\s*秒/) || [])[1] || 0)`);
  const read = async () => { const r = (await hdi()).read || {}; return { n: r.n || 0, extra: r.extra || 0 }; };
  const wear = k => A.call("casino", { act: "ringWear", k });
  const turnIt = async (what = "ring", X = A) => { // 戒指和手錶各戴壹只、各是壹顆鈕
    await X.press(`document.querySelector("${what === "watch" ? ".hdi-item.hdi-watch" : ".hdi-item.ring"}")`, what === "watch" ? "看錶鈕" : "戒指那格"); await X.press(`document.querySelector(".hdi-card .hdi-go button.primary")`, "轉或看錶");
    await sleep(900);
  };

  // 手錶：戴上以後下一手輪到自己多幾秒；打到一半換，下一手才算
  await wear("silver"); let v = await go(myTurn, "第一次輪到"); let hand = v.hand;
  await wear("gear"); v = await view(A);
  ck("打到一半戴上手錶，這手沒有、下一手才有，戒指不動", v.hi.wear === "silver" && !v.hi.watch && v.hi.watchNext === "gear", `${v.hi.wear}｜${v.hi.watch || "沒錶"}→${v.hi.watchNext}`);
  ck("沒戴錶時倒數是原本的", (v.deadline - v.now) / 1000 - await think() <= TURN);
  v = await nextTurn(hand); hand = v.hand;
  const bv = await view(B), left = (v.deadline - v.now) / 1000 - await think();
  let sa = 0, sb = 0; for (let i = 0; i < 60 && !(sa && sb); i++) { await sleep(300); sa = await secsText(A); sb = await secsText(B); }
  await A.shot("07_戴錶輪到自己"); await B.shot("07_看別人倒數");
  ck("戴錶輪到自己多幾秒", v.hi.watch === "gear" && v.hi.wear === "silver" && left > TURN && left <= TURN + R.gear.secs, left.toFixed(1) + " 秒");
  ck("另一個人拿到同一個期限", bv.deadline === v.deadline);
  ck("兩邊畫面的倒數對得上", sa > 0 && Math.abs(sa - sb) <= 2, sa + "／" + sb);

  // 看錶：別人看得到；不算轉戒指的台詞；同一手不能兩次
  const watchHands = [], n0 = (await read()).n;
  ck("兩樣都戴：兩顆鈕都在", await A.has(`document.querySelector(".hdi-item.ring") && document.querySelector(".hdi-item.hdi-watch")`));
  await A.shot("07b_兩顆鈕");
  await turnIt("watch"); await note();
  const styles = async (k = "ring") => ((await view(B)).hi.pub || []).filter(e => e.k === k && e.uid === A.uid).map(e => e.style || "jade").join(",");
  let got = await styles("watch"), seen = await shows(B, `/看手錶/.test(document.body.innerText)`);
  ck("別人看得到是手錶", got === "gear" && seen, `資料 ${got}｜畫面字 ${seen}`);
  await B.shot("08_別人看到看錶"); watchHands.push(hand);
  ck("看錶不算轉戒指的次數", (await read()).n === n0);
  const again = await A.call("casinoHoldem", { act: "item", pid, item: "watch", hand }); await note();
  ck("同一手不能看兩次錶", (await styles("watch")).split(",").length === 1, again.ok === false ? "" : "回重送");
  const seen2 = (await view(B)).seats.find(x => x.uid === A.uid) || {};
  ck("對座看得到兩樣都戴著", seen2.worn === "silver" && seen2.watch === "gear", `${seen2.worn}｜${seen2.watch}`);
  await turnIt("ring"); await note();
  ck("看過錶同一手還能轉戒指", (await read()).n === n0 + 1 && (await styles()) === "silver");

  // 換回戒指：別人看得到哪一款；換款次數照算不重來
  await wear("ruby"); await invite(); v = await nextTurn(hand); hand = v.hand;
  await turnIt(); await note();
  got = (await styles()).split(",").pop(); seen = await shows(B, `/轉戒指/.test(document.body.innerText)`);
  ck("別人看得到是哪一款戒指", got === "ruby" && seen, `資料 ${got}｜畫面字 ${seen}`);
  await B.shot("09_別人看到轉戒指"); await A.shot("09_轉戒指");
  ck("換款不重算，接著數", (await read()).n === n0 + 2);
  // 手機兩樣都戴、真的按
  await B.setWallet(x => { x.hdi = Object.assign({}, x.hdi, { gift: 1, giftSeen: 1, ring: true, rings: ["wood", "gold"], wear: "wood", watch: "gold" }); });
  await go(x => x.phase === "play" && x.toAct === B.uid && x.hand > hand, "下一手輪到手機的人");
  ck("手機：兩顆鈕都看得到", await shows(B, `document.querySelector(".hdi-item.ring") && document.querySelector(".hdi-item.hdi-watch")`));
  await B.shot("09b_手機兩顆鈕"); await turnIt("watch", B); await turnIt("ring", B); await sleep(1500); await B.shot("09c_手機按過");
  const pub = ((await view(A)).hi.pub || []).filter(e => e.uid === B.uid).map(e => e.k).join(",");
  ck("電腦看得到手機那位看錶、轉戒指", /watch/.test(pub) && /ring/.test(pub), pub); await A.shot("09d_電腦看手機");
  hand = (await view(A)).hand;
  for (const x of ["pepe", "silver"]) { await wear(x); v = await nextTurn(hand); hand = v.hand; await turnIt(); await note(); }
  let rd = await read();
  ck("換三款戒指轉四次，次數是四；戴佩佩戒轉過才多一次，不會一直加", rd.n === n0 + 4 && rd.extra === R.pepe.extra, `次數 ${rd.n - n0}，多 ${rd.extra}｜上限 ${DAY}＋${rd.extra}`);

  // 旅客接話：看錶、換戒指都是抽機率的，多打幾手
  for (let i = 0; i < 16 && (await seatedFour()) && !(heard("watch", watchHands) && heard("newring")); i++) {
    const x = i % 2 ? "ruby" : "gold";
    await wear(x); await invite(); v = await nextTurn(hand); hand = v.hand;
    if (R[x].watch) { await turnIt("watch"); await note(); watchHands.push(hand); }
    await sleep(800); await note();
  }
  ck("旅客對看錶有接話", heard("watch", watchHands) > 0, `看了 ${watchHands.length} 次，聽到 ${heard("watch", watchHands)} 句`);
  ck("旅客對換戒指有接話", heard("newring") > 0, `聽到 ${heard("newring")} 句`);
  const alone = watchHands.slice(1); // 第一次看錶那一手同時也轉了戒指，不算
  const onlyWatch = alone.filter(n => ![...talk.values()].some(y => y.hand === n && String(y.text).split("｜").some(p => lines("ring").has(p))));
  ck("看錶不會引出轉戒指的台詞", alone.length > 0 && onlyWatch.length === alone.length, `只看錶的 ${alone.length} 手`);
  await A.shot("10_旅客接話"); await B.shot("10_旅客接話");

  for (const X of [B, A]) await X.call("partyAction", { pid, act: "leave" });
});
