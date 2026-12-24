// 登入以後的舊網頁（12-24）：真的登入、真的存檔，看該蓋住的時候有沒有先存好、別處的新存檔會不會被蓋掉、整支退回去會不會鎖住人。
//   GitHub 上跑：npm run cloud -- mid --screens 舊網頁登入
//   本機：先 npm run local -- --set 3 --port 5393、npm run qa:user -- --set 3 --nick 甲 --pepes 8，再 npm run heavy -- run node tools/check/old_page_walk.cjs --set 3 --port 5393 [--out 資料夾]
//   館裡「說」有沒有新的是假的（換掉網頁裡的 fetch("/index.html")），其他都是真的。沒登入、換到新網頁的那段在 load_fail_check.cjs --only 舊網頁。
"use strict";
const path = require("path"), fs = require("fs"), os = require("os"), { open, sleep } = require("./crate_check.cjs"), { emuSaves } = require("../dev/emu/emu_doc.cjs");
const args = process.argv.slice(2), val = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; }, SET = +val("--set", 3), PORT = val("--port", "5393"), NICK = val("--nick", "甲"), OUT = path.resolve(val("--out", path.join(os.tmpdir(), "old_page")));
const { uidOf, readSave, editSave } = emuSaves(SET); let bad = 0; const say = (ok, t) => { if (!ok) bad++; console.log((ok ? "✓ " : "✗ ") + t); };
const N0 = require("../../test/load_shared.cjs").load().NUM.need; // 現在的記號；測的是「館裡再新一號」
// 網頁載入前先放：館裡的記號（__site，重新整理還在），和一個假的程式檔名（開發版沒有檔名，不會去問有沒有新版）
const EARLY = `(()=>{const real=window.fetch,site=()=>+localStorage.getItem("__site")||${N0};window.fetch=(u,o)=>String(u)==="/index.html"?Promise.resolve(new Response('<meta name="need" content="'+site()+'"><script src="/assets/index-'+(site()>${N0}?"NEWnew11":"OLDold11")+'.js">')):real(u,o);
  new MutationObserver((l,m)=>{if(!document.head)return;m.disconnect();const s=document.createElement("script");s.type="x";s.setAttribute("src","/assets/index-OLDold11.js");document.head.prepend(s)}).observe(document,{childList:true,subtree:true})})()`;
const TEXT = "(document.querySelector('.need-cover')||{innerText:''}).innerText.replace(/\\s+/g,' ')", UP = "!!document.querySelector('.need-cover')", ASK = "window.dispatchEvent(new Event('vite:preloadError'));true";
const CORE = `const U=await import(performance.getEntriesByType("resource").map(e=>e.name).find(x=>x.includes("src/core/ui_core.js")))`;
(async () => {
  fs.mkdirSync(OUT, { recursive: true }); const id = await uidOf(NICK), mark = async () => { const { save } = await readSave(id); return [save.profiles.challenge.qaOld || 0, Math.max(0, (save.need || 0) - N0)]; };
  await editSave(id, s => { delete s.need; delete s.profiles.challenge.qaOld; });
  const b = await open("about:blank", 375, 740), url = `http://localhost:${PORT}/?user=${encodeURIComponent(NICK)}&qa=lobby`;
  const site = n => b.run(`localStorage.setItem("__site","${N0 + n}");true`), put = n => b.run(`__qa.P().qaOld=${n};true`), press = i => b.run(`document.querySelectorAll('.need-cover button')[${i}].click();true`), net = off => b.send("Network.emulateNetworkConditions", { offline: off, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  const go = async () => { await b.send("Page.navigate", { url }); return b.until("window.__qaReady===true", 90000); };
  try {
    await b.send("Network.enable"); await b.send("Page.addScriptToEvaluateOnNewDocument", { source: EARLY });
    say(await go(), "登入、進大廳"); await b.run(ASK); await sleep(1500); say(!(await b.run(UP)), "記號一樣：沒有那張卡"); say((await mark())[1] === 0, "存檔裡沒有多記號");
    await put(1); await site(1); await b.run(ASK); say(await b.until(UP, 9000), "館裡換了新的：蓋住"); let t = await b.run(TEXT), m = await mark();
    say(m[0] === 1 && /進度都存好了/.test(t), `蓋住的時候，剛剛的進度已經在伺服器上（${m[0]}）。卡上：${t}`); await b.shot(path.join(OUT, "存好了.png"));
    // 斷線：先回到還沒蓋住的樣子
    await site(0); await b.run("sessionStorage.removeItem('pm-need-try');true"); await go(); await put(2); await net(true); await site(1); await b.run(ASK); say(await b.until(UP, 12000), "斷線時也會蓋住"); t = await b.run(TEXT); say(/還沒存上去/.test(t) && (await mark())[0] === 1, `斷線：卡上說還沒存上去（${t}）`); await b.shot(path.join(OUT, "還沒存.png"));
    await net(false); say(await b.until(TEXT + ".includes('進度都存好了')", 45000), "連回來：自己存好，卡上的字跟著換"); say((await mark())[0] === 2, "真的在伺服器上了");
    // 別的裝置用新網頁存過：這邊不能蓋過去
    await site(0); await go(); await site(1); await editSave(id, s => { s.need = N0 + 1; s.profiles.challenge.qaOld = 9; }); await put(3); await b.run(`(async()=>{${CORE};U.persistNow();return true})()`);
    say(await b.until(UP, 15000), "別的裝置已經換新的了：這邊一存就蓋住"); await b.run(`(async()=>{${CORE};U.persistNow();return true})()`); await sleep(6000); m = await mark(); say(m[0] === 9 && m[1] === 1, `新網頁存的那份沒有被蓋掉（${m}）`); t = await b.run(TEXT); say(/進度照館裡最新的那壹份/.test(t), "卡上說照館裡那份，不說都存好了（" + t + "）");
    // 重新整理還是舊的：進得去，存回去記號還在
    await press(0); await sleep(1500); say(await b.until(TEXT + ".includes('館裡還在換新的')", 40000), "重新整理，拿到的還是舊的：說館裡還在換"); await b.shot(path.join(OUT, "還是舊的.png")); await press(1); say(await b.until("window.__qaReady===true", 90000), "按「先進去」：登入接著走，進得了大廳"); say(!(await b.run(UP)), "進去以後不會馬上又蓋住");
    await put(4); await b.run(`(async()=>{${CORE};U.persistNow();return true})()`); await sleep(2500); m = await mark(); say(m[0] === 4 && m[1] === 1, `先進去以後照樣存得了，記號還在（${m}）`);
    // 存檔記著新的，可是館裡沒有更新的網頁（伺服器先換好、或整支退回去）
    await site(0); await b.run("sessionStorage.removeItem('pm-need-try');true"); say(await go(), "館裡沒有更新的網頁：直接進得去，不會鎖在外面"); say(!(await b.run(UP)), "也沒有那張卡");
  } catch (e) { say(false, "走到一半工具壞掉：" + e.stack); } finally { await b.shot(path.join(OUT, "最後.png")).catch(() => {}); if (b.errs.length) console.log("網頁的錯誤：" + b.errs.slice(0, 6).join("｜")); b.close(); await editSave(id, s => { delete s.need; delete s.profiles.challenge.qaOld; }).catch(() => {}); }
  console.log(bad ? `✗ ${bad} 件不對` : "✓ 都對"); process.exit(bad ? 1 : 0);
})().catch(e => { console.error("✗ " + e.stack); process.exit(1); });
