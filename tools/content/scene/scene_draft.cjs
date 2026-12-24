// 地下場景的整週草稿：印讀者題本、照畫面、審過以後放進帳本（12-23；以前每週在 .claude/ 重寫一次，工作副本收掉就不見）
//   npm run scene:draft -- check <草稿.cjs>            每場都跑 scene.cjs check（先排隊，一支一支跑），也查任務指的東西找不找得到
//   npm run scene:draft -- pack <草稿.cjs> <第幾稿>     寫 題本_第N稿.txt 到草稿旁邊；有謎底，不要放進 repo
//   npm run scene:draft -- shots <草稿.cjs> [1 4 6]     照手機 375×740、電腦 1707×850 到草稿旁邊的「畫面」資料夾（暫時換掉今天的 dN.json，照完放回去）
//   npm run scene:draft -- save <草稿.cjs> "誰審過"      寫進帳本 extend.weeks.<週>.cellar
// 草稿放 .claude/交接/，匯出 { week, intro: [給讀者的前情], S: { 1: 場景 }, TASK: { 4: 任務 }, WEEK: { thing } }
const fs = require("fs"), path = require("path"), os = require("os");
const { spawn, spawnSync } = require("../../dev/child.cjs");
const { load } = require("../../../test/load_shared.cjs"), { fetchTask } = require("./scene_day.cjs");
const ROOT = path.join(__dirname, "..", "..", ".."), LEDGER = path.join(ROOT, "content", "story", "帳本.json"), SCENE = path.join(__dirname, "scene.cjs");
const WD = ["", "一", "二", "三", "四", "五", "六", "日"], GIVER = { yuga: "Yuga Bot", hall: "堂主", postman: "退休的郵差", clerk: "櫃台店員", scale: "阿秤", number: "號碼機" };

const tmpOf = (dir, d, sc) => { const f = path.join(dir, d + ".json"); fs.writeFileSync(f, JSON.stringify(sc)); return f; };
// 題本：那天在別處會讀到的＋地下的字。look：這場印出來的字（scene.cjs look）
function pack({ week, intro = [], S, TASK = {}, WEEK }, script, n, look) {
  const out = [`地下場景 ${week}，第 ${n} 稿，讀者的題本`, "", "這是朋友玩的網頁遊戲。玩家是博物館的代收人，每天有新的書、特展、房間。", "「地下的場景」：走進小地圖，有一隻擋路的東西，三種過法選一種。你看不到畫面，字都在這裡。", "地下可以不玩，所以主線的句子不放在這裡。先看那天玩家在別處會讀到什麼，再看地下的字。「要審的」才給分。", "", ...intro];
  for (let d = 1; d <= 7; d++) {
    out.push("", `==== 第 ${d} 天（週${WD[d]}），玩家在別處會讀到的 ====`, ...((script["d" + d] || {}).must || []).map(m => `${m.where}：${m.text}`));
    const t = WEEK && WEEK.thing, w = t && t.days[d];
    if (w) out.push("", `---- B${t.floor} 的「${t.look}」${d > 1 ? "今天變了" : "（這週每天都在，走近能看）"}（要審的）`, w);
    if (!S[d]) continue;
    const l = look(d).trim().split("\n"), i = l.findIndex(x => x.startsWith("走進去")), k = TASK[d];
    out.push("", `---- 第 ${d} 天的地下（要審的）${l[0].split("　")[0]}`, `怪物：${S[d].put.filter(p => p.foe).map(p => p.name).join("、")}`);
    if (k) out.push(`今日任務（${GIVER[k.giver] || k.giver}）：${k.says}　找到後：${k.done}`);
    out.push(...l.slice(Math.max(0, i)).map(x => x.replace(/　→ 記 [a-z=、]+/g, () => "").replace(/有記號 [a-z=]+/g, () => "（以前選過那條路的人看到的）").split("沒有記號").join("（其他人看到的）").split("隊友 v-noodle").join("隊友 蓮姨（深夜麵攤的老闆娘）")));
  }
  return out.join("\n") + "\n";
}
const cellarOf = ({ S, TASK = {}, WEEK }, note) => { const c = { note }; if (WEEK) c.week = WEEK; Object.keys(S).forEach(d => { c["d" + d] = Object.assign({ scene: S[d] }, TASK[d] ? { task: TASK[d] } : {}); }); return c; };
// 任務指的東西找得到、不在暗處（12-24：放進帳本以後才被測試抓到，所以草稿就先查）
const taskErrors = (G, { S, TASK = {}, WEEK }) => Object.keys(TASK).flatMap(d => fetchTask(G, TASK[d], { cellarScene: S[d] }, { cellarWeek: WEEK }).bad.map(e => `第 ${d} 天的任務：${e}`));
module.exports = { pack, cellarOf, taskErrors };

async function shots(D, dir, days) {
  const G = load(), day = G.todayStr(), file = path.join(ROOT, "content", "weeks", G.isoWeek(day), `d${G.weekDayNo(day)}.json`), keep = fs.readFileSync(file, "utf8"), port = 5311;
  const v = spawn(process.execPath, [path.join(ROOT, "node_modules", "vite", "bin", "vite.js"), "--port", String(port), "--strictPort"], { cwd: ROOT, stdio: "ignore" }), wait = ms => new Promise(r => setTimeout(r, ms));
  try {
    for (let i = 0; i < 60; i++) { try { await fetch(`http://localhost:${port}/`); break; } catch (e) { await wait(500); } }
    for (const d of days) {
      fs.writeFileSync(file, JSON.stringify(Object.assign(JSON.parse(keep), { cellarScene: D.S[d] }), null, 2) + "\n"); await wait(2000);
      const out = path.join(dir, "畫面", "第" + d + "天"), r = spawnSync(process.execPath, [path.join(ROOT, "tools", "dev", "shot", "shot.cjs"), `http://localhost:${port}/#crate`, "--size", "p375,d1707", "--wait", "6000", "--js", "(async()=>{for(let i=0;i<60;i++){const b=[...document.querySelectorAll('button')].find(b=>b.textContent.includes('提燈去'));if(b)return b.click();await new Promise(r=>setTimeout(r,500))}throw new Error('等了 30 秒，沒有「提燈去」')})()", "--js", `new Promise(r=>setTimeout(r,8000)).then(()=>{if(!document.body.innerText.includes(${JSON.stringify(D.S[d].title)}))throw new Error("畫面不是這壹場（網頁還沒讀到新的檔），重照壹次")})`, "--out", out], { cwd: ROOT, encoding: "utf8" });
      console.log(r.status ? `✗ 第 ${d} 天沒照到：${(r.stderr || r.stdout).slice(0, 300)}` : `照好 ${out}`);
    }
  } finally { fs.writeFileSync(file, keep); v.kill(); }
}
async function main([cmd, file, ...rest]) {
  if (!["check", "pack", "shots", "save"].includes(cmd) || !file) { console.log("用法：npm run scene:draft -- check｜pack｜shots｜save <草稿.cjs>（看檔案開頭）"); process.exit(1); }
  const full = path.resolve(file), dir = path.dirname(full), D = require(full), led = JSON.parse(fs.readFileSync(LEDGER, "utf8")), w = led.extend.weeks[D.week]; if (!w) throw new Error(`帳本沒有 ${D.week}`);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "scene-draft-"));
  try {
    if (cmd === "check") {
      const h = require("../../dev/heavy.cjs"); h.low(); h.waitTurn("劇情草稿檢查"); // 以前三支一起開、沒排隊（12-24 電腦塞住）
      const rs = Object.keys(D.S).map(d => { const r = spawnSync(process.execPath, [SCENE, "check", tmpOf(tmp, d, D.S[d])], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 }); console.log(`## 第 ${d} 天\n${r.stdout || ""}${r.stderr || ""}`); return r.status === 0 ? 0 : 1; });
      const te = taskErrors(load(), D); te.forEach(e => console.log("✗ " + e)); if (rs.some(Boolean) || te.length) process.exitCode = 1;
    } else if (cmd === "pack") {
      const look = d => { const r = spawnSync(process.execPath, [SCENE, "look", tmpOf(tmp, d, D.S[d])], { cwd: ROOT, encoding: "utf8" }); if (r.status) throw new Error(r.stderr || r.stdout); return r.stdout; };
      const out = path.join(dir, `題本_第${rest[0] || 1}稿.txt`); fs.writeFileSync(out, pack(D, w.script || {}, rest[0] || 1, look)); console.log("寫好 " + out);
    } else if (cmd === "shots") await shots(D, dir, rest.length ? rest : Object.keys(D.S));
    else { if (!rest[0]) throw new Error("save 要寫誰審過"); const te = taskErrors(load(), D); if (te.length) throw new Error(te.join("\n")); w.cellar = cellarOf(D, rest[0]); fs.writeFileSync(LEDGER, JSON.stringify(led, null, 2)); console.log(`放進帳本 ${D.week}：${Object.keys(D.S).length} 場`); }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
if (require.main === module) main(process.argv.slice(2)).catch(e => { console.error("✗ " + e.message); process.exit(1); });
