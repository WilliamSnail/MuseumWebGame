// 畫面版面自動檢查（npm run ui:check，11-20，翊文：「把約束寫進程式碼，不是文件」）。
// 起 dev server，用無頭 Edge／Chrome 打開主要畫面（網址 #畫面 的假資料，自動靜音），各用手機 375×740 和電腦 1440×960（翊文的 2160×1440 螢幕開 150%）看：
//   1. 超出視窗的元素：右邊超過視窗寬（或左邊 < 0），而且外面沒有可以橫向捲動／切掉它的容器（只報「源頭」，不報它底下跟著超出的子孫）。頁面本身出現橫向捲軸也報。
//   2. 被切掉的按鈕：可見的寬或高 < 實際的 80%（被 overflow:hidden 的容器切掉、被視窗左右邊切掉）。
//      股票的代號（.bank-code）也用同壹套量：被切掉、被省略就報（12-22 翊文：「美股的代號在新界面看不到了」）。別的壹定要看得到的字，加進 MEASURE 的 MUST。
//   3. 字被擠成直排：按鈕或標題的字壹行只有 1～1.3 個字（至少 3 個字、至少 3 行）。
//   4. 字被疊住：標籤、標題跟同壹層的兄弟元素重疊超過自己的 30%（11-29 手機書架名牌壓書背）。
//   5. 按鈕太高：只有壹排字的按鈕、輸入框超過 TALL_MAX（12-10 翊文：「過多的高度能夠自己避免嗎」；目前只量銀行）。
// 要登入才看得到的畫面（銀行、餐車、拍賣…）這裡看不到：會在報告裡列出「跳過」，用 docs/操作/本機模擬器實測.md 的方法另外看。
// 改畫面的人上線前一定要跑（AGENTS.md）。還沒放進 npm test 和 CI（要瀏覽器、太慢）。
// 用法：npm run ui:check [-- --screens lobby,today --sizes phone,desktop --url http://localhost:5173 --shots 資料夾 --wait 3500 --js "先在頁面跑的 JS" --json]
//   --url：已經有 dev server 就給網址（會印警告、而且比對它是不是這個資料夾起的，不是就停；不然自己找空的埠起一個，結束時關掉；--port 可指定埠）。--shots：每個畫面存壹張 PNG（看報告的位置用）。
//   有新問題 exit 1；「跳過」和舊問題（tools/check/ui_check_known.json，規矩寫在那份的「說明」）不算。--all：舊問題也印。
const fs = require("fs"), path = require("path"), os = require("os");
const { spawn, cdpClose, cdpPage, guardBrowser } = require("../dev/child.cjs");
const ROOT = path.join(__dirname, "..", "..");
const KNOWN_FILE = path.join(__dirname, "ui_check_known.json");

// 畫面清單：id 是網址 # 後面那串（docs/規則/架構.md 第 3 節）。needLogin 的只列出來不測。
const SCREENS = [
  { id: "lobby", name: "大廳" },
  { id: "today", name: "今日特展／任務板" },
  { id: "tasks:full", name: "每日任務（假資料）" },
  { id: "gallery", name: "畫廊" },
  { id: "origin", name: "圖書館・書桌" },
  { id: "origin:case", name: "圖書館・書櫃" },
  { id: "origin:log", name: "圖書館・紀錄" },
  { id: "origin:weekly", name: "圖書館・書櫃的每週" }, // 11-29：第 8 本被擠到下壹層、手機名牌壓書背，都在這頁
  { id: "origin:map", name: "圖書館・館外地圖" }, // 12-22 重畫
  { id: "origin:map:miss", has: "不是這裡", name: "圖書館・館外地圖，找哪裡變了點錯一個" }, // 12-24
  { id: "origin:map:who", has: "在館裡做事的人", name: "圖書館・館外地圖，點開館看誰在這裡（人最多）" }, // 12-25
  { id: "workshop", name: "手作坊" },
  { id: "workshop:hats5", named: "少見的樣子，改到帽子時點名量", name: "手作坊：限定的帽子大多還沒拿到（假資料）" }, { id: "reveal:legend", named: "少見的樣子，改到帽子時點名量", name: "揭曉：做到傳說級，有「換帽子」（假資料）" },
  { id: "hats:news", name: "帽子打開那天的說明卡" }, { id: "hats", name: "帽子的共用零件（假資料）" }, // 12-24 ui_hat.js；換帽子的視窗接進圖鑑以後，用圖鑑的那個量
  { id: "fusion2", name: "融合台" }, { id: "fusion", name: "融合台：空的" }, { id: "fusion:pick", name: "融合台：挑爸爸" },
  { id: "pillow", name: "抱枕" },
  { id: "hall", name: "展廳" }, { id: "hall:theme", name: "展廳：掛起主題" }, { id: "hall:week", name: "展廳：本週特展" }, { id: "hall:pick", name: "展廳：挑收藏的大格子" }, { id: "hall:gift", name: "送佩佩" }, { id: "hall:report", name: "展廳：牆上的探險報告" }, { id: "commission", name: "委託櫃台" }, { id: "commission:pick", name: "委託：挑壹隻交" }, { id: "hall:friend", name: "展廳：館友的（假資料）" }, { id: "hall:deco", name: "展廳：換上寶箱展台和花畫框", named: true }, { id: "hall:deco:low", name: "展廳：寶箱展台上矮的四種", named: true }, { id: "hall:deco:silver:open", name: "展廳：換裝飾的小窗", named: true }, { id: "hall:friend:gold", name: "展廳：館友換上寶箱展台", named: true }, // 12-23 重排
  { id: "codex", name: "圖鑑" }, { id: "codex:foil", name: "圖鑑：閃卡" }, { id: "codex:foil:超稀有:大", name: "圖鑑：打開大的閃卡" }, { id: "codex:forbidden", name: "圖鑑：禁忌・突變" },
  { id: "office", name: "館長室" },
  { id: "office:upgrades", name: "館長室：升級" },
  { id: "lobby:pet", name: "大廳：打字的畫面（還沒打）" }, { id: "lobby:petask", name: "大廳：打字的框" }, { id: "lobby:petdone", name: "大廳：打字的畫面（打好了）" }, { id: "lobby:petend", name: "大廳：打好以後的句子" }, { id: "crate", name: "地下重造：木箱（決定 0207）" }, { id: "crate:pick", name: "地下重造：選隊員" }, { id: "crate:findpick", named: "改到道具時點名量", name: "地下重造：選道具，有收著的那壹排" }, { id: "crate:finds", named: "改到道具時點名量", name: "地下重造：道具匣，有收著的" }, { id: "crate:finds:glove", named: "改到道具時點名量", name: "地下重造：收著的道具，選好誰、再選哪壹格" }, { id: "crate:finds:torch", named: "改到道具時點名量", name: "地下重造：收著的道具，用過第二種以後" }, { id: "crate:finds:bell", named: "改到道具時點名量", name: "地下重造：收著的道具，用過第三種以後" }, { id: "crate:hats", name: "地下：帽子給的招" }, { id: "crate:dark", name: "地下：隊員站在暗處" }, { id: "crate:dark:long", named: true, name: "地下：招式鈕的說明很長" }, { id: "crate:hatsyou", name: "地下：帽子幫你的檢定" }, { id: "crate:hatsfirst", name: "地下：帽子幫你檢定（第 1 回合）" }, { id: "crate:hatsroll", name: "地下：重擲的骰子牌" }, { id: "crate:hatspink", name: "地下：帽子讓你推多幾點" }, { id: "crate:hatsdull", name: "地下：不用按的帽子壞了" }, { id: "crate:asked", name: "地下首頁：邀請中的位子" }, { id: "crate:hatsbroke", name: "地下：帽子壞了" }, { id: "crate:hatson", name: "地下：帽子不用按的本事" }, { id: "crate:caps", name: "地下重造：選隊員（九頂鴨舌帽）" }, { id: "crate:hold", name: "地下重造：場上有人拿著東西" }, { id: "crate:know", name: "地下重造：剛看懂牠" }, { id: "crate:last", name: "地下重造：做完還有效的" }, { id: "crate:frame", name: "地下重造：把牠撞到空畫框前面" }, { id: "crate:lend", name: "地下重造：借館友的佩佩" }, { id: "crate:lent", name: "地下重造：借了壹隻" }, { id: "crate:lentgo", name: "地下重造：帶著借來的進場" }, { id: "crate:been", name: "地下重造：木箱，過過幾種過法" }, { id: "crate:board", name: "地下重造：B1 那場" }, { id: "bundle", name: "拆布包：還沒拆" },
  { id: "lobbypaper", named: "還沒給玩家看，改到大廳時點名量", name: "大廳：地上的小圖" }, { id: "lobbypaper:on", named: "還沒給玩家看，改到大廳時點名量", name: "大廳：小圖打開" }, { id: "lobbypaper:all", named: "還沒給玩家看，改到大廳時點名量", name: "大廳：牆角的小東西都在（假資料）" },
  { id: "cellarlock", name: "地下：入口牆上的星盤鎖和銅門" }, // 1/4 才給玩家看
  { id: "cellarlock:lock", name: "地下：星盤鎖" }, // 12-18 重做，1/4 才給玩家看（#cellarlock 是開發用的預覽）
  { id: "cellarlock:door3", name: "地下：銅門（三張紙片）" },
  { id: "shop", name: "兌換所" },
  { id: "signin", name: "簽到卡" },
  { id: "calendar", name: "簽到日曆" },
  { id: "pass", name: "館友證" }, { id: "pass:caps", name: "館友證：九頂鴨舌帽做到一半" }, { id: "pass:capsall", name: "館友證：九頂鴨舌帽都拿到" }, { id: "pass:hats", name: "館友證：背包的帽子（假資料）" }, { id: "pass:hats0", named: "少見的樣子，改到帽子時點名量", name: "館友證：背包沒有帽子（假資料）" }, { id: "pass:hatsmany", named: "少見的樣子，改到帽子時點名量", name: "館友證：背包很多頂帽子（假資料）" }, { id: "pass:hatsclasp", named: "少見的樣子，改到帽子時點名量", name: "館友證：背包沒有帽布只剩帽扣（假資料）" }, { id: "crate:wornout", name: "地下：走完結算，有帽子壞了（假資料）" }, { id: "crate:rules", name: "地下：牆上的卷軸打開" }, { id: "reveal:hatout", named: "少見的樣子，改到帽子時點名量", name: "手作坊：做完，帽子磨到 0%" }, { id: "crate:wornlast", named: "少見的樣子，改到帽子時點名量", name: "地下：走完結算，鴨舌帽的最後壹次用掉了（假資料）" },
  { id: "title", name: "標題" },
  // has：名字指到某一頁裡的分頁、狀態時，畫面上一定要有的字。沒有就是量到別頁了（12-24：現貨換匯一直量到槓桿頁）
  // 賭場、銀行要登入：用假伺服器（web/src/core/mock_net.js，網址 #畫面 就會裝，不用登入、不用模擬器），畫面是錄下來的伺服器回應
  { id: "casino", name: "賭場：牌桌（假伺服器）" },
  { id: "casino:轉盤", name: "賭場：轉盤（假伺服器）" },
  { id: "casino:德州", q: "mock&holdem=full", name: "賭場：德州坐滿、輪到自己（假伺服器）" }, // ui:reach 量的在 ui_states.cjs（每個樣子都有）
  { id: "casino:餐車", name: "賭場：餐車（假伺服器）" },
  { id: "casino:大禮包", name: "賭場：大禮包（假伺服器）" },
  { id: "casino:拚經濟", name: "賭場：拚經濟（假伺服器）" },
  { id: "casino:我的", name: "賭場：我的（假伺服器）" },
  { id: "bank:首頁", name: "銀行：投資首頁（假資料）" }, { id: "bank:財報", name: "銀行：財報（假伺服器）" },
  { id: "bank:金流", name: "銀行：金流帳本（假伺服器）" },
  { id: "bank:經濟", name: "銀行：經濟流向圖（假伺服器）" },
  { id: "bank:股票", name: "銀行：股票（假伺服器）" },
  { id: "bank:外匯", name: "銀行：外匯（假伺服器）" },
  { id: "bank:股票:sell", has: "全賣", name: "銀行：賣美股、平美金槓桿，選換回籌碼或留美金（假伺服器）" },
  { id: "bank:外資帳戶", has: "現在換匯", name: "銀行：外資帳戶（假伺服器）" },
  { id: "bank:外匯:pos", q: "fxa=big", has: "維持率", name: "銀行：外匯頁（部位）最上面指到外資帳戶的壹大筆美金（假伺服器）" },
  { id: "bank:股票:us", q: "fxa=quiet", has: "用籌碼付", name: "銀行：用籌碼買美股、匯率沒有新報價（假伺服器，決定 0188）" },
  { id: "bank:外匯:spot", q: "fxa=quiet", has: "現在換匯", name: "銀行：現貨換匯、匯率沒有新報價（假伺服器，決定 0188）" },
  { id: "bank:基金", name: "銀行：基金（假伺服器）" }, { id: "bank:基金:gone", q: "copy=lvonly", name: "銀行：基金，只剩做高、對方關掉了（假伺服器）" }, { id: "bank:基金:new", q: "copy=none", name: "銀行：基金，還沒買也沒開過（假伺服器）" },
  { id: "bank:股票:lead", has: "・總值", name: "銀行：帶單帳戶的股票（假伺服器）" },
  { id: "bank:外匯:lead", has: "・總值", name: "銀行：帶單帳戶的外匯（假伺服器）" },
  { id: "bank:存款", name: "銀行：存款（假伺服器）" },
  { id: "bank:借款", name: "銀行：借款（假伺服器）" },
  { id: "bank:館債", name: "銀行：館債（假伺服器）" },
  // 全館投票（決定 0166）：q 是假伺服器的狀態（放在網址 # 前面，docs/操作/本機模擬器實測.md 第 0 節）
  { id: "lobby:vote", q: "mock&vote=open", name: "大廳：全館投票入口（假伺服器）" },
  { id: "today:vote", q: "mock&vote=open", name: "任務板：全館投票入口（假伺服器）" },
  { id: "pass:vote", q: "mock&vote=voted", name: "館友證：寫下的名字（假伺服器）" },
  { id: "vote:before", q: "mock&vote=before", name: "投票：預告（假伺服器）" },
  { id: "vote:open", q: "mock&vote=open", name: "投票：還沒投（假伺服器）" },
  { id: "vote:write", q: "mock&vote=open", name: "投票：寫下名字（假伺服器）" },
  { id: "vote:long", q: "mock&vote=open", name: "投票：名字太長（假伺服器）" },
  { id: "vote:confirm", q: "mock&vote=open", has: "寫進帳裡？", name: "投票：確認框（假伺服器）" },
  { id: "vote:voted", q: "mock&vote=voted", name: "投票：投過、還能改（假伺服器）" },
  { id: "vote:edit", q: "mock&vote=voted", name: "投票：改票（假伺服器）" },
  { id: "vote:editconfirm", q: "mock&vote=voted", has: "確定改票？", name: "投票：改票確認框（假伺服器）" },
  { id: "vote:locked", q: "mock&vote=locked", name: "投票：鎖住（假伺服器）" },
  { id: "vote:counting", q: "mock&vote=counting", name: "投票：等公布（假伺服器）" },
  { id: "vote:result", q: "mock&vote=result", name: "投票：結果（假伺服器）" },
  { id: "vote:history", q: "mock&vote=result", name: "投票：館史（假伺服器）" },
  { id: "vote:history:empty", q: "mock&vote=open", name: "投票：館史空的（假伺服器）" },
  { id: "vote:send", q: "mock&vote=open&votewhy=badName", name: "投票：被擋下來（假伺服器）" },
  { id: "vote:send:net", q: "mock&vote=open&votewhy=net", name: "投票：送出斷線（假伺服器）" },
  { id: "vote:peek:netpeek", q: "mock&vote=open&votewhy=netpeek", name: "投票：連不上（假伺服器）" },
  { id: "vote:write:lowsan", q: "mock&vote=open", name: "投票：理智低（假伺服器）" },
];
// 手機上「最重要」的畫面（翊文 11-22）：能按的東西短邊至少這麼多 px（目標 44，量到 40 以下才報）
const TAP_SCREENS = /^(today|tasks|pass|calendar|vote)/, TAP_MIN = 40, HEAD_MAX = 0.3; // 標題列（含回大廳、按鈕）下緣不超過手機畫面高度的 30%（含最上面的狀態列約 60px）
// 只有壹排字的按鈕、輸入框的高度上限（12-10 翊文：「過多的高度能夠自己避免嗎」）。主要大鈕 40，留 2px 誤差。TALL_SCREENS 裡的畫面才量，別的畫面整理過再加進來
const TALL_SCREENS = /^bank/, TALL_MAX = 42, TALL_MAIN = 52; // 主要按鈕（.main-act）可以到 52（翊文 12-24：重點要大），別的照 42
const SIZES = { phone: { w: 375, h: 740, mobile: true, dpr: 2 }, desktop: { w: 1440, h: 960, mobile: false, dpr: 1.5 }, small: { w: 360, h: 640, mobile: true, dpr: 2 }, laptop: { w: 1366, h: 650, mobile: false, dpr: 1.5 } }; // 後兩個是矮的（12-23）：自己電腦上不寫 --sizes 只量前兩個，GitHub 上四個都量

// ---------- 在頁面裡跑的量測（回傳壹個 JSON） ----------
// 寫成字串是為了丟進 Runtime.evaluate；不能用外面的變數。
const MEASURE = `(() => {
  const vw = window.__W, vh = window.__H, /* 手機模擬時內容壹超出，innerWidth 會跟著變大，所以用我們設定的寬 */ out = { over: [], clipped: [], vertical: [], small: [], head: null, rowh: [], tabwrap: [], firstTop: null, tiny: {}, hscroll: false, texts: document.body.innerText.length };
  const cs = e => getComputedStyle(e);
  const shown = e => { const s = cs(e); if (s.display === "none" || s.visibility === "hidden" || +s.opacity === 0) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const hiddenChain = e => { for (let x = e; x && x !== document.body; x = x.parentElement) { const s = cs(x); if (s.display === "none" || s.visibility === "hidden" || +s.opacity === 0) return true; } return false; };
  const label = e => { const c = typeof e.className === "string" ? e.className.trim().split(/\\s+/).slice(0, 3).join(".") : ""; const t = (e.innerText || e.getAttribute("aria-label") || e.title || "").replace(/\\s+/g, " ").trim().slice(0, 14); return e.tagName.toLowerCase() + (e.id ? "#" + e.id : "") + (c ? "." + c : "") + (t ? "「" + t + "」" : ""); };
  const clipsX = s => s.overflowX !== "visible", clipsAny = s => s.overflowX !== "visible" || s.overflowY !== "visible";
  // 外面有沒有東西把它「接住」：祖先 overflow 不是 visible，而且祖先自己在視窗裡
  const caught = e => { for (let p = e.parentElement; p && p !== document.documentElement; p = p.parentElement) { const s = cs(p); if (p === document.body) { return false; } if (clipsX(s)) { const r = p.getBoundingClientRect(); if (r.right <= vw + 1 && r.left >= -1) return true; } if (s.position === "fixed") return false; } return false; };
  const all = [...document.body.querySelectorAll("*")].filter(e => !/^(script|style|link|meta|head|svg|path|g|defs|use|circle|rect|ellipse|line|polyline|polygon|filter|fe\\w+|lineargradient|radialgradient|stop|clippath|mask|symbol|animate\\w*|title|desc|tspan|text)$/i.test(e.tagName) && !e.closest("svg"));
  // 1. 超出視窗：只報源頭
  const overflowing = new Set();
  for (const e of all) {
    if (!shown(e) || hiddenChain(e)) continue;
    const r = e.getBoundingClientRect();
    if (r.right > vw + 1 || r.left < -1) { if (e.closest("[aria-hidden=true]")) continue; if (!caught(e)) overflowing.add(e); }
  }
  for (const e of overflowing) {
    let childOf = false; for (let p = e.parentElement; p; p = p.parentElement) if (overflowing.has(p)) { childOf = true; break; }
    if (childOf) continue;
    const r = e.getBoundingClientRect(), s = cs(e);
    out.over.push({ el: label(e), right: Math.round(r.right), left: Math.round(r.left), w: Math.round(r.width), fixed: s.position === "fixed" || s.position === "absolute" });
  }
  const se = document.scrollingElement; out.hscroll = se.scrollWidth > vw + 1; out.scrollW = se.scrollWidth;
  // 2. 按鈕被切
  const MUST = ".bank-code";
  const btns = all.filter(e => e.matches("button, .btn, [role=button], a.btn, input[type=button], input[type=submit], " + MUST) && shown(e) && !hiddenChain(e) && !e.disabled);
  for (const b of btns) {
    if (b.closest(".l2-hl, [class*=marquee], [class*=ticker]")) continue; // 跑馬燈裡本來就在移動、會被切
    const r = b.getBoundingClientRect(); if (r.width < 4 || r.height < 4) continue;
    let L = r.left, R = r.right, T = r.top, B = r.bottom, xFree = false, yFree = false; // 外面有可以捲的容器，捲過去就看得到，不算被切
    for (let p = b.parentElement; p && p !== document.documentElement; p = p.parentElement) {
      const s = cs(p); if (s.overflowX === "visible" && s.overflowY === "visible") { if (s.position === "fixed") break; continue; }
      const pr = p.getBoundingClientRect();
      const scrollX = s.overflowX === "auto" || s.overflowX === "scroll", scrollY = s.overflowY === "auto" || s.overflowY === "scroll";
      if (!xFree) { if (scrollX) xFree = true; else if (s.overflowX !== "visible") { L = Math.max(L, pr.left); R = Math.min(R, pr.right); } }
      if (!yFree) { if (scrollY) yFree = true; else if (s.overflowY !== "visible") { T = Math.max(T, pr.top); B = Math.min(B, pr.bottom); } }
      if (s.position === "fixed") break;
    }
    if (!xFree) { L = Math.max(L, 0); R = Math.min(R, vw); } // 沒有捲動容器：視窗左右也是邊界（上下可以捲，不算）
    const vwid = Math.max(0, R - L), vhei = Math.max(0, B - T);
    if (vwid < r.width * 0.8 || vhei < r.height * 0.8) out.clipped.push({ el: label(b), must: b.matches(MUST), w: Math.round(r.width), h: Math.round(r.height), vw: Math.round(vwid), vh: Math.round(vhei) });
  }
  // 2b. 點擊面積太小（11-22 翊文：「基本上手機版最重要就是任務板跟館友證」；原則在 docs/規則/介面設計原則.md 第七節）：只在手機看任務板、館友證、簽到日曆（window.__TAP），能按的東西短邊要 ≥ __TAP_MIN px
  const layers = [...document.querySelectorAll(".nb-layer, .mini-layer")], seenTap = new Set(); // 有蓋層（館友證、任務板是視窗）就只量最上面那層，底下的大廳不算；提示小卡（toast）、狀態列不算
  if (window.__TAP) for (const b of btns) {
    const r = b.getBoundingClientRect(); if (r.width < 4 || r.height < 4) continue;
    if (b.closest("[aria-hidden=true], .fx-toast, .status-bar, #status")) continue;
    if (layers.length && !layers[layers.length - 1].contains(b)) continue;
    const key = label(b) + Math.round(r.width) + "x" + Math.round(r.height); if (seenTap.has(key)) continue; seenTap.add(key); // 同樣的只報壹次
    if (Math.min(r.width, r.height) < window.__TAP_MIN) out.small.push({ el: label(b), w: Math.round(r.width), h: Math.round(r.height) });
  }
  // 3. 直排：按鈕、標題壹行只有 1 個字
  const heads = all.filter(e => e.matches("button, .btn, [role=button], h1, h2, h3, h4, h5, h6, [class*=title], [class*=-head], .nb-title, b") && shown(e) && !hiddenChain(e));
  for (const e of heads) {
    // 只看「壹段文字」自己排成幾行（不把圖示、徽章這些旁邊的方塊算進去）：壹段 ≥3 個字、排 ≥3 行、平均壹行 ≤1.3 個字才算直排
    const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); let n, bad = null;
    while ((n = w.nextNode())) {
      const chars = [...n.nodeValue.replace(/\\s+/g, "")].length; if (chars < 3) continue;
      let ear = 0; for (let p = n.parentElement; p && p !== e.parentElement; p = p.parentElement) if (p.offsetWidth <= 2 && getComputedStyle(p).overflow === "hidden") ear = 1; if (ear) continue; // 只給報讀軟體聽的字（縮成 1px），看不到
      const range = document.createRange(); range.selectNodeContents(n);
      const lines = new Set([...range.getClientRects()].filter(q => q.width > 0 && q.height > 0).map(q => Math.round(q.top / 4))).size;
      if (lines >= 3 && chars / lines <= 1.3) { bad = { chars, lines }; break; }
    }
    if (bad) out.vertical.push({ el: label(e), chars: bad.chars, lines: bad.lines });
  }
  // 4. 字被疊住（11-29：手機書架的名牌壓在書背上）：標籤、標題跟同壹層的兄弟元素重疊超過自己的 30%
  out.overlap = [];
  const tags = all.filter(e => e.matches("[class*=label], [class*=title], h1, h2, h3, h4") && shown(e) && !hiddenChain(e) && (e.innerText || "").trim().length >= 2 && !e.closest("[aria-hidden=true], .fx-toast"));
  const seenOv = new Set();
  for (const e of tags) {
    const a = e.getBoundingClientRect(), area = a.width * a.height; if (area < 40) continue;
    for (const s of e.parentElement ? [...e.parentElement.children] : []) {
      if (s === e || s.contains(e) || e.contains(s) || !shown(s) || hiddenChain(s) || s.matches("[aria-hidden=true]") || cs(s).pointerEvents === "none") continue;
      const b = s.getBoundingClientRect();
      const ix = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)), iy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
      if (ix * iy > area * 0.3) { const k = label(e) + "|" + label(s); if (!seenOv.has(k)) { seenOv.add(k); out.overlap.push({ el: label(e), by: label(s), pct: Math.round(ix * iy / area * 100) }); } break; }
    }
  }
  // 4. 標題列太高（12-07 銀行手機標題列五排，翊文：「這不覺得非常混亂嗎」）：手機上 .room-head 下緣超過畫面高度 HEAD_MAX 就報
  // 5. 同一排的按鈕要一樣高（介面設計原則「按鈕」，12-07）：同一個父層、頂邊差不到 4px 的按鈕，高度差超過 6px 就報
  const seenRow = new Set();
  for (const p of new Set(btns.map(b => b.parentElement).filter(Boolean))) {
    if (hiddenChain(p) || p.closest("[aria-hidden=true], .fx-toast, .status-bar, #status, .l2-map, .map-paper")) continue; // 大廳地圖、館外地圖的點本來就大小不一
    // 疊在角落的小鈕（絕對定位，例如換下來的 ✕）不算同一排（12-22）
    const kids = [...p.children].filter(c => btns.includes(c) && shown(c) && getComputedStyle(c).position !== "absolute").map(c => ({ c, r: c.getBoundingClientRect() })).filter(x => x.r.height > 4);
    const rows = []; for (const k of kids) { const row = rows.find(r => Math.abs(r.top - k.r.top) < 4); if (row) row.list.push(k); else rows.push({ top: k.r.top, list: [k] }); }
    for (const row of rows) {
      if (row.list.length < 2) continue;
      const hs = row.list.map(x => Math.round(x.r.height)), lo = Math.min(...hs), hi = Math.max(...hs);
      if (hi - lo > 6) { const key = label(p) + hs.join(","); if (!seenRow.has(key)) { seenRow.add(key); out.rowh.push({ el: label(p), hs: hs.join("／") }); } }
    }
  }
  // 6. 頁籤和切換鈕只能一排（NN/g Tabs, Used Right）：頁籤列的按鈕排成兩排（又不能橫向捲）就報
  for (const p of window.__TABS ? document.querySelectorAll("[role=tablist], .bank-tabs, .bank-segs, .tabs, .seg") : []) {
    if (!shown(p) || hiddenChain(p) || getComputedStyle(p).flexDirection === "column") continue; // 直排的側欄（銀行電腦版 12-10）本來就是壹顆壹排
    const ks = [...p.children].filter(c => shown(c) && /^(button|a)$/i.test(c.tagName)); if (ks.length < 2) continue;
    const tops = ks.map(c => c.getBoundingClientRect().top), hmin = Math.min(...ks.map(c => c.getBoundingClientRect().height));
    if (Math.max(...tops) - Math.min(...tops) > hmin * 0.6 && p.scrollWidth <= p.clientWidth + 1) out.tabwrap.push({ el: label(p), n: ks.length });
  }
  // 7. 資訊用（不報問題）：第一塊內容的上緣在哪裡、前面幾排按鈕（手機）；電腦上 13px 以下的字有哪些（12-07 八題取捨第 5、8 題）
  { const sc = document.querySelector(".screen");
    if (sc) {
      const cand = [...sc.querySelectorAll("*")].filter(e => shown(e) && !hiddenChain(e) && !e.closest(".room-head, .bank-tabs, .bank-lead-bar, .bank-segs, .rm, header, nav, .bank-ticker") && (r => r.width >= vw * 0.5 && r.height >= 60)(e.getBoundingClientRect()));
      const leaf = cand.filter(e => !cand.some(o => o !== e && e.contains(o)));
      if (leaf.length) { const top = Math.min(...leaf.map(e => e.getBoundingClientRect().top)); const ys = new Set(btns.filter(b => b.getBoundingClientRect().bottom <= top + 2 && !b.closest(".rm, .status-bar, #status, .tb-menu")).map(b => Math.round(b.getBoundingClientRect().top / 10))); out.firstTop = { top: Math.round(top), pct: Math.round(top / vh * 100), rows: ys.size }; }
    }
    if (vw >= 1000) for (const e of all) {
      if (!shown(e) || hiddenChain(e)) continue;
      if (![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
      const px = parseFloat(cs(e).fontSize); if (px >= 13) continue;
      const k = String(Math.round(px * 10) / 10), o = out.tiny[k] = out.tiny[k] || { n: 0, s: [] }; o.n++; const l = label(e); if (o.s.length < 4 && !o.s.includes(l)) o.s.push(l);
    }
  }
  if (window.__HEAD) { const hd = document.querySelector(".screen > .room-head, .room-head"); if (hd && shown(hd)) { const hb = hd.getBoundingClientRect(); if (hb.bottom > vh * window.__HEAD_MAX) out.head = { bottom: Math.round(hb.bottom), vh }; } }
  // 8a. 壹個面板只能有壹組主要按鈕（同壹排的算壹組），不然每顆都大就等於沒有重點（12-24）
  out.mains = [];
  { const g = new Map(); for (const e of all) { if (!e.matches(".main-act") || !e.closest(".screen") || !shown(e) || hiddenChain(e)) continue; const p = e.closest(".bank-sv, .bank-panel") || e.parentElement; if (!g.has(p)) g.set(p, new Set()); g.get(p).add(e.parentElement); } for (const [p, s] of g) if (s.size > 1) out.mains.push({ el: label(p), n: s.size }); }
  // 8b. 黏在底部的主要按鈕落在「往下還有」的淡出裡：字會灰灰的（12-24）
  out.faded = [];
  for (const e of all) {
    if (!e.matches(".main-act") || !e.closest(".screen") || !shown(e) || getComputedStyle(e).position !== "sticky") continue;
    const p = e.closest(".sy-more"); if (!p) continue;
    const m = getComputedStyle(p); if (((m.maskImage || m.webkitMaskImage || "none") !== "none") && e.getBoundingClientRect().bottom > p.getBoundingClientRect().bottom - 32) out.faded.push({ el: label(e) });
  }
  // 8. 只有壹排字的按鈕、輸入框太高（兩排字的卡片式按鈕不算）
  out.tall = [];
  if (window.__TALL) {
    const seenTall = new Set();
    for (const e of all) {
      if (!e.matches("button, [role=button], select, input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=range])") || !e.closest(".screen") || !shown(e) || hiddenChain(e) || e.closest("[aria-hidden=true], .fx-toast")) continue;
      const hh = Math.round(e.getBoundingClientRect().height); if (hh <= (e.classList.contains("main-act") ? window.__TALL_MAIN : window.__TALL_MAX)) continue;
      const rects = [...e.querySelectorAll("img, svg, canvas")].map(x => x.getBoundingClientRect());
      const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); let n;
      while ((n = w.nextNode())) { if (!n.nodeValue.trim()) continue; const range = document.createRange(); range.selectNodeContents(n); rects.push(...range.getClientRects()); }
      const boxes = rects.filter(r => r.width > 0 && r.height > 0);
      if (boxes.length > 1 && Math.max(...boxes.map(r => r.top)) >= Math.min(...boxes.map(r => r.bottom))) continue; // 排了兩層以上
      const key = label(e) + hh; if (!seenTall.has(key)) { seenTall.add(key); out.tall.push({ el: label(e), h: hh }); }
    }
  }
  return out;
})()`;

// 關掉第壹次進來跳的說明卡：按每個看得到的「知道了」
const DISMISS = `[...document.querySelectorAll('button')].filter(b => b.offsetParent && /^知道了$/.test(b.innerText.trim())).forEach(b => b.click())`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
function findBrowser() {
  const c = ["C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"];
  return c.find(x => fs.existsSync(x));
}
// 找一個沒人在聽的埠（自己問作業系統要）。11-22 美術統籌踩到：預設固定 5499，別的 session 的 dev server 剛好占著，ui:check 連過去量到別人的畫面
function freePort() {
  return new Promise((res, rej) => { const srv = require("net").createServer(); srv.unref(); srv.on("error", rej); srv.listen(0, "127.0.0.1", () => { const p = srv.address().port; srv.close(() => res(p)); }); });
}
// 這個網址上的 dev server 是不是從「這個資料夾」起的：把它回的 main.js 原始碼（?raw）跟這個資料夾的檔案比。回 true／false／null（連不上）
async function serverIsHere(url, root = ROOT) {
  try {
    const r = await fetch(url + "/src/core/main.js?raw");
    if (!r.ok) return false;
    const m = (await r.text()).match(/export default ("(?:[^"\\]|\\.)*")/);
    return !!m && JSON.parse(m[1]) === fs.readFileSync(path.join(root, "web", "src", "core", "main.js"), "utf8");
  } catch (e) { return null; }
}
async function startServer(port) {
  const url = `http://localhost:${port}`;
  const vite = path.join(ROOT, "node_modules", "vite", "bin", "vite.js");
  const proc = spawn(process.execPath, [vite, "--port", String(port), "--strictPort", "--host", "localhost"], { cwd: ROOT, stdio: "ignore" });
  for (let i = 0; i < 150; i++) {
    await sleep(300);
    if (proc.exitCode !== null) break; // 我們自己起的那個死了（埠被搶走）：不能再連，連到的會是別人的
    try { const r = await fetch(url + "/"); if (r.ok && proc.exitCode === null) { if ((await serverIsHere(url)) !== true) { proc.kill(); throw new Error(`埠 ${port} 回的不是這個資料夾（${ROOT}）的畫面，停下來，免得量到別人的`); } return { url, proc }; } } catch (e) { if (/回的不是這個資料夾/.test(e.message)) throw e; /* 還沒好 */ }
  }
  proc.kill(); throw new Error(`dev server 起不來（port ${port}）`);
}
// 開無頭瀏覽器只有這一份，新工具都用它（自己寫的不會排隊、也收不乾淨）。bars：露出捲軸（Windows 的捲軸佔 15px，會把版面擠歪）；extra：多的啟動參數
// 出錯的那句話＋在哪支檔的哪一行（只留自己的檔名）
const errText = x => { const t = String((x.exception || {}).description || x.text || "程式出錯").split("\n"), at = /\/([\w.-]+\.js)[^:]*:(\d+)/.exec(t.slice(1).join(" ")) || []; return t[0].slice(0, 140) + (at[1] ? `（${at[1]}:${at[2]}）` : ""); };
async function openBrowser(bars, extra = []) {
  const exe = findBrowser();
  if (!exe) throw new Error("找不到 Edge 或 Chrome");
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), "uichk_"));
  const br = spawn(exe, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${prof}`, "--mute-audio", "--no-first-run", ...(bars ? [] : ["--hide-scrollbars"]), ...(process.platform === "linux" ? ["--enable-unsafe-swiftshader"] : []), ...extra, "about:blank"], { stdio: "ignore" });
  const kill = guardBrowser(prof, br); // 不管怎麼結束都關乾淨（11-27）
  const page = await cdpPage(prof);
  if (!page) { kill(); throw new Error("瀏覽器 40 秒還沒開起來（電腦太忙？先看 npm run who）"); }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener("open", r, { once: true }));
  let id = 0, gone = false; const wait = new Map(), errs = [], hooks = [], asked = new Map(); // asked：送出去還沒回的是哪一個指令（卡住時印） // hooks：on() 登記的，瀏覽器送來的每一則都給（要聽主控台、時間軸的用）；errs：頁面自己的程式出錯（takeErrors 拿走就清空）
  // 瀏覽器半路關掉：還在等的都要報錯。不然程式沒事可等，會靜靜結束、還算成功
  ws.addEventListener("close", () => { gone = true; for (const r of wait.values()) r({ error: { message: "瀏覽器半路關掉了" } }); wait.clear(); });
  ws.addEventListener("message", m => { const d = JSON.parse(m.data); hooks.forEach(f => f(d)); if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } if (d.method === "Runtime.exceptionThrown") errs.push(errText(d.params.exceptionDetails)); });
  const send = (method, params = {}) => gone ? Promise.reject(new Error("瀏覽器已經關掉了")) : new Promise(r => { const n = ++id; wait.set(n, m => { asked.delete(n); r(m); }); asked.set(n, method + (params.expression ? ` ${params.expression.replace(/\s+/g, " ").slice(0, 60)}` : "")); ws.send(JSON.stringify({ id: n, method, params })); });
  const pending = () => [...asked.values()].join("、") || "沒有在等瀏覽器的指令";
  const evaluate = async code => { const r = await send("Runtime.evaluate", { expression: code, awaitPromise: true, returnByValue: true }); if (r.error) throw new Error(r.error.message); if (r.result && r.result.exceptionDetails) throw new Error((r.result.exceptionDetails.exception || {}).description || "JS 出錯"); return r.result.result.value; };
  const close = () => { cdpClose(ws); kill(); };
  await send("Page.enable"); await send("Runtime.enable");
  return { prof, send, evaluate, close, pending, on: f => { hooks.push(f); }, takeErrors: () => [...new Set(errs.splice(0))] };
}

// 等畫面真的開了：debug_boot.js 開好才有這個記號（要是開發版、網址有 #畫面）。12-23 任務板照到開場布幕，還說沒問題；照圖工具也照到還沒換過去的大廳
// 開一個畫面，等到畫出來。機器忙的時候偶爾整頁沒開起來（12-25，雲端紅過一次，同一版重跑就過）：重開一次，還是沒開才算沒過
async function openDrawn(B, url, wait, tries = 40, gap = 500) {
  for (let n = 0; n < 2; n++) {
    await B.send("Page.navigate", { url: "about:blank" }); await sleep(150);
    await B.send("Page.navigate", { url: n ? url.replace("uichk=", () => "again&uichk=") : url }); await sleep(wait);
    if (await waitDrawn(B, tries, gap)) return;
  }
  throw new Error("畫面沒有開，還停在開場（重開過一次）");
}
async function waitDrawn(B, tries = 40, gap = 500) {
  for (let i = 0; i < tries; i++) { if (await B.evaluate("document.documentElement.dataset.drawn === '1'")) return true; await sleep(gap); }
  return false;
}
// 地下走樓梯的過場（.crate-walk）蓋著整頁：收掉才能量。等過就回 true（剛收掉，東西還在動）；等不到丟錯，算沒過（12-25：機器慢，1920 寬報了六件假的「點不到」）
async function walkOff(evaluate, ms = 30000, gap = 200) {
  for (let t = 0; ; t += gap) { if (!await evaluate("!!document.querySelector('.crate-walk')")) return t > 0; if (t >= ms) throw new Error(`走樓梯的過場等了 ${ms / 1000} 秒還沒收，蓋著整頁，沒有量`); await sleep(gap); }
}
async function rightPage(evaluate, scr) {
  if (scr.has && !await evaluate(`document.body.innerText.includes(${JSON.stringify(scr.has)})`)) throw new Error(`量到的不是這一頁：${scr.id} 畫面上沒有「${scr.has}」`);
}
async function inspect(B, base, scr, size, opts) {
  const sz = SIZES[size];
  await B.send("Emulation.setDeviceMetricsOverride", { width: sz.w, height: sz.h, deviceScaleFactor: sz.dpr, mobile: sz.mobile });
  await B.send("Emulation.setTouchEmulationEnabled", { enabled: sz.mobile, maxTouchPoints: sz.mobile ? 5 : 0 });
  await openDrawn(B, `${base}/?uichk=${Date.now()}&taskbar${scr.q ? "&" + scr.q : ""}#${encodeURIComponent(scr.id)}`, opts.wait);
  await B.evaluate("document.body.classList.add('orient-skip')");
  if (/^(casino|bank|pass)/.test(scr.id)) { await B.evaluate(DISMISS); await sleep(600); await B.evaluate(DISMISS); await sleep(300); } // 假伺服器的賭場、銀行：第壹次進來的說明卡（「知道了」）先關掉，不然蓋住畫面量不到
  await sleep(400);
  await rightPage(B.evaluate, scr);
  if (opts.js) { await B.evaluate(opts.js); await sleep(500); } // --js：先跑壹段（測試檢查本身用，或先按開某個分頁）
  await B.evaluate(`window.__W = ${sz.w}; window.__H = ${sz.h}; window.__TAP = ${!!(sz.mobile && TAP_SCREENS.test(scr.id))}; window.__TAP_MIN = ${TAP_MIN}; window.__TABS = true; window.__HEAD = ${!!sz.mobile}; window.__HEAD_MAX = ${HEAD_MAX}; window.__TALL = ${TALL_SCREENS.test(scr.id)}; window.__TALL_MAX = ${TALL_MAX}; window.__TALL_MAIN = ${TALL_MAIN};`);
  let m = await B.evaluate(MEASURE);
  for (let t = 0; t < 2 && m.texts < 20; t++) { await sleep(3000); m = await B.evaluate(MEASURE); } // 慢壹點才畫出來的，再等
  const state = await B.evaluate(`({ room: (document.body.dataset && document.body.dataset.room) || "", login: !!document.querySelector(".login, .lg-card, [class*=login]") || /請先登入|需要登入|登入後/.test(document.body.innerText), title: document.title })`);
  if (opts.shots) { const s = await B.send("Page.captureScreenshot", { format: "png" }); fs.mkdirSync(opts.shots, { recursive: true }); fs.writeFileSync(path.join(opts.shots, `${(scr.id + (scr.q ? "_" + scr.q : "")).replace(/[:/=&]/g, "_")}_${size}.png`), Buffer.from(s.result.data, "base64")); }
  return { m, state };
}

// 一格一格量，每一格有時限：瀏覽器的指令一個不回就會永遠等（12-28：Homelab-testbed 停在立體棋盤十幾分鐘，整趟不結束）。
// 超過時限就換一個新的瀏覽器、同一格再量一次（12-28 抓到：離開立體棋盤時 Page.navigate 不回，換瀏覽器就量得到）。
// 兩次都超過的記成「沒測到」；連三格都沒測到就不量了。
async function eachCell(cells, open, look, limitMs) {
  const done = [], stuck = [], again = []; let B = await open(), row = 0;
  try {
    for (const c of cells) {
      if (row >= 3) { stuck.push(Object.assign({ at: "連三格超過時限，後面沒量" }, c)); continue; }
      for (let n = 0; n < 2; n++) {
        let t; const late = new Promise(r => { t = setTimeout(() => r("late"), limitMs); });
        const p = look(B, c).then(v => ({ v }), err => ({ err }));
        const got = await Promise.race([p, late]); clearTimeout(t);
        if (got !== "late") { row = 0; done.push(Object.assign({}, c, got.err ? { error: got.err.message } : got.v)); break; }
        const at = B.pending();
        B.close(); B = await open();
        if (n) { stuck.push(Object.assign({ at }, c)); row++; } else again.push(Object.assign({ at }, c));
      }
    }
  } finally { B.close(); }
  return { done, stuck, again };
}
async function main() {
  if (process.argv.includes("--help")) { console.log(fs.readFileSync(__filename, "utf8").split(/\r?\n(?!\/\/)/)[0]); return 0; } // 只印說明：以前打 --help 會真的開瀏覽器整套跑（12-23）
  { const bad = argIssue(process.argv.slice(2), SCREENS.map(s => s.id), Object.keys(SIZES)); if (bad) { console.log(bad); process.exit(1); } }
  { const h = require("../dev/heavy.cjs"); h.low(); h.waitTurn("版面檢查"); }
  const a = process.argv.slice(2), val = (k, d) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : d; };
  const want = val("--screens", "") ? val("--screens", "").split(",") : null, sizes = (val("--sizes", "phone,desktop")).split(",");
  const opts = { js: val("--js", null), wait: +val("--wait", 3500), shots: val("--shots", null) && path.resolve(val("--shots")), json: a.includes("--json") };
  const picked = SCREENS.filter(s => !want || want.includes(s.id));
  let srv = null, base = val("--url", null);
  if (!base) { srv = await startServer(+val("--port", 0) || await freePort()); base = srv.url; }
  else { // --url：接別人開的 server，量到的畫面不一定是這個資料夾的（11-22）
    console.log(`⚠ 用 --url ${base}：不是自己起的 server，量到的可能是別的資料夾、別的分支的畫面。`);
    const here = await serverIsHere(base);
    if (here === false) { console.log(`✗ 這個 server 回的 main.js 跟這個資料夾（${ROOT}）的不一樣，是別的資料夾起的。不用 --url（讓它自己起）就好。`); process.exit(1); }
    if (here === null) { console.log("✗ --url 連不上"); process.exit(1); }
    console.log("  （main.js 跟這個資料夾的一樣，繼續）");
  }
  const skipped = picked.filter(s => s.needLogin && !a.includes("--try-login"));
  const cells = picked.filter(s => !skipped.includes(s)).flatMap(scr => sizes.map(size => ({ scr, size })));
  const LIMIT = +(process.env.MUSEUM_UI_CELL_S || 180);
  let report, stuck, again;
  try {
    ({ done: report, stuck, again } = await eachCell(cells, openBrowser, async (B, c) => { const r = await inspect(B, base, c.scr, c.size, opts); if (!opts.json) process.stdout.write("."); return r; }, LIMIT * 1000));
  } finally { if (srv) srv.proc.kill(); }
  if (!opts.json) process.stdout.write("\n");
  // 重量過的照樣印出來，不藏起來
  if (!opts.json && again.length) console.log(`⚠ 卡住、換瀏覽器重量過的：${again.map(c => `${c.scr.id}@${c.size}（${c.at}）`).join("、")}`);
  const all = summarize(report), sp = splitKnown(all, readKnown(), report), problems = a.includes("--all") ? all : sp.fresh;
  if (opts.json) { console.log(JSON.stringify({ report, skipped: skipped.map(s => s.id), fresh: sp.fresh.map(problemKey), known: sp.old.map(problemKey), fixed: sp.fixed, stuck: stuck.map(c => c.scr.id + "@" + c.size) }, null, 1)); process.exit(sp.fresh.length || stuck.length ? 1 : 0); }
  print(report, skipped, problems, a.includes("--all") ? sp.old.length : 0, stuck.length);
  if (sp.old.length && !a.includes("--all")) console.log(`（另有 ${sp.old.length} 個舊問題，列在 tools/check/ui_check_known.json，不擋；要看加 --all）`);
  if (sp.fixed.length) console.log(`\n✓ 這幾個舊問題量不到了，修好就從 ui_check_known.json 刪掉：\n   ${sp.fixed.join("\n   ")}`);
  if (stuck.length) console.log(`\n✗ 沒測到 ${stuck.length} 格（超過 ${LIMIT} 秒沒量完），不能當成過了：\n   ${stuck.map(c => `${c.scr.id}@${c.size}（卡在：${c.at}）`).join("\n   ")}`);
  process.exit(sp.fresh.length || stuck.length ? 1 : 0);
}
// 舊問題的 key：元素取到第壹個「：」「（」「 被 」前面，數字換成 N（按鈕字「賣出 8 股」的股數會變）；「錯誤」「標題列太高」只認種類
const problemKey = p => `${p.r.scr.id}@${p.r.size}｜${p.kind}｜${/^(錯誤|標題列太高)$/.test(p.kind) ? "" : String(p.text).split(/：|（| 被 /)[0].replace(/\d[\d,.]*/g, "N")}`;
function readKnown(file = KNOWN_FILE) { try { return JSON.parse(fs.readFileSync(file, "utf8")).known || {}; } catch (e) { return {}; } }
// fixed：這次量過（沒打不開）的畫面，舊問題卻沒再出現
const LIKE = { small: "phone", laptop: "desktop" }; // 矮的那兩種，舊問題跟高的算同一條
function splitKnown(all, list, report) {
  const known = Object.assign({}, list); for (const [k, v] of Object.entries(list)) for (const [a, b] of Object.entries(LIKE)) if (k.includes(`@${b}｜`)) known[k.split(`@${b}｜`).join(`@${a}｜`)] = v;
  const keys = new Set(all.map(problemKey)), ran = new Set(report.filter(r => !r.error).map(r => `${r.scr.id}@${r.size}`));
  return { fresh: all.filter(p => !known[problemKey(p)]), old: all.filter(p => known[problemKey(p)]), fixed: Object.keys(list).filter(k => !keys.has(k) && ran.has(k.split("｜")[0])) };
}
function summarize(report) {
  const out = [];
  for (const r of report) {
    if (r.error) { out.push({ r, kind: "錯誤", text: r.error }); continue; }
    for (const x of r.m.over) out.push({ r, kind: "超出視窗", text: `${x.el}：右邊 ${x.right}、左邊 ${x.left}、寬 ${x.w}${x.fixed ? "（固定／絕對位置）" : ""}` });
    if (r.m.hscroll && !r.m.over.length) out.push({ r, kind: "超出視窗", text: `頁面出現橫向捲軸（內容寬 ${r.m.scrollW}）` });
    for (const x of r.m.clipped) out.push({ r, kind: x.must ? "重要的字被切" : "按鈕被切", text: `${x.el}：實際 ${x.w}×${x.h}，可見 ${x.vw}×${x.vh}` });
    for (const x of r.m.small || []) out.push({ r, kind: "按鈕太小", text: `${x.el}：${x.w}×${x.h}（手機上最重要的畫面，短邊要 ≥ ${TAP_MIN}px）` });
    if (r.m.head) out.push({ r, kind: "標題列太高", text: `標題列下緣在 ${r.m.head.bottom}px，超過畫面高度 ${r.m.head.vh}px 的 ${Math.round(HEAD_MAX * 100)}%，控制列排太多排` });
    for (const x of r.m.rowh || []) out.push({ r, kind: "同排按鈕高度不一", text: `${x.el}：${x.hs}` });
    for (const x of r.m.tabwrap || []) out.push({ r, kind: "頁籤排成兩排", text: `${x.el}：${x.n} 顆排成兩排` });
    for (const x of r.m.vertical) out.push({ r, kind: "字變直排", text: `${x.el}：${x.chars} 個字排成 ${x.lines} 行` });
  for (const x of r.m.overlap || []) out.push({ r, kind: "字被疊住", text: `${x.el} 被 ${x.by} 蓋住 ${x.pct}%` });
    for (const x of r.m.tall || []) out.push({ r, kind: "按鈕太高", text: `${x.el}：高 ${x.h}px（只有壹排字，上限 ${TALL_MAX}px，主要按鈕 .main-act ${TALL_MAIN}px）` });
    for (const x of r.m.faded || []) out.push({ r, kind: "主要按鈕被淡掉", text: `${x.el}：黏在會淡出的底部，字看不清楚（那個框不要 mask）` });
    for (const x of r.m.mains || []) out.push({ r, kind: "主要按鈕太多", text: `${x.el}：壹個面板有 ${x.n} 組主要按鈕（只能壹組，買賣壹對算壹組）` });
  }
  return out;
}
function print(report, skipped, problems, oldN = 0, stuckN = 0) {
  const by = {};
  for (const p of problems) { const k = `${p.r.scr.id}（${p.r.scr.name}）@${p.r.size}`; (by[k] = by[k] || []).push(p); }
  const empty = report.filter(r => !r.error && r.m.texts < 20);
  console.log(`畫面版面檢查：${report.length} 次（${new Set(report.map(r => r.scr.id)).size} 個畫面）`);
  for (const [k, ps] of Object.entries(by)) { console.log(`\n✗ ${k}`); for (const p of ps) console.log(`   ${p.kind}：${p.text}`); }
  if (empty.length) console.log(`\n⚠ 幾乎沒有字（可能沒打開）：${empty.map(r => r.scr.id + "@" + r.size).join("、")}`);
  const login = report.filter(r => !r.error && r.state.login && r.scr.id !== "title") /* 開場本來就有登入 */.map(r => r.scr.id + "@" + r.size);
  if (login.length) console.log(`\n⚠ 畫面上有「登入」字樣（可能被登入擋住，結果不準）：${[...new Set(login)].join("、")}`);
  if (skipped.length) console.log(`\n跳過（要登入）：${skipped.map(s => `${s.id}（${s.name}）`).join("、")}。用 docs/操作/本機模擬器實測.md 的方法另外看。`);
  const freshN = problems.length - oldN;
  console.log(freshN ? `\n${freshN} 個新問題${oldN ? `（上面另有 ${oldN} 個舊問題，--all 才印）` : ""}` : stuckN ? "\n量到的格子裡沒有新的（下面有沒測到的）" : `\n沒有發現新問題${oldN ? `（上面 ${oldN} 個是舊問題）` : ""}`);
}
if (require.main === module) main().catch(e => { console.error("✗", e.message); process.exit(1); });
// 打錯的參數要停下來說，不要默默跳過（12-23：寫 bank 沒有這個畫面，正確是 bank:首頁；少量了一個畫面還以為量過）。回錯誤的字，沒有錯回 ""
function argIssue(args, ids, sizes) {
  const val = k => { const i = args.indexOf(k); return i >= 0 ? String(args[i + 1] || "").split(",").filter(Boolean) : []; };
  if (args.includes("--help") || args.includes("-h")) return "用法寫在檔頭。畫面：" + ids.join("、") + "\n大小：" + sizes.join("、");
  const noS = val("--screens").filter(x => !ids.includes(x)), noZ = val("--sizes").filter(x => !sizes.includes(x));
  const like = x => { const l = ids.filter(i => i.startsWith(x.split(":")[0])); return l.length ? `（有：${l.join("、")}）` : ""; };
  return [...noS.map(x => `沒有「${x}」這個畫面${like(x)}`), ...noZ.map(x => `沒有「${x}」這種大小（有：${sizes.join("、")}）`)].join("\n");
}
module.exports = { eachCell, openDrawn, rightPage, walkOff, argIssue, openBrowser, waitDrawn, DISMISS, startServer, SCREENS, SIZES, MEASURE, TAP_SCREENS, TAP_MIN, TALL_SCREENS, TALL_MAX, TALL_MAIN, summarize, problemKey, readKnown, splitKnown, KNOWN_FILE, freePort, serverIsHere };
