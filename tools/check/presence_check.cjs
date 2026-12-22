// 在線狀態的實測（要先開模擬器和帳號：npm run local -- --set 3 --port 5393、npm run qa:user -- --set 3 --nick 甲,乙）。
//   node tools/check/presence_check.cjs --port 5393 --users 甲,乙 [--out 資料夾]
// 一個帳號在名單上只有一格。要對的事：另一個分頁關掉不會變離線（大廳、賭場看到的是同一份名單，伺服器邀請、移出隊伍讀的是同一格）；
// 最後一條連線斷了、或登出了，才算離線。
const fs = require("fs"), path = require("path");
const { open, sleep } = require("./crate_check.cjs");
const val = (k, d) => { const i = process.argv.indexOf(k); return i < 0 ? d : process.argv[i + 1]; };
const PORT = val("--port", "5393"), USERS = val("--users", "甲,乙").split(","), OUT = val("--out", "");
let bad = 0; const line = (ok, t) => { console.log((ok ? "✓ " : "✗ ") + t); if (!ok) bad++; };
const all = [];
async function page(u) {
  const b = await open(`http://localhost:${PORT}/?user=${encodeURIComponent(u)}`, 1440, 960); all.push(b); b.u = u;
  if (!(await b.until("window.__qa&&__qa.NET&&__qa.NET.loggedIn", 60000))) throw new Error(u + " 登不進去");
  await sleep(1500); await b.run("__qa.enter()"); return b;
}
const leavePage = async b => { await b.send("Page.navigate", { url: "about:blank" }); await sleep(4000); b.close(); };

(async () => {
  setTimeout(() => { console.log("✗ 超過時間"); all.forEach(b => b.close()); process.exit(2); }, 240000).unref();
  try {
    const A = await page(USERS[0]), B = await page(USERS[1]); if (OUT) fs.mkdirSync(OUT, { recursive: true });
    const id = await B.run("__qa.NET.me.id");
    const seen = () => A.run(`(__qa.NET.roster.find(r=>r.id===${JSON.stringify(id)})||{}).status||"不在名單"`);
    const expect = async (want, what) => { await sleep(4000); const s = await seen(); line(want ? s === "online" : s === "offline", `${what}：甲看到乙是 ${s}`); };
    await expect(true, "兩個人都開著");
    const extra = await page(USERS[1]); await leavePage(extra); await expect(true, "乙另開一個分頁又關掉");
    await B.run("__qa.go('casino')"); const extra2 = await page(USERS[1]); await leavePage(extra2); await expect(true, "乙在賭場時，另一個分頁關掉");
    await A.run("__qa.go('casino')"); await sleep(1500); if (OUT) await A.shot(path.join(OUT, "casino.png")); await A.run("__qa.go('lobby')"); await sleep(2000); if (OUT) await A.shot(path.join(OUT, "lobby.png"));
    line(!(await A.run("document.body.textContent.includes('現在沒有別的館友在線')")), "甲的大廳寫著有館友在線");
    await B.run("__qa.NET.logout()"); await expect(false, "乙登出"); await sleep(3000); await expect(false, "登出幾秒以後（沒有自己寫回在線）");
    const B2 = await page(USERS[1]); await expect(true, "乙再登入"); await leavePage(B2); await expect(false, "乙最後一個分頁關掉");
    for (const b of [A]) { const e = [...new Set(b.errs)].filter(x => !/favicon|ERR_|net::/.test(x)); line(!e.length, `${b.u} 的畫面沒有出錯` + (e.length ? "：" + e.slice(0, 3).join("｜").slice(0, 400) : "")); }
  } finally { all.forEach(b => b.close()); console.log(bad ? `有 ${bad} 個問題` : "全部都過"); setTimeout(() => process.exit(bad ? 1 : 0), 400); }
})();
