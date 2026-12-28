// ================================================================
//  假伺服器（翊文 11-22：「賭場要登入才打得開，有沒有辦法讓他做一個測試的方式，不用登入」）。
//  只在 npm run dev 載入（debug_boot.js 用 import() 載入，debug_boot 又只有 DEV 才載入，正式的 dist/ 沒有；code_rules 第 8 項擋）。
//  做什麼：把 NET 換成一個「已經登入、不連任何網路」的假的。賭場、銀行叫 NET.call 時，回的是 mock/fixtures.json 錄下來的真伺服器回應
//  （tools/dev/mock_record.cjs 對模擬器真的叫一次錄的，形狀就是伺服器回的）。網址 #casino、#casino:餐車、#bank:財報 就能直接看，不用登入、不用開模擬器。
//  只能看畫面：會動錢、改狀態的動作（發牌、買賣、存提…）回「假伺服器不處理」。要測規則、動到錢，用模擬器登入（docs/操作/本機模擬器實測.md）。
//  調狀態：網址加 ?mock&chips=5000（籌碼多少），或在 console 叫 __mock.set({ chips: 5000 })；理智用 #casino:lowsan 之類（debug_boot 本來就有）。
// ================================================================
import { NUM } from "../../../shared/core/config.js";
import { newParty } from "../../../shared/social/party.js";
import { voteCast, voteHistory, votePhase, voteSettle, voteTimes, voteView } from "../../../shared/story/vote.js";
import { NetError } from "./net_error.js";
import { NET } from "./net_firebase.js";
import { waitSave } from "./save_wait.js";
import { setChips } from "./ui_core.js"; import { UI } from "./ui_dom.js";
import FIX from "./mock/fixtures.json";
import { copyMock } from "./mock/copy_mock.js";
import { cashMock } from "./mock/cash_mock.js";
import { fxmMock } from "./mock/fxm_mock.js";
import { fillGrpHist, stockHistMock } from "./mock/stock_hist_mock.js";
import { fxaMock, fxaStockMock, fxChartMock, fxMock, holdMock } from "./mock/fx_mock.js";
import { PLAY_ACTS, playMock, truckMock, truckMockBuy, pedMock, pedMockBuy, ringMock, ringMockAct } from "./mock/play_mock.js";
import { econMock, econMockLeft, econMockView } from "./mock/econ_mock.js";
import { reportMock } from "./mock/report_mock.js";
import { mailMock } from "./mock/mail_mock.js"; import { boardMock, peopleMock } from "./mock/people_mock.js";
import { holdemAnswer, holdemTablesMock } from "./mock/holdem_mock.js";
import { raceAnswer, raceLag } from "./mock/race_mock.js";
import { tableMockAsk, tableMockChat, tableMockView } from "./mock/table_mock.js";
fillGrpHist(FIX);

export const MOCK_UID = "mock-me", MOCK_NICK = "測試館友";
export const mockKey = (fn, d) => [fn, d && d.act, d && d.op].filter(Boolean).join(":");
const clone = x => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
const OV = {};
const wait = ms => new Promise(r => setTimeout(r, ms));

// 把「籌碼多少」這類調整蓋到回應上（錢包、狀態列、桌子的 chips）
function apply(r) {
  if (!r || typeof r !== "object") return r;
  if (r.bankHall && r.bankHall.cashflow === undefined) r.bankHall.cashflow = cashMock(voteParam("cash"));
  if (r.bankHall) r.truck = truckMock(voteParam("truck") || "choco", (r.wallet || {}).chips || 0);
  if (r.bankHall) r.peddler = pedMock(/[?&]ped\b/.test(location.search) ? voteParam("ped") || "on" : "", (r.wallet || {}).chips || 0);
  if (r.bankHall && /[?&]meta\b/.test(location.search)) r.meta = { price: NUM.casino.holdem.items.meta.price, owned: voteParam("meta") === "own" || metaHave, askBB: NUM.casino.holdem.items.meta.ask, perDay: NUM.casino.holdem.items.meta.perDay, why: "" }; // ?mock&meta=1｜own：精品部的元宇宙眼鏡
  if (r.bankHall) r.rings = ringMock(voteParam("rings"), (r.wallet || {}).chips || 0);
  if (r.bankHall && !r.bankHall.fx) r.bankHall.fx = fxMock(voteParam("fx")); // 外匯：錄下來的回應還沒有這塊（?mock&fx=closed|stale|empty|off）
  if (r.bankHall && r.bankHall.fxm === undefined) r.bankHall.fxm = fxmMock(voteParam("fxm")); // 外匯保證金帳戶（決定 0179）：?mock&fxm=warn|empty|off
  const S = r.bankHall && r.bankHall.stocks;
  if (S && S.lev && !S.lev.hold) holdMock(S);
  if (S && !S.fxa) fxaStockMock(S, voteParam("fxa")); // 外資帳戶（決定 0177）：美股改美金的樣子
  if (r.bankHall && r.bankHall.fxa === undefined) r.bankHall.fxa = fxaMock(voteParam("fxa")); // ?mock&fxa=closed|stale|empty|owe|off
  if (r.wallet && r.econ !== undefined && !r.econRes) { r.econCard = econMockView(voteParam("econ")); r.econ = econMockLeft(voteParam("econ")); } // 拚經濟小遊戲：用這個分頁的假錢包（mock/econ_mock.js，?mock&econ=run|top|done|crowd）
  if (OV.chips != null) {
    if (typeof r.chips === "number") r.chips = OV.chips;
    if (r.wallet && typeof r.wallet.chips === "number") r.wallet.chips = OV.chips;
    if (r.view && typeof r.view.chips === "number") r.view.chips = OV.chips;
  }
  return r;
}
const NOPE = key => ({ ok: false, reason: "（假伺服器不處理這個動作；要測規則請用模擬器登入）", mock: key });
// 德州的假牌局在 mock/holdem_mock.js（?mock&holdem=play…）；也可以 __mock.set({ holdem: "over" })
const holdemMode = () => OV.holdem || voteParam("holdem") || "";
// ?mock&coming：桌邊多壹位「打完這手就過來」（看那一行和取消鈕，決定 0278）
const withComing = (r, who = { id: "v-bin", name: "彬彬" }) => ((OV.coming != null || new URLSearchParams(location.search).has("coming")) && r && r.view ? Object.assign({}, r, { view: Object.assign({}, r.view, r.view.seats && r.view.seats.length > 3 ? { seats: r.view.seats.filter(x => x.nick !== "小雨") } : {}, { coming: [{ ...who, mine: true, host: MOCK_UID, until: Date.now() + 180000 }] }) }) : r);
const holdemReply = (mode, d) => withComing(holdemAnswer(mode, d, MOCK_UID) || NOPE(mockKey("casinoHoldem", d)));
// 桌子（pid 不是真的）：德州、21 點同桌的後續動作一律回錄下來的那張桌子畫面
function tableAnswer(name, d) {
  const open = FIX.responses[`${name}:open`], mode = voteParam("table");
  if (name === "casinoTable" && mode && ["open", "join", "tick"].includes(d.act)) return withComing({ ok: true, pid: "mock-table", view: tableMockView(mode, MOCK_UID, MOCK_NICK) }); // 同桌的假牌局（?mock&table=play…）
  if (name === "casinoTable" && mode && /^(npcAsk|unwait)/.test(d.act)) return Object.assign(tableMockAsk(d), { view: Object.assign(tableMockView(mode, MOCK_UID, MOCK_NICK), { seq: 9 }) });
  if (!open) return NOPE(mockKey(name, d));
  if (["buyin", "join", "tick", "npcWho"].includes(d.act)) return d.act === "npcWho" ? { ok: true, who: [], off: [] } : { ok: true, pid: open.pid, view: clone(open.view) };
  return NOPE(mockKey(name, d));
}
// 交代人的聊聊、送佩佩、接拜託：只在畫面上走完（不記熟識度、不動錢），讓小框裡的按鈕按得下去、看得到回的話
const TAPS = {};
function giverAnswer(d) {
  if (d.op === "tap") { const n = (TAPS[d.id] = (TAPS[d.id] || 0) + 1); return { ok: true, n, over: n > 8, lv: 0, up: false, rev: 1 }; }
  if (d.op === "gift") return { ok: true, react: "ok", up: false, lv: 0, rev: 1 };
  if (["heard", "ask", "askDone", "visit"].includes(d.op)) return { ok: true, rev: 1 };
  return null;
}
// 全館投票（storyVote，決定 0166）的假伺服器：規則跑真的（shared/story/vote.js），資料只在記憶體，投了、改了畫面會跟著變。
// 網址 ?mock&vote=before|open|voted|locked|counting|result|missed|nobody：假裝現在是那個時候（NET.voteNow）；不帶就是真的現在。
//   &votewhy=before|closed|badChoice|noName|longName|badName|noChange：下壹次投票被這個理由擋下來（不附 reason，畫面用備用句子）；net：投票時斷線一次；netpeek：看的時候壹直斷線。
// 或在 console 叫 __mock.set({ vote: "counting" })、__mock.set({ votewhy: "net" })，再打開投票畫面。館史的字是假的佔位，不是結局
const VOTE_FAKE_NAME = "測試的名字";
let VOTE = null;
function voteParam(k) { return OV[k] != null ? OV[k] : new URLSearchParams(location.search).get(k) || ""; }
function voteBox() {
  const mode = voteParam("vote");
  if (VOTE && VOTE.mode === mode) return VOTE;
  const t = voteTimes(), H = 3600000;
  const at = { before: t.opensAt - 18 * H, open: t.opensAt + 26 * H, voted: t.opensAt + 26 * H, locked: t.opensAt + 50 * H, counting: t.closesAt + 2 * H, result: t.resultAt + 3 * H, missed: t.resultAt + 3 * H, nobody: t.resultAt + 3 * H }[mode];
  const mine = ["voted", "locked", "counting", "result"].includes(mode) ? { choice: "write", name: VOTE_FAKE_NAME, at: t.opensAt + H, changes: mode === "locked" ? 1 : 0, late: false } : null;
  const counts = mode === "nobody" ? { write: 0, blank: 0, return: 0 } : { write: 7, blank: 9, return: 4 };
  VOTE = { mode, skew: at ? at - Date.now() : 0, mine, state: { counts: Object.assign({}, counts), late: {}, result: null }, used: "" };
  return VOTE;
}
const voteNow = () => Date.now() + voteBox().skew;
function voteAnswer(d) {
  const B = voteBox(), why = voteParam("votewhy"), drop = () => Promise.reject(new NetError(0, "offline", "（假伺服器）斷線"));
  if (why === "netpeek") return drop();
  let refused = null;
  if (d.op === "vote") {
    if (why === "net" && B.used !== "net") { B.used = "net"; return drop(); }
    if (why && why !== "net" && B.used !== why) {
      B.used = why; refused = { why };
      const t = voteTimes();
      if (why === "closed") B.skew = t.closesAt + 60000 - Date.now(); // 讓畫面真的走到那個狀態
      if (why === "before") B.skew = t.opensAt - 3600000 - Date.now();
      if (why === "noChange" && B.mine) B.mine.changes = 1;
    } else {
      const c = voteCast(B.state, B.mine, { choice: d.choice, name: d.name }, voteNow());
      if (!c.ok) refused = { why: c.why, reason: c.reason };
      else if (c.changed) { B.state = c.state; B.mine = c.mine; }
    }
  }
  const now = voteNow(), s = voteSettle(B.state, now);
  B.state = s.state;
  const history = B.state.result && votePhase(now) === "result" ? [Object.assign(voteHistory(B.state.result), { title: "（館史第壹則・測試標題）", text: "（館史第壹則・測試字）\n（第二行也是測試字：看換行和長一點的句子放不放得下，這裡不是真的內容。）" })] : []; // 壹檢查略過
  return Promise.resolve(Object.assign({ ok: !refused }, refused, voteView(B.state, B.mine, now, history)));
}
let metaHave = false;
export function mockCall(name, d = {}) {
  const key = mockKey(name, d);
  let r;
  if (d.act && !OV.hung && voteParam("hang") === d.act) { const ms = +voteParam("hangms"); if (!ms) return new Promise(() => {}); return wait(ms).then(() => { OV.hung = true; return mockCall(name, d); }); } // 看「還在等」的畫面：?mock&hang=open（正在入座）、sbInfo（翻開轉盤、本子）、join（同桌入座）。加 &hangms=1500：等 1.5 秒就載好（看標誌淡出）
  if (name === "boardStep" && d.act === "open") return wait(20).then(() => ({ ok: true, pid: "mock-board" }));
  if (name === "coopNpc" && d.act === "who") return wait(30).then(() => ({ ok: true, list: [{ id: "v-mimi", name: "米米", role: "carry", san: 60, chance: 70, giftChance: 90, cool: 0 }], off: [{ id: "v-poet", name: "阿墨", why: "正在別桌，約 6 分鐘" }, { id: "v-taxi", name: "成哥", why: "今天被邀滿了，明天再來" }, { id: "v-student", name: "小考", why: "累了，明天再來" }] })); // 地下邀旅客的名單，含邀不到的
  if (name === "socialNews" && voteParam("mail")) return wait(30).then(mailMock); // 信箱有拍賣行、還款專員的信（?mock&mail=1）
  if (name === "storyVote") return wait(250).then(() => voteAnswer(d));
  if (name === "casino" && d.act === "open" && voteParam("last")) { const go = x => playMock(clone(FIX.responses["casino:open"]), x, voteParam), v = go({ act: "deal", text: "42000" }); return wait(30).then(() => apply(voteParam("last") === "half" ? v : go({ act: "stand", seq: v.round.seq }))); } // 進門前打過壹手：?mock&play=1&last=1 打完了、last=half 打到壹半
  if (name === "casino" && d.act === "peddler") return wait(300).then(() => { pedMockBuy(d.k); return apply(clone(FIX.responses["casino:open"])); });
  if (name === "casino" && d.act === "metaBuy") return wait(300).then(() => { metaHave = true; return apply(clone(FIX.responses["casino:open"])); });
  if (name === "casino" && d.act === "truckItem") return wait(300).then(() => { truckMockBuy(d.k); return apply(clone(FIX.responses["casino:open"])); });
  if (name === "casino" && (d.act === "ringBuy" || d.act === "ringWear")) return wait(300).then(() => { ringMockAct(d); return apply(clone(FIX.responses["casino:open"])); });
  if (name === "casino" && PLAY_ACTS.includes(d.act)) return wait(120).then(() => apply(playMock(clone(FIX.responses["casino:open"]), d, voteParam))); // 21 點、轉盤、大禮包、餐車：真規則、假錢包（?mock&slot=24、?mock&stars=5、?mock&play=1）
  if (name === "casino" && d.act === "econCard") return wait(80).then(() => apply(econMock(voteParam("econ"), d))); // 拚經濟小遊戲：真規則、假錢包
  if (name === "casino" && d.act === "report") return wait(40).then(() => reportMock(voteParam("rpt"))); // 日報：假的帳、真規則（?mock&rpt=first|old）
  if (name === "casino" && d.act === "fx" && d.op === "chart") return wait(60).then(() => fxChartMock(d.id, d.tf)); // 外匯走勢圖（手寫的假資料）
  if (name === "casino" && d.act === "stockHist") return wait(80).then(() => stockHistMock((((FIX.responses["casino:open"] || {}).bankHall || {})[d.mk === "grp" ? "gs" : "stocks"] || {}).list && ((FIX.responses["casino:open"].bankHall[d.mk === "grp" ? "gs" : "stocks"].list).map(x => (d.mk === "grp" ? Object.assign({}, x, { market: "grp" }) : x))), d.mk, voteParam("hist"))); // 股票 7日／30日（?mock&hist=few|none）
  if (name === "casinoCopy") return wait(60).then(() => apply(copyMock(FIX, voteParam("copy"), NOPE(mockKey(name, d)), d))); // 跟單（?mock&copy=none）
  if (name === "casino" && d.act === "giver" && !(key in FIX.responses) && giverAnswer(d)) return wait(30).then(() => giverAnswer(d));
  if (name === "casinoRace" && voteParam("race")) { r = withComing(raceAnswer(voteParam("race"), d, MOCK_UID), { id: "v-kid", name: "糯糯" }); if (raceLag()) return wait(raceLag()).then(() => apply(r)); }
  else if (name === "casinoHoldem" && holdemMode()) r = holdemReply(holdemMode(), d);
  else if ((name === "casinoTable" || name === "casinoHoldem") && (d.act !== "open" || (name === "casinoTable" && voteParam("table")))) r = tableAnswer(name, d);
  else if (key in FIX.responses) r = clone(FIX.responses[key]);
  else { r = NOPE(key); console.warn("[假伺服器] 沒有這個呼叫的假資料：", key, "→ 到 web/src/core/mock/calls.json 加，再 npm run mock:record"); }
  return wait(30).then(() => apply(r));
}

const WATCH = {}; // 畫面在看哪些路徑（__mock.push 用）
export function installMock(opts = {}) {
  if (window.__mock && window.__mock.on) return window.__mock;
  const q = new URLSearchParams(location.search);
  if (q.has("chips")) OV.chips = Number(q.get("chips"));
  if (opts.chips != null) OV.chips = opts.chips;
  const pid = (FIX.responses["casinoHoldem:open"] || {}).pid;
  const me = { id: MOCK_UID, nick: MOCK_NICK, invisible: false, email: "mock@dev.local" };
  const def = (k, get) => Object.defineProperty(NET, k, { get, configurable: true });
  def("loggedIn", () => true); def("me", () => me); def("state", () => "online"); const crowd = voteParam("people") ? peopleMock(me) : []; /* ?mock&people=1：館裡有人、榜單有字 */ def("roster", () => crowd); def("rev", () => 1);
  Object.assign(NET, {
    call: mockCall, readBoard: async () => (voteParam("people") ? boardMock() : null),
    flush: () => (voteParam("stuck") ? new Promise(() => {}) : Promise.resolve()), // ?mock&stuck=1：存檔壹直送不完
    saved: ms => waitSave(() => NET.flush(), () => false, ms), // 存檔略過：假的，時限在 waitSave
    saveSoon: () => {}, save: () => Promise.resolve({ conflict: false, rev: 1 }), dropPending: () => {}, recover: () => Promise.resolve(null),
    where: () => true, connect: () => {}, disconnect: () => {},
    watch: (path, cb) => { WATCH[path] = cb; if (path === "casinoChat/mock-table") setTimeout(() => cb(tableMockChat(Date.now())), 1500); if (path === "holdemTables") setTimeout(() => cb(holdemTablesMock(location.search)), 50); return () => {}; },
    // 讀 RTDB：目前只有「我在哪一桌」有東西（德州桌）；其他都沒有
    read: async path => (path === `partyOf/${MOCK_UID}` ? null : path === `parties/${pid}` ? newParty({ pid, kind: "holdem", leader: MOCK_UID, leaderNick: MOCK_NICK, now: Date.now() }) : null),
  });
  UI.net = true; UI.localPlay = false; // debug_boot 的 #畫面 設了 localPlay（不連伺服器）：銀行看它決定要不要跟伺服器拿資料，假的也要拿
  setChips(OV.chips != null ? OV.chips : ((FIX.responses["casino:peek"] || {}).chips || 0));
  if (voteParam("vote")) NET.voteNow = voteNow; // 投票畫面看假的時間（ui_vote.js）
  window.__mock = { on: true, push: (path, x) => { if (WATCH[path]) WATCH[path](x); } /* 假裝伺服器推來新畫面 */, set(o) { Object.assign(OV, o || {}); if (OV.chips != null) setChips(OV.chips); if (o && ("vote" in o || "votewhy" in o)) { VOTE = null; if (voteParam("vote")) NET.voteNow = voteNow; else delete NET.voteNow; } }, calls: () => Object.keys(FIX.responses) };
  return window.__mock;
}
