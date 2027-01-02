// 兩人實測腳本的共用零件：開模擬器帳號和無頭瀏覽器、真的點畫面、記結果和照片。
//   雲端跑：npm run cloud -- mid --screens 腳本:名字 --photos 資料夾（docs/操作/本機模擬器實測.md）
//   本機跑：先 npm run local -- --set 3 --port 5393，再 node tools/check/walk/名字.cjs --set 3 --port 5393 --out 資料夾
// 印出來的字在雲端是公開的：只寫過了沒、秒數、張數，不寫日期、劇情、賺錢的細節。
"use strict";
const fs = require("fs"), path = require("path");
const { openBrowser, sleep } = require("../../assets/trailer/cdp.cjs"), { asUser, ports } = require("../../dev/emu/emu_lib.cjs");
const val = (k, d) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : d; };
const SET = +val("--set", 3), BASE = `http://localhost:${val("--port", "5393")}`, OUT = path.resolve(val("--out", "walk_out"));
fs.mkdirSync(OUT, { recursive: true });
const H = { Authorization: "Bearer owner", "Content-Type": "application/json" };
const fsb = `http://127.0.0.1:${ports(SET).fs}/v1/projects/demo-pepe4/databases/(default)/documents`;
const rt = async (p, method = "GET", body) => (await fetch(`http://127.0.0.1:${ports(SET).rtdb}/${p}.json?ns=demo-pepe4`, { method, headers: H, body: body && JSON.stringify(body) })).json();
const doc = async p => JSON.parse((await (await fetch(`${fsb}/${p}`, { headers: H })).json()).fields.data.stringValue);
const save = (p, o) => fetch(`${fsb}/${p}?updateMask.fieldPaths=data`, { method: "PATCH", headers: H, body: JSON.stringify({ fields: { data: { stringValue: JSON.stringify(o) } } }) });
const t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(0).padStart(4), ...a);
let bad = 0; const ck = (n, ok, more) => { if (!ok) bad++; log(ok ? "✓" : "✗", n, more || ""); };
const browsers = [];

// 一個畫面＝一個瀏覽器分頁＋一個模擬器帳號。寬度小於 760 當手機（用手指點）
async function screen(nick, W, Ht) {
  const u = await asUser(SET, nick), call = async (f, d) => { const r = await u.call(f, d); return r.result || { ok: false, reason: (r.error || {}).message }; };
  await call("casino", { act: "open" });
  const old = await rt("partyOf/" + u.uid); if (old) await call("partyAction", { pid: old, act: "leave" });
  const at = "casinoWallets/" + u.uid, w = await doc(at); w.chips = 5000000; delete w.hdi; await save(at, w);
  const B = await openBrowser(W, Ht), me = { nick, uid: u.uid, call, B, W, wallet: () => doc(at), setWallet: async f => { const x = await doc(at); f(x); await save(at, x); } };
  browsers.push(me);
  if (W < 760) { await B.send("Emulation.setDeviceMetricsOverride", { width: W, height: Ht, deviceScaleFactor: 2, mobile: true }); await B.send("Emulation.setTouchEmulationEnabled", { enabled: true }); }
  await B.send("Page.addScriptToEvaluateOnNewDocument", { source: `window.__errs=[];addEventListener("error",e=>__errs.push(e.message+(e.error&&e.error.stack?" @ "+e.error.stack.split("\\n").slice(1,4).map(x=>x.trim().replace(/https?:\\/\\/[^/]+/,"").replace(/\\?[^:)]*/,"")).join(" < "):"")));addEventListener("unhandledrejection",e=>__errs.push(String(e.reason&&e.reason.message||e.reason)));` });
  me.has = async c => { try { return await B.run(`(() => !!(${c}))()`); } catch (e) { return false; } };
  me.shot = async s => { try { fs.writeFileSync(path.join(OUT, `${nick}_${s}.png`), await B.shot()); } catch (e) { log("照片沒拍到", s); } };
  me.until = async (c, what, ms = 60000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await me.has(c)) return; await sleep(250); } await me.shot("卡住_" + what); throw new Error(nick + " 等不到：" + what); };
  me.touch = async p => {
    if (W < 760) { await B.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: p.x, y: p.y }] }); await B.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); }
    else for (const type of ["mousePressed", "mouseReleased"]) await B.send("Input.dispatchMouseEvent", { type, x: p.x, y: p.y, button: "left", clickCount: 1 });
  };
  // 真的按：量位置、看那一點上面是不是它、再點
  me.press = async (expr, what, ms) => {
    await me.until(expr, what, ms);
    await B.run(`(() => { const e = ${expr}; if (e && e.classList.contains("hdi-item") && e.closest(".hdi-bar.shut")) document.querySelector(".hp-tool")?.click(); })()`); await sleep(300); // 手機的道具收在「道具」裡
    const where = () => B.run(`(() => { const e = ${expr}; if (!e) return { hit: false, over: "不見了" }; let r = e.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight) { e.scrollIntoView({ block: "center" }); r = e.getBoundingClientRect(); } const x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y); return { x, y, hit: !!top && (top === e || e.contains(top)), over: top ? top.tagName + "." + String(top.className).slice(0, 60) : "" }; })()`);
    let p = await where();
    for (let i = 0; !p.hit && i < 16; i++) { await sleep(500); p = await where(); } // 進場動畫、跳出來的小卡還蓋著：等一下
    if (!p.hit) { ck(`${nick} 按得到「${what}」`, false, "蓋住的是 " + p.over); await me.shot("蓋住_" + what); }
    await me.touch(p); await sleep(500); return p;
  };
  me.btn = re => `[...document.querySelectorAll("button")].find(b => b.offsetParent && !b.disabled && ${re}.test(b.textContent.trim()))`;
  me.tap = (re, what, ms) => me.press(me.btn(re), what || String(re), ms);
  me.clear = async n => { for (let i = 0; i < n; i++) { await sleep(500); await B.run(`if (!document.querySelector(".nb-casino")) document.querySelector(".nb-x")?.click(); document.querySelector(".wkc-done")?.click(); /* 新的壹週那張「本週幾件」蓋住整頁 */ document.querySelectorAll("button").forEach(b => { if (b.offsetParent && /^知道了/.test(b.textContent.trim())) b.click(); })`); } };
  me.view = async (fn, pid) => (await call(fn, { act: "tick", pid })).view || {};
  // 進賭場（可指定頁籤）
  me.casino = async tab => {
    await rt("status/" + u.uid, "PUT", { nick, state: "online", room: "casino", at: Date.now() });
    await B.goto(`${BASE}/?user=${encodeURIComponent(nick)}${me.sound ? "&sound" : ""}`); /* me.sound：要量有沒有放音樂的腳本自己開；只在雲端開，自己電腦上照樣靜音 */ await me.until(`window.__qa || ${me.btn("/^自由模式/")} || ${me.btn("/^登入/")}`, "網頁", 180000); await sleep(3500);
    if (await me.has(me.btn("/^登入$/"))) await me.tap("/^登入$/", "登入"); await sleep(2500);
    await me.until(`window.__qa`, "登入好了", 120000);
    for (let k = 0; k < 8 && !(await me.has(`document.querySelector(".nb-casino")`)); k++) { await B.run(`__qa.enter('賭場', ${me.btn("/^繼續參觀/")} ? '繼續參觀' : '自由模式')`); await sleep(3000); }
    await sleep(1500); await me.clear(4);
    if (tab) { await me.press(`[...document.querySelectorAll(".nb-casino button")].find(b => b.offsetParent && !b.disabled && /^${tab}/.test(b.textContent.trim()))`, tab); /* 只找賭場裡的：後面的大廳也有同名的鈕 */ await sleep(3000); await me.clear(3); }
  };
  return me;
}
// 德州賭神版兩人同桌：A 開桌、B 要求入桌、A 同意。回隊伍代號
const hdg = async X => { if (await X.has(`document.querySelector(".hdg")`)) { await X.press(`document.querySelector(".hdg button")`, "收下"); await sleep(900); } };
async function godTable(A, B) {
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
  return pid;
}
// 跑一整支：fn 裡丟例外算一項不過，每個畫面拍一張；最後印網頁錯誤、關瀏覽器
function walk(fn) {
  (async () => {
    try { await fn(); }
    catch (e) { ck("中斷", false, e.message); for (const x of browsers) await x.shot("中斷"); }
    for (const x of browsers) { try { const errs = JSON.parse(await x.B.run("JSON.stringify(window.__errs || [])")).filter(m => !/^ResizeObserver loop/.test(m)); ck(x.nick + " 沒有網頁錯誤", !errs.length, errs.slice(0, 3).join("｜")); } catch (e) { /* 分頁沒了 */ } x.B.close(); }
    await sleep(800);
    log(bad ? `✗ ${bad} 項不對` : "✓ 都對");
    process.exit(bad ? 1 : 0);
  })();
}
module.exports = { walk, screen, godTable, doc, save, rt, log, ck, sleep, BASE, OUT };
