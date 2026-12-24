// 手作坊說明卡的立體帽子，壹張照完：每頂照平常往左、往右轉到底，再照它發動的動作四個時間點。改了 hat_show_3d.js、board_hats.js、board_caps.js、帽子的畫法就看壹次（看得到帽子裡面、飛出窗子都是壞的）。
// 用法（npm run dev 開著）：npm run shot -- "http://localhost:5173/?hs=0-14#workshop:hats" --size 1500x1000 --js tools/dev/shot/hat_sheet.page.js --out 資料夾　　hs：第幾頂到第幾頂、或帽子名,帽子名
(async () => {
  const crew = /from "([^"]*shared\/cellar\/crew\.js[^"]*)"/.exec(await (await fetch("/src/rooms/workshop/workshop_hat.js")).text())[1], sleep = ms => new Promise(r => setTimeout(r, ms));
  const [{ ART }, S, { glTable }, { crewPartFx }, { FX_ACT }] = await Promise.all(["/src/core/art.js", "/src/rooms/workshop/hat_show_3d.js", "/src/fx/gl_stage.js", crew, "/src/rooms/workshop/workshop_hat.js"].map(p => import(p)));
  const all = Object.keys(ART.parts.HATS).filter(n => n !== "沒有"), q = new URLSearchParams(location.search).get("hs") || "0-99", m = /^(\d+)-(\d+)$/.exec(q), names = m ? all.slice(+m[1], +m[2]) : q.split(",");
  const st = glTable(), out = document.createElement("div"); out.style.cssText = "position:fixed;inset:0;z-index:99999;background:#f3ead6;display:flex;flex-wrap:wrap;gap:6px 14px;align-content:flex-start;padding:6px;font:13px sans-serif;color:#222"; document.body.append(out);
  const snap = (row, box) => { if (st.view) { st.ren.clear(); st.view.draw(st.ren); } const c = document.createElement("canvas"); c.width = 118; c.height = 112; c.style.cssText = "background:#7d2734 url(/workshop/hat-plinth.webp) 50% 103%/90% auto no-repeat;border-radius:50% 50% 4px 4px/42% 42% 4px 4px"; c.getContext("2d").drawImage(st.canvas, 0, 0, 118, 112); row.append(c); };
  for (const n of names) {
    const cell = document.createElement("div"), row = document.createElement("div"), box = document.createElement("div"); row.style.cssText = "display:flex;gap:3px"; box.style.cssText = "position:fixed;left:0;top:0;width:118px;height:112px;opacity:0"; out.append(box, cell);
    const key = crewPartFx("帽子", n).map(t => FX_ACT[t.name]).find(Boolean); cell.append(`${n}　${key || "彈壹下"}`, row);
    await S.hatShow(box, n); await sleep(1500); snap(row, box); S.hatShowAct(key); for (const ms of [180, 200, 250, 300]) { await sleep(ms); snap(row, box); } await sleep(700); box.remove();
  }
  S.hatShowEnd(); return names.length;
})()
