// 放著不動還在一直動的動畫、手機會燙（Issue 1893，12-24）：每個畫面打開、不碰它，看還有哪些動畫一直在跑、瀏覽器每秒花多少時間在畫。
// 為什麼：只要有一個一直在跑，手機就每秒重畫幾十次。一直在跑＝無限循環，或一輪超過 5 秒（跑馬燈）。
// 用法：npm run cloud -- ui --screens 放著不動（賭場：不准有，也走一遍「蓋住、關掉、45 秒省電」）｜--screens 放著不動:全部（其他廳：只列出來）
//       本機：node tools/check/idle_anim.cjs [--all] [--only 手機] [--pages 大廳,展廳] [--each 每種動畫單獨量] [--look 只量各頁｜--walk 只走拉大禮包、蓋住、省電] [--url http://localhost:5173] [--out 照片資料夾]
// GitHub 沒有顯示卡，只看「有沒有停下來」。要比省多少，在這台 Windows 量「顯示卡 %」（tools/dev/gpu_use.cjs）：改以前、改以後各開一個 dev server，用 --url 比。
// 賭場又多了一直在跑的：先問要不要它；真的要，改成閃幾下就停（介面設計原則.md 第四節）。
"use strict";
const fs = require("fs"), path = require("path"), ROOT = path.join(__dirname, "..", ".."), U = require("./ui_check.cjs"), { meter } = require("../dev/gpu_use.cjs");
const sleep = ms => new Promise(r => setTimeout(r, ms)), arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; }, ALL = process.argv.includes("--all"), LOOK = process.argv.includes("--look"), WALK = process.argv.includes("--walk"), ONLY = arg("--only"), PAGES = arg("--pages") && arg("--pages").split(","), EACH = process.argv.includes("--each") || (ALL && !!process.env.CI), out = arg("--out", path.join(ROOT, ".claude/放著不動"));
const SIZES = [["手機", 375, 740, 1], ["電腦", 1366, 650, 0]], HOT = "mock&mood=good&rooms=gallery:12,casino:12,hall:99"; // 氣氛最熱鬧、大廳的房間光暈也亮著
const CASINO = { 牌桌: "#casino", 轉盤: "#casino:轉盤", 拚經濟: "#casino:拚經濟", 大禮包: "#casino:大禮包", 餐車: "#casino:餐車", 我的: "#casino:我的" };
const OTHERS = { 大廳: "#lobby", 畫廊: "#gallery", 圖書館: "#origin", 手作坊: "#workshop", 融合台: "#fusion2", 抱枕: "#pillow", 展廳: "#hall", 圖鑑: "#codex", 館長室: "#office", 委託: "#commission", 任務板: "#today", 館友證: "#pass", 簽到: "#signin", 兌換所: "#shop", 銀行首頁: "#bank:首頁", 銀行股票: "#bank:股票", 銀行經濟: "#bank:經濟" };
const HOOK = `window.__running=()=>{const m={};for(const a of document.getAnimations()){const t=a.effect&&a.effect.getComputedTiming();if(a.playState!=='running'||!t||!(t.iterations===Infinity||t.duration>5000))continue;const e=a.effect.target,k=(a.animationName||'程式放的')+'｜'+(e?e.tagName.toLowerCase()+(typeof e.className==='string'&&e.className?'.'+e.className.trim().split(/\\s+/).join('.'):''):'')+(a.effect.pseudoElement||'');m[k]=(m[k]||0)+1}
for(const s of document.querySelectorAll('svg'))if(s.querySelector('animate,animateMotion,animateTransform')&&!s.animationsPaused()&&s.getClientRects().length)m['SVG 的 animate｜'+(s.getAttribute('class')||'svg')]=1;return Object.entries(m).map(([k,n])=>k+(n>1?' ×'+n:''))};
window.__solo=n=>{const L=window.__all||(window.__all=document.getAnimations().filter(a=>{const t=a.effect&&a.effect.getComputedTiming();return a.playState==='running'&&t&&(t.iterations===Infinity||t.duration>5000)}));for(const a of L){const on=n==='全部'||(a.animationName||'程式放的')===n;if(on){if(a.effect.getComputedTiming().iterations!==Infinity)a.currentTime=0;a.play()}else a.pause()}return [...new Set(L.map(a=>a.animationName||'程式放的'))]}; /* 只留一種在動 */
const dn=Date.now.bind(Date);window.__skip=Math.floor((dn()+288e5)/864e5)*864e5+144e5-dn();Date.now=()=>dn()+window.__skip; /* 時間固定從中午 12 點算起：晚上限時活動開始後，手機大廳用活動那條換掉跑馬燈（lobby_phone.css），照現在幾點量會時好時壞 */
window.__still=()=>!document.getAnimations().some(a=>a.playState==='running');
window.__names=()=>document.getAnimations().filter(a=>a.playState==='running').map(a=>a.animationName||'');`;
let bad = 0;
async function one(srv, [name, w, h, ph]) {
  const L = [], say = (ok, t) => { if (!ok) bad++; L.push((ok ? "✓ " : "✗ ") + t); }, B = await U.openBrowser(false), E = c => B.evaluate(c), M = await meter(B.prof), paint = async () => M.text(await M.use(5));
  const pic = async n => { const r = await B.send("Page.captureScreenshot", { format: "jpeg", quality: 88 }); fs.writeFileSync(path.join(out, n + ".jpg"), Buffer.from((r.result || r).data, "base64")); };
  const until = async (js, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await E(js).catch(() => false)) return true; await sleep(150); } return false; };
  const open = async hash => { const at = "f=" + Date.now(); await B.send("Page.navigate", { url: "about:blank" }); await sleep(80); await B.send("Page.navigate", { url: `${srv.url}/?${at}&${HOT}${hash}` }); const ok = await until(`location.search.includes("${at}")&&!!window.__running&&!!document.querySelector('#room .screen')`); await E("document.body.classList.add('orient-skip');1"); return ok; };
  const running = () => E("__running()"), names = () => E("__names()"), move = () => E("document.dispatchEvent(new Event('pointermove',{bubbles:true}));1");
  const LOB = n => ["hl-run", "rm-glowpulse"].filter(x => n.includes(x)); // 大廳的跑馬燈（捲一圈停 20 秒，剛好在停的時候不算）、光暈
  try {
    await B.send("Page.addScriptToEvaluateOnNewDocument", { source: HOOK }); await B.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] }); // GitHub 的機器預設是減少動態
    await B.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: ph ? 2 : 1, mobile: !!ph });
    for (const [k, hash] of Object.entries(ALL ? OTHERS : WALK ? {} : CASINO).filter(([k]) => !PAGES || PAGES.includes(k))) {
      const ok = await open(hash) && (ALL || await until("!!document.querySelector('.nb-casino .cas-body')")); if (!ok) { say(false, `${name}｜${k}：畫面沒有出來`); await pic(`${name}_${k}_沒出來`); continue; }
      await E(U.DISMISS).catch(() => 0); await sleep(4000); await until("__still()", 9000); /* 閃幾下的讓它閃完 */ const l = await running(), t = await paint(); await pic(`${name}_${k}`);
      if (ALL) L.push(`  ${name}｜${k}：${t}｜${l.length ? "一直在跑：" + l.join("、") : "都停了"}`); else say(!l.length, `${name}｜${k}：${t}｜${l.length ? "一直在跑：" + l.join("、") : "都停了"}`);
      if (EACH && l.length) for (const n of ["都停住", ...await E("__solo('全部')")]) { await move(); await E(`__solo(${JSON.stringify(n)})`); await sleep(1500); L.push(`      只留 ${n}：${await paint()}`); } // 一次只留一種在動，看是誰吃顯示卡。碰一下才不會 45 秒省電
    }
    if (ALL || LOOK) { const err = B.takeErrors(); if (err.length) say(false, "出錯：" + err.join("｜")); return L; }
    // 大禮包真的拉一次：轉的時候燈泡要閃，停了閃幾下就停
    await open("#casino:大禮包"); await until("!!document.querySelector('.sl-lever:not(:disabled)')"); await E(U.DISMISS).catch(() => 0); await sleep(1000); await E("document.querySelector('.sl-lever').click();1");
    say(await until("document.querySelector('.sl-machine.sl-spinning')&&__names().includes('slRun')", 6000), `${name}：拉大禮包，燈泡在閃`); await until("!document.querySelector('.sl-spinning')", 20000); await sleep(1500);
    say(await until("!__names().some(n=>/^sl/.test(n))", 15000) && !(await running()).length, `${name}：停下來以後，燈泡也停了`);
    // 蓋住就停、關掉就繼續
    await open("#lobby"); await sleep(3000); const glow = (await names()).includes("rm-glowpulse"); say(glow && (await names()).includes("hl-run"), `${name}：大廳平常跑馬燈和光暈在動`);
    const cover = (p, sel) => E(`import('/src/core/ui_core.js').then(m=>{m.PANELS.${p}();return 1})`).then(() => until(`!!document.querySelector('${sel}')`)), shut = () => E("document.querySelectorAll('.nb-layer').forEach(l=>l.nbClose&&l.nbClose());1");
    for (const [p, n] of [["casino", "賭場"], ["board", "公佈欄"], ["mail", "信箱"]]) {
      say(await cover(p, ".nb-layer"), `${name}：${n}打得開`); await sleep(1500); const a = LOB(await names()); say(!a.length, `${name}：${n}蓋住，大廳停了 ${a.join("、")}`);
      await shut(); await sleep(700); const b = LOB(await names()); say(b.length === 2, `${name}：關掉${n}，跑馬燈和光暈繼續動（在動的：${b.join("、") || "沒有"}）`);
    }
    // 45 秒省電，和蓋住一起。省電只停無限循環的；跑馬燈跑完那一圈才停（舊設計），所以省電只看光暈
    await open("#lobby"); await sleep(2500);
    const rest = async () => { await E("__skip+=46000;1"); return until("document.body.classList.contains('resting')", 6000); }, still = async (ok2, t, lap) => { const n = LOB(await names()); say(ok2 ? n.length === 2 : !n.length || (lap && n.join() === "hl-run"), `${name}：${t}（在動的：${n.join("、") || "沒有"}）`); };
    say(await rest(), `${name}：45 秒沒碰，省電`); await still(false, "省電時大廳停了", true); await move(); await still(true, "碰一下就繼續");
    await cover("casino", ".nb-layer"); await sleep(1000); await still(false, "省電過一次，賭場蓋住照樣停"); await rest(); await still(false, "蓋住又省電，停著"); await move(); await still(false, "蓋住時碰一下，大廳還是停著"); await shut(); await sleep(700); await still(true, "關掉賭場，繼續動");
    await cover("casino", ".nb-layer"); await sleep(1000); await rest(); await shut(); await sleep(700); await move(); await still(true, "省電中關掉再碰一下，繼續動");
    const err = B.takeErrors(); say(!err.length, "沒有出錯 " + err.join("｜"));
    return L;
  } finally { M.close(); B.close(); }
}
(async () => {
  fs.mkdirSync(out, { recursive: true });
  if (!arg("--url")) { const h = require("../dev/heavy.cjs"); h.low(); h.waitTurn("量放著不動"); }
  const srv = arg("--url") ? { url: arg("--url") } : await U.startServer(await U.freePort()), todo = SIZES.filter(z => !ONLY || ONLY.split(",").includes(z[0]));
  try {
    if (process.env.CI) (await Promise.all(todo.map(z => one(srv, z)))).forEach(l => console.log(l.join("\n"))); // GitHub：手機、電腦同時跑（那邊只看有沒有停，互相拖慢沒關係）
    else for (const z of todo) console.log((await one(srv, z)).join("\n")); // 這台：一次一個瀏覽器，數字才準
  } finally { if (srv.proc) srv.proc.kill(); }
  console.log(bad ? `有 ${bad} 件不對` : "都對"); process.exit(bad ? 1 : 0);
})().catch(e => { console.error("✗ " + e.stack); process.exit(1); });
