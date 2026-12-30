// QA：兩個帳號在網頁上打完一輪德州，每一步照一張圖（12-23 德州換成立體的桌子時寫的）。
//   npm run qa:holdem-web -- --set 8 --url http://localhost:5520 --size 1366x650 --out 資料夾
// 走過：選盲注、拉桿、坐下、邀人、加注、跟注、翻牌、全下（再按一次）、攤牌、下一手、對方打到一半離桌、自己離桌。
// 加 --tie：把公共牌換成 10 到 A 的順子，這手壹定平手（只改模擬器的牌堆）。
// 加 --reopen：只測「離桌馬上再開」和「桌子在別的地方被收掉」，畫面不可以留著假的桌子（翊文 12-24）。
// 甲是網頁上的人，乙直接叫伺服器。先開模擬器，再用 npm run qa:user 建「甲,乙」、各給 5000 萬。
// 網頁要接同一套模擬器，例如打包好的：VITE_FIREBASE=emulator VITE_EMU_SET=8 npx vite build，再 npx vite preview --port 5520。
// 立體的桌子要真的顯示卡才有，所以在自己的電腦跑。最後印網頁上的錯誤。只連本機。
const fs = require("fs"), path = require("path"), os = require("os");
const { spawnSync } = require("../child.cjs");
const { openBrowser, sleep } = require("../../assets/trailer/cdp.cjs"), { asUser: login, ports } = require("../emu/emu_lib.cjs");
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i >= 0 ? process.argv[i + 1] : d; };
const SET = Number(arg("set", 8)), BASE = arg("url", "http://localhost:5520"), [W, H] = arg("size", "1366x650").split("x").map(Number), OUT = path.resolve(arg("out", path.join(os.tmpdir(), "qa_holdem_web")));
const db = (at, method = "GET", body) => fetch(`http://127.0.0.1:${ports(SET).rtdb}/${at}.json?ns=demo-pepe4`, { method, headers: { Authorization: "Bearer owner", "Content-Type": "application/json" }, body: body && JSON.stringify(body) }).then(r => r.json());
// 叫伺服器：回結果；被擋下來回 { ok: false, err }
async function asUser(name) {
  const u = await login(SET, name);
  return { uid: u.uid, call: async (fn, data) => { const r = await u.call(fn, data); return r && r.result ? r.result : { ok: false, err: r && r.error && r.error.message }; } };
}
// 這手壹定平手：公共牌是花色不同的 10、J、Q、K、A，誰的底牌都比不過它
function rigTie(pid) {
  const doc = (...a) => { const r = spawnSync(process.execPath, [path.join(__dirname, "..", "emu", "emu_doc.cjs"), "--set", String(SET), ...a], { encoding: "utf8" }); if (r.status) throw new Error("改不到牌堆：" + r.stderr); return r.stdout; };
  const raw = doc("get", "casinoHoldem/" + pid), held = [...raw.matchAll(/"hole":\s*\[([^\]]*)\]/g)].flatMap(m => m[1].split(",").map(Number));
  if (held.length < 4) throw new Error("讀不到底牌，沒辦法排平手");
  const board = [9, 10, 11, 12, 0].map((rank, i) => [0, 1, 2, 3].map(k => rank + 13 * ((i + k) % 4)).find(c => !held.includes(c)));
  doc("data", "casinoHoldem/" + pid, "deck=" + JSON.stringify(board.reverse()));
}
const t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1), ...a);

// 坐下 → 離桌 → 馬上再坐下 → 邀人問得到旅客；再從別的地方離桌 → 畫面自己回到還沒開桌
async function reopen({ jia, B, tap, until, btn, has, save }) {
  const sit = async () => { await tap("/^坐下開桌/", "坐下開桌"); await until(`document.querySelector(".hd-board") && ${btn("/^離桌/")}`, "坐好"); };
  await sit(); const p1 = await db("partyOf/" + jia.uid);
  await tap("/^離桌/", "離桌"); await until(btn("/^坐下開桌/"), "回到還沒開桌"); await B.run(`${btn("/^坐下開桌/")}.click()`);
  await until(`document.querySelector(".hd-board") && ${btn("/^離桌/")}`, "再坐好"); await sleep(6000);
  const p2 = await db("partyOf/" + jia.uid), party = p2 && await db("parties/" + p2);
  log(p2 && p2 !== p1 && party ? "✓ 再開的是新的一桌，隊伍還在" : "✗ 再開的桌子被收掉了", "舊", p1, "新", p2);
  await tap("/邀人/", "邀人"); await until(`document.querySelector(".cas-npcinv")`, "邀人的小視窗"); await sleep(3000); await save("再開以後邀人");
  log(await has(`/已經收了/.test(document.querySelector(".cas-npcinv").textContent)`) ? "✗ 還寫著那桌已經收了" : "✓ 邀人問得到旅客"); await tap("/^關起來/", "關起來");
  await jia.call("partyAction", { pid: p2, act: "leave" }); await until(btn("/^坐下開桌/"), "桌子被收掉以後要回到還沒開桌", 15000); await sleep(500); await save("被收掉以後");
  log("✓ 在別的地方離桌，畫面自己回到還沒開桌"); log("網頁上的錯誤", await B.run("JSON.stringify(window.__errs)"), "\n圖在", OUT);
}

require("../heavy.cjs").waitTurn("德州網頁實測"); // 量效能的不調低優先，只排隊
async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const jia = await asUser("甲"), yi = await asUser("乙"), B = await openBrowser(W, H); let n = 0;
  const save = async s => { const f = `${W}x${H}_${String(++n).padStart(2, "0")}_${s}.png`; fs.writeFileSync(path.join(OUT, f), await B.shot()); log("照", f); };
  const has = async c => { try { return await B.run(`(() => !!(${c}))()`); } catch (e) { return false; } }; // 換頁的時候會叫不到，等下一次
  const until = async (c, what, ms = 30000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await has(c)) return; await sleep(200); } await save("卡住_" + what); throw new Error("等不到：" + what); };
  const btn = re => `[...document.querySelectorAll("button")].find(b => b.offsetParent && !b.disabled && ${re}.test(b.textContent.trim()))`;
  // 自己跳出來的卡片先收掉（本週海報「看完了」、第一次進德州的開幕禮「收下」）：這支是直接叫按鈕，隔著卡片也按得到，照出來就全是卡片
  const poster = () => B.run(`document.querySelectorAll("button").forEach(b => { if (b.offsetParent && /^(看完了|收下)$/.test(b.textContent.trim())) b.click(); })`);
  const tap = async (re, what) => { await until(btn(re), what); await poster(); await B.run(`${btn(re)}.click()`); await sleep(350); };
  const known = async times => { for (let i = 0; i < times; i++) { await sleep(700); await B.run(`document.querySelectorAll("button").forEach(b => { if (b.offsetParent && /^知道了/.test(b.textContent.trim())) b.click(); })`); } };
  const slide = expr => B.run(`(() => { const i = document.querySelector(".hd-slide input"); i.value = String(${expr}); i.dispatchEvent(new Event("input", { bubbles: true })); })()`);
  try {
    if (W <= 760) await B.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 2, mobile: true });
    await B.send("Page.addScriptToEvaluateOnNewDocument", { source: `window.__errs = []; addEventListener("error", e => __errs.push(e.message)); addEventListener("unhandledrejection", e => __errs.push(String(e.reason && e.reason.message || e.reason)));` });
    for (const u of [jia, yi]) { const old = await db("partyOf/" + u.uid); if (old) await u.call("partyAction", { pid: old, act: "leave" }); }
    // 進賭場的德州
    await B.goto(`${BASE}/?user=${encodeURIComponent("甲")}`); await tap("/^自由模式/", "自由模式"); await until(`document.querySelector(".l2-room")`, "大廳"); await sleep(1500);
    for (let i = 0; i < 15 && !(await has(`document.querySelector(".wkc-layer")`)); i++) { await B.run(`document.querySelector(".nb-x")?.click()`); await sleep(400); }
    await poster(); await sleep(400);
    await B.run(`[...document.querySelectorAll(".l2-room")].find(e => /^賭場/.test(e.getAttribute("aria-label") || "")).click()`); await until(`document.querySelector(".nb-casino")`, "賭場"); await known(6);
    await tap("/^德州/", "德州"); await save("正在搬椅子"); await until(btn("/^坐下開桌/"), "坐下開桌"); await known(4); await save("還沒開桌");
    if (process.argv.includes("--reopen")) { await reopen({ jia, B, tap, until, btn, has, save }); return; }
    await slide("+i.min + Math.round((i.max - i.min) * .9 / i.step) * i.step"); await sleep(700); await save("拉桿拉高");
    await tap("/^坐下開桌/", "坐下開桌"); await sleep(450); await save("坐下的瞬間"); await until(`document.querySelector(".hd-board")`, "坐好"); await sleep(1500); await save("等人");
    // 乙接受邀請、坐下來
    await db("status/" + yi.uid, "PUT", { nick: "乙", state: "online", room: "casino", at: Date.now() });
    const inv = await jia.call("invite", { to: yi.uid, kind: "holdem" }), { pid } = await yi.call("inviteReply", { iid: inv.iid, accept: true }), sat = await yi.call("casinoHoldem", { act: "buyin", pid, buy: 100000 });
    log("乙坐下", sat.ok, sat.err || ""); await sleep(500); await save("發牌的瞬間"); await sleep(700); await save("通知");
    const view = async () => (await yi.call("casinoHoldem", { act: "tick", pid })).view || {}, who = uid => (uid === yi.uid ? "乙" : "甲");
    const yiDo = async a => { const r = await yi.call("casinoHoldem", { act: "act", pid, a }); log("乙", a, r.ok, r.reason || r.err || ""); };
    const toMe = async () => { for (let i = 0; i < 60; i++) { const v = await view(); if (v.phase === "over" || await has(btn("/^(跟注|過牌)/"))) return; if (v.toAct === yi.uid) await yiDo(v.legal && v.legal.check ? "check" : "call"); await sleep(400); } };
    // 第一手：加注、跟注、翻牌、全下、攤牌
    if (process.argv.includes("--tie")) rigTie(pid);
    await toMe(); await sleep(600); await poster(); await sleep(300); await save("輪到我"); await tap("/^加注/", "加注"); await slide("+i.min + i.step * 4"); await sleep(500); await save("按了加注");
    await tap("/^加注\\s*再放/", "送出加注"); await sleep(500); await save("送出加注的瞬間"); let v = await view(); if (v.toAct === yi.uid) await yiDo("call"); await sleep(450); await save("收進底池的瞬間"); await sleep(1500); await save("翻牌");
    await toMe(); await tap("/^全下/", "全下"); await sleep(300); await save("全下確認"); await tap("/^確定全下/", "確定全下"); await sleep(700); await save("全下了");
    v = await view(); if (v.toAct === yi.uid) await yiDo("call");
    // 攤牌是壹步壹步演的（holdem_show.js）：牌還沒翻完，不可以看得到輸贏
    for (const k of [1, 2, 3]) { await sleep(700); if (await has(`document.querySelector(".hd-result")`)) break; await save("攤牌演到壹半" + k); } await until(`document.querySelector(".hd-result")`, "結果"); await sleep(250); await save("公布的瞬間"); await sleep(1500); await save("攤牌");
    v = await view(); if (v.res) log("贏家", v.res.winners.map(who).join("、"), "底池", v.res.pot, "抽水", v.res.rake, "輸贏", Object.entries(v.res.net).map(([k, x]) => who(k) + x).join("、"));
    // 下一手：誰輸光了就再帶錢；打到一半乙離桌
    for (let i = 0; i < 40 && v.phase === "over"; i++) { await sleep(500); v = await view(); } await sleep(1500); await save("下一手或輸光");
    if (await has(btn("/^(坐下|再帶籌碼)/"))) { await tap("/^(坐下|再帶籌碼)/", "再帶錢"); await sleep(1500); await save("再帶錢上桌"); }
    if (v.phase !== "play") await yi.call("casinoHoldem", { act: "buyin", pid, buy: 100000 });
    for (let i = 0; i < 40 && v.phase !== "play"; i++) { await sleep(400); v = await view(); } await toMe(); await sleep(500); await save("第二手");
    log("乙離桌", (await yi.call("partyAction", { pid, act: "leave" })).ok); await sleep(500); await save("乙離桌的瞬間"); await sleep(2500); await save("乙離桌後"); await sleep(9000); await save("離桌後等人");
    await tap("/^離桌/", "離桌"); await sleep(1500); await save("我也離桌");
    log("網頁上的錯誤", await B.run("JSON.stringify(window.__errs)"), "\n圖在", OUT);
  } finally { B.close(); await sleep(800); }
}
main().then(() => process.exit(0), e => { console.error("✗", e.message); process.exit(1); });
