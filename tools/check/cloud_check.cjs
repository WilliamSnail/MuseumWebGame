// 瀏覽器檢查搬到 GitHub 上，很多台同時跑（12-23 翊文：「整個流程的效率真的可以有考慮」）。
// 為什麼：這台電腦同時只能開三個測試瀏覽器，每個 session 都在排隊。GitHub 對公開的 repo 免費，用 Windows 的機器，字型跟大家的電腦一樣。
//   npm run cloud -- reach [--screens bank:股票,lobby] [--sizes p375,d1366]     點擊檢查（ui_reach.cjs）
//        ui、reach 不寫 --screens：只量這個分支改到的畫面、四種大小（決定 0304，changed_screens.cjs）；加 --all 量全部、16 種大小
//        指名畫面時，整張照片也會存：加 --photos 資料夾，跑完抓回來（12-23，這台電腦開不了瀏覽器的時候用）
//   npm run cloud -- ui [--screens 畫面] [--sizes phone,desktop]                  版面檢查（ui_check.cjs）
//        指名「大標誌」：賭場等待的大標誌淡出（casino_wait_check.cjs）；「畫面交換」：畫放大的動畫（swap_check.cjs）；「減少動態」：裝置設了減少動態時賽馬、拆布包照演（motion_walk.cjs）。也可以加 --photos
//   npm run cloud -- bank [--screens 一直更新,股票賣]                                    銀行每一顆鈕的比對（patch_same.cjs）＋一直更新的檢查（bank_live.cjs）
//   npm run cloud -- mid [--screens 賭場,拍賣]                                          要登入、多人的（開模擬器：ui_reach_mid.cjs、crate_party.cjs --case reach）
//   npm run cloud -- mid --screens 腳本:名字 [--photos 資料夾]                  只跑 tools/check/walk/名字.cjs（兩人真的打一遍）
//   npm run cloud -- iphone [--screens lobby,codex] [--photos 資料夾]                    iPhone 的 Safari（iphone_shot.cjs，Mac 機器開模擬器；手動按，一次最多一台）
//   npm run cloud -- see 編號 [--photos 資料夾]                                 接著看已經按下去的那壹次（不重按；上面那些放棄等的時候會印編號）
// 會先把這個分支推上去（要先 commit），按 .github/workflows/browser-check.yml，等它跑完，印合起來的結果。
// 排隊的時間不算進等待上限（12-27：排隊久一點就印「沒有拿到結果」，其實那次後來跑完也過了）。排隊也不取消重按：重按會排到最後面，跑完的那幾份也白跑。
// 流程裡用的：plan 分工、run 跑一份（先把網頁開熱）、sum 合起來。
"use strict";
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", ".."), OUT = path.join(ROOT, "cloud_out"), WF = "browser-check.yml", MAX = 12; // 免費帳號全部的流程加起來同時 20 台：留 8 台給別人的 PR 檢查和部署
const KINDS = ["reach", "ui", "bank", "mid", "iphone"], SAFE = /^[\p{L}\p{N}:+_,.?=&\-]*$/u; // ?=& 是「bank:外匯:pos?fxa=big」這種畫面的名字；名字走環境變數和參數陣列，不經過指令列
const STOP_MIN = 24; // GitHub 上一份最多 28 分鐘（browser-check.yml），超過會整份被取消、什麼都不留：自己先停
const uniq = a => [...new Set(a)];
// 分工：重的先放，每次給手上最輕的那台。不照順序切：慢的常常排在一起（銀行十個頁籤）
// 放完再換：只用「重的先放」會有一台多出一截（12-24：平均 20.8 分鐘，最慢那台 21.3），最重的那台跟別台對調一兩種，換到不能再輕為止
// ok：一台可不可以這樣放（賭場不要擠在同一台，roomy）；對調以後不行的就不換
function deal(list, n, w = () => 1, ok = () => true) {
  const k = Math.max(1, Math.min(n, list.length)), out = Array.from({ length: k }, () => ({ sum: 0, l: [] }));
  list.map((x, i) => ({ x, i, w: w(x) })).sort((a, b) => b.w - a.w || a.i - b.i).forEach(o => { const can = out.filter(c => ok(c.l.map(z => z.x).concat(o.x))), t = (can.length ? can : out).reduce((m, c) => (c.sum < m.sum ? c : m)); t.sum += o.w; t.l.push(o); });
  const some = l => new Map([[0, []], ...l.map(x => [x.w, [x]]), ...l.flatMap((x, i) => l.slice(i + 1).map(y => [x.w + y.w, [x, y]]))]); // 拿出零到兩種；一樣重的只留一組
  for (let best = 1; best;) {
    const a = out.reduce((m, c) => (c.sum > m.sum ? c : m)); best = null;
    for (const b of out) if (b !== a) for (const [v, xs] of some(a.l)) for (const [u, ys] of some(b.l)) {
      const top = Math.max(a.sum - v + u, b.sum + v - u);
      if (top < (best ? best.top : a.sum) - 1e-9 && ok(a.l.filter(o => !xs.includes(o)).concat(ys).map(o => o.x)) && ok(b.l.filter(o => !ys.includes(o)).concat(xs).map(o => o.x))) best = { top, b, d: v - u, xs, ys };
    }
    if (best) { const { b, d, xs, ys } = best; a.l = a.l.filter(o => !xs.includes(o)).concat(ys); b.l = b.l.filter(o => !ys.includes(o)).concat(xs); a.sum -= d; b.sum += d; }
  }
  return out.map(o => o.l.map(z => z.x));
}
// 點擊檢查照「幾種樣子」分，不照「幾個畫面」：賭場一個畫面有十七種樣子，算成一個的時候那台每次都超過 20 分鐘被取消，等於沒量（12-24）
// 重量＝平常畫面的幾倍時間，多留一成。12-25 快速模式量的：賭場、地下跟平常一樣久了；慢的是換大小量到疑問、每次都要重開的（融合、抱枕、委託、點壹座）。畫面變快變慢就重量：全部跑一次，node tools/check/reach_same.cjs 資料夾 --heavy
// 看動畫的：名字: [哪支, 照片資料夾, 其他參數]。跟著版面檢查跑，也可以只指名這份。一行一個：寫在同一行，兩邊各加一個就會撞（12-24 一早撞三次）
const PLAYS = {
  大標誌: ["casino_wait_check.cjs", "mark"],
  畫面交換: ["swap_check.cjs", "swap", "--only", "看畫"],
  "畫面交換:換房": ["swap_check.cjs", "swap2", "--only", "換房"], // 跟著「畫面交換」跑（WITH）。這段偶爾停住（01-02，整支 24 分鐘沒量完）
  減少動態: ["motion_walk.cjs", "motion"],
  檔案沒載到: ["load_fail_check.cjs", "nofile"],
  "檔案沒載到:舊網頁": ["load_fail_check.cjs", "nofile", "--only", "舊網頁"], // 平常跟著上面那份跑，指名只跑這段
  放著不動: ["idle_anim.cjs", "idle"],
  "放著不動:全部": ["idle_anim.cjs", "idle_all", "--all"], // 只列出來，指名才跑
  "重畫時間:全部": ["redraw_cost.cjs", "redraw"], // 只是量，指名才跑
  拚經濟電腦: ["econ_play_check.cjs", "econ", "--only", "電腦,大電腦"],
  拚經濟手機: ["econ_play_check.cjs", "econ", "--only", "手機,小手機"],
  "過五點:網頁": ["five_walk.cjs", "five"], // 網頁開著換日，指名才跑：改了 tick()、任務、交代人、委託、簽到就跑
  "圖書館:拉著翻": ["page_drag.cjs", "drag", "--only", "電腦,大電腦"], // 指名才跑：改了書的翻頁就跑
  "圖書館:拉著翻:手機": ["page_drag.cjs", "drag2", "--only", "手機,小手機"], // 跟著上面那份跑（整支 9 分多，常被當成卡住）
  立體動畫: ["fx_shot.cjs", "fx"],
  換頁卡不卡: ["fx_shot.cjs", "leave", "--same", "--only", "展廳亮燈,立體佩佩往下"], // 只記錄不擋：立體動畫那份每次開新瀏覽器，看不到這個毛病
  ...Object.fromEntries(Object.keys(require("./fx_shot.cjs").CASES).map(k => ["立體動畫:" + k, ["fx_shot.cjs", "fx", "--only", k]])), // 名字有冒號的：指名才跑
};
// 看動畫的平常一份 2～4 分鐘（01-02 GitHub 量的）：9 分鐘還沒完＝卡住了
const PLAY_MIN = 9, WITH = { "畫面交換:換房": "畫面交換", "圖書館:拉著翻:手機": "圖書館:拉著翻" }, JOB_MIN = 27; // WITH：大的那份拆出來的，跟著一起跑。JOB_MIN：一份連重跑最多跑幾分鐘（GitHub 28 分鐘整份取消）
// 一份沒量完（超過時限）：時間還夠就開新的瀏覽器整份重跑一次。spent＝已經花的分鐘
const again = (late, spent, limit) => late && spent + limit <= JOB_MIN;
// 立體動畫一台量不完：照每種實際花的秒數分，每份約 16 分鐘（12-28 GitHub 量的；照順序輪流分的時候 14～25 分鐘，兩份超過 STOP_MIN）。沒寫的當 60 秒
// 種類變多、某份超過 20 分鐘就加一份；變慢的看紀錄裡「〔名字〕共 幾 秒」改這裡
const FX_PARTS = 9, FX_SEC = [[/^賽馬展廳/, 430], [/^餐車刷卡拋起來/, 240], [/^(餐車買貴的|餐車刷卡黑)/, 170], [/^立體佩佩(彎|往|動作)/, 135], [/^(德州高度|德州下注|德州小卡結果|兩樣都戴上面|餐車刷卡平常)/, 125], [/^(德州藥水小卡|德州寫假牌[點選]|德州道具|全下信封|德州兜售|德州開桌選)/, 95], [/^(德州小卡|兩樣都戴|德州桌上道具|德州寫假牌打|餐車兜售|德州藥水公布|德州收音機小|精品部)/, 77], [/^(德州名牌徽|德州寫假牌小卡等|德州兩人兩句平|立體佩佩頒獎)/, 17], [/^(賽馬|元宇宙眼鏡換格|德州滿桌|拿下帽子|補簽|圖書館|翻牌|打牌拿到|怪畫溶|德州兩人|收音機自己)/, 32]];
const fxSec = k => (FX_SEC.find(([re]) => re.test(k)) || [0, 60])[1], fxParts = () => deal(Object.keys(require("./fx_shot.cjs").CASES), FX_PARTS, fxSec);
// PR 指名的那幾種：約 5 分鐘一份，最多 FX_PARTS 份
const casePlays = cases => {
  const l = cases.map(k => k.slice(k.indexOf(":") + 1)), n = Math.min(FX_PARTS, Math.ceil(l.reduce((t, k) => t + fxSec(k), 0) / 300));
  return l.length ? deal(l, n, fxSec).map((p, i) => ({ name: `立體動畫（改到的 ${i + 1}）`, cmd: ["tools/check/fx_shot.cjs", "--out", "cloud_out/fx", "--only", p.join(",")] })) : [];
};
const HEAVY = [[/^fusion2:hats/, 3.7], [/^(fusion|pillow|commission)|點壹座$/, 2]], heavy = id => (HEAVY.find(([re]) => re.test(id)) || [0, 1])[1];
// 一台要跑多久（分鐘）＝重量加起來 × SEC。畫面幾種不重要，怕的是超過 STOP_MIN。SEC＝量測時間加起來 ÷ 總重量，再多留兩成（12-25 改用快速模式：12 台量到 26～36，平均 31）
// LONG 21 怎麼來的：LONG × SLOWEST 要在 STOP_MIN 以內。SLOWEST＝全部跑一次，最慢那台「實際 ÷ 它自己的估計」（12-24：21.4 ÷ 19.9 ＝ 1.08，21 × 1.08 ＝ 22.6 分鐘，在 24 以內）。重量以後超過了，就把 LONG 調低到剛好不超過，不要加機器
const SEC = 38, LONG = 21, SLOWEST = 1.08, TOP = 14; // 超過 LONG 分鐘才多開一台（12-24 收了畫廊的新樣子，13 台平均到 21.4 分鐘，加到 14 台約 20 分鐘；不能超過 SLOTS）；全部的流程同時只有 20 台，最多開到 TOP
// 所有檢查共用 SLOTS 個位子（browser-check.yml 用 slot 排隊）：GitHub 免費帳號同時 20 台，剩下 5 台留給部署和 CI（12-24：部署排在 8 個檢查後面）
// 派位子：分工時看每個位子前面有幾份在跑、在排（busy），排給最少的（01-02：照編號綁死，別的位子空著也進不去，量 3 分鐘排 20 分鐘）
// 一樣少的照 run 編號錯開：兩組同時分工才不會全撞在同一格。每天那次（有寫 parallel）只用最後 DAILY 個，PR 一定有位子
const SLOTS = 15, DAILY = 9;
function slotted(jobs, run, daily = false, busy = []) {
  const load = Array.from({ length: SLOTS }, (_, i) => busy[i] || 0), may = [...load.keys()].filter(i => !daily || i >= SLOTS - DAILY), from = s => (s - (run * MAX) % SLOTS + SLOTS) % SLOTS;
  return jobs.map(j => { if (j.slot != null) return j; const s = may.reduce((a, b) => (load[b] < load[a] || (load[b] === load[a] && from(b) < from(a)) ? b : a)); load[s]++; return Object.assign({ slot: s }, j); });
}
// 流程裡每一份的名字尾巴寫〔位子〕（browser-check.yml），這裡數還沒跑完的
function busySlots(names) {
  const busy = Array(SLOTS).fill(0);
  for (const n of names) { const m = /〔(\d+)〕$/.exec(n); if (m && m[1] < SLOTS) busy[m[1]]++; }
  return busy;
}
function busyNow() { // 自己這一次的也算：貼標籤那次先派版面、再派點擊，是同一個編號
  const G = require("../release/gh_lib.cjs"), api = (p, jq) => { const r = G.ghRun(["api", `repos/${G.REPO}/actions/${p}`, "--jq", jq], { ok: true }); if (r.status) throw new Error((r.stderr || "").trim() || "查不到"); return r.out.split("\n").filter(Boolean); };
  const runs = ["in_progress", "queued", "pending", "waiting"].flatMap(s => api(`runs?status=${s}&per_page=100`, '.workflow_runs[] | select(.name == "瀏覽器檢查" or .name == "量畫面（標籤）") | .id'));
  return busySlots([...new Set(runs)].flatMap(id => api(`runs/${id}/jobs?per_page=100`, '.jobs[] | select(.status != "completed") | .name')));
}
const listOf = j => j.cmd[j.cmd.indexOf("--screens") + 1].split(","), minutes = l => l.reduce((t, id) => t + heavy(id), 0) * SEC / 60;
// PR 指名畫面、只量幾種大小的點擊：一台約 10 種樣子。以前兩種開一台，50 種樣子開 12 台、每台只跑 3 分鐘，排隊 5 分鐘（01-01）
const UI_EACH = 10, UI_MAX = 10, REACH_EACH = 10;
const CAS = 6, roomy = l => l.filter(x => x.startsWith("casino")).length <= CAS; // 賭場的樣子最慢，一台最多幾種。12-27 從 4 放寬到 6：14 台都塞滿 4 種了，真的跑完最慢那台 12.1 分鐘，離 STOP_MIN 還很遠；再滿就先量一次再改
function plan(kind, screens = "", sizes = "", max = MAX) {
  if (!KINDS.includes(kind)) throw new Error(`要寫 ${KINDS.join("、")} 其中一個`);
  for (const s of [screens, sizes]) if (!SAFE.test(s)) throw new Error(`畫面和大小只能寫名字，用逗號隔開：${s}`);
  if (sizes && (kind === "ui" || kind === "reach")) { // 打錯的大小排完隊才紅：分工這一步就擋
    const ok = Object.keys(require(kind === "ui" ? "./ui_check.cjs" : "./ui_reach.cjs").SIZES), no = sizes.split(",").filter(x => !ok.includes(x));
    if (no.length) throw new Error(`${kind} 沒有這種大小：${no.join("、")}。可以填：${ok.join("、")}`);
  }
  const want = screens ? screens.split(",") : null, z = sizes ? ["--sizes", sizes] : kind === "ui" ? ["--sizes", Object.keys(require("./ui_check.cjs").SIZES).join(",")] : [];
  if (kind === "bank") {
    const C = require("./bank_cases.cjs"), rest = C.TABS.filter(t => t !== "stock");
    const l = [...C.STATES.stock.map(([n]) => ({ name: `股票${n || "平常"}`, cmd: ["tools/check/patch_same.cjs", "--tabs", "stock", "--states", n || "平常"] })), ...deal(rest, 4).map(t => ({ name: t.join("、"), cmd: ["tools/check/patch_same.cjs", "--tabs", t.join(",")] })), { name: "一直更新", cmd: ["tools/check/bank_live.cjs"] }].filter(j => !want || want.includes(j.name));
    if (!l.length) throw new Error("沒有這一份：寫「一直更新」「股票平常」這種份的名字"); return l;
  }
  if (kind === "mid") return midPlan(want);
  if (kind === "iphone") return [{ name: "iPhone", os: "macos-26-intel", slot: "mac", stop: 42, max: 48, cmd: ["tools/check/iphone_shot.cjs", "--out", "cloud_out/iphone", ...(screens ? ["--screens", screens] : []), ...(sizes ? ["--phones", sizes] : [])] }]; // slot 固定：全部的人加起來一次一台 Mac。用 Intel 的：arm64 的常常沒有機器，排 15 分鐘就被 GitHub 取消（12-24 兩次）
  const all = kind === "ui" ? uniq(require("./ui_check.cjs").SCREENS.filter(s => !s.needLogin).map(s => s.id)) : [];
  const R = kind === "reach" ? require("./ui_reach.cjs") : null, keys = R && uniq(R.SCREENS.filter(s => (!want && !s.named) || (want && (want.includes(s.id) || want.includes(R.keyOf(s))))).map(R.keyOf)); // 指名一個畫面＝它的每一種樣子
  if (R && want) { const no = want.filter(x => !R.SCREENS.some(s => s.id === x || R.keyOf(s) === x)); if (no.length) throw new Error(`沒有這個畫面：${no.join("、")}`); }
  const file = kind === "reach" ? "tools/check/ui_reach.cjs" : "tools/check/ui_check.cjs";
  const cases = kind === "ui" && want ? want.filter(x => x.startsWith("立體動畫:") && PLAYS[x]) : [];
  const mark = kind === "ui" ? casePlays(cases).concat(Object.keys(PLAYS).filter(k => (want ? (want.includes(k) || want.includes(WITH[k])) && !cases.includes(k) : !(WITH[k] || k).includes(":"))).flatMap(k => (k === "立體動畫" ? fxParts().map((l, i) => ({ name: k + (i + 1), cmd: ["tools/check/" + PLAYS[k][0], "--out", "cloud_out/" + PLAYS[k][1], "--only", l.join(",")] })) : [{ name: k, stop: PLAY_MIN, cmd: ["tools/check/" + PLAYS[k][0], "--out", "cloud_out/" + PLAYS[k][1], ...PLAYS[k].slice(2)] }]))) : [], rest = R ? keys : (want || all).filter(x => !PLAYS[x]), most = R && want ? Math.ceil(rest.length / 2) : max; // 指名的：一台至少兩種樣子，不要一種開一台
  // 版面指名一串畫面（PR）：照畫面數分台，不跟看動畫的那幾支搶名額。以前全部畫面只剩 4 台、每台 17 分（01-01）
  let n = kind === "ui" && want ? Math.min(UI_MAX, Math.ceil(rest.length / UI_EACH)) : Math.min(most, R && want && sizes ? Math.ceil(rest.length / REACH_EACH) : max, max - mark.filter(m => !/^立體動畫[2-9]$/.test(m.name) && !(m.name in WITH)).length), /* 立體動畫拆出來的幾份不搶量畫面的機器（多的排隊） */ parts = rest.length ? deal(rest, n, heavy, roomy) : [];
  while (!want && R && n + mark.length < TOP && parts.some(l => minutes(l) > LONG || !roomy(l))) /* 賭場的樣子多到每台放不下 CAS 種也要多開 */ parts = deal(rest, ++n, heavy, roomy);
  return parts.map((l, i) => ({ name: `${i + 1}（${l.length} ${R ? "種樣子" : "個畫面"}）`, cmd: [file, "--screens", l.join(","), ...z, ...(kind === "reach" ? ["--exact", "--fast", "--jobs", "3", "--json", `cloud_out/${i}.json`, "--shots", `cloud_out/shots_${i}`, ...(want ? ["--whole"] : [])] : [])] })).concat(mark);
}
// 要登入、多人的：一台機器一份，每份自己開一套模擬器。走棋盤和 WALKS 裡的＝crate_party 那支，其他是 ui_reach_mid 的組名。
// WALKS：兩個帳號真的走一遍，不量按鈕。{ 名字: [crate_party 的 --case, 照片資料夾, 其他選項] }；要加新的走法，在這裡加一行，MID 再寫名字
const WALKS = { // 一行一種：寫在同一行，兩邊各加一種就會撞（12-24）
  換道具: ["bag", "bag"],
  換帽子: ["hat", "hat"],
  借佩佩: ["inv-lend", "lend"],
  旅客聽話: ["talk", "talk", "--fake-npc", "1"],
  自由模式接邀請: ["inv-free", "invfree"],
  換日才出發: ["inv-day", "day"],
  一個人接著走: ["inv-keep", "keep", "--users", "甲"],
  理智先記著: ["inv-owe", "owe", "--users", "甲"],
  斷線半分鐘: ["offline30", "off30"],
  離開太久: ["gone", "gone"],
  只剩一個人: ["alone", "alone"],
  畫面被收走: ["lostgl", "lostgl"],
  隊長補拿: ["latelead", "latelead"],
  隊友補拿: ["latepay", "latepay"],
  帽子離開: ["hatleave", "hatleave", "--hats", "皇冠/毛帽", "--limit", "600"],
  活動送的: ["gift", "gift", "--limit", "800"],
  活動補拿: ["latepay", "giftlate", "--users", "甲,丙", "--gift", "1"], // 甲在「活動送的」拿過了，丙第壹次、走完時不在
  寶箱布包: ["parcel", "parcel"],
  布包補拿: ["parcellate", "parcellate"],
  隔天補拿: ["nextday", "nextday"],
  隔天接著走: ["inv-keepday", "keepday", "--users", "丙"],
  每日場景: ["today", "today"],
  每日場景自己走: ["inv-dive", "dive", "--users", "甲,乙,丙"],
  試煉: ["", "trial", "--trial", "1"], // 走到地方、卡片選一項、看結果、回到地面
  一起打完: ["", "plain", "--limit", "800"], // 不戴帽子的，給帽子那三組對照
  帽子甲: ["", "caps1", "--hats", "不只是帽,快去睡覺帽/深刻反省帽,這是真的嗎帽", "--limit", "800"],
  帽子乙: ["", "caps2", "--hats", "大肥魚帽,關不掉帽/買越多省越多帽,明年壹定帽", "--limit", "800"],
  帽子丙: ["", "caps3", "--hats", "神山帽,深刻反省帽/關不掉帽,不只是帽", "--limit", "800"],
};
// 要在某個時間走的：整台機器先撥過去再開模擬器（台北時間）。限時活動看伺服器的時間，挑一場真的排過的活動
const CLOCKS = { 活動送的: "2026-12-19 20:05", 活動補拿: "2026-12-19 20:05", 隔天補拿: "2026-12-25 09:00" /* 前壹天有每日場景 */, 隔天接著走: "2026-12-25 09:00", 每日場景: "2026-12-24 20:00" /* 這天有 */, 每日場景自己走: "2026-12-24 20:00" };
// 自己一支、不是走棋盤也不是量畫面的：{ 名字: [哪支, 照片資料夾] }。撥時鐘要單獨一台（會改整台機器的時間）
const ALONE = { 假Discord: ["../content/discord/discord_fake.cjs", "discord"], /* 改了 Discord 的指令、按鈕就指名跑 */ 舊網頁登入: ["old_page_walk.cjs", "oldpage"], 帽子兩人: ["hat_party.cjs", "hatparty", "--part", "news,swap,gift,fuse"], 帽子下去: ["hat_party.cjs", "hatdown", "--part", "down"], 過五點伺服器: ["../dev/qa/qa_run.cjs", "five", "tools/dev/qa/qa_five.cjs"], 撥時鐘年底: ["clock_walk.cjs", "clock1", "--times", "0,1"], 撥時鐘年初: ["clock_walk.cjs", "clock2", "--times", "2,3"] }; // 分兩台：一台走完四個時間要 12 分半
const MID = [
  ["賭場"], ["德州"] /* 兩組放一台量不完，撞 14 分鐘（12-28） */, ["銀行", "基金"], ["地下小窗", "邀請和信", "送佩佩"], ["地下多人"], ["拍賣", "館藏名冊"], ["走棋盤", "試煉"], // 試煉：組隊時唯一沒有怪物的房間（週的小房間組隊不列），進去、選、看結果、兩個人回地面還是同一隊
  ["換道具", "換帽子"],
  ["借佩佩", "旅客聽話", "畫面被收走", "只剩一個人"],
  ["一個人接著走", "理智先記著", "舊網頁登入"],
  ["斷線半分鐘", "離開太久", "換日才出發"],
  ["隊長補拿", "隊友補拿", "自由模式接邀請", "一起打完"], // 兩組都短，併一台，空出來的給德州（全部最多 MAX 台）
], ASKED = [["帽子兩人", "帽子離開"], ["帽子下去"], ["帽子甲"], ["帽子乙"], ["帽子丙"], ["改大小館內"], ["改大小賭場"], ["撥時鐘年底"], ["撥時鐘年初"], ["過五點伺服器"], ["假Discord"], ["活動送的", "活動補拿"], ["寶箱布包", "布包補拿"], ["隔天補拿", "隔天接著走"], ["每日場景", "每日場景自己走"]], /* 指名才跑：平常全部跑一次不要超過 12 台 */ SET = "1", PORT = "5301";
// 一支指定的兩人實測腳本：--screens 腳本:名字（tools/check/walk/名字.cjs；共用零件 walk/lib.cjs）。一支一台機器
const WALK_DIR = path.join(__dirname, "walk"), isScript = n => n !== "lib" && /^[\p{L}\p{N}_-]+$/u.test(n) && fs.existsSync(path.join(WALK_DIR, n + ".cjs"));
function midPlan(want) {
  const script = (want || []).filter(x => x.startsWith("腳本:")).map(x => x.slice(3));
  if (script.length) {
    const no = script.filter(n => !isScript(n));
    if (no.length || script.length !== want.length) throw new Error(`腳本要寫 腳本:名字（tools/check/walk/ 裡的），不能跟別組混著寫：${no.join("、")}`);
    return script.map(n => ({ name: n, mid: [], script: n }));
  }
  const all = want ? MID.concat(ASKED) : MID, l = all.map(g => g.filter(x => !want || want.includes(x))).filter(g => g.length);
  const unknown = (want || []).filter(x => !all.flat().includes(x));
  if (unknown.length || !l.length) throw new Error(`沒有這一組：${unknown.join("、")}（有：${all.flat().join("、")}）`);
  return l.map(g => ({ name: g.join("、"), mid: g }));
}
async function runMid(job) {
  // 實測腳本：旅客半夜不在館裡，一律撥到當天晚上（台北，常客都在的時段）再開，什麼時候送都一樣
  const at = job.script ? new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10) + " 20:30" : CLOCKS[job.mid.find(g => CLOCKS[g])]; if (!at) return midRun(job);
  const C = require("./clock_walk.cjs"); C.stopSync(); await C.setMachine(require("../dev/qa/qa_clock.cjs").taipeiMs(at)); console.log(job.script ? "時間撥到當天晚上" : "時間撥到 " + at);
  try { return midRun(job); } finally { await C.setMachine(C.realNow()).then(() => console.log("時間撥回來了"), e => console.log("時間沒撥回來：" + e.message)); }
}
function midRun(job) {
  const { spawnSync } = require("../dev/child.cjs"), t0 = Date.now(), sec = () => Math.round((Date.now() - t0) / 1000), out = [];
  const node = (args, env, min = 14) => { const r = spawnSync(process.execPath, args, { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 27, timeout: min * 60000, env: Object.assign({}, process.env, env) }), text = (r.stdout || "") + (r.stderr || ""); console.log(text); out.push(text); return r.status; };
  fs.mkdirSync(OUT, { recursive: true });
  // 開模擬器那支會留著背景程式：輸出直接接出去，不用管線（不然它們拿著管線，這裡會一直等）
  let status = spawnSync(process.execPath, ["tools/dev/emu/local_game.cjs", "--set", SET, "--port", PORT], { cwd: ROOT, stdio: "inherit", timeout: 8 * 60000 }).status;
  console.log(`模擬器開好了沒：${status === 0 ? "好了" : "沒有"}（${sec()} 秒）`);
  if (status !== 0) out.push("✗ 模擬器開不起來");
  else if (!job.script) status = node(["tools/dev/qa/qa_user.cjs", "--set", SET, "--nick", "甲,乙,丙", "--pepes", "8", "--chips", "50000000", "--born", "2026-01-01", "--extras"]);
  if (job.script) { if (status === 0) status = node([`tools/check/walk/${job.script}.cjs`, "--set", SET, "--port", PORT, "--out", path.join(OUT, job.script)], {}, 21); }
  else if (status === 0) {
    const mine = job.mid.filter(g => g !== "走棋盤" && !WALKS[g] && !ALONE[g]);
    if (mine.length) status = node(["tools/check/ui_reach_mid.cjs", "--set", SET, "--port", PORT, "--only", mine.join(","), "--out", path.join(OUT, "mid")]);
    for (const g of job.mid.filter(x => ALONE[x])) { const [file, dir, ...more] = ALONE[g]; status = node(["tools/check/" + file, ...more, "--set", SET, "--port", PORT, "--out", path.join(OUT, dir)], {}, 21); }
    if (job.mid.includes("走棋盤")) status = node(["tools/check/crate_party.cjs", "--set", SET, "--port", PORT, "--users", "甲", "--fake-npc", "2", "--case", "reach", "--limit", "700", "--out", path.join(OUT, "party")], { REACH_OUT: path.join(OUT, "party_reach") }) || status;
    for (const g of job.mid.filter(x => WALKS[x])) { const [name, dir, ...more] = WALKS[g]; status = node(["tools/check/crate_party.cjs", ...more /* 放前面：同一個選項以先寫的為準 */, "--set", SET, "--port", PORT, "--users", "甲,乙", "--case", name, "--sizes", "360x640,1366x650", "--out", path.join(OUT, dir)]) || status; }
  }
  fs.writeFileSync(path.join(OUT, `${job.name.replace(/[^\p{L}\p{N}]+/gu, "_")}.txt`), `# ${job.name}｜結束碼 ${status}｜${sec()} 秒\n${out.join("\n")}`);
  spawnSync(process.execPath, ["tools/dev/emu/local_game.cjs", "--set", SET, "--stop"], { cwd: ROOT, stdio: "inherit" });
  return status;
}
async function run(job) {
  if (job.mid) return runMid(job);
  const U = require("./ui_check.cjs"), { spawnSync } = require("../dev/child.cjs"), t0 = Date.now(), sec = () => Math.round((Date.now() - t0) / 1000);
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await U.startServer(await U.freePort());
  const went = () => {
    const limit = job.stop || STOP_MIN, once = () => spawnSync(process.execPath, [...job.cmd, "--url", srv.url], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 27, timeout: limit * 60000 }), stuck = x => !!x.error && x.error.code === "ETIMEDOUT";
    let r = once(), retried = "";
    if (again(stuck(r), sec() / 60, limit)) { retried = `⚠ 重跑：${job.name} 超過 ${limit} 分鐘停住了，換新的瀏覽器整份重跑一次\n`; console.log((r.stdout || "") + retried); r = once(); }
    const late = stuck(r), text = retried + (r.stdout || "") + (r.stderr || "") + (late ? `\n✗ ${limit} 分鐘還沒量完，先停，留下量到的。${job.slot === "mac" ? "用 --screens 分兩次看" : `這一份：${job.cmd[2]}。分得太重：改 cloud_check.cjs 的 heavy（立體動畫改 FX_SEC）`}` : "");
    console.log(text); fs.writeFileSync(path.join(OUT, `${job.name.replace(/[^\p{L}\p{N}]+/gu, "_")}.txt`), `# ${job.name}｜結束碼 ${r.status}｜${sec()} 秒\n${text}`);
    return r.status;
  };
  try {
    // 先開一次把程式都轉好：第一次開要好幾秒，不然第一個畫面還沒畫好就量了
    if (job.os) return went(); // Mac 上不用另外開瀏覽器
    const B = await U.openBrowser(true); let ok = false;
    try { await B.send("Page.navigate", { url: `${srv.url}/?warm=1#lobby` }); for (let i = 0; i < 120 && !ok; i++) { await new Promise(r => setTimeout(r, 500)); ok = await B.evaluate("!!document.querySelector('#room .screen')").catch(() => false); } } finally { B.close(); }
    if (!ok) throw new Error("網頁一分鐘還開不起來");
    console.log(`網頁開熱了（${sec()} 秒）`);
    return went();
  } finally { srv.proc.kill(); }
}
// 合起來：少一份也算沒過（那一份機器壞了，不能當成沒問題）
function sum(kind, dir, want) {
  if (kind === "mid") kind = "reach"; // 要登入、多人的：量出來的格式一樣，判法一樣
  const files = fs.readdirSync(dir, { recursive: true }).map(f => path.join(dir, String(f))), txt = files.filter(f => f.endsWith(".txt")).map(f => fs.readFileSync(f, "utf8")), out = [];
  const bad = txt.filter(t => !/｜結束碼 0｜/.test(t.split("\n")[0]));
  if (txt.length !== want) out.push(`✗ 分成 ${want} 份，回來 ${txt.length} 份（同壹個分支又送了同壹種檢查，前壹個會被取消；或是跑超過 28 分鐘）。這次的結果不完整，不能算數`);
  const rows = kind === "reach" ? files.filter(f => f.endsWith(".json")).flatMap(f => JSON.parse(fs.readFileSync(f, "utf8"))) : [];
  const broken = rows.length ? rows.filter(r => r.error || r.hscroll > 1).concat(require("./ui_reach.cjs").judgeRows(rows).fresh) : []; // 舊問題（ui_reach_known.json）不算
  const scripts = txt.filter(t => isScript(t.split("｜")[0].replace(/^# /, ""))); // 實測腳本：印的全部帶回來
  scripts.forEach(t => out.push(...t.split("\n").filter(l => /^#|^ *\d+ |✗|Error/.test(l))));
  for (const t of (kind === "reach" ? bad : txt).filter(x => !scripts.includes(x))) { const L = t.split("\n"); out.push(L[0], ...L.slice(1).filter(l => kind === "iphone" ? l.trim() : /^(✗|⚠|跳過|  +\S|\d+ |全部|都過|沒有發現|Error)/.test(l))); }
  const noRows = txt.length > 0 && txt.every(t => t.split("｜")[0].replace(/^# /, "").split("、").every(g => WALKS[g] || ALONE[g] || isScript(g))); if (noRows) txt.forEach(t => out.push(...t.split("\n").filter(l => /秒/.test(l) && l.startsWith("✓")))); // 走流程的不量按鈕
  if (kind === "reach" && !rows.length && !noRows) out.push("✗ 一次都沒有量到");
  if (kind === "reach" && new Set(rows.map(r => r.id)).size >= 100) out.push(...require("./reach_same.cjs").stale(rows)); // 全部量的時候才對（只量幾個畫面，算不出「平常」是幾分鐘）
  // 份數對不上（少了、多了）都是「不完整」，不是「沒過」：多出來的是別的結果混進來
  const cut = txt.filter(t => /^✗ .*分鐘還沒量完/m.test(t)), less = Math.abs(want - txt.length) + cut.length;
  const unfinished = cut.map(t => t.split("｜")[0].replace(/^# /, "")), found = broken.length > 0 || bad.some(t => !cut.includes(t) || /^✗ (?!.*分鐘還沒量完)/m.test(t));
  // 哪些畫面沒過（貼標籤量畫面的留言用）：點擊看量出來的，版面看印的「✗ 畫面（名字）@大小」
  const screens = uniq(broken.map(x => x.id).concat(out.map(l => (/^✗ ([^\s（@]+)（.*）@/.exec(l) || [])[1]).filter(Boolean)));
  return { less, unfinished, found, ok: txt.length === want && !bad.length && !broken.length && (kind !== "reach" || rows.length > 0 || noRows), lines: out, rows, screens };
}
// 結果分四種：過、量到問題（fail）、只是沒量完（incomplete）、兩種都有（both）
const verdict = r => (r.ok ? "pass" : r.less > 0 ? (r.found ? "both" : "incomplete") : "fail");
function verdictLines(r) {
  const v = verdict(r), who = r.unfinished && r.unfinished.length ? `：${r.unfinished.join("、")}` : "";
  if (v === "pass") return ["✓ 都過了"];
  if (v === "fail") return ["✗ 有沒過的"];
  const cut = `有 ${r.less} 份沒量完${who}（重跑那幾份就好；上面不能當成「都沒問題」）`;
  return v === "both" ? ["✗ 有量到問題（上面列的）", `✗ 另外這次不完整：${cut}`] : [`✗ 這次不完整，不是量到問題：${cut}`];
}
const WAIT_MIN = 120, QUEUE_MIN = 360, FLAGS = ["--screens", "--sizes", "--photos", "--all"]; // WAIT_MIN 只算跑的時間；排隊另外算，排超過 QUEUE_MIN 才放棄
// GitHub 說整次在跑，可是沒有一份在跑、有的還在排（等位子）：也算排隊
const realState = (st, jobs) => (st.status !== "completed" && !jobs.includes("in_progress") && jobs.some(x => x !== "completed") ? { status: "queued", conclusion: null } : st);
function watchState(id) {
  const G = require("../release/gh_lib.cjs"), st = G.runState(id);
  if (st.status === "completed") return st;
  return realState(st, G.ghRun(["api", `repos/${G.REPO}/actions/runs/${id}/jobs?per_page=100`, "--jq", ".jobs[].status"]).out.split(/\s+/).filter(Boolean));
}
const mins = ms => Math.round(ms / 60000);
const waitOpts = () => {
  let told = 0; // 上次說到第幾個 5 分鐘
  return { fetchState: watchState, queueFree: true, queueCapMs: QUEUE_MIN * 60000, onWait: w => { const k = Math.floor(w.queuedMs / 300000); if (w.inLine && (k > told || w.queuedMs === 10000)) { told = k; console.log(w.queuedMs === 10000 ? "在排隊（排隊的時間不算進等待上限）" : `還在排隊（排了 ${mins(w.queuedMs)} 分鐘），繼續等`); } } };
};
// 那壹次的「合起來」：剛跑完的時候紀錄常常還抓不到，多抓幾次
const summaryOf = (log, body) => log.split("\n").filter(l => l.startsWith("合起來\t")).map(body).filter(l => l.startsWith("│")).map(l => l.slice(1)).join("\n");
function fetchSummary(id, getLog, body, nap, times = 6) {
  for (let i = 0; i < times; i++) { if (i) nap(10000); const said = summaryOf(getLog(id), body); if (said) return said; }
  return "";
}
// 沒有「合起來」可以印的時候說什麼。還沒跑完就寫還沒跑完，不寫成沒有結果
function noResult(r) {
  const next = `\n網址：${r.url}\n接著看（不會重按）：npm run cloud -- see ${r.id}`;
  if (r.late) return `✗ 還沒跑完（跑了 ${mins(r.waitedMs)} 分鐘、排隊 ${mins(r.queuedMs)} 分鐘），這裡不等了。它在 GitHub 上還在繼續，不要重按，也不要當成沒問題${next}`;
  if (r.conclusion === "cancelled") return `✗ 這次被取消了（同一個分支又送了同一種檢查，或有人按掉），沒有結果\n網址：${r.url}`;
  return `✗ 跑完了（GitHub 說${r.ok ? "過了" : "沒過"}），可是紀錄抓不下來，上面有什麼還沒看到${next}`;
}
// 不認得的選項就停：以前寫錯會照樣送出去跑，還會把同一個分支正在跑的那次取消（12-24）
const odd = argv => argv.slice(1).filter(x => x.startsWith("--") && !FLAGS.includes(x));
// 印那壹次的結果、抓照片。回傳結束碼
function report(r, argv) {
  const { spawnSync } = require("../dev/child.cjs"), { runLog, sleep } = require("../release/gh_lib.cjs"), { logBody } = require("../release/wf_run.cjs"), val = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] || "" : ""; };
  const said = r.late ? "" : fetchSummary(r.id, runLog, logBody, sleep);
  console.log(said || noResult(r));
  if (val("--photos") && !r.late) { // 抓照片：每台一包，全部放進同一個資料夾
    const dir = path.resolve(val("--photos")), tmp = fs.mkdtempSync(path.join(require("os").tmpdir(), "cloud_photos_")), g = spawnSync("gh", ["run", "download", String(r.id), "-D", tmp], { cwd: ROOT, encoding: "utf8" });
    const l = g.status ? [] : fs.readdirSync(tmp, { recursive: true }).map(String).filter(f => /\.(jpg|png)$/.test(f)); fs.mkdirSync(dir, { recursive: true });
    l.forEach(f => fs.copyFileSync(path.join(tmp, f), path.join(dir, path.basename(f)))); fs.rmSync(tmp, { recursive: true, force: true });
    console.log(g.status ? "✗ 照片抓不下來：" + (g.stderr || "").trim() : `照片 ${l.length} 張：${dir}`);
  }
  return r.ok && said ? 0 : 1;
}
// 接著看已經按下去的那壹次
function see(argv) {
  const id = argv[1] || "";
  if (!/^\d+$/.test(id)) throw new Error("要寫那壹次的編號：npm run cloud -- see 編號（網址最後那串數字）");
  const G = require("../release/gh_lib.cjs"), url = `https://github.com/${G.REPO}/actions/runs/${id}`;
  console.log(url);
  const w = G.waitRun(id, Object.assign({ intervalMs: 10000, maxMs: WAIT_MIN * 60000 }, waitOpts()));
  return report({ id, url, ok: w.ok, late: w.timedOut, conclusion: w.conclusion, waitedMs: w.waitedMs || 0, queuedMs: w.queuedMs || 0 }, argv);
}
function local(argv) {
  if (odd(argv).length) throw new Error(`不認得 ${odd(argv).join("、")}：只有 ${FLAGS.join("、")}`);
  const kind = argv[0], val = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] || "" : ""; }, { spawnSync } = require("../dev/child.cjs"), git = a => { const r = spawnSync("git", a, { cwd: ROOT, encoding: "utf8" }); if (r.status) throw new Error((r.stderr || "").trim()); return r.stdout.trim(); };
  const br = git(["branch", "--show-current"]);
  if (!br || br === "main") throw new Error("要在自己的分支上跑");
  let screens = val("--screens"), sizes = val("--sizes");
  if (!screens && !argv.includes("--all") && (kind === "ui" || kind === "reach")) {
    const C = require("./changed_screens.cjs"); git(["fetch", "-q", "origin", "main"]);
    const d = C.diff(git(["merge-base", "origin/main", "HEAD"]), "HEAD"), l = C.lists(d.changed, d.widths, undefined, d.names, d.text)[kind];
    if (!l.run) { console.log("✓ 都過了（這個分支沒有改到畫面，不用量；要量全部加 --all）"); return 0; }
    screens = l.list; sizes = sizes || l.sizes;
    console.log(`只量改到的畫面、${sizes || "四種大小"}：${screens ? screens.split(",").length + " 個" : "認不出是哪幾間，全部畫面"}（要 16 種大小、全部加 --all）`);
  }
  const n = plan(kind, screens, sizes).length;
  if (git(["status", "--porcelain", "--untracked-files=no"])) throw new Error("還有沒 commit 的改動：GitHub 上跑的是推上去的那份");
  git(["push", "-q", "origin", `HEAD:refs/heads/${br}`]);
  const { dispatch } = require("../release/gh_lib.cjs");
  console.log(`分成 ${n} 份在 GitHub 上跑…`);
  { const w = require("../dev/team.cjs").warnClash(); if (w) console.log(w); } // 做到一半就先知道跟誰撞，不要等到上線（12-23）
  const r = dispatch(WF, { kind, screens, sizes }, { ref: br, maxMs: WAIT_MIN * 60000, noRetry: true, queueMin: 0, wait: waitOpts(), onId: (id, url) => console.log(url) });
  return report(r, argv);
}
async function main() {
  const [a, ...rest] = process.argv.slice(2), E = process.env;
  if (a === "plan") { const j = plan(E.KIND, E.SCREENS, E.SIZES); let busy = []; try { busy = busyNow(); } catch (e) { console.error("看不到哪些位子空著，照編號錯開：" + e.message); } console.error("每個位子前面有幾份：" + busy.join(" ")); console.log(`jobs=${JSON.stringify(slotted(j, +E.GITHUB_RUN_NUMBER || 0, !!E.PARALLEL, busy))}\nn=${j.length}`); return 0; }
  if (a === "run") return run(JSON.parse(E.JOB));
  if (a === "sum") {
    const r = sum(E.KIND, OUT, +E.N), log = console.log, L = [...r.lines]; console.log = (...x) => L.push(...x.join(" ").split("\n")); if (r.rows.length) require("./ui_reach.cjs").print(r.rows); console.log = log;
    L.push(...verdictLines(r)); L.forEach(l => console.log("│" + l)); if (E.GITHUB_OUTPUT) fs.appendFileSync(E.GITHUB_OUTPUT, `verdict=${verdict(r)}\nscreens=${r.screens.join(",").replace(/[\r\n]/g, "")}\nunfinished=${r.unfinished.join(",").replace(/[\r\n]/g, "")}\n`); if (E.GITHUB_STEP_SUMMARY) fs.appendFileSync(E.GITHUB_STEP_SUMMARY, "```\n" + L.join("\n") + "\n```\n"); return r.ok ? 0 : 1;
  }
  return a === "see" ? see([a, ...rest]) : local([a, ...rest]);
}
module.exports = { PLAYS, WITH, PLAY_MIN, JOB_MIN, again, verdict, verdictLines, DAILY, busySlots, plan, deal, sum, waitOpts, odd, realState, summaryOf, fetchSummary, noResult, WAIT_MIN, QUEUE_MIN, SAFE, limit: MAX, SLOTS, slotted, listOf, minutes, LONG, SLOWEST, STOP_MIN, TOP, CAS, HEAVY };
if (require.main === module) main().then(c => process.exit(c || 0), e => { console.error("✗ " + e.message); process.exit(1); });
