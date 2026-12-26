// ================================================================
//  佩佩賽跑的假資料（決定 0265）。照 docs/規劃/多人/佩佩賽跑規劃.md 第六節「給畫面的樣子」。
//  網址 ?mock&race=cheer｜throwed｜bet1｜run1｜bet2｜pay｜rest｜open#casino:賽跑。規則還沒寫好以前畫面用它；不算真的賠率。
// ================================================================
const L = 16;
const SECS = { cheer: 8, bet1: 12, run1: 6, bet2: 10, run2: 5, pay: 4, rest: 8 };
const names = [["u-mi", "阿咪", false], ["npc:v-jet", "傑哥", true], ["npc:v-wei", "阿偉", true], ["npc:v-binbin", "彬彬", true], ["npc:v-amah", "阿偉的阿嬤", true]];
const SAY = ["我跟你說，看腳就知道。", "不要啦，跑快一點啦！", "對不起，我幫你加油了。", "牠背那麼多，好可憐。"];
let me = null; // 這個分頁的假桌子

const state = (step, uid) => {
  const bets = step === "cheer" ? [] : [{ k: "first", p: 1, amt: 10000, m: 2.1 }];
  const cells = Array.from({ length: L }, () => []);
  // 黃、紅疊在第 7 格（紅在上面），黑在第 6 格，綠第 4 格，虹彩第 2 格
  cells[7] = [1, 0]; cells[6] = [3]; cells[4] = [2]; cells[2] = [4];
  const seat = (id, name, npc, i) => ({ uid: id, name, npc, me: id === uid, cheer: step === "cheer" ? null : [0, 1, 1, 2, 4][i], ready: i === 2, net: step === "pay" ? [21000, -10000, 8000, -5000, 0][i] : null, off: false,
    bets: step === "cheer" || step === "bet1" ? [] : [{ k: i % 2 ? "last" : "first", p: [1, 4, 0, 3, 2][i], amt: [10000, 5000, 20000, 1000, 0][i], m: 2.4 }].filter(b => b.amt) });
  return {
    r: 3, race: 3, leg: 2, step, until: Date.now() + SECS[step] * 1000, n: 7, L, cells,
    things: [{ at: 9, d: 1, by: "u-mi" }, { at: 11, d: -1, by: "npc:v-jet" }],
    up: step === "cheer" ? null : 1, left: step === "run1" || step === "bet2" ? [2, 4] : step === "run2" ? [] : [0, 1, 2, 3, 4],
    odds: { first: step === "bet2" ? [1.9, 2.4, 6.5, 3.8, 20] : [2.4, 2.1, 4.8, 3.2, 14], last: step === "bet2" ? [12, 16, 2.2, 5.5, 1.3] : [9.5, 11, 2.8, 4.6, 1.5] },
    max: { first: [2000000, 2000000, 1000000, 1500000, 250000], last: [500000, 450000, 1800000, 1000000, 3000000] },
    seats: [{ uid, name: "你", npc: false, me: true, cheer: null, ready: false, net: step === "pay" ? 21000 : null, off: false, bets }, ...names.map((n, i) => seat(n[0], n[1], n[2], i))],
    mine: { cheer: null, threw: null, banana: 1, pillows: [{ key: "cloud", name: "雲朵抱枕", n: 2 }, { key: "frog", name: "青蛙抱枕", n: 1 }], bets, chips: 9960000 },
    runs: step === "run1" || step === "bet2" || step === "pay" ? [{ p: 1, roll: 2, up: false, from: 5, to: 7, carry: [0], hit: null }] : [],
    rank: [0, 1, 3, 2, 4],
    pay: step === "pay" ? { first: 0, last: 4, rows: [{ uid, net: 21000 }, { uid: "npc:v-jet", net: -10000 }] } : null,
    say: [{ n: 1, uid: "npc:v-jet", text: SAY[0] }, { n: 2, uid: "npc:v-binbin", text: SAY[2] }],
    sum: step === "rest" ? 0 : null,
  };
};

// mode：網址的 race=…；d：畫面送的動作。回傳跟伺服器一樣的形狀
export function raceAnswer(mode, d, uid) {
  if (d.act === "npcWho") return { ok: true, who: [], off: [] };
  if (d.act === "leave") { me = null; return { ok: true }; }
  if (mode === "open" && d.act === "open" && !me) return { ok: true, pid: null, view: null };
  if (!me || me.mode !== mode) me = { mode, view: state(mode === "open" ? "cheer" : mode === "throwed" ? "cheer" : mode, uid) };
  const v = me.view, mine = v.mine, self = v.seats.find(s => s.me);
  if (d.act === "cheer") { mine.cheer = self.cheer = d.p; }
  if (d.act === "throw") {
    mine.threw = d.k; if (d.k === "banana") mine.banana = 0; else { const p = mine.pillows.find(x => x.key === d.key); if (p) p.n--; }
    v.things.push({ at: d.at, d: d.k === "banana" ? -1 : 1, by: uid });
  }
  if (d.act === "bet") {
    if (mine.chips < d.amt) return { ok: false, reason: "籌碼不夠。" };
    mine.chips -= d.amt; const bet = { k: d.k, p: d.p, amt: d.amt, m: v.odds[d.k][d.p] }; mine.bets.push(bet);
  }
  if (d.act === "ready") self.ready = true;
  if (d.act === "tick" && v.until < Date.now()) v.until = Date.now() + SECS[v.step] * 1000; // 假的：停在這一步
  return { ok: true, pid: "mock-race", view: JSON.parse(JSON.stringify(v)) };
}
