// 按鈕點不點得到、換大小會不會跑版、有沒有兩層捲軸（npm run ui:reach，12-23 翊文：「按鈕的 hitbox 有些問題」「稍微調縮放就會跑版」「上層的卷軸跟底層的卷軸」）。
// ui:check 看兩個基準尺寸的版面；這支用很多種尺寸，每個能按的東西都真的「點」五個點（中間＋四邊往內 20%），看碰到的是不是它自己。
// 瀏覽器縮放＝換 CSS 尺寸（1440 寬放大到 125% 就是 1152），所以量不同尺寸就等於量縮放。
//   點不到：正中間點下去碰到別的東西（報是誰擋住）。點不全：中間點得到，但五個點有兩個以上碰到別的東西。
//   突出去：捲到中間了還是有一截在外面（被框或視窗切掉）。字被蓋住、字太淡：看 ui_ink.cjs。
//   捲不到：在視窗外、外面又沒有能捲的框，怎樣都看不到。太小：短邊不到 24px（WCAG 2.5.8 的下限；我們自己的下限 40px 由 ui:check 看）。
//   兩層捲：能上下捲的框裡面還有能上下捲的框（整頁也算壹層）。橫向跑掉：整頁可以左右捲。
// 邊改邊量用 --fast：壹個畫面只開手機、平板橫拿、電腦各壹次網頁，其他大小直接換；換大小量到有問題的，重開網頁再量壹次才算（翊文 12-23：「有沒有公用工具能加速量大小的」）
// 雲端全部跑也用 --fast（12-24 比過：抓到的壹樣，每台 21 分鐘變 6～10 分鐘）。點下去那壹刻才決定怎麼排的樣子，在 ui_states.cjs 寫 fresh: true，每種大小都重開
// 用法：npm run ui:reach [-- --fast --screens bank:股票,lobby --sizes p360,d1366 --jobs 3 --json 檔案 --shots 資料夾（有問題的一件照一張） --url http://localhost:5173]。不在 npm test（要瀏覽器、太慢）。
const fs = require("fs"), path = require("path");
const U = require("./ui_check.cjs"), { ink } = require("./ui_ink.cjs"), SW = require("./ui_swipe.cjs"), TN = require("./ui_turn.cjs");
const sleep = ms => new Promise(r => setTimeout(r, ms));

// 名字：p＝手機、t＝平板、d＝電腦（數字是寬）。電腦的高是扣掉瀏覽器上面那排以後的
const SIZES = {
  p375: [375, 740, 1], p360: [360, 640, 1], p390: [390, 664, 1], p430: [430, 860, 1], t820: [820, 1106, 1], t1024: [1024, 698, 1], t1180: [1180, 746, 1],
  d1440: [1440, 960], d1920: [1920, 950], d1707: [1707, 850], d1536: [1536, 730], d1366: [1366, 650], d1280: [1280, 610], d1152: [1152, 768], d1091: [1091, 761], d820: [820, 850], // 半個螢幕的電腦視窗（12-24：圖鑑頁籤在 761～999 擠成直的，沒有一種大小量得到）
};
// 要先按壹下才看得到的（id 後面用 + 接名字；js 是先跑的那壹下）
const tap = q => `(async () => { for (let i = 0; i < 40; i++) { const e = document.querySelector(${JSON.stringify(q)}); if (e) return e.click(); await new Promise(r => setTimeout(r, 250)); } throw new Error("等了 10 秒還沒有 " + ${JSON.stringify(q)}); })()`;
// 帽子的說明卡：手機插在抽屜很下面，照片從頭照，所以把上面的先藏起來。lock：還沒解開的，要先點壹下
const HATCARD = (name, lock) => `(async () => { const w = () => new Promise(r => setTimeout(r, 250)), q = x => document.querySelector(x); for (let i = 0; i < 40 && !q('.wb-c[data-name="${name}"]'); i++) await w(); ${lock ? `q('.wb-c[data-name="${name}"]').click(); await w();` : ""} const c = q('.wb-hat'); if (!c || !c.textContent.includes("${name}") || !q('.wb-hat .wb-stock')) throw new Error("沒有打開「${name}」的說明"); if (innerWidth >= 900) return; for (let e = c; e && !e.matches('.wb-cards'); e = e.parentElement) for (let s = e.previousElementSibling; s; s = s.previousElementSibling) s.style.display = 'none'; for (let i = 0; i < 4; i++) { await w(); window.scrollTo(0, 0); } })()`; // 點卡片會自己慢慢捲，等它停
const DRAWER = t => `(async () => { for (let i = 0; i < 40; i++) { const e = [...document.querySelectorAll('.wb-db')].find(b => b.textContent.includes('${t}')); if (e) return e.click(); await new Promise(r => setTimeout(r, 250)); } throw new Error("等了 10 秒還沒有抽屜"); })()`;
const ROLLED = `(async () => { await ${tap(".fx-tray-btn")}; for (let i = 0; i < 50 && !document.querySelector('.wb-act .wb-make'); i++) await new Promise(r => setTimeout(r, 100)); })()`;
// 常設展的名牌：字不能跑出牌子（12-24，矮視窗縮小字的規則被蓋掉，沒有人發現）。俄國8+9 平常還沒開放，換成開放的字一起量
const CAPS = `(async () => { for (let i = 0; i < 40 && !document.querySelector(".gw-main .gw-p[style]"); i++) await new Promise(r => setTimeout(r, 250)); const c = [...document.querySelectorAll(".gw-main .ex-cap")], long = c.find(x => x.textContent.includes("第壹次")), lock = c.find(x => x.querySelector(".ex-lock")); if (long && lock) { lock.innerHTML = long.innerHTML.replace("蓋著白布的小神像", "俄國8+9 的房間").replace("+5", "+7"); } await new Promise(r => setTimeout(r, 200)); const bad = c.flatMap(x => { const q = x.getBoundingClientRect(); return [...x.children].filter(e => { const g = document.createRange(); g.selectNodeContents(e); const b = g.getBoundingClientRect(); return b.left < q.left - 1 || b.right > q.right + 1 || b.top < q.top - 1 || b.bottom > q.bottom + 1 || e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX === "hidden"; }).map(e => e.textContent); }); if (bad.length) throw new Error("名牌的字跑出牌子：" + bad.join("、")); })()`;
// 拍賣的金額到十億：出價框要放得下（12-24，框改窄過一次，後面兩位被切掉）
const PLATES = `(() => { const cut = [...document.querySelectorAll(".xh-p.full .xh-l b")].filter(b => b.scrollWidth > b.clientWidth + 1).map(b => b.textContent); if (!document.querySelector(".xh-p.full .xh-l b") || cut.length) throw new Error("名牌被切掉：" + cut.join("、")); })()`; // 展廳的名牌：沒取名的作品，名字不能被「…」切掉
const HATWAY = on => `(async () => { const q = x => document.querySelector(x); for (let i = 0; i < 80 && !q(".crate-hatl:not([hidden])"); i++) await new Promise(r => setTimeout(r, 250)); if (!q(".crate-hatl:not([hidden])")) throw new Error("等不到帽子那行"); if (q(".crate-hint").classList.contains("teach") !== ${on}) throw new Error("黃字應該${on ? "要有" : "沒有"}"); const b = q(".crate-info"); if (innerWidth < 900 || !b || !b.offsetParent) return; const r = b.getBoundingClientRect(), n = [...b.querySelectorAll(":scope > :first-child p")].filter(p => { const z = p.getBoundingClientRect(); return z.top >= r.top && z.bottom <= r.bottom + 1; }).length; if (n < 2) throw new Error("「怎麼讓牠安靜」只看得到 " + n + " 行"); })()`; // 地下的右邊：過關的提示至少看得到兩行（12-24，被帽子那行擠掉過）
const BIG_BID = `(async () => { await ${tap(".gal-bid .gal-in")}; document.querySelectorAll(".gc-fold").forEach(d => { d.open = true; }); for (const l of document.querySelectorAll(".gal-lot")) { l.querySelectorAll(".gc-act .btn").forEach(b => { if (b.getBoundingClientRect().right > l.getBoundingClientRect().right) throw new Error("喊價的鈕超出卡片"); }); const n = l.querySelector(".gal-in"), p = l.querySelector(".gal-lot-m"), m = l.querySelector(".gal-sealed"); if (n) n.value = "1234567000"; l.querySelectorAll(".gc-now b, .gc-act .btn b").forEach(b => { b.textContent = "12.35 億"; }); if (p) p.textContent = p.textContent.replace(/(底價|最高) [\\d.,]+ 萬/g, "$1 12.35 億"); if (m) m.textContent = m.textContent.replace(/[\\d.,]+ 萬/, "12.35 億"); if (n && n.offsetParent && n.scrollWidth > n.clientWidth) throw new Error("出價框放不下十億：" + n.scrollWidth + "／" + n.clientWidth); } })()`;
// 融合的「小孩不要用我的帽子」：按壹下變開、再按壹下變關，字也要跟著換（決定 0231）
const KEEP = `(async () => { const w = () => new Promise(r => setTimeout(r, 300)), b = () => document.querySelector("button.hatkeep"); for (let i = 0; i < 40 && !b(); i++) await w(); const see = () => b().getAttribute("aria-checked") + b().querySelector("small").textContent.slice(0, 2); const a = see(); b().click(); await w(); const c = see(); b().click(); await w(); if (a !== "false關著" || c !== "true開著" || see() !== a) throw new Error("帽子的開關按了沒有變：" + [a, c, see()].join("、")); b().click(); await w(); })()`;
// 帽子打開了（12-24）。平常量的手作坊、圖鑑、地下自己就會有帽子，再加背包、融合的開關、造和修、換帽子、選隊員；寫 HAT_ASK 的是少見的樣子，全部加進來一台會超過時間。改到帽子的畫面時點名量
const PARCEL_ASK = "偶爾才開到，改到寶箱的布包時點名量", PARCEL = sel => `(async () => { for (let i = 0; i < 100 && !document.querySelector("${sel}"); i++) await new Promise(r => setTimeout(r, 250)); if (!document.querySelector("${sel}")) throw new Error("等不到布包那塊"); for (let i = 0; i < 60; i++) { const go = document.querySelector(".bdl-go"); if (!go) { if (i > 8) break; } else if (!go.disabled) go.click(); await new Promise(r => setTimeout(r, 300)); } })()`; // 寶箱箱底的布包（shared/cellar/parcel.js）
const GIFT_ASK = "活動那晚才看得到，改到活動送的東西時點名量（12-24 位子滿了）";
// 活動送的那塊要在最上面、不用捲就看得到第壹排；swap：把亮的那份換成靈感，那份的圖要跟著變、輪到下壹份
const GIFT = swap => `(async () => { const q = x => document.querySelector(x); for (let i = 0; i < 100 && !q(".crate-gift"); i++) await new Promise(r => setTimeout(r, 250)); if (!q(".crate-gift")) throw new Error("等不到「活動送的」"); if (!${swap}) return; const now = () => [...document.querySelectorAll(".crate-gift-slots button")].map(b => b.getAttribute("aria-label")), was = now(); [...document.querySelectorAll(".crate-gift-kinds button")].pop().click(); const to = now(); if (to[0] === was[0] || !/靈感/.test(to[0]) || to[1] !== was[1]) throw new Error("換壹份沒有換成：" + was + " → " + to); })()`;
const HAT_ASK = "少見的樣子，改到帽子時點名量";
const EXTRA = [
  ...["workshop:hats:皇冠", "workshop:hats0:毛帽", "codex:hats:open", "crate:hatpick"].map(id => ({ id })), { id: "fusion2:hats", as: "fusion2:hats+按開關", js: KEEP }, { id: "fusion2:party", as: "fusion2:party+按開關", named: HAT_ASK, js: KEEP },
  { id: "book", as: "origin+翻開書", js: tap(".book-arrow.next") }, // 翻開書、按過壹次下壹頁（12-24，立體翻頁）
  ...["workshop:hats:紳士帽", "workshop:hats:快去睡覺帽", "workshop:hats0:紳士帽", "workshop:hats:毛帽", "workshop:hats1:毛帽", "workshop:hats2:不只是帽", "workshop:hats2:快去睡覺帽", "workshop:hats3:皇冠", "crate:hathome", "codex:hats", "codex:hats:away", "codex:hats:swapped", "fusion2:hats", "fusion2:hatson", "fusion2:hatsnone", "fusion2:party"].map(id => ({ id, named: HAT_ASK })), { id: "workshop:hats0:毛帽", as: "workshop:hats0+捲到底", named: HAT_ASK, js: `(async () => { for (let i = 0; i < 40 && !document.querySelector(".wb-hat .wb-stock"); i++) await new Promise(r => setTimeout(r, 250)); const c = document.querySelector(".wb-hat"), last = c.lastElementChild; last.scrollIntoView({ block: "end" }); await new Promise(r => setTimeout(r, 300)); if (last.getBoundingClientRect().bottom > c.getBoundingClientRect().bottom + 1) throw new Error("帽子說明的內容跑出白卡"); })()` }, { id: "workshop:hats1:毛帽", as: "workshop:hats1+再按", named: HAT_ASK, js: `(async () => { const st = window.setTimeout; for (let i = 0; i < 40 && !document.querySelector(".wb-make"); i++) await new Promise(r => st(r, 250)); const b = document.querySelector(".wb-make"); window.setTimeout = (f, ms, ...r) => ms === 3000 ? 0 : st(f, ms, ...r); try { b.click(); } finally { window.setTimeout = st; } if (!b.classList.contains("arm")) throw new Error("用帽扣修好並做：按壹下就算了"); })()` }, // named：點名（--screens）才量，不佔全部量的名額。帽子要素材（決定 0231）還沒打開，打開那天拿掉 named
  { id: "lobby:petask", as: "lobby:petask+鍵盤", js: `(() => { if (innerWidth > 500) return; const b = document.querySelector(".lbp-b.gold").getBoundingClientRect().bottom, top = innerHeight - 300; if (b > top) throw new Error("鍵盤（約 300 高）會蓋住送出的鈕：" + Math.round(b) + "／" + top); })()` }, // 打字框：手機鍵盤跳出來，送出的鈕不能被擋住
  { id: "crate:hatpick1", named: HAT_ASK }, { id: "crate:hathome1", named: HAT_ASK }, // 有壹頂剩最後壹次
  { id: "workshop:hats4", as: "workshop:hats4+說明卡", named: HAT_ASK, js: HATCARD("巫師帽", true) }, { id: "workshop:hats:皇冠", as: "workshop:hats+說明卡", named: HAT_ASK, js: HATCARD("皇冠") }, // 別人送的帽子只能修；手機往下捲：挑哪壹頂、修理
  { id: "crate:pick", named: "跟 crate:hatpick 是同一張選隊員，那個多了吊牌（12-24 位子滿了）" },
  ...["crate:finds", "crate:finds:glove", "crate:finds:torch", "crate:finds:bell", "crate:findpick"].map(id => ({ id, named: "收著的道具：版面跟 crate:board、crate:hatpick 一樣，改到道具時點名量" })),
  { id: "crate:board", as: "crate:board+大的", named: "照圖：大的、手上拿著要還的東西（還東西和說話鈕上的字、點牠的說明）", js: "(async () => { const w = async ms => new Promise(r => setTimeout(r, ms)); for (let i = 0; i < 60 && (!window.__board || window.__board.busy); i++) await w(200); const b = window.__board, s = b && structuredClone(b.s); if (!s) return; const f = s.units.find(u => u.side === 'foe' && !u.minion), y = s.units.find(u => u.id === 'you'), t = s.things.find(x => x.take); Object.assign(f, { big: true, known: true, hp: 30, hpMax: 33, intent: { k: 'line', cells: [[0, 1]], n: 1, san: 0 } }); Object.assign(t, { held: 'you', seen: true, since: 1 }); Object.assign(y, { x: f.x, y: f.y + 1 }); Object.assign(s, { mode: 'turn', round: 2 }); b.s = s; b.pick('you'); await w(1500); document.querySelectorAll('.crate-say button').forEach(x => x.click()); await w(600); await w(600); })()" },
  { id: "crate:board", as: "crate:board+點大的", named: "照圖：大的、手上拿著要還的東西（還東西和說話鈕上的字、點牠的說明）", js: "(async () => { const w = async ms => new Promise(r => setTimeout(r, ms)); for (let i = 0; i < 60 && (!window.__board || window.__board.busy); i++) await w(200); const b = window.__board, s = b && structuredClone(b.s); if (!s) return; const f = s.units.find(u => u.side === 'foe' && !u.minion), y = s.units.find(u => u.id === 'you'), t = s.things.find(x => x.take); Object.assign(f, { big: true, known: true, hp: 30, hpMax: 33, intent: { k: 'line', cells: [[0, 1]], n: 1, san: 0 } }); Object.assign(t, { held: 'you', seen: true, since: 1 }); Object.assign(y, { x: f.x, y: f.y + 1 }); Object.assign(s, { mode: 'turn', round: 2 }); b.s = s; b.pick('you'); await w(1500); document.querySelectorAll('.crate-say button').forEach(x => x.click()); await w(600); for (let i = 0; i < 8; i++) { document.querySelectorAll('.crate-say button').forEach(x => x.click()); await w(500); } const p = b.view.at(f.x, f.y, 0.4); const c = document.querySelector('.crate-stage canvas'); if (c) c.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: p[0], clientY: p[1] })); await w(600); })()" },
  { id: "crate:rules", named: "跟 crate+規矩 是同一頁，那個省一半時間（12-24）" }, { id: "crate:rules", as: "crate:rules+帽子", named: HAT_ASK, js: "document.querySelectorAll('.crate-rl .a, .crate-rl .l, .crate-rl .p0, .crate-rl .p1').forEach(e => { e.style.display = 'none'; })" /* 照片從頭照：把上面的藏起來，才照得到那一格 */ },
  ...["crate:hats", "crate:hatsbroke", "crate:hatsdull", "crate:hatspink"].map(id => ({ id, named: HAT_ASK })), // 地下哪些是帽子給的：版面跟 crate:board 一樣，點名才量
  ...[["crate:hatsyou", false], ["crate:hatsfirst", true]].map(([id, on]) => ({ id, named: HAT_ASK, js: HATWAY(on) })), { id: "crate:hatsroll", named: HAT_ASK, js: `(async () => { for (let i = 0; i < 80 && !document.querySelector(".crate-roll-hat"); i++) await new Promise(r => setTimeout(r, 250)); const i = document.querySelector(".crate-roll-hat i"); if (!i || i.offsetHeight > 30) throw new Error("骰子牌的括號斷行了，或沒有出現"); })()` },
  ...[["crate:parcel", ".crate-parcel"], ["crate:parcel:orn-gold", ".crate-parcel"], ["crate:parcel:chest-copper", ".crate-parcel"], ["crate:parcelkeep", ".crate-got"], ["crate:parcelsee", ".crate-know-box"], ["crate:parcelhome"], ["crate:parcelnight"]].map(([id, sel]) => ({ id, named: PARCEL_ASK, js: sel ? PARCEL(sel) : undefined })),
  ...["crate:gift", "crate:gift2", "crate:giftfull", "crate:giftagain"].map(id => ({ id, named: GIFT_ASK, js: GIFT(id === "crate:gift2") })), ...["crate:gifthome", "crate:gifthomedone"].map(id => ({ id, named: GIFT_ASK })), // 活動送的（決定 0236）：等結果卡出來，gift2 再換壹份，數字要對
  ...["crate:hang", "crate:hang:both", "crate:hang:armed", "crate:hang:out", "crate:hang:empty", "crate:shelf", "crate:shelf:two", "crate:shelf:fallen"].map(id => ({ id, named: "改到大機關時點名量" })), // 掛畫間（吊桿）、排架間（書架）；要點名的樣子都要列在這裡，沒列的雲端檢查不認
  ...["crate:hang", "crate:hang:both", "crate:hang:armed", "crate:hang:out", "crate:hang:empty"].map(id => ({ id, as: id + "+看框", named: "照圖給人看的時候用", js: "(async () => { for (let i = 0; i < 5; i++) { const x = document.querySelector('.crate-say button'); if (x) x.click(); await new Promise(r => setTimeout(r, 450)); } })()" })), // 進場那句泡泡會蓋住框和牠，照片先收掉
  { id: "crate:frame", named: "改到空畫框時點名量。跟 crate:last 是同樣的鈕，多的框印不能按（12-25 位子滿了）" }, // 空畫框
  ...["hall:theme", "hall", "hall:friend"].map(id => ({ id, as: id + "+名牌", js: PLATES })), // 展廳的名牌（12-24）
  { id: "workshop", as: "workshop+帽子", named: "跟 workshop:hats:皇冠 是同一頁，那個多了吊牌和修理（12-24 位子滿了）", js: DRAWER("帽子") }, { id: "workshop", as: "workshop+再按一次", js: `(async () => { const all = () => [...document.querySelectorAll(".wb-c.buy:not(.short)")], st = window.setTimeout; const { P } = await import("/src/core/ui_core.js"); P.insp = 9999; P.unlocked["顏色"] = P.unlocked["顏色"].filter(x => /^[紅綠]$/.test(x)); for (const t of [...document.querySelectorAll("[role=tab]")]) { if (/帽子/.test(t.textContent)) continue; t.click(); await new Promise(r => st(r, 250)); if (all().length > 1) break; } const [a, b] = all(); if (!b) throw new Error("找不到兩張解鎖得起的卡"); const old = a.textContent; window.setTimeout = (f, ms, ...r) => ms === 3000 ? 0 : st(f, ms, ...r); try { a.click(); if (!a.classList.contains("armed")) throw new Error("第壹下沒有變成再按一次"); b.click(); } finally { window.setTimeout = st; } if (a.classList.contains("armed") || a.textContent !== old) throw new Error("改按別張，前壹張沒有變回來"); if (!b.isConnected || !b.classList.contains("armed")) throw new Error("改按別張，那張沒有變成再按一次"); })()` }, { id: "workshop", as: "workshop+地下說明", js: tap(".wb-foot summary") }, { id: "roll", as: "workshop+擲骰", js: ROLLED }, { id: "reveal", as: "workshop+揭曉" }, // 手作坊的抽屜、擲完骰、揭曉
  { id: "lobby", q: "mock&mail=1", as: "lobby+信箱", js: `(async () => { await ${tap(".md-mail")}; await new Promise(r => setTimeout(r, 800)); const n = [...document.querySelectorAll(".nb-env-act .btn")].filter(b => b.textContent.includes("去看拍賣")).length; if (n !== 4) throw new Error("拍賣行的四種信，有「去看拍賣」的只有 " + n + " 封"); })()` }, // 拍賣行的四種信、還款專員的信（12-24；12-25 四種都要有鈕）
  { id: "gallery:book" }, { id: "gallery:book:mem" }, { id: "gallery:book:vault" }, { id: "gallery:book:npc", as: "gallery:book:npc+小卡", js: `(async () => { await ${tap(".gk-tile")}; await new Promise(r => setTimeout(r, 500)); await ${tap(".gk-open")}; if (/null|undefined|NaN/.test(document.querySelector(".gk-card").textContent)) throw new Error("小卡印出 null"); const t = getComputedStyle(document.querySelector(".gk-card h2")); if (t.fontWeight < 600 || parseFloat(t.fontSize) < 20) throw new Error("小卡的畫名太細或太小：" + t.fontWeight + "／" + t.fontSize); })()` }, { id: "gallery:day1" }, { id: "gallery:book", as: "gallery:book+經過誰", js: tap(".gk-open") }, { id: "gallery:book", as: "gallery:book+架上的", js: tap(".gk-row:nth-child(2) .gk-open") }, // 館藏名冊（12-24）
  ...[[""], ["+靠近", ".wa-bar .primary"], ["+回去", ".wa-bar .ghost"]].map(([n, b]) => ({ id: "walk:4", as: "walk:4" + n, named: true, ...(b ? { js: tap(b) } : {}) })), // 小房間推開以後
  { id: "gallery:main" }, { id: "gallery:main", as: "gallery:main+名牌", js: CAPS }, { id: "gallery:collect" }, { id: "gallery:collect", as: "gallery:collect+經過誰", js: tap(".gw-from"), named: true }, { id: "gallery:collect", as: "gallery:collect+以前是你的", js: tap(".gw-past"), named: true }, { id: "gallery:auction" }, { id: "gallery:auction", as: "gallery:auction+被超過", js: `(() => { if (innerWidth > 500) return; const b = document.querySelector(".gc-now.lost")?.closest(".gc-lot").querySelector(".gc-main"); if (!b) throw new Error("沒有被超過的那張卡"); const r = b.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.bottom - 3); if (!e || !b.contains(e)) throw new Error("被超過的時候，主鈕不在第壹屏：底 " + Math.round(r.bottom) + "／" + innerHeight); })()` }, { id: "gallery:auction", as: "gallery:auction+十億", js: BIG_BID }, { id: "gallery:auction", as: "gallery:auction+再按壹次", js: `(async () => { const b = document.querySelector(".gc-more .btn"), size = () => [b.offsetWidth, b.offsetHeight].join(), w = size(), st = window.setTimeout; window.setTimeout = (f, ms, ...r) => ms === 2000 ? 0 : st(f, ms, ...r); try { b.click(); } finally { window.setTimeout = st; } if (!b.classList.contains("armed") || !/再按壹次/.test(b.textContent)) throw new Error("第壹下沒有變成再按壹次"); if (size() !== w) throw new Error("再按壹次以後，鈕的大小變了"); })()` }, { id: "gallery:auction", as: "gallery:auction+誰喊過", js: "document.querySelectorAll('.gc-lot:first-child summary').forEach(e => e.click())" }, // 畫廊的另外三面牆：常設展、我的收藏、拍賣（網址直接進，不用先按）
  { id: "crate", as: "crate+找人", js: tap(".crate-ask") }, { id: "crate", as: "crate+規矩", js: tap(".crate-rules") }, { id: "crate", as: "crate+還沒到的樓層", named: "改到地下選樓層的牌子時點名量：選到的字要看得清楚", js: "(async () => { document.querySelector('.crate-tag.lock').click(); await new Promise(r => setTimeout(r, 600)); for (const t of document.querySelectorAll('.crate-tag')) { const a = t.querySelector(':scope > i'), b = t.querySelector('.crate-prize'); if (!a || !b || !b.offsetParent) continue; const p = a.getBoundingClientRect(), q = b.getBoundingClientRect(), w = Math.min(p.right, q.right) - Math.max(p.left, q.left), k = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top); if (w > 1 && k > 1) throw new Error('「' + a.textContent + '」被獎勵蓋住 ' + Math.round(w) + '×' + Math.round(k)); } })()" }, { id: "crate", as: "crate+號碼機", js: tap(".crate-npc") },
  { id: "bundle", as: "bundle+拿到", js: `(async () => { const w = f => new Promise(async (ok, no) => { for (let i = 0; i < 80; i++) { if (f()) return ok(); await new Promise(r => setTimeout(r, 250)); } no(new Error("布包沒有拆開")); }); await w(() => document.querySelector(".bdl-go")); await new Promise(r => setTimeout(r, 1500)); document.querySelector(".bdl-go").click(); await w(() => document.querySelector(".bdl.is-shown")); await new Promise(r => setTimeout(r, 500)); })()` },
  { id: "crate:board", as: "crate:board+轉地圖", named: "改到轉地圖的鈕、進場的說明時點名量", js: "(async () => { for (let i = 0; i < 80 && !(window.__board && !window.__board.busy); i++) await new Promise(r => setTimeout(r, 250)); window.__board.view.turn(1); await new Promise(r => setTimeout(r, 500)); if (document.querySelector('.crate-unspin').hidden) throw new Error('轉回來沒有出現'); })()" },
  ...["m-nightmarket", "m-cafe", "m-netcafe", "m-hall", "m-sluice"].map(p => ({ id: "origin:map:in:" + p, named: "改到地圖上的人時點名量" })), { id: "origin:map:who:m-nightmarket", named: "改到地圖上的人時點名量" },
  { id: "origin:map:in:m-netcafe", as: "origin:map:in:m-netcafe+點旅客", named: "改到地圖上的人時點名量", js: "(async () => { await new Promise(r => setTimeout(r, 1200)); const b = document.querySelector('button.map-who'), n = b && b.querySelector('b').textContent; b.click(); for (let i = 0; i < 40 && !document.querySelector('.npk-card'); i++) await new Promise(r => setTimeout(r, 150)); const c = document.querySelector('.npk-card'); if (!c) throw new Error('旅客卡沒有打開：' + n); })()" },
  { id: "origin:map:in:m-nightmarket", as: "origin:map:in:m-nightmarket+還有幾位", named: "改到地圖上的人時點名量", js: "(async () => { await new Promise(r => setTimeout(r, 1200)); const b = document.querySelector('.map-rest'); if (!b) throw new Error('沒有還有幾位'); if (!b.offsetParent) return; const w4 = [...document.querySelectorAll('button.map-who')].filter(x => x.offsetParent), sb = document.querySelector('.map-side').getBoundingClientRect().bottom; if (!w4[0].querySelector('em:not([hidden])')) throw new Error('可以聊聊的人不在第壹位，或沒有寫'); if (w4[3].getBoundingClientRect().bottom > sb - 22) throw new Error('第四位被淡出蓋住 ' + Math.round(w4[3].getBoundingClientRect().bottom - sb + 22) + 'px'); const n = +b.textContent.match(/\\d+/)[0], had = [...document.querySelectorAll('.map-who')].filter(e => e.offsetParent).length; b.click(); await new Promise(r => setTimeout(r, 300)); const all = [...document.querySelectorAll('.map-who')].filter(e => e.offsetParent).length; if (all !== had + n || !document.querySelector('.map-back')) throw new Error('人數對不上：' + had + '+' + n + '，按了以後 ' + all); })()" },
  { id: "origin:map:who", as: "origin:map:who+晚上的館", named: "改到地圖上的人時點名量", js: "(async () => { await new Promise(r => setTimeout(r, 1200)); const b = document.querySelector('.map-rest'); if (b && b.offsetParent) b.click(); await new Promise(r => setTimeout(r, 300)); const t = [...document.querySelectorAll('.map-side section')].filter(s => s.offsetParent && s.querySelector('.map-who')).map(s => [s.querySelector('h4').firstChild.textContent, [...s.querySelectorAll('.map-who b')].map(e => e.textContent)]), g = k => (t.find(x => x[0].includes(k)) || [0, []])[1], late = g('現在來館裡的人'); if (!g('在館裡做事的人').length || late.length < 3) throw new Error('晚上來逛的人沒有分開：' + JSON.stringify(t)); })()" },
  { id: "origin:map", as: "origin:map+金點", named: "改到館外地圖的地點、金點時點名量", js: "(async () => { await new Promise(r => setTimeout(r, 1200)); const sp = [...document.querySelectorAll('.map-spot')]; sp.forEach(e => e.classList.add('new')); const names = sp.map(e => [e, e.querySelector('span').getBoundingClientRect()]), bad = []; for (const e of sp) { const c = getComputedStyle(e, '::after'), b = e.getBoundingClientRect(), n = k => parseFloat(c[k]) || 0, box = c.boxSizing === 'border-box' ? 0 : n('borderLeftWidth') * 2, x = b.left + n('left') - 1, y = b.top + n('top') - 1, w = n('width') + box + 2; if (!n('width')) throw new Error('量不到金點'); for (const [o, r] of names) { const h = Math.min(x + w, r.right) - Math.max(x, r.left), v = Math.min(y + w, r.bottom) - Math.max(y, r.top); if (h > .5 && v > .5) bad.push(e.dataset.id + ' 的金點碰到「' + o.textContent + '」' + Math.round(h) + 'x' + Math.round(v)); } } if (bad.length) throw new Error(bad.join('、')); })()" },
  ...["origin:map:who", "origin:map:who:m-nightmarket"].map(id => ({ id, as: id + "+抽屜碰到的地點", named: "改到館外地圖的抽屜時點名量", js: "(async () => { const W = t => new Promise(r => setTimeout(r, t)); await W(1200); const sp = [...document.querySelectorAll('.map-spot')], more = document.querySelector('.map-more'), sd = document.querySelector('.map-side'), st = document.querySelector('.map-stage').getBoundingClientRect(); if (!more.offsetParent) return; const see = () => sp.filter(e => getComputedStyle(e).visibility !== 'hidden'), top = sd.getBoundingClientRect().top, half = see().filter(e => { const r = e.getBoundingClientRect(); return r.bottom > top + 1 || r.top < st.top - 1; }); if (half.length) throw new Error('半顆的地點：' + half.map(e => e.getAttribute('aria-label')).join('、')); if (see().length === sp.length) throw new Error('抽屜沒有打開'); more.click(); await W(500); if (see().length !== sp.length) throw new Error('抽屜收起來，地點沒有全部回來'); })()" })),
  { id: "crate:hurt", named: "改到地下的體力、理智時點名量", js: "(async () => { for (let i = 0; i < 280 && !(window.__board && !window.__board.busy && window.__board.s.mode === 'turn'); i++) await new Promise(r => setTimeout(r, 250)); if (!document.querySelector('.crate-mate.down, .crate-matec.hurt')) throw new Error('沒有擺成受傷的樣子：' + (window.__board ? window.__board.s.mode + ' 忙' + window.__board.busy : '場地沒打開')); })()" }, { id: "crate:hurt:team", named: "改到地下的體力、隊友的牌子時點名量", js: "(async () => { for (let i = 0; i < 280 && !(window.__board && !window.__board.busy && window.__board.s.mode === 'turn'); i++) await new Promise(r => setTimeout(r, 250)); if (!document.querySelector('.crate-mate.down, .crate-matec.hurt')) throw new Error('沒有擺成受傷的樣子：' + (window.__board ? window.__board.s.mode + ' 忙' + window.__board.busy : '場地沒打開')); })()" },
  { id: "crate:dark", as: "crate:dark+過法", named: "改到地下最上面那排、紙條時點名量", js: "(async () => { for (let i = 0; i < 80 && !(window.__board && !window.__board.busy && window.__board.s.mode === 'turn'); i++) await new Promise(r => setTimeout(r, 250)); const q = s => [...document.querySelectorAll(s)].find(e => e.getBoundingClientRect().width > 0); if (q('.crate-info')) { if (q('.crate-waysb') || q('.crate-say.ways')) throw new Error('右邊有清單，還放了鈕或紙條'); return; } if (!q('.crate-say') || q('.crate-say.ways')) throw new Error('開場那張被換掉了'); const seen = (localStorage.getItem('pm4_crate_tips') || '').includes('ways'); q('.crate-say-x').click(); await new Promise(r => setTimeout(r, 400)); if (seen) q('.crate-waysb').click(); /* 同壹個瀏覽器量過別的大小，就不算第壹次 */ if (!q('.crate-say.ways') || document.querySelectorAll('.crate-say.ways .crate-knowr').length < 2) throw new Error('收掉開場那張，過法沒有自己打開'); })()" },
  { id: "crate:board", as: "crate:board+換壹隻", js: "(b => b && b.click())([...document.querySelectorAll('.crate-team button, .crate-hand button, .crate-unit')][1])" },
];
const ASKED = new Set(EXTRA.filter(s => s.named).map(s => s.as || s.id)); // 這裡寫了點名才量，版面檢查那份同名的就不要（12-24：地下的帽子八種兩邊都有，每次都量兩遍，白花 17 分鐘）
// 同一頁量兩次的不量：量到的按鈕、抓到的問題十五種大小完全一樣，右邊那個還多一條檢查（12-24 全部量過一次，reach_same.cjs）
// 可以刪、這次沒刪的（後面那個是再多按一步，刪了會少量「還沒按」的樣子）：casino:拚經濟、casino:我的、casino:餐車+按了買、casino:同桌+結果、workshop。真的又滿了從這裡開始看
const SAME = { hall: "hall+名牌", "hall:theme": "hall:theme+名牌", "hall:friend": "hall:friend+名牌", "gallery:auction": "gallery:auction+被超過", "lobby:petask": "lobby:petask+鍵盤" };
const SCREENS = U.SCREENS.filter(s => !s.needLogin && !ASKED.has(s.id) && !/^(vote:|pass:vote|today:vote|lobby:vote|casino:德州)/.test(s.id)).concat(EXTRA, require("./ui_states.cjs").STATES).filter(s => !SAME[s.as || s.id + (s.q ? "?" + s.q : "")]); // 玩到一半的畫面在 ui_states.cjs
const keyOf = s => s.as || s.id + (s.q ? "?" + s.q : "");

// 在頁面裡跑：回 { hit, part, lost, tiny, nest, hscroll, n }
const PROBE = `(() => {
  const vw = innerWidth, vh = innerHeight, cs = e => getComputedStyle(e), out = { hit: [], float: [], cut: [], part: [], lost: [], tiny: [], nest: [], thin: [], hscroll: 0, n: 0, w: vw };
  window.__bad = {}; // 有問題的那一句 → 是哪個元素（照圖用）
  const note = (k, e, s) => { out[k].push(s); window.__bad[s] = e; };
  const name = e => { if (!e) return "視窗外"; const c = typeof e.className === "string" ? e.className.trim().split(/\\s+/).slice(0, 2).join(".") : ""; const t = (e.innerText || e.getAttribute("aria-label") || e.title || "").replace(/\\s+/g, " ").trim().slice(0, 10); return e.tagName.toLowerCase() + (c ? "." + c : "") + (t ? "「" + t + "」" : ""); };
  const shown = e => { const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false; if (e.checkVisibility && !e.checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true })) return false; /* 收起來的 details 裡面也有大小，但看不到 */ for (let x = e; x && x !== document.documentElement; x = x.parentElement) { const s = cs(x); if (s.display === "none" || s.visibility === "hidden" || +s.opacity < 0.05) return false; } return true; };
  const canY = e => { const s = cs(e); return (s.overflowY === "auto" || s.overflowY === "scroll") && e.scrollHeight > e.clientHeight + 4 && e.clientHeight > 40; };
  const page = document.scrollingElement; page.scrollTop = 0; /* 從最上面量：前一步按頁籤捲過的位置會留著，「一打開就被壓到」就量錯了（12-24） */
  out.hscroll = Math.max(0, page.scrollWidth - page.clientWidth); /* clientWidth：扣掉捲軸 */
  out.vscroll = Math.max(0, page.scrollHeight - page.clientHeight);
  const pageY = page.scrollHeight > page.clientHeight + 4 && cs(document.body).overflowY !== "hidden" && cs(document.documentElement).overflowY !== "hidden";
  const boxes = [...document.body.querySelectorAll("*")].filter(e => canY(e) && shown(e));
  for (const b of boxes) { const up = []; let fixed = false; for (let p = b; p && p !== document.body; p = p.parentElement) { if (p !== b && canY(p)) up.push(p); if (cs(p).position === "fixed") fixed = true; } if (up.length) out.nest.push(name(up[0]).split("「")[0] + " › " + name(b).split("「")[0]); else if (pageY && !fixed) out.nest.push("整頁（多 " + (page.scrollHeight - vh) + "px） › " + name(b).split("「")[0]); }
  const top = [...document.querySelectorAll("[aria-modal=true], dialog[open], .nb-layer, .mini-layer, .crate-veil, .crate-asks, .crate-rl, .nav-drawer, [data-only]")].filter(e => cs(e).display !== "none" && cs(e).visibility !== "hidden" && +cs(e).opacity > .05 && [...e.querySelectorAll("button, a[href], input, select, summary, [role=button]")].some(x => x.getBoundingClientRect().width > 1) && (e.matches("[data-only], .nav-drawer") || e.getBoundingClientRect().width > vw * .5)).pop(); /* 有跳出的框：只看最上面那張裡的。裡面沒有東西能按的（空的框還留在頁面上）不算（12-24） */
  const els = [...document.querySelectorAll("button, [role=button], [role=tab], a[href], input:not([type=hidden]), select, summary, .btn")].filter(e => !e.disabled && e.getAttribute("aria-disabled") !== "true" && !e.closest("[inert], [aria-hidden=true], .l2-hl, [class*=marquee]") /* 跑馬燈本來就在動 */ && shown(e) && (!top || top.contains(e)));
  out.keys = [...new Set(els.map(e => name(e).replace(/[\\d,.]+/g, "#")))]; /* 這個樣子量到哪些東西：reach_same.cjs 用來找重複的樣子（只寫進 --json） */
  // 一打開就被浮著的小鈕、小牌壓到（往下捲就好也不行：第一眼就是壞的）。整條的列（寬過七成）不算，東西本來就會捲到它下面
  const fixed = h => { for (let p = h; p && p !== document.body; p = p.parentElement) if (cs(p).position === "fixed") return p; return null; };
  // 捲到框外面、被裁掉的點本來就看不到，不算被浮鈕壓到（拍賣捲到下面時，上面那幅的出價鈕剛好在任務提示的位置）
  const cutOff = (e, x, y) => { for (let p = e.parentElement; p && p !== document.body && cs(e).position !== "fixed"; p = p.parentElement) { if (cs(p).overflowY === "visible" && cs(p).overflowX === "visible") continue; const q = p.getBoundingClientRect(); if (x < q.left || x > q.right || y < q.top || y > q.bottom) return true; } return false; };
  for (const e of els) { const r = e.getBoundingClientRect(); if (r.top < 0 || r.bottom > vh + r.height * .5 || r.width > vw * .95) continue; const f = {}; let hitF = null, n = 0; for (const a of [.08, .25, .42, .58, .75, .92]) for (const b of [.2, .5, .8]) { const x = r.left + r.width * a, y = r.top + r.height * b; if (x < 0 || y < 0 || x >= vw || y >= vh || cutOff(e, x, y)) continue; const h = document.elementFromPoint(x, y), F = h && !e.contains(h) && !h.contains(e) && fixed(h); if (F && !F.contains(e) && F.getBoundingClientRect().width < vw * .7) { n++; hitF = F; } } if (n >= 3) note("float", e, name(e) + " ← " + name(hitF)); }
  const y0 = page.scrollTop;
  // 看得到的那一塊：一路往外，被會切的框和視窗切過。框能捲、東西又比框大的那個方向不算
  const left = (e, r) => { let L = r.left, R = r.right, T = r.top, B = r.bottom, pos = cs(e).position; for (let p = e.parentElement; p && p !== document.body && pos !== "fixed"; p = p.parentElement) { const s = cs(p); if (pos === "absolute" && s.position === "static" && s.transform === "none") continue; const q = p.getBoundingClientRect(), can = v => v === "auto" || v === "scroll"; if (s.overflowX !== "visible" && !(can(s.overflowX) && r.width > q.width)) { L = Math.max(L, q.left); R = Math.min(R, q.right); } if (s.overflowY !== "visible" && !(can(s.overflowY) && r.height > q.height)) { T = Math.max(T, q.top); B = Math.min(B, q.bottom); } pos = s.position; } if (r.width <= vw) { L = Math.max(L, 0); R = Math.min(R, vw); } if (r.height <= vh) { T = Math.max(T, 0); B = Math.min(B, vh); } return [Math.max(0, R - L), Math.max(0, B - T)]; };
  for (const e of els) {
    if (cs(e).pointerEvents === "none") continue;
    const keep = []; for (let p = e.parentElement; p; p = p.parentElement) keep.push([p, p.scrollTop, p.scrollLeft]);
    e.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
    for (const [p, t, l] of keep) { const s = cs(p); if (p !== page && s.overflowY !== "auto" && s.overflowY !== "scroll") p.scrollTop = t; if (p !== page && s.overflowX !== "auto" && s.overflowX !== "scroll") p.scrollLeft = l; }
    const r = e.getBoundingClientRect(); out.n++;
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    if (Math.min(r.width, r.height) < 24 && !(e.tagName === "A" && cs(e).display === "inline") && e.tagName !== "INPUT") out.tiny.push(name(e) + " " + Math.round(r.width) + "×" + Math.round(r.height));
    const at = (x, y) => { if (x < 0 || y < 0 || x >= vw || y >= vh) return null; return document.elementFromPoint(x, y); };
    const mine = h => !!h && (h === e || e.contains(h) || (h.closest && h.closest("label") && h.closest("label").contains(e)) || (e.id && h.closest && h.closest("label[for='" + CSS.escape(e.id) + "']")));
    if (e instanceof SVGElement && e.tagName !== "svg") { let any = 0; for (let a = .1; a < 1 && !any; a += .1) for (let b = .1; b < 1; b += .1) if (mine(at(r.left + r.width * a, r.top + r.height * b))) { any = 1; break; } if (!any) note("hit", e, name(e) + " ← " + name(at(cx, cy) || e)); continue; } /* 扇形、曲線：外框裡有一點按得到就好 */
    const mid = at(cx, cy);
    if (!mid) { note("lost", e, name(e)); continue; }
    if (!mine(mid)) { note("hit", e, name(e) + " ← " + name(mid)); continue; }
    const pts = [[.2, .5], [.8, .5], [.5, .2], [.5, .8]].map(([a, b]) => at(r.left + r.width * a, r.top + r.height * b)), bad = pts.filter(h => !mine(h));
    const [sw, sh] = left(e, r); if ((sw < r.width * .92 && r.width - sw > 3) || (sh < r.height * .92 && r.height - sh > 3)) note("cut", e, name(e) + " 只露出 " + Math.round(Math.min(sw / r.width, sh / r.height) * 10) + " 成");
    /* 蓋住一角：18 個點，碰到「不是外框」的別的東西才算（圓角會碰到外框） */ const inner = h => { const b = h.closest("button, a, [role=button], input, select"); if (!b || b === e) return false; const q = b.getBoundingClientRect(); return q.left >= r.left - 6 && q.right <= r.right + 6 && q.top >= r.top - 6 && q.bottom <= r.bottom + 6 && q.width * q.height < r.width * r.height * .35; }; /* 卡片上本來就放著的小鈕（鎖頭、✕） */ const px = (v, n) => Math.min(n / 2, (/%$/.test(v) ? n * parseFloat(v) / 100 : parseFloat(v)) || 0), R0 = cs(e).borderTopLeftRadius.split(" "), rx = px(R0[0], r.width), ry = px(R0[1] || R0[0], r.height), corner = (a, b) => { const x = rx - Math.min(a, 1 - a) * r.width, y = ry - Math.min(b, 1 - b) * r.height; return x > 0 && y > 0 && (x / rx) ** 2 + (y / ry) ** 2 > 1; }; /* 圓的鈕：四個角本來就按不到 */ const over = []; for (const a of [.08, .25, .42, .58, .75, .92]) for (const b of [.15, .5, .85]) { if (corner(a, b)) continue; const h = at(r.left + r.width * a, r.top + r.height * b); if (h && !mine(h) && !h.contains(e) && !inner(h)) over.push(h); }
    if (over.length >= 4 || bad.length >= 2) note("part", e, name(e) + " ← " + name(over[0] || bad[0]));
  }
  page.scrollTop = y0;
  /* 字擠成一直排：三個字以上、排成三行以上、一行只有一個字；鈕上兩個字排成兩行也算。故意直排的（writing-mode）不算（12-24，「換道具」旁邊的圖把字擠到剩 8px 寬，點得到，所以沒人說話） */
  { const w = document.createTreeWalker(top || document.body, NodeFilter.SHOW_TEXT); for (let t = w.nextNode(); t; t = w.nextNode()) { const s = t.nodeValue.replace(/\\s+/g, ""), p = t.parentElement; const two = s.length === 2 && p && p.closest("button, .btn"); /* 兩個字的鈕（「算了」）被擠成兩行也算（12-24） */ if ((s.length < 3 && !two) || !p || !/[\\u4e00-\\u9fff]/.test(s)) continue; const c = cs(p); if (p.getBoundingClientRect().width > parseFloat(c.fontSize) * 2.4 || !/^horizontal/.test(c.writingMode) || !shown(p)) continue; let sr = false; for (let x = p; x && x !== document.body && !sr; x = x.parentElement) sr = x.getBoundingClientRect().width < 3; if (sr) continue; /* 只給讀螢幕的字（縮成 1px）：本來就看不到 */ const g = document.createRange(); g.selectNodeContents(t); const rows = new Set([...g.getClientRects()].filter(q => q.width > 1).map(q => Math.round(q.top))).size; if (rows >= (two ? 2 : 3) && s.length / rows < 1.5) note("thin", p, name(p)); } }
  for (const k of ["hit", "float", "cut", "part", "lost", "tiny", "nest", "thin"]) out[k] = [...new Set(out[k])];
  return out;
})()`;

// 量一次：點擊＋字看不看得見。run 是「在頁面跑一段程式」（這裡叫 evaluate，crate_check 開的叫 run）。整頁的字只在兩種大小看，其他看最上面和最下面
const DEEP = ["p375", "d1707"];
async function look(B, size, shots) {
  const run = c => (B.evaluate || B.run)(c); if (await U.walkOff(run)) await run(SETTLED); // SETTLED 量過以後過場才出現：慢的機器會這樣，要再等一次（12-25）
  const r = await run(PROBE);
  if (r && r.n) { const k = await ink({ run, send: B.send }, { deep: DEEP.includes(size) }); r.left = k.left; r.hid = k.hid; r.clash = k.clash; r.faint = k.faint; if (shots) await crop(B, run, r, k.ids, shots); }
  return r;
}
// 照哪一塊：東西的四周多留一點，不超出畫面。東西在畫面外面也要裁得到：寬高是負的，瀏覽器會一直不回應（12-25 賭場開銀行，卡兩次才找到）
const clipOf = ([l, t, w, h, W, H]) => { const x = Math.min(Math.max(0, l - 110), W - 200), y = Math.min(Math.max(0, t - 90), H - 200); return { x, y, width: Math.max(200, Math.min(W - x, w + 220)), height: Math.max(200, Math.min(H - y, h + 180)) }; };
// 有問題的一件照一張：捲到中間、框起來，只留附近那一塊（--shots 資料夾）。一個畫面一種大小最多 12 張
async function crop(B, run, r, ids, { dir, tag }) {
  const list = []; for (const k of Object.keys(STOP)) for (const x of r[k] || []) if (k !== "faint" || x.con < FAINT) list.push([k, k === "faint" ? x.el : x]);
  for (const [i, [k, s]] of list.slice(0, 12).entries()) {
    const q = await run(`(async () => { const s = ${JSON.stringify(s)}, id = ${JSON.stringify(ids[s] || "")}, n = id && window.__inkIds && [...window.__inkIds].find(([, i]) => i === +id.split(".")[0]), e = n ? n[0].parentElement : window.__bad[s]; if (!e || !e.isConnected) return null; if (${k !== "float"}) e.scrollIntoView({ block: "center", inline: "center", behavior: "instant" }); else scrollTo(0, 0); e.style.outline = "2px solid #f0f"; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); const b = e.getBoundingClientRect(); setTimeout(() => { e.style.outline = ""; }, 400); return [b.left, b.top, b.width, b.height, innerWidth, innerHeight, scrollX, scrollY]; })()`);
    if (!q) continue;
    const c = clipOf(q), shot = await B.send("Page.captureScreenshot", { format: "png", clip: { ...c, x: c.x + q[6], y: c.y + q[7], scale: 1 } }), d = (shot.result || shot).data;
    if (d) { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, `${tag}_${STOP[k]}_${i + 1}_${s.replace(/^.*?「/, "").slice(0, 8)}.png`.replace(/[\s\\/:*?"<>|」]/g, "-")), Buffer.from(d, "base64")); }
    await sleep(450);
  }
}
// 拿的方向要跟大小一起給：不給的話瀏覽器說自己是橫的，平板直拿就不會換成手機的排法（ui_orient.js），量到的是別的畫面
const turned = (w, h) => (h > w ? { type: "portraitPrimary", angle: 0 } : { type: "landscapePrimary", angle: 90 });
// 畫好了沒：開發版說進到畫面了（debug_boot.js 的 data-drawn）、東西的數量 0.6 秒沒變、會結束的動畫都結束了、地下走路的樓層名收起來了（最多等 15 秒）。機器慢的時候只等固定幾秒，會量到畫到一半的（12-23，GitHub 的機器）
const SETTLED = `(async () => { for (let i = 0; i < 150 && !(document.documentElement && document.documentElement.dataset.drawn); i++) await new Promise(r => setTimeout(r, 200)); let n = -1, same = 0, walk = 0; for (let i = 0; i < 30 && same < 3; i++) { if (document.querySelector(".crate-walk") && walk++ < 200) { i--; same = 0; await new Promise(r => setTimeout(r, 200)); continue; } const m = document.querySelectorAll("#room *").length, busy = document.getAnimations().some(a => a.playState === "running" && a.effect && a.effect.getComputedTiming().endTime < 20000); same = m > 20 && m === n && !busy ? same + 1 : 0; n = m; await new Promise(r => setTimeout(r, 200)); } return same >= 3; })()`;
let SHOTS = null, WHOLE = false; // --shots；--whole 整張也存（指名要量的畫面，拿來看樣子）
// 狀態有寫 show（選擇器）：拍照前把裝著它的那個捲動框捲過去，照片才看得到那一塊（量完才捲，不影響量的結果）
const SHOW = q => `(() => { const e = document.querySelector(${JSON.stringify(q)}); for (let p = e && e.parentElement; p; p = p.parentElement) { const s = getComputedStyle(p).overflowY; if ((s === "auto" || s === "scroll" || p === document.scrollingElement) && p.scrollHeight > p.clientHeight + 1) { const a = e.getBoundingClientRect(), b = p === document.scrollingElement ? { top: 0 } : p.getBoundingClientRect(); p.scrollTop += a.top - b.top - p.clientHeight / 3; } } })()`;
async function whole(B, scr, size) { await B.evaluate("scrollTo(0, 0)"); if (scr.show) await B.evaluate(SHOW(scr.show)); await sleep(200); const s = await B.send("Page.captureScreenshot", { format: "jpeg", quality: 85 }), d = (s.result || s).data; if (d) { fs.mkdirSync(SHOTS, { recursive: true }); fs.writeFileSync(path.join(SHOTS, `整張_${keyOf(scr)}_${size}.jpg`.replace(/[\s\\/:*?"<>|]/g, "-")), Buffer.from(d, "base64")); } }
const shotsOf = (s, size) => SHOTS && { dir: SHOTS, tag: keyOf(s) + "_" + size };
async function one(B, base, scr, size, wait) {
  const { id, q, js } = scr;
  const [w, h, m] = SIZES[size];
  await B.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: !!m, screenOrientation: turned(w, h) });
  await B.send("Emulation.setTouchEmulationEnabled", { enabled: !!m, maxTouchPoints: m ? 5 : 0 });
  await B.send("Page.navigate", { url: "about:blank" }); await sleep(80); B.takeErrors();
  await B.send("Page.navigate", { url: `${base}/?uichk=${Date.now()}&taskbar${q ? "&" + q : ""}#${encodeURIComponent(id)}` });
  await sleep(wait); await B.evaluate(SETTLED);
  await B.evaluate("document.body.classList.add('orient-skip')");
  if (/^(casino|bank|pass|crate)/.test(id)) { await B.evaluate(U.DISMISS); await sleep(400); await B.evaluate(U.DISMISS); await sleep(200); }
  await U.rightPage(B.evaluate, scr);
  if (js) { await B.evaluate(js); await sleep(900); await B.evaluate(SETTLED); }
  let r = await look(B, size, shotsOf(scr, size));
  for (let i = 0; i < 3 && !r.n; i++) { await sleep(2000); r = await look(B, size, shotsOf(scr, size)); }
  if (!r.n) throw new Error("一個能按的東西都沒有：畫面沒有畫出來");
  return r;
}

// 只換大小、不重開網頁。先放回最上面，等版面不再動（SETTLED）再量
async function resize(B, size) {
  const [w, h, m] = SIZES[size];
  await B.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: !!m, screenOrientation: turned(w, h) });
  await B.evaluate("scrollTo(0, 0)"); await sleep(150); await B.evaluate(SETTLED);
  return look(B, size);
}
// 機器慢的時候，立體的偶爾一片黑：整頁重開一次。還是沒有才算沒過；重開過的印出來（print），不藏起來
async function twice(f, keep) { try { return await f(); } catch (e) { if (!/沒有畫出來|沒有回應/.test(e.message)) throw e; keep(); return Object.assign(await f(), { redo: 1 }); } }
const bad = r => !r.n || r.hscroll > 1 || ["hit", "float", "cut", "part", "lost", "nest", "hid", "clash", "thin"].some(k => (r[k] || []).length);
// 一格最多等這麼久（毫秒）：網頁沒有回應就不等了，重開網頁再量。以前會一直等，一格卡住，整台等到時間到，那一台全部不算（12-25）
const soon = (p, ms, what) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error(`${what} 等了 ${ms / 1000} 秒沒有回應`)), ms); })]).finally(() => clearTimeout(t)); };
// 壹個畫面的好幾種大小：第壹種開網頁，後面的換大小；有問題的重開網頁再量
async function many(B, base, screen, sizes, wait, push) {
  let first = true;
  for (const z of sizes) {
    let r = null, again = first; const was = [], t0 = Date.now();
    try { if (!first) { r = await soon(resize(B, z), 60000, z).catch(() => null); again = !r || bad(r); } if (again) { r = await twice(() => soon(one(B, base, screen, z, wait), 120000, z), () => was.push(...B.takeErrors())); if (!first) r.again = 1; } } catch (e) { r = { error: e.message }; }
    if (z === SW.SIZE && !r.error) await SW.swipe(B.evaluate, B.send, SHOTS && (async () => { await sleep(300); const s = await B.send("Page.captureScreenshot", { format: "jpeg", quality: 85 }), d = (s.result || s).data; if (d) { fs.mkdirSync(SHOTS, { recursive: true }); fs.writeFileSync(path.join(SHOTS, `到底_${keyOf(screen)}.jpg`.replace(/[\s\\/:*?"<>|]/g, "-")), Buffer.from(d, "base64")); } })).then(x => { r.swipe = x; r.swipefail = SW.fails(x); }, e => { r.swipe = { need: false, error: e.message }; console.log(`\n滑動量不了 ${keyOf(screen)}：${e.message}`); }); /* 手機滑不滑得動（ui_swipe.cjs） */
    if (screen.id === TN.SCREEN && !screen.js && TN.SIZES.includes(z) && !r.error) r.turn = await B.evaluate(TN.TURN);
    if (WHOLE) await soon(whole(B, screen, z), 10000, "拍照").catch(() => null); // 出錯的也拍：最需要看的就是那張（12-25）
    { const boom = was.concat(B.takeErrors()); if (boom.length) r.boom = boom; } first = !!r.error; r.ms = Date.now() - t0; push(z, r);
  }
}

// 哪些大小可以共用一個開著的網頁：手機（直拿）、平板橫拿、電腦各一組。平板橫拿跟手機放一起的話，畫面停在手機的排法（12-24 全部跑兩次逐格比：少量到按鈕的都是這兩種）
const sameKind = sizes => { const m = {}; for (const z of sizes) { const [w, h, touch] = SIZES[z]; (m[!touch ? "電腦" : h > w ? "直拿" : "橫拿"] ||= []).push(z); } return Object.values(m); };

async function main() {
  { const bad = U.argIssue(process.argv.slice(2), [...new Set(SCREENS.flatMap(s => [s.id, keyOf(s)]))], Object.keys(SIZES)); if (bad) { console.log(bad); process.exit(1); } }
  { const h = require("../dev/heavy.cjs"); h.low(); h.waitTurn("點擊檢查"); }
  const a = process.argv.slice(2), val = (k, d) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : d; };
  const want = val("--screens", "") && val("--screens", "").split(","), sizes = val("--sizes", Object.keys(SIZES).join(",")).split(",");
  const only = a.includes("--exact"), list = SCREENS.filter(s => (!want && !s.named) || (want && ((!only && want.includes(s.id)) || want.includes(keyOf(s))))), fast = a.includes("--fast"), jobs = [];
  for (const s of list) if (fast && !s.fresh) for (const g of sameKind(sizes)) jobs.push([s, g]); else for (const z of sizes) jobs.push([s, [z]]);
  SHOTS = val("--shots", null); WHOLE = !!SHOTS && a.includes("--whole");
  const t0 = Date.now();
  let srv = null, base = val("--url", null); if (!base) { srv = await U.startServer(await U.freePort()); base = srv.url; }
  else if ((await U.serverIsHere(base)) !== true) throw new Error(`${base} 連不上，或不是這個資料夾開的（量到的會是別份程式）：不用給 --url，讓它自己開`); // 12-23：舊的本機網頁沒關掉，埠還佔著
  let done = false; process.on("exit", () => { if (!done) { console.log("✗ 還沒量完就結束了"); process.exitCode = 1; } });
  const total = list.length * sizes.length, rows = [], wait = +val("--wait", 600), out = val("--json", null);
  const run = async () => { const B = await U.openBrowser(true); try { for (let j; (j = jobs.shift());) await many(B, base, j[0], j[1], wait, (z, r) => { rows.push(Object.assign({ id: keyOf(j[0]), size: z }, r)); process.stdout.write("."); if (out) fs.writeFileSync(out, JSON.stringify(rows)); }); } finally { B.close(); } };
  try { await Promise.all(Array.from({ length: Math.min(3, +val("--jobs", 2)) }, run)); } finally { if (srv) srv.proc.kill(); }
  done = true; print(rows); { const s = slow(rows); if (s) console.log(s); } console.log(`花了 ${Math.round((Date.now() - t0) / 1000)} 秒${fast ? `（--fast：重開網頁確認 ${rows.filter(r => r.again).length} 格）` : ""}`); if (rows.length !== total) { console.log(`✗ 要量 ${total} 次，只量到 ${rows.length} 次`); process.exit(1); } process.exit(rows.some(r => r.error) ? 1 : 0);
}
// 有問題的算哪幾種（太小、兩層捲、字淡在 3 以上只印出來，不算沒過）。舊問題列在 ui_reach_known.json：照樣量、不擋；修好就刪。誰在修另外寫在同一支檔的「誰在修」，一個地方一行：換人只改一行（12-23：以前每一件都寫一次，賭場換人要改 33 行）
const STOP = { boom: "程式出錯", hit: "點不到", lost: "捲不到", float: "一打開就被浮鈕壓到", cut: "突出去", part: "點不全", hid: "字被蓋住", clash: "字疊字", thin: "字擠成一直排", turn: "換頁沒從頭看", faint: "字太淡", swipefail: "手機滑不動" }, FAINT = 2;
const KNOWN = path.join(__dirname, "ui_reach_known.json");
const readKnown = (f = KNOWN) => { try { return JSON.parse(fs.readFileSync(f, "utf8")).known || {}; } catch (e) { return {}; } };
const readWho = (f = KNOWN) => { try { return JSON.parse(fs.readFileSync(f, "utf8")).誰在修 || {}; } catch (e) { return {}; } };
// 這件誰在修：畫面名字開頭對得上的裡面，取最長的那一行
const whoFix = (key, who = readWho()) => who[Object.keys(who).filter(k => key.startsWith(k)).sort((a, b) => b.length - a.length)[0]] || "";
// 回 { fresh 新的, old 舊的, gone 這次量不到、可以從清單刪的 }。數字換成 N：畫面上的數字會變
function judgeRows(rows, known = readKnown()) {
  const all = new Map(), n = s => String(s).split(/ ← | 只露出 /)[0].replace(/\d[\d,.]*/g, "N").replace(/(button\.og-bk[\w.-]*)「[^」]*」/, "$1「書名」"); // 只認「哪個東西」：被誰蓋住、露出幾成會隨資料變；書名每週都換（12-24），書架上的書算同一件
  for (const r of rows) for (const [k, t] of Object.entries(STOP)) for (const x of r[k] || []) { if (k === "faint" && x.con >= FAINT) continue; const key = `${r.id}｜${t}｜${n(k === "faint" ? x.el : x)}`; if (!all.has(key)) all.set(key, Object.assign(new Set(), { eg: String(k === "faint" ? `${x.el} 對比 ${x.con}` : x) })); all.get(key).add(r.size); }
  const ran = new Set(rows.filter(r => !r.error).map(r => r.id)), whole = new Set([...ran].filter(id => Object.keys(SIZES).every(z => rows.some(r => r.id === id && r.size === z && !r.error))));
  const list = [...all].map(([key, z]) => ({ key, eg: z.eg, sizes: [...z] }));
  // 值的開頭寫「只有 d820：」：只有那種大小算舊的，別的大小出現照樣擋（12-25）
  const isOld = x => { const v = known[x.key], m = v && /^只有 ([\w、]+)：/.exec(v); return !!v && (!m || x.sizes.every(z => m[1].split("、").includes(z))); };
  return { fresh: list.filter(x => !isOld(x)), old: list.filter(isOld), gone: Object.keys(known).filter(k => whole.has(k.split("｜")[0]) && !all.has(k)) };
}
// 哪幾個畫面最花時間（加總全部大小）：雲端分份的重量照這個填（cloud_check.cjs 的 heavy）
function slow(rows, n = 6) { const m = {}; for (const r of rows) if (r.ms) m[r.id] = (m[r.id] || 0) + r.ms; const l = Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, n); return l.length ? "最花時間：" + l.map(([id, t]) => `${id} ${Math.round(t / 1000)} 秒`).join("、") : ""; }
// 同壹件事在好幾個尺寸都有，只印壹行
function group(rows, k) { const m = new Map(); for (const r of rows) for (const t of r[k] || []) { const key = r.id + "｜" + t; if (!m.has(key)) m.set(key, []); m.get(key).push(r.size); } return [...m]; }
function print(rows) {
  const N = { boom: "程式出錯", hit: "點不到", lost: "捲不到", float: "一打開就被浮鈕壓到", cut: "突出去", part: "點不全", hid: "字被蓋住", clash: "字疊字", thin: "字擠成一直排", turn: "換頁沒從頭看", tiny: "太小", nest: "兩層捲", swipefail: "手機滑不動" };
  console.log(`\n量了 ${rows.length} 次、${rows.reduce((n, r) => n + (r.n || 0), 0)} 個能按的東西`);
  const wide = new Map(); for (const r of rows) if (r.w && r.size) { if (!wide.has(r.size)) wide.set(r.size, new Set()); wide.get(r.size).add(r.w); } console.log("排版寬：" + [...wide].map(([z, w]) => `${z} ${[...w].join("、")}`).join("｜") + "（平板直拿 t820 要是 600，照手機的排法）");
  for (const k of Object.keys(N)) { const g = group(rows, k); console.log(`\n${N[k]}：${g.length} 件`); for (const [t, z] of g) console.log(`   ${t}（${z.join("、")}）`); }
  // 字太淡：同一件字只印一行，取最淡的那次。不到 3 的一件一件印，3 到標準之間的只說幾件
  const dim = new Map(); for (const r of rows) for (const f of r.faint || []) { const key = r.id + "｜" + f.el, o = dim.get(key) || { con: 99, z: [] }; o.con = Math.min(o.con, f.con); o.z.push(r.size); dim.set(key, o); }
  const low = [...dim].filter(([, o]) => o.con < 3).sort((x, y) => x[1].con - y[1].con); console.log(`\n字太淡（對比不到 3）：${low.length} 件，另外 ${dim.size - low.length} 件在 3 到 4.5 之間`); for (const [t, o] of low) console.log(`   ${t} 對比 ${o.con}（${[...new Set(o.z)].join("、")}）`);
  const redo = rows.filter(r => r.redo && !r.error); if (redo.length) console.log(`\n重開一次才畫出來：${redo.map(r => r.id + " " + r.size).join("、")}（常常是同一個畫面就要查）`);
  const lf = rows.filter(r => r.left); if (lf.length) console.log(`   還有 ${lf.reduce((n, r) => n + r.left, 0)} 段可疑的字來不及確認：${lf.map(r => r.id + " " + r.size).join("、").slice(0, 300)}`);
  const h = rows.filter(r => r.hscroll > 1); console.log(`\n橫向跑掉：${h.length} 次`); for (const r of h) console.log(`   ${r.id} ${r.size} 多 ${r.hscroll}px`);
  for (const r of rows.filter(x => x.error)) console.log(`   出錯 ${r.id} ${r.size}：${r.error}`);
  const j = judgeRows(rows); if (j.old.length) { const w = readWho(), c = {}; for (const x of j.old) { const k = whoFix(x.key, w) || "不用修"; c[k] = (c[k] || 0) + 1; } console.log(`\n上面有 ${j.old.length} 件是舊的，不擋（ui_reach_known.json）：${Object.entries(c).map(([k, n]) => `${k} ${n}`).join("、")}`); }
  for (const l of SW.lines(rows)) console.log(l);
  if (j.gone.length) console.log(`✓ 這幾件量不到了，修好就從 ui_reach_known.json 刪掉：\n   ${j.gone.join("\n   ")}`);
  console.log(j.fresh.length ? `\n✗ 新的 ${j.fresh.length} 件，要處理：\n   ${j.fresh.map(x => `${x.key.split("｜").slice(0, 2).join("｜")}｜${x.eg}（${x.sizes.join("、")}）`).join("\n   ")}` : "\n沒有新的問題");
}
module.exports = { clipOf, soon, sameKind, look, keyOf, slow, twice, judgeRows, KNOWN, whoFix, STOP, turned, SIZES, SCREENS, SAME, PROBE, group, print };
if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
