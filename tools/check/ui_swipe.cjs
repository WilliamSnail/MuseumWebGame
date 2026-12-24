// 手機滑不滑得動（12-24，翊文：「要考慮手機上下滑動容不容易，會不會跟其他按鈕卡到」）。
// ui:reach 在最矮的手機大小（p360）多量這一項：真的用手指（瀏覽器的觸控手勢）在很多地方往上推，看畫面有沒有跟著動。
//   推不動：畫面比手機高，但手指放在捲動的內容上往上推，什麼都沒動（畫布、touch-action、程式吃掉了）。
//     放在捲動內容以外（固定的標題列、分頁列）推不動的另外數，那塊大小看「黏住」。
//   卡在小框：動的是一塊小框，不是主要那一塊。
//   滑成按下去：往上推完，反而按到東西或跳出視窗。
//   蓋住：捲到最底，最後的東西還被黏著的東西擋著。
//   黏住：上下黏著不動的東西（標題列、底下的鈕、導覽列）佔螢幕幾成。
// 單一個地方細查用 touch_scroll.cjs（指定手指放哪裡）；這支是整個畫面撒點掃。
// 擋不擋（12-24 定的；fails() 算，ui_reach 當新問題列出來，舊的照 ui_reach_known.json）：
//   擋：滑一下反而按到東西或跳出東西（玩家會誤按，可能花掉籌碼）。
//   擋：捲到最底，最後的東西還被蓋住（怎麼捲都看不到、按不到）。
//   擋：內容上推不動＋卡小框到四分之一（36 個點裡 9 個）。滑得到的地方太少，手指要找位置。
//   不擋：四分之一以下。拖得動的東西（融合室下面那排、骰子）手指放上去本來就是拖它，12-24 最多 4 個。
//   不擋：黏住超過三成。標題列、底下的鈕佔多高是設計取捨，只印出來給美術看。
//   不擋：放在固定的標題列、分頁列上推不動（「外框上」）。那裡本來就不捲。
// 量不到的：按住再拖、左右滑、真手機的慣性。
"use strict";
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SIZE = "p360", COLS = [.12, .37, .63, .88], ROWS = 9;

// 頁面裡：找主要那一塊能上下捲的（整頁，或看得到的高度最高、至少三成的框），記下黏住佔多高，裝上「有沒有按到」的耳朵
const SETUP = `(() => {
  const vw = innerWidth, vh = innerHeight, page = document.scrollingElement, cs = e => getComputedStyle(e);
  const canY = e => e === page ? page.scrollHeight > vh + 8 && cs(document.body).overflowY !== "hidden" && cs(document.documentElement).overflowY !== "hidden" : /auto|scroll/.test(cs(e).overflowY) && e.scrollHeight > e.clientHeight + 8 && e.clientHeight > 40;
  const seen = e => { const r = e.getBoundingClientRect(); return Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0)); };
  const top = [...document.querySelectorAll("[aria-modal=true], dialog[open], .nb-layer, .mini-layer")].filter(e => cs(e).display !== "none" && cs(e).visibility !== "hidden" && e.getBoundingClientRect().width > vw * .5).pop(); /* 有跳出的框：只看框裡能捲的；框裡沒有要捲的就不量 */
  const boxes = (top ? [top, ...top.querySelectorAll("*")] : [page, ...document.body.querySelectorAll("*")]).filter(e => canY(e) && (e === page || (seen(e) > 40 && cs(e).visibility !== "hidden")));
  const tall = e => e === page ? vh : seen(e);
  const main = boxes.filter(e => e === page || (tall(e) >= vh * .3 && e.getBoundingClientRect().width > vw * .6)).sort((a, b) => tall(b) - tall(a))[0] || null;
  const stuck = e => { for (let p = e; p && p !== document.body; p = p.parentElement) if (/fixed|sticky/.test(cs(p).position)) return p; return null; };
  let free = 0, all = 0;
  if (main) for (const fx of [.25, .5, .75]) for (let y = 4; y < vh; y += 8) { all++; const h = document.elementFromPoint(vw * fx, y); if (!h) continue; const s = stuck(h); if ((main === page || main.contains(h)) && (!s || s.contains(main) || (main !== page && s !== main && main.contains(s) && cs(s).position === "sticky" && s.getBoundingClientRect().height > vh * .5))) free++; }
  window.__sw = { boxes, main, tops: boxes.map(e => e.scrollTop), tapped: null };
  window.__swEar = window.__swEar || (e => { if (!window.__sw) return; const b = e.target.closest && e.target.closest("button, a, [role=button], input, label, summary") || e.target; window.__sw.tapped = b; e.preventDefault(); e.stopImmediatePropagation(); });
  addEventListener("click", window.__swEar, true);
  return { need: !!main, stuck: all ? Math.round((1 - free / all) * 100) : 0, w: vw, h: vh };
})()`;
const NAME = `const name = e => { if (!e) return "?"; const c = typeof e.className === "string" ? e.className.trim().split(/\\s+/).slice(0, 2).join(".") : ""; const t = (e.innerText || e.getAttribute("aria-label") || "").replace(/\\s+/g, " ").trim().slice(0, 8); return e.tagName.toLowerCase() + (c ? "." + c : "") + (t ? "「" + t + "」" : ""); };`;
// 推之前：回到原位、讓主要那一塊停在最上面（這樣一定還能往下），看手指底下是什麼、有幾層框
const BEFORE = (x, y) => `(() => { ${NAME} const s = window.__sw; s.boxes.forEach((e, i) => { e.scrollTop = e === s.main ? 0 : s.tops[i]; }); s.tapped = null; s.layers = document.querySelectorAll(".nb-layer, .fx-overlay, .mini-layer, dialog[open]").length; s.hash = location.hash; const h = document.elementFromPoint(${x}, ${y}); s.at = h; let own = !!h && (s.main === document.scrollingElement || s.main.contains(h)); for (let p = h; own && p && p !== document.body && p !== s.main; p = p.parentElement) if (/fixed|sticky/.test(getComputedStyle(p).position)) own = false; return [name(h && (h.closest("button, a, [role=button], input, canvas") || h)), own]; })()`;
const AFTER = `(() => { ${NAME} const s = window.__sw, moved = s.boxes.filter((e, i) => Math.abs(e.scrollTop - (e === s.main ? 0 : s.tops[i])) > 4); const opened = document.querySelectorAll(".nb-layer, .fx-overlay, .mini-layer, dialog[open]").length > s.layers || location.hash !== s.hash; return { main: moved.includes(s.main), other: moved.filter(e => e !== s.main).map(name)[0] || "", tapped: s.tapped ? name(s.tapped) : "", opened }; })()`;
const DONE = `(() => { const s = window.__sw; if (!s) return; s.boxes.forEach((e, i) => { e.scrollTop = s.tops[i]; }); removeEventListener("click", window.__swEar, true); window.__sw = null; })()`;

// 捲到最底：主要那一塊裡最後那幾樣，有沒有還被黏著的東西蓋住（怎麼捲都看不到）
const BOTTOM = `(() => { ${NAME} const s = window.__sw, m = s.main; m.scrollTop = m.scrollHeight; const cs = e => getComputedStyle(e), stuck = e => { for (let p = e; p && p !== document.body; p = p.parentElement) if (/fixed|sticky/.test(cs(p).position)) return p; return null; }, out = []; for (const e of (m === document.scrollingElement ? document.body : m).querySelectorAll("button, a[href], input, select, p, li, h2, h3")) { if (stuck(e) || !e.checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true, opacityProperty: true })) continue; /* 收起來的 details 裡面也有位置，但本來就看不到（12-24 照片對過：財報、手作坊、融合室都是誤報） */ const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || r.bottom <= 0 || r.top >= innerHeight) continue; const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2), S = h && !e.contains(h) && !h.contains(e) && stuck(h); if (S && !S.contains(e) && S.getBoundingClientRect().top > innerHeight / 2) out.push(name(e) + " ← " + name(S)); } return [...new Set(out)]; })()`;

// 手指按下去、分八次往上移（dist 是負的就往下）、放開。touch_scroll.cjs 也用這個。不用 Input.synthesizeScrollGesture：GitHub 的機器上什麼都不動（12-24，每個畫面都量成 36/36）
async function push(send, x, y, dist) {
  const touch = (type, at) => send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y: at }] });
  await touch("touchStart", y);
  for (let i = 1; i <= 8; i++) { await touch("touchMove", y - dist * i / 8); await sleep(16); }
  await touch("touchEnd"); await sleep(250);
}

// run：在頁面跑一段程式；send：瀏覽器指令。畫面不用捲的回 { need: false }
async function swipe(run, send, shot) { // shot：有蓋住的時候，停在最底照一張（--shots）
  const s = await run(SETUP);
  const out = { need: s.need, stuck: s.stuck, n: 0, blocked: [], outside: 0, small: [], tap: [], under: [] };
  if (s.need) {
    out.under = await run(BOTTOM);
    if (shot && out.under.length) await shot();
    for (let r = 0; r < ROWS; r++) for (const fx of COLS) {
      const x = Math.round(s.w * fx), y = Math.round(s.h * (.14 + .8 * r / (ROWS - 1))), [at, own] = await run(BEFORE(x, y));
      await push(send, x, y, Math.min(160, y - 4));
      const a = await run(AFTER); out.n++;
      if (a.tapped || a.opened) out.tap.push(at + (a.tapped ? "" : "（跳出東西）"));
      else if (!a.main && a.other) out.small.push(at + " → " + a.other);
      else if (!a.main) { if (own) out.blocked.push(at); else out.outside++; }
    }
  }
  await run(DONE);
  return out;
}
// 要擋的幾件（標準在檔頭）
function fails(w) {
  if (!w || !w.need) return [];
  return [...new Set([...w.tap.map(t => `滑一下反而按到 ${t}`), ...w.under.map(t => `捲到底被蓋住 ${t}`), ...(w.n && (w.blocked.length + w.small.length) * 4 >= w.n ? ["內容上四分之一以上的地方推不動"] : [])])];
}
// 由嚴重到輕：滑成按下去最重，再來推不動和卡小框的比例，最後黏住多高
const score = x => x.tap * 1000 + x.under.length * 20 + (x.bad + x.stuck / 100) * 10;
function rank(rows) {
  return rows.filter(r => r.swipe && r.swipe.need).map(r => { const w = r.swipe; return { id: r.id, size: r.size, n: w.n, tap: w.tap.length, bad: w.n ? (w.blocked.length + w.small.length) / w.n : 0, blocked: w.blocked, outside: w.outside, small: w.small, taps: w.tap, stuck: w.stuck, under: w.under }; }).sort((a, b) => score(b) - score(a));
}
function lines(rows) {
  const list = rank(rows), all = rows.filter(r => r.swipe); if (!all.length) return [];
  const top = l => [...new Set(l)].slice(0, 4).join("、");
  const hit = list.filter(x => x.tap || x.under.length || x.bad >= .1 || x.stuck > 30);
  return [`\n手機滑不滑得動（${SIZE}；擋不擋的標準在 ui_swipe.cjs 檔頭）：量了 ${all.length} 個畫面，其中 ${list.length} 個要上下捲；下面 ${hit.length} 個要看（滑成按下去、三成五以上的地方推不動或捲到底還被蓋住、黏住超過三成的排前面）`,
    ...hit.map(x => `   ${x.id}｜內容裡推不動 ${x.blocked.length}/${x.n}（外框上 ${x.outside}）、卡小框 ${x.small.length}/${x.n}、滑成按下去 ${x.tap}、黏住 ${x.stuck}%、捲到底被蓋住 ${x.under.length}` + (x.under.length ? `｜蓋住：${top(x.under)}` : "") + (x.taps.length ? `｜按到：${top(x.taps)}` : "") + (x.blocked.length ? `｜推不動：${top(x.blocked)}` : "") + (x.small.length ? `｜小框：${top(x.small)}` : ""))];
}
module.exports = { swipe, push, rank, lines, fails, SIZE };
