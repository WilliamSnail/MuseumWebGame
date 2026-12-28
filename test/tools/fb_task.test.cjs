// tools/fb/fb_task.cjs：Firebase 的固定動作只做得到那幾件事（不會連 Firebase）
const assert = require("assert");
const { ACTIONS, parseTask, planTask, econPick, econStatus, houseLedger, stockStatus, worldStatus, gstockLines } = require("../../tools/fb/fb_task.cjs");
const { load } = require("../load_shared.cjs");

let pass = 0, fail = 0;
const later = [], TA = (name, fn) => later.push(fn().then(() => { pass++; }, e => { fail++; console.log("FAIL " + name + "\n    " + e.message); }));
const TB = (name, fn) => { const prev = later.slice(); later.push(Promise.all(prev).then(fn).then(() => { pass++; }, e => { fail++; console.log("FAIL " + name + "\n    " + e.message); })); }; // 會改 console.log 的測試排隊跑（不跟別的壹起）
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL " + name + "\n    " + e.message); } };

T("只有固定的動作，其他一律不做", () => {
  assert.deepStrictEqual(ACTIONS, ["invite", "admin-on", "admin-off", "disable", "enable", "stats", "stock-reroll", "house-ledger", "stock-status", "econ-status", "house-size", "fn-errors", "world-status", "player-invest", "copy-status", "invest-status", "client-errors", "advisor-rules-mail", "digest-now", "fxa-audit", "daily-audit", "fn-latency", "fund-say-clear", "budget-history", "real-check", "coop-status", "cellar-status", "art-backfill", "auction-unlock"]);
  for (const action of ["art-backfill", "auction-unlock"]) assert.deepStrictEqual(["", "write", "寫", "writee"].map(name => parseTask({ action, name }).name), ["", "write", "", ""], action + "：只有剛好填 write 才寫");
  assert.deepStrictEqual(parseTask({ action: "stock-reroll" }), { action: "stock-reroll" }, "重算股價不用 email");
  // 工作流程的下拉選單要跟程式的清單壹樣，不然按得到的動作程式不認得（或反過來）
  const yml = require("fs").readFileSync(require("path").join(__dirname, "..", "..", ".github", "workflows", "firebase-task.yml"), "utf8");
  const menu = yml.match(/options: \[([^\]]+)\]/)[1].split(",").map(x => x.trim()).sort();
  assert.deepStrictEqual(menu, ACTIONS.slice().sort(), "firebase-task.yml 的選單和 ACTIONS 對不上");
  for (const a of ["delete", "", "wipe", undefined]) {
    assert.throws(() => parseTask({ action: a, email: "a@b.com" }), /沒有這個動作/);
  }
});
T("cellar-status：只印人數和次數，不印是誰；舊的、空的存檔不算", () => {
  const { cellarLines } = require("../../tools/fb/cellar_status.cjs"), sv = c => ({ nick: "阿福", profiles: { challenge: { vname: "小花", cellar: c } } });
  assert.deepStrictEqual(parseTask({ action: "cellar-status" }), { action: "cellar-status" });
  const t = cellarLines([sv({ walk: { best: 2 }, scenes: { "r-1a": { n: 3, how: "find" }, "r-2a": { n: 1, how: "push" } }, how: { lost: { find: "2026-12-22", push: "2026-12-23" } } }), sv({ walk: { best: 0 }, scenes: { "r-1a": { n: 1, how: "" } } }), sv({ best: 5 }), {}, null]).join("\n");
  assert.ok(/走過新的地下：2 人（存檔 5 份）/.test(t) && /還沒過 B1 1 人、B2 1 人/.test(t) && /r-1a：2 人、4 次｜第一次怎麼過 還給牠 1、只是走過 1/.test(t) && /lost：推到安靜 1、還給牠 1/.test(t), t);
  assert.ok(!/阿福|小花/.test(t), "印出名字了"); assert.deepStrictEqual(cellarLines([]), ["走過新的地下：0 人（存檔 0 份）", "星盤鎖：解開過 0 人、共 0 次（其中用提示 0 次）、硬撬 0 次", "銅門：開過 0 人、共 0 扇"]);
  const lk = cellarLines([sv({ lock: { n: { solve: 3, hint: 1 }, doors: { "2027-W01": { left: 0 } } } }), sv({ lock: { n: { pry: 2 } } }), sv({})]).join("\n");
  assert.ok(lk.includes("解開過 1 人、共 3 次（其中用提示 1 次）、硬撬 2 次") && lk.includes("開過 1 人、共 1 扇"), lk);
});
TB("cellar-status：九頂帽子每個身分都看、一人算一次；借佩佩算人數；讀不到要說，不當成 0", async () => {
  const { cellarStatus, hatLines, lentLines, lentRead } = require("../../tools/fb/cellar_status.cjs"), it = [{ id: "cap-more", opt: "不只是帽" }, { id: "cap-fish", opt: "大肥魚帽" }];
  const sv = (a, b) => ({ nick: "阿福", profiles: { challenge: { limited: { got: a } }, free: b ? { limited: { got: b } } : null } });
  assert.deepStrictEqual(hatLines([sv({ "cap-more": "2026-12-24" }, { "cap-more": 1, "cap-fish": 1 }), sv({ "cap-more": 1 }), sv({ cot: 1 }), {}, null], it), ["九頂鴨舌帽：拿到過的 2 人｜不只是帽 2、大肥魚帽 1"]);
  assert.deepStrictEqual(lentLines({ a: { b: { nick: "小花" }, c: { nick: "阿福" } }, d: { b: { nick: "小花" } } }), ["借佩佩：2 人借過、2 人的被借過"]); assert.deepStrictEqual(lentLines(null), ["借佩佩：0 人借過、0 人的被借過"]);
  const db = { collection: () => ({ get: async () => ({ docs: [{ data: () => ({ data: JSON.stringify(sv({ "cap-peak": 1 })) }) }] }) }) }, run = async lent => { const o = []; await cellarStatus(db, lent, x => o.push(x)); return o.join("\n"); }, code = process.exitCode;
  const t = await run(async () => ({ a: { b: {} } })); assert.ok(/神山帽 1/.test(t) && /拿到過的 1 人/.test(t) && /借佩佩：1 人借過/.test(t) && !/阿福/.test(t), t); assert.strictEqual((t.match(/帽 \d/g) || []).length, 9, "九頂都要印");
  const bad = await run(() => lentRead({ getAccessToken: async () => ({ access_token: "k" }) }, async (u, o) => { assert.ok(/\/traces\/lent\.json$/.test(u) && !u.includes("k=") && o.headers.Authorization === "Bearer k"); return { ok: false, status: 401 }; }));
  assert.ok(/借佩佩：讀不到（回 401）/.test(bad), bad); process.exitCode = code;
});
T("cellar-status 的帽子：只數帽子的那幾種狀態，壞掉的、沒有欄位的存檔不會出錯", () => {
  const { hatUseLines } = require("../../tools/fb/cellar_status.cjs"), sv = (hats, bag) => ({ nick: "阿福", profiles: { challenge: { hats, story: { bag } } } });
  const l = hatUseLines([sv({ v: 1, gift: 2, list: [{ id: 1, hat: "巫師帽", d: 100, on: null }, { id: 2, hat: "巫師帽", d: 50, on: "a|b" }] }, { "hm:帽布": 3 }), sv({ v: 1, list: [{ id: 1, hat: "神山帽", d: 0, on: "c" }, { id: 2, hat: "神山帽", d: 1, on: null, last: 1 }] }, { "hm:帽扣": 1, "hm:帽布": 0 }), sv({ list: "壞" }), {}, null]);
  assert.deepStrictEqual(l, ["帽子：打開以後進來過 2 人（說明卡還沒看完的 1 人）｜現在記著 4 頂（戴著的 2）", "帽子用過的：2 人、3 頂，壞了的 1 人、1 頂，剩最後一次的 1 頂", "手上的帽布 1 人、3 塊，帽扣 1 人、1 個"]); assert.ok(!/阿福/.test(l.join()));
});
T("畫的買賣分日：空名冊和今天沒有都印 0；超過 7 天不算；分不出架上拍賣就照實寫；不印名字、畫名", () => {
  const { artDayLines } = require("../../tools/fb/more_lines.cjs"), now = Date.parse("2026-12-26T12:00:00+08:00");
  const empty = artDayLines({}, {}, 12, now);
  assert.strictEqual(empty.length, 9); assert.ok(/12-26（今天）　旅客買到 0 幅（0）：架上 0 幅（0）、拍賣 0 幅（0）｜旅客賣出 0 幅（0）｜捐回 0 幅/.test(empty[1]), empty[1]); assert.ok(/7 天合計　旅客買到 0 幅/.test(empty[8]), empty[8]);
  const book = { works: { 秘密編號: { npc: "收藏家", h: [{ d: "2026-12-10", how: "npc", amt: 999999, to: "阿福" }, { d: "2026-12-25", how: "npc", amt: 100, to: "收藏家" }, { d: "2026-12-25", how: "npc", amt: 300, to: "收藏家" }, { d: "2026-12-25", how: "buy", amt: 50, u: "uid9", to: "阿福" }, { d: "2026-12-24", how: "return", amt: 0 }, { d: "2026-12-24", how: "sell", amt: 7, u: "uid9" }, { d: "2026-12-24", how: "auction", amt: 9, u: "uid9" }] } } };
  const auc = { done: [{ kind: "npc", price: 300, buyer: "收藏家", title: "秘密畫名", closedAt: Date.parse("2026-12-25T20:00:00+08:00") }, { kind: "house", price: null, closedAt: Date.parse("2026-12-18T20:00:00+08:00") }] };
  const l = artDayLines(book, auc, 12, now), all = l.join("\n");
  assert.ok(/12-25　旅客買到 2 幅（400）：架上 1 幅（100）、拍賣 1 幅（300）｜旅客賣出 1 幅（300）｜捐回 0 幅｜館友跟館方買 1 幅（50）/.test(l[2]), l[2]);
  assert.ok(/12-24　旅客買到 0 幅.*捐回 1 幅｜.*賣回 1 幅（7）、拍賣得標 1 幅（9）/.test(l[3]), l[3]);
  assert.ok(/7 天合計　旅客買到 2 幅（400）/.test(l[8]), l[8]); assert.ok(!/999,999|秘密|阿福|收藏家|uid9/.test(all), all);
  const cut = artDayLines(book, auc, 2, now); assert.ok(/架上 1 幅/.test(cut[2])); assert.ok(/架上和拍賣分不出來/.test(artDayLines(book, { done: auc.done.slice(0, 1) }, 1, now)[2])); // 只留得下那一天的場，不猜
  const { NUM } = require("../load_shared.cjs").load(), src = require("fs").readFileSync(require("path").join(__dirname, "..", "..", "tools", "fb", "fb_task.cjs"), "utf8");
  assert.ok(src.includes("AUCTION_KEEP = " + NUM.auction.recent + ";"), "拍賣留幾場改了，house-ledger 要跟著改");
});
T("多印的幾樣：外匯照最後匯率成交、拍賣收過幾場、拚經濟的卡；不印名字、畫名", () => {
  const { auctionLines, chunk, econCardLines, quietLines } = require("../../tools/fb/more_lines.cjs"), day = 86400000, now = 100 * day;
  assert.deepStrictEqual(chunk({ a: 1, b: null, c: { x: 2 } }, 2), ["    a 1　b null", '    c {"x":2}']); assert.deepStrictEqual(chunk(null), ["    （沒有）"]);
  const us = chunk(Object.fromEntries(Array.from({ length: 60 }, (_, i) => ["stock" + i, 12345.67]))).join("\n"); assert.ok(us.includes("stock59 12345.67"), "最後一支也要印得到");
  assert.ok(/3 筆，共 1,234 籌碼/.test(quietLines({ act: { fxaQuiet: 1234, fxaQuietN: 3 } })[0]) && /0 筆，共 0 /.test(quietLines({})[0]));
  const a = auctionLines({ open: [{ id: "x", kind: "house", pub: true, title: "秘密畫名", top: { u: "uid9", name: "阿福", amt: 5 }, hist: [{ npc: "n1", amt: 3 }, { u: "uid9", name: "阿福", amt: 5 }] }, { id: "r~1", kind: "house", pub: true, hist: [] }, { id: "old", kind: "house" }],
    done: [{ kind: "house", title: "秘密畫名", price: 9, who: "阿福", closedAt: now - 5 * day }, { kind: "npc", price: 8, buyer: "收藏家", closedAt: now - day }, { kind: "house", price: null, closedAt: now }] }, { act: { artAuction: 7 } }, now).join("\n");
  assert.ok(/開著 3 場（公開喊價 2 場：館方 2）/.test(a) && /有人喊過 1 場；現在最高是館友 1 場、旅客 0 場；館友喊了 1 口（1 位）、旅客 1 口/.test(a), a);
  assert.ok(/最近 3 場，最舊的是 5 天前；館方 2、旅客 1）：館友買到 1 場、旅客買到 1 場、沒有人喊 1 場/.test(a) && /累計：7 幅/.test(a), a); assert.ok(!/秘密畫名|阿福|uid9|收藏家/.test(a), "印出名字或畫名了"); assert.ok(/收過的：還沒有/.test(auctionLines({}, {}).join("")));
  const { topupLines } = require("../../tools/fb/more_lines.cjs"), V = (id, name, topup) => ({ id, name, kind: "visitor", budget: topup ? { topup } : {} });
  const tl = topupLines({ npcw: { top: { "v-x": 500 } } }, [V("v-y", "乙", 900), V("v-x", "甲", 500), V("v-z", "丙"), { id: "c-a", name: "委託人", kind: "client" }], id => (id === "v-y" ? null : "寬裕"), id => ({ "v-x": 1234, "v-z": 7777777 })[id]);
  assert.deepStrictEqual(tl.slice(1), ["  丙｜7,777,777｜寬裕", "  甲｜1,234｜寬裕｜補 500／500", "  乙｜還沒有錢包｜補 0／900"], tl.join("\n")); // 多到少；委託人不印
  const p = auctionLines({ open: [{ id: "p~2", kind: "player", pub: true, tier: 3, work: "秘密編號", by: "阿福", reserve: 90, ref: 100, opens: "2027-01-01", base: now, hist: [{ npc: "n1", name: "收藏家", amt: 90 }] }], done: [{ kind: "player", tier: 1, title: "秘密畫名", price: null, closedAt: now }] }, {}, now).join("\n");
  assert.ok(/收過：\S+　少見　沒賣掉/.test(p) && /孤品　公開　底價是上架時現價的 90%　旅客喊 1 口、館友喊 0 口/.test(p), p); assert.ok(!/秘密|阿福|收藏家/.test(p), "印出名字或畫名了");
  const { houseSizeCheck } = require("../../tools/fb/more_lines.cjs");
  const full = { tw: 270, us: 1435 }, dayOf = n => Object.fromEntries(Array.from({ length: 20 }, (_, i) => ["s" + i, Array(n).fill(1234.56)])), house = (us, past, tw) => JSON.stringify({ stk: { us: { ser: dayOf(us), past }, tw: { ser: dayOf(tw || 270), past: { d0: dayOf(270) } } } });
  const two = Buffer.byteLength(house(1435, { d1: dayOf(1435) })), near = raw => { const k = +/估計高峰 ([\d.]+) KB/.exec(houseSizeCheck(raw, full).lines[1])[1] * 1024; assert.ok(Math.abs(k - two) < two * 0.02, `估 ${k}，兩整天 ${two}`); };
  near(house(1435, { d1: dayOf(1435) })); near(house(60, { d1: dayOf(1435) })); near(house(60, {})); near(house(30, { d1: dayOf(1255) })); near(house(1435, {}, 5)); // 今天才一小段、昨天休市、昨天是短日
  assert.strictEqual(houseSizeCheck("x".repeat(500 * 1024).replace(/.*/, '{"a":1}'), full).bad, null);
  assert.ok(/超過八成/.test(houseSizeCheck(JSON.stringify({ a: "x".repeat(900000) }), full).bad), "現在超過八成要通報");
  const big = Object.fromEntries(Array.from({ length: 48 }, (_, i) => ["s" + i, Array(1435).fill(1234.56)])), peak = houseSizeCheck(JSON.stringify({ stk: { us: { ser: dayOf(60), past: { d1: big } } } }), full);
  assert.ok(/估計高峰.*超過 95%/.test(peak.bad), peak.lines.join("／"));
  // 高峰在八成和 95% 之間：還沒打包的不通報，打包的要通報
  const mid = k => Object.fromEntries(Array.from({ length: k }, (_, i) => ["s" + i, Array(1435).fill(1234.56)])), fatMid = houseSizeCheck(JSON.stringify({ stk: { us: { ser: dayOf(60), past: { d1: mid(40) } } } }), full);
  const zMid = k => JSON.stringify({ d: "d", v: Object.fromEntries(Array.from({ length: k }, (_, i) => ["s" + i, Array(1435).fill("5").join(",")])) }), packedMid = houseSizeCheck(JSON.stringify({ stk: { us: { serZ: zMid(158) } } }), full);
  const pctOf = r => +/上限的 ([\d.]+)%/.exec(r.lines[1])[1];
  for (const r of [fatMid, packedMid]) assert.ok(pctOf(r) > 80 && pctOf(r) < 95, "高峰要落在八成和 95% 之間：" + r.lines[1]);
  assert.strictEqual(fatMid.bad, null); assert.ok(/估計高峰.*超過八成/.test(packedMid.bad), packedMid.lines.join("／"));
  // 打包存的莊家：估計高峰照打包後的大小，不能等於現在的大小
  const zDay = n => Object.fromEntries(Array.from({ length: 20 }, (_, i) => ["s" + i, Array(n).fill("5").join(",")])), zip = (n, past) => JSON.stringify({ stk: { us: { serZ: JSON.stringify({ d: "d", v: zDay(n) }), pastZ: JSON.stringify({ d: "d", v: { d1: zDay(past) } }) } } });
  const zFull = Buffer.byteLength(zip(1435, 1435)), zPeak = +/估計高峰 ([\d.]+) KB/.exec(houseSizeCheck(zip(60, 1435), full).lines[1])[1] * 1024;
  assert.ok(Math.abs(zPeak - zFull) < zFull * 0.1, `打包的估 ${zPeak}，兩整天 ${zFull}`);
  const e = econCardLines({ day: "2026-12-24", ecd: { day: "2026-12-24", c: [{ n: 4, paid: 5000, p: { habc: [1, 2], hdef: [3, 4] }, ok: 2, bust: 1 }], m: ["us"], fx: ["grant"], t: ["修路"], more: 3, bust: 1, top: 2 }, ecp: { day: "2026-12-24", v: { us: 0.4 }, c: -0.2 }, pol: { fx: "tourism", day: "2026-12-23", name: "開門" }, ecw: { wk: "2026-12-21", n: 9, paid: 700, p: { habc: 1 }, res: { "2026-12-14": "up" } } }).join("\n");
  assert.ok(/追加 3 次、爆掉 1 次、收手最高第 2 關/.test(e) && /第 1 張「修路」（效果 grant，市場 us）：2 人、拚完 4 次、追加成功 2 次、爆掉 1 次、撥款 5,000/.test(e) && /us 0.4；共同因子 -0.2/.test(e) && /「開門」，效果 tourism/.test(e) && /拚完 9 次、撥款 700、1 人；前幾週 2026-12-14 up/.test(e), e);
  assert.ok(!/habc|hdef/.test(e)); assert.ok(/還沒有紀錄/.test(econCardLines({}).join(""))); assert.ok(/ecp：現在沒有要推的/.test(econCardLines({}).join("")) && /累積（mk.e，每天退一點）：arts 0.12$/m.test(econCardLines({ mk: { e: { arts: 0.12, tech: 0 } } }).join("\n")), "ecp 用過就清掉，要看累積");
});
TB("stock-status 每一支美股都印得到（以前截 300 字）；econ-status 除了 hex 還印拚經濟的卡", async () => {
  const ids = Array.from({ length: 40 }, (_, i) => "ustock" + i), of = n => Object.fromEntries(ids.map(id => [id, n])), snap = o => ({ exists: !!o, data: () => o });
  const house = { day: "2026-12-24", stk: { day: "2026-12-24", px: of(9876.5), hist: { "2026-12-24": of(8765.4) } }, pol: { fx: "grant", day: "2026-12-23", name: "修路" } };
  const docs = { "stocksUs/latest": { day: "2026-12-24", openIdx: 0, lag: of(12), stale: of(true), prevReal: of(123.45), ser: of([1, 2, 3, 4, 5]) }, "casinoHouse/main": { data: JSON.stringify(house) } };
  const db = { doc: p => ({ get: async () => snap(docs[p]) }), collection: () => ({ orderBy: () => ({ limit: () => ({ get: async () => ({ empty: true }) }) }) }) }, out = [], old = console.log; console.log = (...a) => out.push(a.join(" "));
  try { await stockStatus(db); out.push("===="); await econStatus(db); } finally { console.log = old; }
  const [s, e] = out.join("\n").split("===="); for (const x of ["ustock39 12", "ustock39 true", "ustock39 123.45", "ustock39 1/2/3/4", "ustock39 9876.5", "ustock39 8765.4"]) assert.ok(s.includes(x), "看不到最後一支：" + x);
  assert.ok(/ECON_HEX H 1\//.test(e) && /「修路」，效果 grant/.test(e), e.slice(-300));
});
T("email 轉小寫；格式不對就擋，錯誤訊息裡沒有 email", () => {
  assert.strictEqual(parseTask({ action: "invite", email: " Friend.A@Gmail.COM " }).email, "friend.a@gmail.com");
  for (const bad of ["", "abc", "a@b", "a b@c.com", "../x@y.com", "a/b@c.com", "a@b/c.com"]) {
    try { parseTask({ action: "invite", email: bad }); assert.fail("應該要擋：" + bad); }
    catch (e) { assert.ok(/格式不對/.test(e.message), bad + "：" + e.message); assert.ok(!bad || !e.message.includes(bad)); }
  }
});
T("stats 不用 email", () => { assert.deepStrictEqual(parseTask({ action: "stats", email: "" }), { action: "stats" }); });
T("player-invest 要填名字（不用 email）", () => { assert.deepStrictEqual(parseTask({ action: "player-invest", name: " YUGA chu " }), { action: "player-invest", name: "YUGA chu" }); assert.throws(() => parseTask({ action: "player-invest", name: "" }), /要填名字/); });
T("名字：去掉控制字元、最多 20 字", () => {
  assert.strictEqual(parseTask({ action: "invite", email: "a@b.com", name: "  小\n明 " }).name, "小明");
  assert.strictEqual(Array.from(parseTask({ action: "invite", email: "a@b.com", name: "字".repeat(50) }).name).length, 20);
});
T("邀請：新的一筆、已經有的；被停用的會恢復；沒給名字不蓋掉原本的名字", () => {
  const t = parseTask({ action: "invite", email: "a@b.com", name: "小明" });
  assert.deepStrictEqual(planTask(t, false, null).write, { disabled: false, name: "小明" });
  const noName = parseTask({ action: "invite", email: "a@b.com" });
  assert.deepStrictEqual(planTask(noName, true, { name: "舊", disabled: true }).write, { disabled: false });
  assert.deepStrictEqual(planTask(noName, false, null).write, { disabled: false, name: "" });
});
T("管理員：要先在名單上；寫真的布林值", () => {
  const on = parseTask({ action: "admin-on", email: "a@b.com" }), off = parseTask({ action: "admin-off", email: "a@b.com" });
  assert.strictEqual(planTask(on, false, null).write, null); assert.ok(planTask(on, false, null).fail);
  assert.strictEqual(planTask(on, true, {}).write.admin, true);
  assert.strictEqual(planTask(off, true, { admin: true }).write.admin, false);
});
T("停用、恢復：要先在名單上；不會刪資料", () => {
  const dis = parseTask({ action: "disable", email: "a@b.com" }), en = parseTask({ action: "enable", email: "a@b.com" });
  assert.ok(planTask(dis, false, null).fail); assert.strictEqual(planTask(dis, true, {}).write.disabled, true);
  assert.strictEqual(planTask(en, true, { disabled: true }).write.disabled, false);
  for (const t of [dis, en]) assert.deepStrictEqual(planTask(t, true, {}).remove, []);
});
T("訊息裡沒有 email 和名字", () => {
  for (const a of ["invite", "admin-on", "admin-off", "disable", "enable"]) {
    for (const ex of [true, false]) {
      const m = planTask(parseTask({ action: a, email: "secret@b.com", name: "祕密名" }), ex, {}).message;
      assert.ok(!m.includes("secret") && !m.includes("祕密名"), m);
    }
  }
});
T("工作流程先遮再做、金鑰用完就刪、輸入不經過環境變數", () => {
  const y = require("fs").readFileSync(require("path").join(__dirname, "..", "..", ".github", "workflows", "firebase-task.yml"), "utf8");
  assert.ok(y.indexOf("--mask") > 0 && y.indexOf("--mask") < y.indexOf("FIREBASE_SERVICE_ACCOUNT"), "先遮");
  assert.ok(!/\$\{\{\s*(github\.event\.)?inputs\./.test(y), "不要把輸入直接放進工作流程");
  assert.ok(/rm -f/.test(y) && /if: always\(\)/.test(y), "金鑰用完就刪");
});

T("econ-status 只印經濟欄位的白名單：名字、uid、email、祕密、錢包、畫的持有人都不會出現", () => {
  const h = { bankroll: 5, budget: 6, museum: 1, sea: 0, world: 9, day: "2026-11-20", debt: { budget: 1, culture: 2, world: 3, uid: "U1" }, secret: "祕密", email: "a@b.com", nick: "小明", wallets: { u1: { chips: 5 } },
    art: { own: { x: 1 }, byUser: { u1: 1 } }, npcs: { day: "d", ticket: 1, shop: 2, total: 3, people: 1, who: ["x"] }, inv: { sum: { hold: [{ name: "綠眼顯卡", n: 2, uid: "U" }], pnl: 5 }, pool: { house: { own: {} } } }, led: { world: { stockBuy: 10 }, mint: { start: 1 } } };
  const s = JSON.stringify(econPick(h));
  for (const bad of ["祕密", "a@b.com", "小明", "U1", "wallets", "art", "byUser", "who", "mint", "pool"]) assert.ok(!s.includes(bad), "不該印出：" + bad);
  const o = econPick(h); assert.strictEqual(o.world, 9); assert.strictEqual(o.debt.culture, 2); assert.strictEqual(o.led.world.stockBuy, 10); assert.strictEqual(o.inv.sum.hold[0].n, 2);
});
TA("house-ledger、world-status 印出佩佩銀行準備金（現金、欠款、存款、放款）和它的來源累計；全館合計含海外和準備金；econ-status 帶 gb", async () => {
  const house = { bankroll: 100, budget: 200, museum: 3, gov: 4, sea: 5, world: 1000, ext: -50, day: "2026-11-19", gb: { cash: 700, debt: 30, dep: { "g-daily": 900 }, loan: { "g-finance": 200 } }, led: { gb: { groupDeposit: 900, groupLoan: -200 }, world: { groupDeposit: -900, groupLoan: 200, stockBuy: 1 }, flow: {}, mint: {}, ext: {} } };
  const mk = obj => ({ exists: true, data: () => ({ data: JSON.stringify(obj) }) });
  const db = { doc: p => ({ get: async () => (p === "casinoHouse/main" ? mk(house) : { exists: false }) }), collection: () => ({ get: async () => ({ docs: [{ data: () => ({ data: JSON.stringify({ chips: 1000 }) }) }] }) }), getAll: async () => [] };
  const out = []; const old = console.log; console.log = (...a) => out.push(a.join(" "));
  try { await houseLedger(db); await worldStatus(db); } finally { console.log = old; }
  const s = out.join("\n"); assert.ok(/佩佩銀行準備金（house.gb[^）]*）：現金 700　欠博物館資金 30　集團存款合計 900　放款合計 200/.test(s), s.slice(0, 600)); assert.ok(/groupDeposit：900/.test(s) && /groupLoan：-200/.test(s)); assert.ok(/全館的錢合計[^\n]*2,962/.test(s), "合計 ＝ 2962"); 
  const o = econPick(house); assert.strictEqual(o.gb.cash, 700); assert.strictEqual(o.gb.dep["g-daily"], 900); assert.strictEqual(o.led.gb.groupLoan, -200);
});
TB("house-ledger 把打牌中的錢（21 點打到一半的注、德州桌上的籌碼，跳過 NPC）另外印出來、加進含打牌中的合計；原本那行合計不變（跟舊基準比得起來）", async () => {
  const house = { bankroll: 100, budget: 0, museum: 0, gov: 0, sea: 0, world: 0, ext: 0, day: "2026-11-19" };
  const mk = obj => ({ data: () => ({ data: JSON.stringify(obj) }) });
  const cols = { casinoWallets: [{ chips: 1000 }], casinoRounds: [{ state: "playing", bet: 30 }, { state: "done", bet: 99 }], casinoTables: [{ seats: { a: { bet: 20 }, b: { bet: 50, npc: true }, c: { bet: 10, out: 5 } } }],
    casinoHoldem: [{ seats: { a: { stack: 400, put: 100 }, b: { stack: 500, put: 0, npc: true }, c: { stack: 200, put: 0 } } }] };
  const db = { doc: p => ({ get: async () => (p === "casinoHouse/main" ? { exists: true, data: () => ({ data: JSON.stringify(house) }) } : { exists: false }) }), collection: c => ({ get: async () => ({ docs: (cols[c] || []).map(mk) }) }), getAll: async () => [] };
  const out = []; const old = console.log; console.log = (...a) => out.push(a.join(" "));
  try { await houseLedger(db); } finally { console.log = old; }
  const s = out.join("\n");
  assert.ok(/全館的錢合計[^\n]*1,100/.test(s), "舊那行：莊家 100 ＋ 錢包 1000"); assert.ok(/21 點打到一半的注 50（1 局）/.test(s) && /德州撲克桌上的籌碼 700（1 桌）/.test(s), s.slice(-900)); assert.ok(/含打牌中的全館合計：1,850/.test(s));
});
TB("house-ledger 印畫的總數：幾幅、幾份、重複的、每天買幾幅；不印是誰、不印畫名", async () => {
  const house = { art: { own: { "2026-11-20/a": 3, "2026-11-21/b": 1 }, paid: 4000 } };
  const doc = obj => ({ exists: true, data: () => ({ data: JSON.stringify(obj) }) });
  const sv = art => ({ profiles: { challenge: { art } } }); // 存檔的樣子：玩家資料在 profiles.challenge（functions/casino/core.js）
  const saves = [sv({ buys: { "2026-11-20": 2 }, own: { "2026-11-20/a": { title: "秘密畫名" } } }), sv({ buys: { "2026-11-20": 1 } }), {}];
  const db = { doc: p => ({ get: async () => (p === "casinoHouse/main" ? doc(house) : { exists: false }) }), collection: c => ({ get: async () => ({ docs: [] }), listDocuments: async () => (c === "saves" ? saves.map(s => ({ get: async () => doc(s) })) : []) }), getAll: async () => [] };
  const out = []; const old = console.log; console.log = (...a) => out.push(a.join(" "));
  try { await houseLedger(db); } finally { console.log = old; }
  const s = out.join("\n");
  assert.ok(/2 幅不同的，共 4 份；2 份以上 1 幅，最多 3 份；買進價合計 4,000/.test(s), s.slice(-600)); assert.ok(/2026-11-20 3 幅／2 位/.test(s)); assert.ok(!/秘密畫名|2026-11-20\/a/.test(s));
});
// digest-now（11-22）：組出來的字要跟伺服器 20:00 那則壹樣（dcDigestPost，帶入館連結）；不用填 email
later.push((async () => {
  try {
    const { digestText } = require("../../tools/fb/fb_task.cjs");
    const r = await digestText(Date.UTC(2026, 10, 22, 8, 0)); // 台灣 11-22 16:00
    assert.strictEqual(r.day, "2026-11-22");
    assert.ok(r.text === "" || /🎟 入館：https:\/\/pepe-museum\.web\.app$/.test(r.text), "要跟伺服器壹樣帶入館連結");
    assert.deepStrictEqual(parseTask({ action: "digest-now" }), { action: "digest-now" });
    pass++;
  } catch (e) { fail++; console.log("FAIL digest-now", e.message); }
})());
T("找館友：完全壹樣優先，沒有才部分比對；好幾位就不選、只給遮過的提示", () => {
  const { findMembers } = require("../../tools/fb/fb_task.cjs");
  const docs = [{ id: "a", nick: "Yuga Real" }, { id: "b", nick: "小明" }, { id: "c", nick: "yuga" }, { id: "d", nick: "Sandy" }, { id: "e" }];
  assert.deepStrictEqual(findMembers(docs, " YUGA ").hits.map(d => d.id), ["c"], "完全壹樣的優先，不會連 Yuga Real 壹起");
  assert.strictEqual(findMembers(docs, "yuga").how, "exact");
  const one = findMembers(docs, "real");
  assert.deepStrictEqual([one.how, one.hits.map(d => d.id)], ["part", ["a"]], "部分比對只有壹位就用他");
  assert.deepStrictEqual(findMembers(docs, "sand").hits.map(d => d.id), ["d"], "名字裡的 s 不能被吃掉（舊的 copy-status 寫成 /s+/）");
  const many = findMembers([{ id: "a", nick: "Yuga Real" }, { id: "c", nick: "yugachu" }], "yuga");
  assert.deepStrictEqual([many.how, many.hits.length], ["many", 0], "好幾位不選");
  assert.deepStrictEqual(many.hint, ["Y＊＊＊＊＊＊＊（8 字）", "y＊＊＊＊＊＊（7 字）"], "提示只露第壹個字和字數");
  assert.ok(!many.hint.join("").includes("Real") && !many.hint.join("").includes("chu"), "紀錄是公開的，不印完整暱稱");
  assert.strictEqual(findMembers(docs, "不存在").how, "none");
  assert.strictEqual(findMembers(docs, "  ").how, "none", "空的不比對（不然每個人都含空字串）");
});
TB("fund-say-clear：清掉錢包和公開快照上的話、留館方清掉的紀錄、不印那句話；沒寫的、找不到的不動", async () => {
  const { fundSayClear } = require("../../tools/fb/fb_task.cjs");
  const mk = say => ({ chips: 7, cp: { lead: { chips: 3, on: true, say }, f: {}, earn: 0 } });
  const store = { "casinoWallets/u1": { data: JSON.stringify(mk({ text: "不妥的話", at: 1, n: 1, log: [{ at: 1, len: 4 }] })) }, "casinoWallets/u2": { data: JSON.stringify(mk({ text: "", at: 0, n: 0, log: [] })) }, "copyLeads/u1": { say: { text: "不妥的話", at: 1, n: 1 }, nv: 100 } };
  const writes = [];
  const db = { collection: () => ({ get: async () => ({ docs: [{ id: "u1", data: () => ({ nick: "阿福" }) }, { id: "u2", data: () => ({ nick: "老K" }) }] }) }), doc: p => ({ p }),
    runTransaction: async fn => fn({ get: async r => ({ exists: !!store[r.p], data: () => store[r.p] }), set: (r, v) => writes.push(["set", r.p, v]), update: (r, v) => writes.push(["update", r.p, v]) }) };
  const FV = { serverTimestamp: () => "TS" }, out = [], log = console.log; console.log = x => out.push(String(x));
  try { await fundSayClear(db, FV, "阿福"); await fundSayClear(db, FV, "老K"); await fundSayClear(db, FV, "不存在的人"); } finally { console.log = log; process.exitCode = 0; }
  assert.strictEqual(writes.length, 2, "只有阿福寫了兩份（錢包、快照）");
  const w = JSON.parse(writes[0][2].data);
  assert.deepStrictEqual([writes[0][1], writes[1][1], writes[1][2].say], ["casinoWallets/u1", "copyLeads/u1", null]);
  assert.strictEqual(w.cp.lead.say.text, ""); assert.deepStrictEqual(w.cp.lead.say.log[1], { at: w.cp.lead.say.at, len: 0, x: 1 });
  assert.strictEqual(w.chips, 7); assert.strictEqual(w.cp.lead.chips, 3, "不碰錢");
  assert.ok(out.join("").includes("4 個字") && !out.join("").includes("不妥") && !out.join("").includes("阿福"), "紀錄只印字數，不印那句話和名字：" + out.join("|"));
});
T("budget-history：名字欄是天數 1～60，空著是 30", () => {
  assert.deepStrictEqual(parseTask({ action: "budget-history" }), { action: "budget-history", days: 30 });
  assert.deepStrictEqual(parseTask({ action: "budget-history", name: "45" }), { action: "budget-history", days: 45 });
  for (const bad of ["0", "61", "abc", "-3"]) assert.throws(() => parseTask({ action: "budget-history", name: bad }), /1～60/);
});
TA("budget-history：每天剩多少、這天進出、每個來源，最後印平均和合計（只讀，不印名字）", async () => {
  const { budgetHistory } = require("../../tools/fb/fb_task.cjs"), rep = (day, budget, d, flow) => ({ day, data: JSON.stringify({ day, snap: { house: { budget } }, diff: { budget: d, flow } }) });
  const out = [], r = await budgetHistory(null, 30, x => out.push(x), [rep("2026-12-03", 970, -20, { econWin: 25, npcCrowdBudget: 5 }), rep("2026-12-02", 990, -10, { econWin: 10 }), { day: "2026-12-01", data: "{壞" }]);
  assert.strictEqual(r.rows.length, 2); assert.ok(out[0].includes("讀不出來"), "壞的日報照實說");
  assert.ok(out.some(l => l.startsWith("2026-12-02") && l.includes("博物館資金 990") && l.includes("-10") && l.includes("econWin -10")), out.join("|"));
  assert.ok(out.some(l => l.includes("2 份日報") && l.includes("990 → 970") && l.includes("平均每天 -20")), out.join("|"));
  assert.strictEqual(r.tot.econWin, -35); assert.strictEqual(r.tot.npcCrowdBudget, 5);
});
T("集團股每支一行：收盤、現價、淨值、離淨值；不印持股和祕密", () => {
  const G = load({ __realMoney: true }); G.casInSecret("測試用的祕密"); G.NUM.casino.grants = [];
  const h = G.casHouseFix(G.casHouseNew(), "2026-11-16").house; G.gsAdvance(h, "2026-11-16", null); G.gsAdvance(h, "2026-11-17", null);
  const was = JSON.stringify(h), out = gstockLines(G, h);
  assert.strictEqual(JSON.stringify(h), was); assert.ok(out.length > 1 && out.slice(1).every(l => /股：收盤 .*現價 .*每股淨值 .*離淨值 /.test(l)), out.join("|"));
  assert.ok(!out.join().includes("祕密"));
});
Promise.all(later).then(() => { console.log(`${pass} passed, ${fail} failed（Firebase 的固定動作）`); process.exit(fail ? 1 : 0); });

{ // world-status 的旅客買基金：只算旅客的單，館友基金不印經理人是誰
  const { fundLines } = require("../../tools/fb/more_lines.cjs"), G = { casMfNav: () => 2 };
  const l = fundLines(G, { npcFund: { day: "2026-12-28", did: { "v-a": [["world", 1, 0], ["", -1, 1]] }, spent: { "v-a": 1000 }, q: { "uid-secret": [{ npc: "v-b", k: "sub", amt: 500 }, { npc: "v-a", k: "red" }] }, due: [{ npc: "v-a", amt: 30 }], p: { "v-a": { mf: { world: [10.5, 15] }, cp: { "uid-secret": [200, 150] } } } } }).join("\n");
  assert(/館方基金 買 1 筆、賣 0 筆；館友開的 買 0 筆、賣 1 筆/.test(l) && /申購 1 筆、共 500；贖回 1 筆/.test(l) && /world：1 位、10.50 份、市值 21/.test(l) && /館友基金 1：1 位、市值 200/.test(l), l);
  assert(!/uid-secret/.test(l), "不可以印出經理人");
  assert(fundLines(G, {}).length === 1);
}
