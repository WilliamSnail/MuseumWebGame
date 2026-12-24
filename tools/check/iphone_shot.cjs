// iPhone 的 Safari 看畫面（12-24）：GitHub 的 Mac 機器上開 iPhone 模擬器，用 safaridriver 開網址、滑一下、量，再照整個螢幕（看得到 Safari 自己的工具列）。
// 只開帶 #畫面 的開發網址：不登入、不碰正式資料、沒有聲音。只能在 Mac 上跑，平常這樣叫（手動按，不跟著 PR 跑）：
//   npm run cloud -- iphone [--screens lobby,codex] [--photos 資料夾]
// 看三件：下面那排鈕有沒有被工具列蓋住、整頁有沒有捲錯、立體畫面開不開得了。模擬器用 Mac 的顯示卡，快慢不能當成真的手機。
"use strict";
const fs = require("fs"), path = require("path");
const SCREENS = ["lobby", "workshop", "crate:board", "codex", "casino"], PHONES = [["小手機", /^iPhone 1\de$/], ["大手機", /^iPhone \d+ Pro Max$/]];
const sleep = ms => new Promise(r => setTimeout(r, ms)), WD = "http://127.0.0.1:4477";
// 每種大小挑最新的系統、最新的那支
function pick(json, phones = PHONES) {
  const l = Object.entries(json.devices).flatMap(([k, v]) => { const m = /iOS-(\d+)-(\d+)/.exec(k); return m ? v.filter(d => d.isAvailable !== false).map(d => ({ name: d.name, udid: d.udid, os: `${m[1]}.${m[2]}`, n: +m[1] * 100 + +m[2] })) : []; });
  return phones.map(([as, re]) => { const x = l.filter(d => re.test(d.name)).sort((a, b) => b.n - a.n || b.name.localeCompare(a.name))[0]; return x && { ...x, as }; });
}
// 量到的有沒有問題（純的，test/tools/cloud_check.test.cjs 會測）
function judge(r) {
  const bad = [];
  if (!r.drawn) bad.push("畫面沒有開起來");
  if (r.bar && r.bar.bottom > r.vh + 1) bad.push(`下面那排鈕有 ${Math.round(r.bar.bottom - r.vh)} px 在看得到的範圍外面`);
  if (r.bar && r.bar.miss.length) bad.push(`下面那排鈕按不到：${r.bar.miss.join("、")}`);
  if (r.wide > 1) bad.push(`整頁可以左右捲 ${r.wide} px`);
  if (r.side > 1) bad.push(`往上滑以後，整頁歪了 ${r.side} px`);
  if (r.back > 2) bad.push(`滑回最上面，還差 ${r.back} px`);
  if (r.gl === false) bad.push("這支手機開不了立體畫面（WebGL2）");
  return bad;
}
const LOOK = `const vv = window.visualViewport, t = document.querySelector(".tabbar"), pg = document.scrollingElement, vis = e => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2; };
let bar = null; if (t && vis(t)) { const r = t.getBoundingClientRect(); bar = { top: r.top, bottom: r.bottom, miss: [...t.querySelectorAll("button")].filter(vis).filter(b => { const q = b.getBoundingClientRect(), h = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); return !(h && (h === b || b.contains(h) || h.contains(b))); }).map(b => b.innerText.trim().slice(0, 6)) }; }
let gl = false; try { const g = document.createElement("canvas").getContext("webgl2"); if (g) { gl = true; const x = g.getExtension("WEBGL_debug_renderer_info"); gl = String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER)); } } catch (e) {}
return { drawn: !!document.querySelector("#room .screen, .crate, .m-door"), vw: innerWidth, vh: vv ? vv.height + vv.offsetTop : innerHeight, sh: screen.height, y: pg.scrollTop, x: pg.scrollLeft + (vv ? vv.offsetLeft : 0), long: pg.scrollHeight - pg.clientHeight, wide: Math.max(0, pg.scrollWidth - pg.clientWidth), bar, gl, canvas: [...document.querySelectorAll("canvas")].filter(vis).length, room: document.body.dataset.screen || "" };`;
async function wd(method, url, body) {
  const r = await fetch(WD + url, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(180000) }), j = await r.json().catch(() => ({}));
  if (!r.ok || (j.value && j.value.error)) throw new Error(`${method} ${url}：${(j.value && (j.value.message || j.value.error)) || r.status}`);
  return j.value;
}
async function main(a) {
  const val = (k, d) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : d; }, out = path.resolve(val("--out", "cloud_out/iphone")), base = val("--url", ""), ids = (val("--screens", "") || SCREENS.join(",")).split(",");
  const { spawn, spawnSync } = require("../dev/child.cjs"), sh = (c, args, min = 5) => { const r = spawnSync(c, args, { encoding: "utf8", timeout: min * 60000, maxBuffer: 1 << 26 }); if (r.status) throw new Error(`${c} ${args.slice(0, 3).join(" ")}：${(r.stderr || r.error || "").toString().trim().slice(0, 300)}`); return r.stdout; };
  if (process.platform !== "darwin") throw new Error("只能在 Mac 上跑：用 npm run cloud -- iphone");
  if (!base) throw new Error("要給 --url（cloud_check 會給）");
  fs.mkdirSync(out, { recursive: true });
  const phones = pick(JSON.parse(sh("xcrun", ["simctl", "list", "devices", "available", "-j"]))), t0 = Date.now(), sec = () => Math.round((Date.now() - t0) / 1000); let bad = 0;
  if (phones.some(p => !p)) throw new Error("這台 Mac 沒有要的 iPhone 模擬器：改 iphone_shot.cjs 的 PHONES");
  const drv = spawn("safaridriver", ["-p", "4477"], { stdio: "inherit" });
  try {
    for (const p of phones) {
      let s = null;
      try {
        sh("xcrun", ["simctl", "bootstatus", p.udid, "-b"], 8); console.log(`${p.as}：${p.name}，iOS ${p.os}，開好了（${sec()} 秒）`);
        s = (await wd("POST", "/session", { capabilities: { alwaysMatch: { browserName: "safari", platformName: "iOS", "safari:useSimulator": true, "safari:deviceUDID": p.udid } } })).sessionId;
        const S = "/session/" + s, look = () => wd("POST", S + "/execute/sync", { script: LOOK, args: [] });
        const photo = n => sh("xcrun", ["simctl", "io", p.udid, "screenshot", "--type=jpeg", path.join(out, `${p.as}_${n.replace(/:/g, "-")}.jpg`)]);
        const swipe = async (x, y0, y1) => { await wd("POST", S + "/actions", { actions: [{ type: "pointer", id: "f", parameters: { pointerType: "touch" }, actions: [{ type: "pointerMove", duration: 0, x, y: y0 }, { type: "pointerDown", button: 0 }, { type: "pointerMove", duration: 350, x, y: y1 }, { type: "pointerUp", button: 0 }] }] }); await sleep(1500); };
        for (const [i, id] of ids.entries()) {
          try {
            await wd("POST", S + "/url", { url: `${base}/?iphone=${i}#${encodeURIComponent(id).replace(/%3A/g, ":")}` });
            let r = null; for (let k = 0; k < 120 && !(r && r.drawn); k++) { await sleep(500); r = await look(); }
            await sleep(3500); r = await look(); photo(id);
            const x = Math.round(r.vw / 2), hi = Math.round(r.vh * .3), lo = Math.round(r.vh * .7);
            await swipe(x, lo, hi); const d = await look(); photo(id + "_往下捲"); r.side = Math.abs(d.x); r.went = Math.round(d.y); const b2 = judge({ ...d, side: 0, back: 0, gl: r.gl }).map(t => "往下捲以後，" + t);
            for (let k = 0; k < 3; k++) await swipe(x, hi, lo); r.back = Math.round((await look()).y);
            const b = [...new Set([...judge(r), ...b2])]; bad += b.length;
            console.log(`${b.length ? "✗" : "✓"} ${p.as} ${id}：看得到 ${Math.round(r.vw)}×${Math.round(r.vh)}（螢幕高 ${r.sh}），下面那排 ${r.bar ? Math.round(r.bar.top) + "～" + Math.round(r.bar.bottom) : "沒有"}，整頁能捲 ${Math.round(r.long)}、滑一下捲了 ${r.went}，立體 ${r.gl || "開不了"}，畫布 ${r.canvas} 張${b.map(t => "\n   " + t).join("")}`);
          } catch (e) { bad++; console.log(`✗ ${p.as} ${id}：${e.message}`); try { photo(id + "_出錯"); } catch (_) {} }
        }
      } catch (e) { bad++; console.log(`✗ ${p.as}（${p.name}）：${e.message}`); }
      if (s) await wd("DELETE", "/session/" + s).catch(() => {});
      try { sh("xcrun", ["simctl", "shutdown", p.udid]); } catch (e) { console.log("⚠ 模擬器沒關好：" + e.message); }
    }
  } finally { drv.kill(); }
  console.log(`${bad ? `✗ ${bad} 件要看` : "✓ 都過了"}（${sec()} 秒）`);
  return bad ? 1 : 0;
}
module.exports = { SCREENS, PHONES, pick, judge };
if (require.main === module) main(process.argv.slice(2)).then(c => process.exit(c), e => { console.error("✗ " + e.message); process.exit(1); });
