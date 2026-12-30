// 地下：每一格在畫面上點不點得到。高的東西（多半是怪物）立在前面，後面那格點下去挑到的是牠、走不過去。
//   node tools/check/crate_pick.cjs --port 5173 [--size 360x640] [--scene 編號,編號｜檔案.json｜all]
// 先開 dev server（npm run dev）。不寫 --scene ＝全部：底圖、常設場景、帳本和每週檔裡今天以後排的每日場景。
// 量法：走動時，每一格走得到、上面沒站人的格子，在格子範圍裡點 9×9＝81 個點，數有幾點挑到這一格。列出 0 點的。
const fs = require("fs"), path = require("path"), url = require("url");
const { open, sleep } = require("./crate_check.cjs");
const heavy = require("../dev/heavy.cjs"); heavy.low(); heavy.waitTurn("地下量點擊格"); // 低優先、跟別的大量計算排隊
const val = (k, d) => { const i = process.argv.indexOf(k); return i < 0 ? d : process.argv[i + 1]; };
const PORT = val("--port", "5173"), [W, H] = val("--size", "360x640").split("x").map(Number), WANT = val("--scene", "all");
const ROOT = path.resolve(__dirname, "..", ".."), load = f => import(url.pathToFileURL(path.join(ROOT, f)).href);
const json = f => JSON.parse(fs.readFileSync(f, "utf8"));
async function scenes() {
  const { SCENE_MAPS } = await load("shared/cellar/scene_maps.js"), { SCENE_POOL } = await load("shared/cellar/scene_pool.js");
  const daily = {}, today = new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10); // 台灣時間 05:00 換日
  const book = path.join(ROOT, "content/story/帳本.json");
  if (fs.existsSync(book)) for (const w of Object.values((json(book).extend || {}).weeks || {})) for (const d of Object.values(w.cellar || {})) if (d && d.scene) daily[d.scene.id] = d.scene;
  const weeks = path.join(ROOT, "content/weeks");
  for (const name of fs.readdirSync(weeks).filter(x => /^\d{4}-W\d{2}$/.test(x))) for (let n = 1; n <= 7; n++) {
    const f = path.join(weeks, name, `d${n}.json`); if (!fs.existsSync(f)) continue; const d = json(f); if (d.date >= today) for (const sc of [d.cellarScene, d.cellarRoom]) if (sc) daily[sc.id] = sc;
  }
  const all = [...Object.keys(SCENE_MAPS), ...Object.keys(SCENE_POOL)].map(id => ({ id })).concat(Object.values(daily).map(sc => ({ id: sc.id, sc })));
  if (WANT === "all") return all;
  return WANT.split(",").map(x => (x.endsWith(".json") ? { id: json(x).id, sc: json(x) } : all.find(a => a.id === x) || { id: x }));
}
// 在頁面裡量：回 { total, bad: [[x, y, 挑到什麼]] }
const MEASURE = `(async()=>{const src=n=>performance.getEntriesByType("resource").map(e=>e.name).find(x=>x.includes(n)),R=await import(src("shared/cellar/board.js")),B=window.__board,s=B.s,v=B.view;
const you=s.units.find(u=>u.kind==="you"),taken=new Set(s.units.filter(u=>!u.gone).map(u=>u.x+","+u.y)),cells=R.bdReach(s,you).filter(c=>!taken.has(c.x+","+c.y)),bad=[];
for(const {x,y} of cells){const a=v.at(x,y,0),r=v.at(x+1,y,0),d=v.at(x,y+1,0),w=Math.abs(r[0]-a[0]),h=Math.abs(d[1]-a[1]);let hit=0;const other={};
for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++){const p=v.pick(a[0]+i*w/10,a[1]+j*h/10);if(p&&!p.unit&&p.cell.x===x&&p.cell.y===y)hit++;else{const k=!p?"空白":p.unit?p.unit.id:p.cell.x+"."+p.cell.y;other[k]=(other[k]||0)+1}}
if(!hit)bad.push([x,y,Object.entries(other).sort((a,b)=>b[1]-a[1])[0][0]])}
return JSON.stringify({total:cells.length,bad})})()`;
(async () => {
  const list = await scenes(), B = await open(`http://localhost:${PORT}/?x=1#crate`, W, H), found = [], broke = [];
  try {
    if (!(await B.until("window.__crate && !__crate.busy", 40000))) throw new Error("木箱沒打開 " + B.errs.slice(0, 2));
    console.log(`${W}x${H}，${list.length} 張`);
    for (const { id, sc } of list) {
      const ok = await B.run(`(async()=>{const src=n=>performance.getEntriesByType("resource").map(e=>e.name).find(x=>x.includes(n)),u=await import(src("src/core/ui_core.js")),d=await import(src("src/core/ui_dom.js")),P=await import(src("shared/cellar/scene_pool.js"));
        ${sc ? `P.SCENE_POOL[${JSON.stringify(id)}]=${JSON.stringify(sc)};` : ""}window.__board=null;u.go("lobby",{},{action:false});await new Promise(r=>setTimeout(r,500));d.UI.crateShow=${JSON.stringify(id)};u.go("crate",{},{action:false});return true})()`);
      if (!ok || !(await B.until("window.__board && !__board.busy", 30000))) { broke.push(id); console.log("✗ " + id + "：打不開"); continue; }
      await sleep(1500);
      const r = JSON.parse((await B.run(MEASURE)) || "null");
      if (!r || !r.total) { broke.push(id); console.log("✗ " + id + "：量不到"); continue; }
      if (r.bad.length) { found.push(id); console.log(`${id}：${r.bad.length}／${r.total} 格點不到：` + r.bad.map(([x, y, who]) => `(${x},${y}) 挑到 ${who}`).join("、")); }
      else console.log(`${id}：${r.total} 格都點得到`);
    }
    console.log(`量完 ${list.length} 張：${found.length} 張有點不到的格子${broke.length ? `，${broke.length} 張沒量成` : ""}`);
  } finally { B.close(); }
  process.exit(broke.length ? 1 : 0);
})().catch(e => { console.log("✗ 工具壞掉：" + e.message); process.exit(1); });
