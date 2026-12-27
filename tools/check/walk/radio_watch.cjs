// 口袋收音機（決定 0275）兩人實打：甲（電腦）放、乙（手機）聽。名牌邊的曲名、放完前別人按不了、一手一次、蓋牌以後、換手重算、「聽別人的」關掉就不放。
// 有沒有放出聲音是數音訊節點量的（GitHub 的機器沒有喇叭）；自己電腦上跑不開聲音，那幾項跳過。開關 NUM.casino.holdem.items.radio 要先打開。
"use strict";
const path = require("path"), { pathToFileURL } = require("url");
const { walk, screen, godTable, log, ck, sleep } = require("./lib.cjs");

walk(async () => {
  const src = f => import(pathToFileURL(path.resolve(__dirname, "../../../shared", f)).href);
  const { NUM } = await src("core/config.js"), { HD_TUNES } = await src("casino/tune.js");
  if (!NUM.casino.holdem.items.radio) throw new Error("收音機的開關沒打開");
  const MS = NUM.casino.holdem.items.tuneMs, LOUD = !!process.env.GITHUB_ACTIONS;
  const A = await screen("放歌人", 1366, 650), B = await screen("聽歌人", 360, 640);
  for (const X of [A, B]) {
    X.sound = LOUD;
    await X.B.send("Page.addScriptToEvaluateOnNewDocument", { source: `window.__long=0;const st=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(...a){if(this.buffer&&!this.loop&&this.buffer.duration>3)window.__long++;return st.apply(this,a)};` }); // 曲子比一般音效長：只數長的
  }
  const pid = await godTable(A, B);
  const view = X => X.view("casinoHoldem", pid), longs = X => X.B.run("window.__long");
  const shows = async (X, c, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await X.has(c)) return true; await sleep(200); } return false; };
  const act = async X => { const b = X.btn("/^(過牌|跟注)/"), f = X.btn("/^蓋牌/"); if (await X.has(b)) await X.press(b, "過牌或跟注"); else if (await X.has(f)) await X.press(f, "蓋牌"); };
  const go = async (ok, what, ms = 180000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      const v = await view(A); if (ok(v)) return v;
      if (v.toAct === A.uid) await act(A); else if (v.toAct === B.uid) await act(B); else await sleep(700);
      for (const X of [A, B]) if (await X.has(X.btn("/^看懂了/"))) await X.tap("/^看懂了/", "看懂了");
    }
    throw new Error("走不到：" + what);
  };
  const nextHand = after => go(v => v.phase === "play" && v.hand > after, "下一手");
  const radio = `document.querySelector(".hdi-item.radio")`;
  const off = X => X.has(`${radio}?.classList.contains("off")`);
  const label = X => X.B.run(`${radio}?.getAttribute("aria-label") || ""`);
  const note = name => `[...document.querySelectorAll(".hd-note")].some(e => e.textContent === ${JSON.stringify("♪ " + name)})`;
  // 按收音機、選一首、放給全桌。回歌名
  const playOn = async (X, i) => {
    await X.press(radio, "收音機那格"); await X.press(`document.querySelectorAll(".hdi-card .hdi-tunes button")[${i}]`, "選歌 " + HD_TUNES[i].name);
    await X.press(`document.querySelector(".hdi-card .hdi-go button.primary")`, "放給全桌"); return HD_TUNES[i].name;
  };

  let v = await go(x => x.phase === "play", "開局"), hand = v.hand;
  ck("兩邊都有收音機鈕", await shows(A, radio) && await shows(B, radio));
  await sleep(MS); // 坐下時的出場曲放完
  let a0 = await longs(A), b0 = await longs(B);
  const t0 = Date.now(), name1 = await playOn(A, 1);
  ck("乙看到甲名牌邊的曲名", await shows(B, note(name1)), "♪ " + name1);
  ck("甲自己也看到", await shows(A, note(name1), 5000));
  await B.shot("1_乙看到曲名"); await A.shot("1_甲");
  if (LOUD) { await sleep(1500); ck("放出來了：甲（試聽一次＋放一次）、乙一次", (await longs(A)) === a0 + 2 && (await longs(B)) === b0 + 1, `甲 +${(await longs(A)) - a0}、乙 +${(await longs(B)) - b0}`); }
  ck("放完前乙的鈕按不下去", await shows(B, `${radio}?.classList.contains("off")`, 5000) && /等這首放完/.test(await label(B)), await label(B));
  const no = await B.call("casinoHoldem", { act: "item", pid, item: "radio", hand: (await view(B)).hand, tune: HD_TUNES[0].id });
  ck("放完前伺服器不收乙的", no.ok === false, no.reason);
  { const t = Date.now(); while (Date.now() - t < MS + 6000 && (await B.has(note(name1)))) await sleep(200);
    const lasted = (Date.now() - t0) / 1000; ck("曲名留到放完", lasted > HD_TUNES[1].sec - 1, `按下去算起 ${lasted.toFixed(1)} 秒收掉，這首 ${HD_TUNES[1].sec} 秒`); }
  await sleep(1500);
  ck("放完曲名收掉", !(await B.has(note(name1))));
  ck("放完乙的鈕自己亮回來", await shows(B, `!!${radio} && !${radio}.classList.contains("off")`, 8000), await label(B));

  v = await view(A);
  if (v.hand === hand) {
    ck("同一手甲不能再放", (await off(A)) && /這手放過了/.test(await label(A)), await label(A));
    const again = await A.call("casinoHoldem", { act: "item", pid, item: "radio", hand, tune: HD_TUNES[2].id });
    ck("同一手換一首伺服器也不收", again.ok === false, again.reason);
  } else log("放完時已經換手，同一手那兩項在下一手量");

  // 手機選歌、放給全桌
  v = await go(x => x.phase === "play", "手機放的那一手");
  a0 = await longs(A);
  const name2 = await playOn(B, 2);
  ck("手機 360 選歌、放得出去：甲看到乙的曲名", await shows(A, note(name2)), "♪ " + name2); await B.shot("2_手機放"); await A.shot("2_甲看到");
  if (LOUD) { await sleep(1500); ck("甲聽得到乙的", (await longs(A)) === a0 + 1); }

  // 換手重算
  hand = (await view(A)).hand; await sleep(MS); v = await nextHand(hand); hand = v.hand;
  ck("換手以後兩邊都能再放", await shows(A, `!!${radio} && !${radio}.classList.contains("off")`) && await shows(B, `!!${radio} && !${radio}.classList.contains("off")`), `${await label(A)}｜${await label(B)}`);
  const n3 = await playOn(A, 3); ck("新的一手甲放得出去", await shows(B, note(n3)));
  const c = await A.call("casinoHoldem", { act: "item", pid, item: "radio", hand, tune: HD_TUNES[0].id }); ck("一手只能一次", c.ok === false, c.reason);
  await sleep(MS);

  // 蓋牌以後也能放
  v = await nextHand(hand); hand = v.hand;
  v = await go(x => x.phase === "play" && (x.toAct === A.uid || x.toAct === B.uid), "輪到真人");
  const F = v.toAct === A.uid ? A : B, O = F === A ? B : A;
  await F.press(F.btn("/^蓋牌/"), "蓋牌"); await sleep(1500); v = await view(F);
  if (v.phase === "play" && v.hand === hand) {
    ck("蓋牌以後收音機鈕還按得到", await shows(F, `!!${radio} && !${radio}.classList.contains("off")`), await label(F));
    const n4 = await playOn(F, 4); ck("蓋牌以後放得出去，對面看得到", await shows(O, note(n4))); await F.shot("3_蓋牌後放");
  } else {
    // 兩個人的桌，一蓋牌這手就結束：第三位旅客坐下再試
    const who = await A.call("casinoHoldem", { act: "npcWho", pid });
    for (const y of (who.who || []).slice(0, 4)) { const r = await A.call("casinoHoldem", { act: "npcInvite", pid, npc: y.id }); if (r.invite && r.invite.accepted) break; }
    hand = (await view(A)).hand;
    for (let k = 0; k < 4; k++) {
      v = await go(x => x.phase === "play" && x.hand > hand && x.seats.length > 2 && (x.toAct === A.uid || x.toAct === B.uid), "三人桌輪到真人"); hand = v.hand;
      const G = v.toAct === A.uid ? A : B; await G.press(G.btn("/^蓋牌/"), "蓋牌"); await sleep(1500); v = await view(G);
      if (v.phase !== "play" || v.hand !== hand) continue;
      ck("蓋牌以後收音機鈕還按得到", await shows(G, `!!${radio} && !${radio}.classList.contains("off")`), await label(G));
      const n4 = await playOn(G, 4); ck("蓋牌以後放得出去，對面看得到", await shows(G === A ? B : A, note(n4))); await G.shot("3_蓋牌後放"); break;
    }
  }
  await sleep(MS);

  // 「聽別人的」關掉：別人放的不出聲、自己按的照放
  await B.B.run(`localStorage.setItem("pm-cas-hd-hear", "off")`);
  hand = (await view(A)).hand; v = await nextHand(hand); hand = v.hand; await sleep(2000);
  b0 = await longs(B);
  const n5 = await playOn(A, 0);
  ck("關掉聽別人的：名牌邊的曲名照樣看得到", await shows(B, note(n5)));
  if (LOUD) { await sleep(2500); ck("關掉聽別人的：乙那邊沒有放", (await longs(B)) === b0, `多 ${(await longs(B)) - b0}`); }
  await sleep(MS); v = await go(x => x.phase === "play", "乙自己放"); b0 = await longs(B);
  await playOn(B, 1);
  if (LOUD) { await sleep(2500); ck("關掉以後乙自己按的照樣聽得到（試聽＋放）", (await longs(B)) === b0 + 2, `多 ${(await longs(B)) - b0}`); }
  else log("自己電腦上沒開聲音：有沒有放出來那幾項沒量");

  // —— 小卡不蓋住自己的牌（電腦和手機各量一次）
  await sleep(MS);
  for (const X of [A, B]) {
    await go(x => x.phase === "play" && x.toAct === X.uid, "量小卡那一手"); await sleep(1200);
    await X.press(radio, "收音機那格"); await sleep(600);
    const over = await X.B.run(`(() => { const c = document.querySelector(".hdi-card"); if (!c) return "沒有小卡"; const r = c.getBoundingClientRect(); const cards = [...document.querySelectorAll(".at-me .seats-cards .cas-card")].map(e => e.getBoundingClientRect()).filter(b => b.width); if (!cards.length) return "看不到自己的牌"; const hit = cards.filter(b => Math.min(r.right, b.right) - Math.max(r.left, b.left) > 2 && Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) > 2); return hit.length ? "蓋住 " + hit.length + " 張" : "沒蓋住"; })()`);
    ck(X.nick + "：收音機小卡沒蓋住自己的牌", over === "沒蓋住", over); await X.shot("4_" + X.nick + "_小卡");
    await X.press(radio, "收起小卡"); await sleep(600);
  }

  // —— 放到下一手還在、放完會收：放完馬上蓋牌讓這手結束
  let crossed = false;
  for (let k = 0; k < 4 && !crossed; k++) {
    hand = (await view(A)).hand; v = await go(x => x.phase === "play" && x.hand > hand && x.toAct === A.uid, "新的一手輪到甲"); hand = v.hand;
    await sleep(MS);
    if ((await view(A)).toAct !== A.uid || (await view(A)).hand !== hand) continue;
    if (await A.has(A.btn("/^蓋牌/"))) await A.press(A.btn("/^蓋牌/"), "蓋牌");
    await sleep(2500);
    const t = Date.now(), n = await playOn(A, 2);
    while (Date.now() - t < MS - 1200) { const w = await view(B); if (w.hand > hand) { crossed = true; break; } if (w.toAct === B.uid) await act(B); else await sleep(300); }
    if (crossed) {
      await sleep(400);
      ck("換到下一手，曲名還在（還沒放完）", await B.has(note(n)), `放了 ${((Date.now() - t) / 1000).toFixed(1)} 秒`);
      await sleep(Math.max(0, t + MS + 2000 - Date.now()));
      ck("下一手放完以後曲名收掉", !(await B.has(note(n))));
    }
  }
  if (!crossed) log("四次都沒能在放完前換手：跨手那項沒量到");

  // —— 重新整理以後狀態對
  await sleep(MS);
  v = await go(x => x.phase === "play" && x.toAct, "重整那一手"); hand = v.hand;
  const n6 = await playOn(B, 3); await sleep(500);
  await B.B.run("location.reload()"); await sleep(2500); await B.casino("德州"); await sleep(1500); await B.clear(4);
  if (await B.has(B.btn("/^看懂了/"))) await B.tap("/^看懂了/", "看懂了");
  v = await view(B);
  if (v.hand === hand && v.phase === "play") ck("重新整理後同一手：乙的收音機寫放過了", await shows(B, `!!${radio} && ${radio}.classList.contains("off")`) && /放過了|等這首/.test(await label(B)), await label(B));
  else ck("重新整理後換手了：收音機可以再按", await shows(B, `!!${radio} && !${radio}.classList.contains("off")`, 12000), await label(B));
  await B.shot("5_重整後");

  // —— 旅客偶爾接一句
  await sleep(MS);
  const who = await A.call("casinoHoldem", { act: "npcWho", pid });
  let guest = null;
  const talky = ["v-jie", "v-wei", "v-bin", "v-weima"];
  for (const y of (who.who || []).slice().sort((a, b) => talky.includes(b.id) - talky.includes(a.id)).slice(0, 5)) { const r = await A.call("casinoHoldem", { act: "npcInvite", pid, npc: y.id }); if (r.invite && r.invite.accepted) { guest = r.invite.name || y.name; break; } }
  if (!guest) log("沒有旅客肯來：接話那項沒量到");
  else {
    let said = 0, plays = 0, lines = [];
    for (let k = 0; k < 24 && said < 2; k++) {
      await sleep(MS);
      v = await go(x => x.phase === "play" && x.hand > hand && x.seats.length > 2 && x.toAct === A.uid, "有旅客的下一手"); hand = v.hand;
      const before = JSON.stringify((await view(A)).talk || []);
      const r = await A.call("casinoHoldem", { act: "item", pid, item: "radio", hand, tune: HD_TUNES[k % 5].id });
      if (r.ok === false) continue;
      plays++; await sleep(1500);
      const fresh = ((await view(A)).talk || []).filter(x => !before.includes(JSON.stringify(x)));
      if (fresh.length) { said++; lines.push(fresh.map(x => x.text || x.line || JSON.stringify(x)).join("／").slice(0, 60)); if (said === 1) await A.shot("6_旅客接話"); }
    }
    ck("旅客偶爾接一句", said > 0, `放 ${plays} 次、有話 ${said} 次｜${lines.join("；")}`);
  }

  // —— 離桌
  await sleep(MS);
  hand = (await view(A)).hand; v = await go(x => x.phase === "play" && x.hand > hand, "離桌那一手");
  const n7 = await playOn(A, 4); ck("離桌前乙看得到", await shows(B, note(n7)));
  await A.call("partyAction", { pid, act: "leave" }); await sleep(4000);
  ck("甲離桌後，乙那邊曲名收掉", !(await B.has(note(n7))));
  ck("甲離桌後乙的收音機照樣能按", await shows(B, `!!${radio} && !${radio}.classList.contains("off")`, 25000), await label(B));
  await B.shot("7_甲離桌後");

  for (const X of [B, A]) await X.call("partyAction", { pid, act: "leave" });
});
