// 邀在別桌的旅客（決定 0278），兩人實打：甲（電腦）桌上的常客，乙（手機）從另一桌邀他。
// 打完那一手才走、甲看得到一句、錢對、乙桌坐下；甲關掉畫面照樣約得到；取消、乙離開、乙桌滿了；兩桌搶同一位；剛換過桌。
"use strict";
const fs = require("fs"), path = require("path"), { pathToFileURL } = require("url");
const { walk, screen, doc, save, rt, log, ck, sleep } = require("./lib.cjs");
const ROOT = path.resolve(__dirname, "../../..");

walk(async () => {
  const { nwBal } = await import(pathToFileURL(path.join(ROOT, "shared/world/core.js")).href);
  const A = await screen("甲桌人", 1366, 650), B = await screen("乙桌人", 375, 740), C = await screen("丙桌人", 375, 740), D = await screen("丁館友", 375, 740), E = await screen("戊館友", 375, 740);
  const ID = { bin: "v-bin", wei: "v-wei", jie: "v-jie", ma: "v-weima" }, NAME = { bin: "彬彬", wei: "阿偉", jie: "杰哥", ma: "阿偉的阿嬤" };

  // 旅客檔裡這幾種時候的話（只比對，不印出來）
  const linesOf = (k, kind) => { const out = []; const dig = o => { if (!o || typeof o !== "object") return; for (const [n, v] of Object.entries(o)) { if (n === kind && Array.isArray(v)) out.push(...v.filter(x => typeof x === "string")); else dig(v); } }; dig(JSON.parse(fs.readFileSync(path.join(ROOT, "content/npc", ID[k] + ".json"), "utf8"))); return out.flatMap(x => x.split("｜")); };
  const said = async (X, k, kinds) => { const txt = await X.B.run("document.body.innerText.replace(/\\s+/g, '')"), flat = txt; return kinds.some(kind => linesOf(k, kind).some(l => flat.includes(l.replace(/\s+/g, "").slice(0, 6)))); };
  const shows = async (X, c, ms = 30000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await X.has(c)) return true; await sleep(250); } return false; };
  const sees = async (X, k, kinds, ms = 30000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await said(X, k, kinds)) return true; await sleep(250); } return false; };
  const text = s => `document.body.innerText.includes(${JSON.stringify(s)})`;

  const house = () => doc("casinoHouse/main");
  const putHouse = async f => { const h = await house(); f(h); await save("casinoHouse/main", h); };
  const bal = async k => nwBal(await house(), ID[k]);
  // 每一段之前：大家離桌、把這位放掉（原桌記號、約定、剛換過桌）
  const reset = async () => {
    for (const X of [A, B, C, D, E]) { const p = await rt("partyOf/" + X.uid); if (p) await X.call("partyAction", { pid: p, act: "leave" }); }
    await putHouse(h => { const c = h.npcCas || {}; for (const n of ["at", "wait", "moved"]) for (const id of Object.values(ID)) if (c[n]) delete c[n][id]; });
  };

  const bj = { fn: "casinoTable", coll: "casinoTables", seat: k => "n~" + ID[k], name: "21 點" };
  const hd = { fn: "casinoHoldem", coll: "casinoHoldem", seat: k => "npc:" + ID[k], name: "德州" };
  // 開一張自己的桌、畫面停在牌桌上
  const open = async (X, G) => {
    if (G === bj) {
      const r = await X.call("casinoTable", { act: "open" }); if (!r.pid) throw new Error("開不了桌：" + r.reason);
      await X.casino(); if (!(await X.has(`document.querySelector(".nb-table")`))) await X.tap("/回到牌桌|開壹桌/", "回到牌桌");
      await X.until(`document.querySelector(".nb-table")`, "牌桌");
    } else {
      await X.casino("德州"); await X.tap("/^坐下開桌/", "坐下開桌"); await X.until(`document.querySelector(".hd-board") || document.querySelector(".hdg")`, "坐好"); await sleep(1200);
      if (await X.has(`document.querySelector(".hdg")`)) { await X.press(`document.querySelector(".hdg button")`, "收下"); await sleep(900); }
      if (await X.has(X.btn("/^看懂了/"))) await X.tap("/^看懂了/", "看懂了");
    }
    return rt("partyOf/" + X.uid);
  };
  const view = (X, G, pid) => X.view(G.fn, pid);
  const seatOf = (v, G, k) => (v.seats || []).find(s => s.uid === G.seat(k));
  const tableDoc = (G, pid) => doc(`${G.coll}/${pid}`);
  const seatGuest = async (X, G, pid, k) => { await dialog(X, k); await pressInvite(X, k); await closeDialog(X); await sleep(1200); if (!seatOf(await view(X, G, pid), G, k)) throw new Error(NAME[k] + " 坐不下"); };
  // 用畫面邀：開名單、按那一位
  const li = k => `[...document.querySelectorAll(".cas-ni-list li")].find(l => [...l.querySelectorAll("*")].some(e => e.textContent.replace(/[›\\s]/g, "") === ${JSON.stringify(NAME[k])}))`;
  const inviteBtn = k => `[...(${li(k)}?.querySelectorAll("button") || [])].find(b => /邀/.test(b.textContent))`;
  const dialog = async (X, k) => { await X.press(`[...document.querySelectorAll(".seats-empty")].find(e => e.offsetParent)`, "空位邀人"); await shows(X, li(k), 20000); };
  const closeDialog = async X => { if (await X.has(X.btn("/^關起來/"))) await X.tap("/^關起來/", "關起來"); };
  const pressInvite = async (X, k) => {
    await X.has(`(${inviteBtn(k)})?.scrollIntoView({ block: "center" }), true`); await sleep(600); // 名單長的時候要先捲到那一位
    for (let i = 0; i < 8; i++) {
      await X.press(inviteBtn(k), "邀 " + NAME[k]); await sleep(2000);
      if (!(await X.has(`/拒絕了/.test((document.querySelector(".cas-ni-say") || {}).textContent || "")`))) return;
    }
  };
  const bet = async (X, pid) => { let v = await view(X, bj, pid); const t = Date.now(); while (v.phase !== "bet" && Date.now() - t < 60000) { await sleep(600); v = await view(X, bj, pid); } const r = await X.call("casinoTable", { act: "bet", pid, text: "1000" }); if (!r.ok) throw new Error("下不了注：" + r.reason); };
  // 把甲那一手打完，打到這位離開或 ms 到
  const finish = async (X, G, pid, k, stop, ms = 90000) => {
    const t = Date.now(); let last = null;
    while (Date.now() - t < ms) {
      const v = await view(X, G, pid); if (!seatOf(v, G, k)) return { gone: true, last };
      last = v; if (stop && stop(v)) return { gone: false, last };
      if (G === bj && v.phase === "play" && v.turn === X.uid) await X.call(G.fn, { act: "stand", pid });
      if (G === hd && v.phase === "play" && v.toAct === X.uid) { const q = X.btn("/^(過牌|跟注)/"), f = X.btn("/^蓋牌/"); if (await X.has(q)) await X.press(q, "過牌或跟注"); else if (await X.has(f)) await X.press(f, "蓋牌"); }
      await sleep(500);
    }
    return { gone: false, last };
  };
  const arrive = async (X, G, pid, k, ms = 60000) => { const t = Date.now(); while (Date.now() - t < ms) { if (seatOf(await view(X, G, pid), G, k)) return Math.round((Date.now() - t) / 1000); await sleep(700); } return -1; };
  const SKIP = ["賽馬關分頁"]; // 等別的分支修好再跑
  const ONLY = []; // 只想補跑幾段時寫段落名字
  const run = async (name, fn) => { if (SKIP.includes(name) || (ONLY.length && !ONLY.includes(name))) return; log("——", name); try { await fn(); } catch (e) { ck(name + "：中斷", false, e.message); for (const X of [A, B]) await X.shot(name + "_中斷"); } };

  // ---------- 1. 打完那一手才走 ----------
  for (const [G, H, k, tag] of [[bj, hd, "bin", "21點到德州"], [hd, bj, "wei", "德州到21點"]]) await run(tag, async () => {
    await reset();
    const pa = await open(A, G); await seatGuest(A, G, pa, k);
    const pb = await open(B, H);
    if (G === bj) await bet(A, pa); else { const t = Date.now(); while ((await view(A, G, pa)).phase !== "play" && Date.now() - t < 30000) await sleep(500); }
    await dialog(B, k); await B.shot(tag + "_1_名單");
    ck(tag + "：名單上寫他在哪一桌", await B.has(`/在${G.name}桌，打完這手就過來/.test(${li(k)}?.textContent || "")`));
    await pressInvite(B, k); await B.shot(tag + "_2_約好了"); await closeDialog(B); await sleep(1500); await B.shot(tag + "_3_乙桌等他");
    const va = await view(A, G, pa), vb = await view(B, H, pb), sa = seatOf(va, G, k);
    ck(tag + "：手還沒打完，他還在甲桌、座位標去哪", va.phase === "play" && !!sa && sa.going === H.name, `${va.phase}｜${sa ? sa.going || "沒標" : "走了"}`);
    ck(tag + "：乙桌記著他要來、可以取消", (vb.coming || []).some(x => x.id === ID[k] && x.mine) && await B.has(`[...document.querySelectorAll(".seats-empty")].some(e => e.offsetParent && /打完就來/.test(e.textContent))`));
    ck(tag + "：甲的畫面標打完去哪桌", await shows(A, text(`打完去${H.name}桌`)));
    ck(tag + "：甲看得到他說一句", await sees(A, k, ["moving", "moved"])); await A.shot(tag + "_2_甲看到");
    if (G === hd) ck(tag + "：他還有錢在桌上", sa && sa.stack > 0);
    const f = await finish(A, G, pa, k, v => v.phase === (G === bj ? "result" : "over"));
    const at = f.last, st = at && seatOf(at, G, k), before = await bal(k), held = st && G === hd ? st.stack : 0;
    const g = await finish(A, G, pa, k, null, 60000);
    ck(tag + "：打完這手他離開甲桌", g.gone); await sleep(600); await A.shot(tag + "_3_甲桌走了");
    const sec = await arrive(B, H, pb, k);
    ck(tag + "：他到乙桌坐下", sec >= 0, sec + " 秒");
    const sb = seatOf(await view(B, H, pb), H, k), onB = sb ? (H === hd ? sb.stack + sb.put : sb.bet || 0) : 0, after = await bal(k);
    ck(tag + "：他的錢對（存款＋桌上的，前後一樣）", !!st && Math.abs(after + onB - before - held) <= 1, st ? "" : "沒抓到結算那一刻");
    await sleep(2500); await B.shot(tag + "_4_到了"); await A.shot(tag + "_4_甲桌");

    if (G === bj) { // 5. 剛換過桌馬上再約
      await dialog(A, k); await sleep(1000); await A.shot("剛換桌_1_名單");
      ck("剛換過桌：名單上他沒有邀請鈕", !(await A.has(`!!(${inviteBtn(k)})`)));
      ck("剛換過桌：甲的名單上寫得出來", await A.has(text("剛換過桌"))); await closeDialog(A);
    }
  });

  // ---------- 2. 甲關掉畫面 ----------
  await run("甲關畫面", async () => {
    await reset();
    const pa = await open(A, bj); await seatGuest(A, bj, pa, "jie"); const pb = await open(B, bj);
    await bet(A, pa); await A.B.send("Page.navigate", { url: "about:blank" });
    await dialog(B, "jie"); await pressInvite(B, "jie"); await closeDialog(B); await B.shot("甲關畫面_1_等他");
    const sec = await arrive(B, bj, pb, "jie", 185000);
    ck("甲關掉畫面，乙照樣約得到", sec >= 0, sec + " 秒"); await sleep(2000); await B.shot("甲關畫面_2_結果");
  });

  // ---------- 3. 取消、乙先離開、乙桌滿了：留在甲桌 ----------
  const book = async (pa, pb) => { await bet(A, pa); await dialog(B, "ma"); await pressInvite(B, "ma"); await closeDialog(B); await sleep(1500); ck("約得好", ((await view(B, bj, pb)).coming || []).some(x => x.id === ID.ma && x.mine)); };
  const stays = async (what, pa) => {
    const t = Date.now(); let v = await view(A, bj, pa);
    while (v.phase !== "bet" && Date.now() - t < 90000) { if (v.phase === "play" && v.turn === A.uid) await A.call(bj.fn, { act: "stand", pid: pa }); await sleep(700); v = await view(A, bj, pa); }
    await sleep(1000); v = await view(A, bj, pa);
    ck(what + "：他留在甲桌", !!seatOf(v, bj, "ma"), seatOf(v, bj, "ma") ? "" : "他走了");
  };
  await run("取消", async () => {
    await reset();
    const pa = await open(A, bj); await seatGuest(A, bj, pa, "ma"); const pb = await open(B, bj);
    await book(pa, pb);
    await B.shot("取消_0_牌桌");
    ck("取消：手機牌桌上直接看得到取消鈕", await B.has(`[...document.querySelectorAll(".seats-empty button")].some(e => e.offsetParent && (r => r.right <= innerWidth && r.left >= 0 && r.bottom <= innerHeight && r.width > 0 && e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)))(e.getBoundingClientRect()))`));
    await B.press(`[...document.querySelectorAll(".seats-empty button")].find(e => e.offsetParent)`.replace("find(e => e.offsetParent)", "find(e => e.offsetParent && /取消|不等/.test(e.getAttribute('aria-label') || e.textContent))"), "取消"); await sleep(1500); await B.shot("取消_1");
    ck("取消：乙桌不再等他", !((await view(B, bj, pb)).coming || []).length);
    await stays("取消", pa); await A.shot("取消_2_甲桌");
  });
  await run("乙離開", async () => {
    await reset();
    const pa = await open(A, bj); await seatGuest(A, bj, pa, "ma"); const pb = await open(B, bj);
    await book(pa, pb);
    await B.call("partyAction", { pid: pb, act: "leave" });
    ck("乙離開：約定收掉", !(((await house()).npcCas || {}).wait || {})[ID.ma]);
    await stays("乙離開", pa);
  });
  await run("乙桌滿了", async () => {
    await reset();
    const pa = await open(A, bj); await seatGuest(A, bj, pa, "ma"); const pb = await open(B, bj);
    const sit = async X => { await X.casino(); const inv = await B.call("invite", { to: X.uid, kind: "table" }); if (!inv.iid) throw new Error("邀不出去：" + inv.reason); await sleep(2000); await X.tap("/^(好|接受|加入|一起|去看看|過去)/", "接受邀請"); await sleep(1500); };
    await sit(C); await sit(D);
    await book(pa, pb);
    await sit(E);
    const full = (await view(B, bj, pb)).seats.length; ck("乙桌真的坐滿四位館友", full === 4, full + " 位"); await B.shot("乙滿_0_坐滿");
    await stays("乙桌滿了", pa); await A.shot("乙滿_1_甲桌"); await B.shot("乙滿_2_乙桌");
    const where = ((await house()).npcCas || {}).at || {};
    log("他現在的桌：", !where[ID.ma] ? "沒有" : where[ID.ma].pid === pa ? "甲" : where[ID.ma].pid === pb ? "乙" : "別桌");
  });

  // ---------- 手機兩種尺寸，在空位上按取消 ----------
  await run("手機取消", async () => {
    await reset();
    const small = await screen("己手機", 360, 640);
    const waiting = `[...document.querySelectorAll("button")].find(e => /取消|不等/.test(e.getAttribute("aria-label") || e.textContent) && e.offsetParent && e.closest(".seats-empty"))`;
    for (const [X, size] of [[B, "375x740"], [small, "360x640"]]) for (const G of [bj, hd]) {
      const tag = `取消_${size}_${G === bj ? "21點" : "德州"}`;
      await reset(); await X.casino();
      const pa = await open(A, G); await seatGuest(A, G, pa, "ma"); const pb = await open(X, G);
      if (G === bj) await bet(A, pa); else { const t = Date.now(); while ((await view(A, G, pa)).phase !== "play" && Date.now() - t < 30000) await sleep(500); }
      await dialog(X, "ma"); await pressInvite(X, "ma"); await closeDialog(X); await sleep(1200); await X.shot(tag + "_1_等他");
      ck(tag + "：空位寫打完這手就過來", await X.has(text("打完就來")));
      ck(tag + "：取消鈕看得到、按得到", await X.has(`(() => { const e = ${waiting}; if (!e) return false; const r = e.getBoundingClientRect(), at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && e.contains(at); })()`));
      await X.press(waiting, "取消"); await sleep(1500); await X.shot(tag + "_2_取消後");
      ck(tag + "：約定收掉", !((await view(X, G, pb)).coming || []).length);
      ck(tag + "：空位變回邀人", !(await X.has(text("打完就來"))) && await X.has(`[...document.querySelectorAll(".seats-empty")].some(e => e.offsetParent && e.textContent.includes("邀人"))`));
      await finish(A, G, pa, "ma", v => v.phase === (G === bj ? "bet" : "over"), 90000); await sleep(1500);
      ck(tag + "：旅客留在原桌", !!seatOf(await view(A, G, pa), G, "ma"));
    }
  });

  // ---------- 4. 兩桌同時約第三桌的同一位 ----------
  await run("兩桌搶", async () => {
    await reset();
    const pc = await open(C, bj); await seatGuest(C, bj, pc, "bin"); const pa = await open(A, bj), pb = await open(B, bj);
    await bet(C, pc);
    await dialog(A, "bin"); await dialog(B, "bin");
    await Promise.all([A, B].map(X => X.press(inviteBtn("bin"), "邀 彬彬"))); await sleep(4000);
    const got = await Promise.all([[A, pa], [B, pb]].map(async ([X, p]) => ((await view(X, bj, p)).coming || []).some(x => x.mine)));
    ck("兩桌同時按：只有一桌約得到", got.filter(Boolean).length === 1, `${got.filter(Boolean).length} 桌`);
    const L = got[0] ? B : A; await L.shot("兩桌搶_沒約到"); await closeDialog(A); await closeDialog(B); await dialog(L, "bin"); await sleep(1000); await L.shot("兩桌搶_沒約到的名單");
    ck("兩桌搶：沒約到的名單上寫有人約了", await L.has(text("有人約他了"))); await closeDialog(L);
  });

  // ---------- 7. 21 點坐著不下注、記號過期，從德州邀走 ----------
  await run("過期記號", async () => {
    await reset();
    const pa = await open(A, bj); await seatGuest(A, bj, pa, "ma"); await A.shot("過期_1_甲桌坐著");
    await A.B.send("Page.navigate", { url: "about:blank" }); // 甲不再碰那桌
    const before = await bal("ma");
    await putHouse(h => { h.npcCas.at[ID.ma].until = Date.now() - 1000; }); // 不等整段時間：期限改到剛剛
    const pb = await open(B, hd);
    await dialog(B, "ma"); await sleep(800); await B.shot("過期_2_德州名單");
    await pressInvite(B, "ma"); await closeDialog(B); await sleep(2500); await B.shot("過期_3_坐到德州");
    const da = await tableDoc(bj, pa), db = await tableDoc(hd, pb), ca = !!(da.seats || {})[bj.seat("ma")], sb = (db.seats || {})[hd.seat("ma")];
    ck("過期記號：原桌椅子空了", !ca);
    ck("過期記號：只有一張椅子有他", !ca && !!sb, `21 點 ${ca ? 1 : 0}、德州 ${sb ? 1 : 0}`);
    ck("過期記號：記號指到德州桌", (((await house()).npcCas || {}).at || {})[ID.ma]?.pid === pb);
    const after = await bal("ma"), on = sb ? sb.stack + sb.put : 0;
    ck("過期記號：他的錢對（存款＋桌上的，前後一樣）", !!sb && Math.abs(after + on - before) <= 1, sb ? "" : "沒坐下");
  });

  // ---------- 6. 賽馬頁直接關分頁 ----------
  await run("賽馬關分頁", async () => {
    await reset();
    await C.casino("賽馬"); await sleep(1500);
    let r; for (let i = 0; i < 8; i++) { r = await C.call("casinoRace", { act: "npcInvite", id: ID.ma }); if (!r.invite || r.invite.accepted) break; await sleep(500); }
    const at = async () => (((await house()).npcCas || {}).at || {})[ID.ma];
    ck("賽馬：他坐到跑道邊", ((await at()) || {}).pid === "race", r.reason || "");
    await C.B.send("Page.navigate", { url: "about:blank" });
    await sleep(100000); // 超過「還在看」的 90 秒
    const left = await at(); log("關掉 100 秒後的記號：", left ? `${left.pid}，還剩 ${Math.round((left.until - Date.now()) / 60000)} 分鐘` : "沒有了");
    const pb = await open(B, bj), early = await B.call(bj.fn, { act: "npcInvite", pid: pb, npc: ID.ma });
    log("關掉 100 秒後邀：", early.invite ? (early.invite.accepted ? "答應" : "婉拒") : early.reason);
    if (!(early.invite && early.invite.accepted)) {
      // 不等整段時間：把記號的期限改到剛剛，當作時間過了
      await putHouse(h => { const x = (h.npcCas.at || {})[ID.ma]; if (x && x.pid === "race") x.until = Date.now() - 1000; });
      for (const [G, X] of [[bj, B], [hd, A]]) {
        const pid = G === bj ? pb : await open(A, hd), w = await X.call(G.fn, { act: "npcWho", pid });
        ck(`期限過了：${G.name}的名單有他`, (w.who || []).some(x => x.id === ID.ma), ((w.off || []).find(x => x.id === ID.ma) || {}).why || "");
      }
      await dialog(B, "ma"); await sleep(800); await B.shot("賽馬關分頁_1_名單"); await pressInvite(B, "ma"); await closeDialog(B); await sleep(1500);
      ck("期限過了：邀得到、坐得下", !!seatOf(await view(B, bj, pb), bj, "ma")); await B.shot("賽馬關分頁_2_坐下");
    }
  });
  await reset();
});
