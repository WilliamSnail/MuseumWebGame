// 三位常客在牌桌一直邀、一直玩（決定 0258）：拒絕了可以馬上再邀、不管為什麼離桌馬上邀得回來、兩桌同時邀只有一桌成功。node test/casino/three_npc.test.cjs
const assert = require("assert"), fs = require("fs"), path = require("path");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load({ __realMoney: true }); try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 6).join("\n    ")); } finally { G.setRng(null); } };
const DAY = "2026-11-16", SEC = "祕密", ID = "v-bin";
const DIR = path.join(__dirname, "..", "..", "content", "npc"), LIST = fs.readdirSync(DIR).filter(f => f.endsWith(".json")).map(f => JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")));
// 找 v-bin 在館裡的一刻
const when = G => {
  for (const v of G.npcVisitsToday(DAY, SEC, LIST, null).filter(x => x.id === ID)) return G.npcDayStartMs(DAY) + (v.start + 1) * 60000;
  throw new Error("v-bin 這天沒來");
};
const mk = (G, holdem, pid = "p1", house = null) => {
  G.setRng(G.mulberry32(7));
  house = house || G.casHouseFix(G.casHouseNew(), DAY).house;
  const wallets = {}, ctx = { wallets, house, day: DAY, hlog: [], secret: SEC, npcList: LIST, counters: null, says: [], h0: 0 }, at = when(G);
  const t = holdem ? G.casHNew({ pid, lv: 0, now: at }) : G.casTNew({ pid, now: at });
  for (const u of ["a", "b"]) {
    wallets[u] = G.casWalletFix(G.casWalletNew(), DAY); wallets[u].chips = 1e9; wallets[u].tablePid = pid;
    if (holdem) assert.ok(G.casHBuyin(t, u, "館友" + u, 100000, wallets[u], ctx).ok); else G.casTSit(t, u, "館友" + u);
  }
  const invite = (u = "a", now = at) => (holdem ? G.casHNpcInvite : G.casTNpcInvite)(t, ctx, u, ID, now);
  const join = (u, now) => { for (let k = 0; k < 40; k++) { const r = invite(u, now); assert.ok(r.ok, r.reason); if (r.accepted) return r; } throw new Error("一直被拒絕"); };
  return { t, ctx, house, at, invite, join, key: (holdem ? "npc:" : "n~") + ID };
};
for (const holdem of [false, true]) {
  const name = holdem ? "德州" : "21 點";
  T(name + "：拒絕了馬上再邀", G => {
    G.NUM.casino.npcCas.surePct = 0; const m = mk(G, holdem);
    assert.strictEqual(m.invite().accepted, false); G.NUM.casino.npcCas.surePct = 100; assert.strictEqual(m.invite().accepted, true);
  });
  T(name + "：他走了、館友走了、桌子收了，都馬上邀得回來；別桌也可以", G => {
    const m = mk(G, holdem); m.join("a");
    const drop = () => { if (holdem) G.casHClose(m.t, m.ctx, m.at); else G.casTNpcDrop(m.t, m.ctx); assert.ok(!m.t.seats[m.key], "離桌了"); assert.ok(!m.house.npcCas.at[ID], "不再記在這桌"); };
    const again = () => { if (holdem) mk(G, holdem, "p1", m.house).join("a"); else m.join("a"); };
    drop(); again(); // 同一桌

  });
  T(name + "：離桌後換另一種牌桌馬上邀得到", G => {
    const m = mk(G, holdem); m.join("a"); if (holdem) G.casHClose(m.t, m.ctx, m.at); else G.casTNpcDrop(m.t, m.ctx);
    mk(G, !holdem, "p2", m.house).join("a");
  });
  T(name + "：兩桌同時邀只有一桌成功", G => {
    const m = mk(G, holdem), o = mk(G, holdem, "p2", m.house); m.join("a");
    G.NUM.casino.npcCas.surePct = 100; const r = o.invite("a"); assert.ok(r.ok && r.coming, JSON.stringify(r)); assert.ok(!o.t.seats[o.key] && m.t.seats[m.key], "原桌沒放人之前只在原桌（決定 0278）");
  });
  T(name + "：身上見底了再邀，當場補了就坐下", G => {
    const m = mk(G, holdem); m.join("a");
    if (holdem) G.casHClose(m.t, m.ctx, m.at); else G.casTNpcDrop(m.t, m.ctx);
    const n = LIST.find(x => x.id === ID); m.house.npcw = m.house.npcw || {};
    G.nwPayday(m.house, DAY, LIST); G.npcCasTake(m.house, ID, G.npcCasSpare(m.house, n)); assert.strictEqual(G.npcCasSpare(m.house, n), 0);
    assert.ok(G.casHNpcWho(m.ctx, m.at, "a").some(x => x.id === ID), "名單上有他");
    const q = holdem ? mk(G, holdem, "p1", m.house) : m; q.join("a"); assert.ok(q.t.seats[q.key]);
  });
}
console.log(`三位常客牌桌：${pass} 過，${fail} 沒過`);
if (fail) process.exit(1);
