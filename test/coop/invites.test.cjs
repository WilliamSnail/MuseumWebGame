// 邀請的表（shared/social/invites.js）和伺服器的 invite／inviteReply（functions/coop/party.js）：node test/coop/invites.test.cjs
const assert = require("assert"), fs = require("fs"), path = require("path");
const { load } = require("../load_shared.cjs");

// 假的 Realtime Database：只有這兩支用得到的 get／set／update／remove
function fakeDb(sent) {
  const data = {};
  const walk = (p, make) => { const ks = p.split("/"), last = ks.pop(); let o = data; for (const k of ks) { if (!o[k]) { if (!make) return [null, last]; o[k] = {}; } o = o[k]; } return [o, last]; };
  const put = (p, v) => { const [o, k] = walk(p, v !== null); if (!o) return; if (v === null) delete o[k]; else o[k] = JSON.parse(JSON.stringify(v)); };
  const ref = p => ({
    get: async () => { const [o, k] = walk(p); return { val: () => (o && o[k] !== undefined ? JSON.parse(JSON.stringify(o[k])) : null) }; },
    set: async v => put(p, v), push: async v => { if (p.startsWith("inbox/")) sent.push([p.slice(6), v]); }, remove: async () => put(p, null),
    update: async m => Object.entries(m).forEach(([k, v]) => put(p ? `${p}/${k}` : k, v)),
    transaction: async fn => { const [o, k] = walk(p, true); const v = fn(o[k] === undefined ? null : o[k]); if (v !== undefined) put(p, v); return { committed: v !== undefined, snapshot: { exists: () => o[k] !== undefined, val: () => o[k] } }; },
  });
  return { data, rtdb: () => ({ ref: (p = "") => ref(p) }) };
}

(async () => {
  const G = load(), plain = x => JSON.parse(JSON.stringify(x));
  // 表：每一種都有字；開隊伍的和要走過去的分得清楚
  for (const [k, x] of Object.entries(G.INVITES)) {
    assert.ok(x.text, `${k} 沒有字`);
    assert.ok(!!x.party !== !!x.game, `${k}：不是開隊伍，就要寫接受以後開哪裡`);
  }
  assert.deepStrictEqual(plain(G.PARTY_KINDS), ["fusion", "table", "holdem", "board"], "開隊伍的種類沒有變");
  assert.ok(G.INVITES.holdem.casino && G.INVITES.table.casino && G.INVITES.race.casino, "賭場的不用挑戰模式");
  const roster = [{ id: "me", me: true, status: "online" }, { id: "a", status: "online" }, { id: "b", status: "away" }, { id: "c", status: "offline" }, { id: "d", status: "online" }];
  assert.deepStrictEqual(plain(G.inviteFriends(roster, ["d"]).map(x => x.id)), ["a", "b"], "自己、離線的、已經在場的不列");

  // 沒登記就擋：多人玩法要在表裡，表裡的每一種要有地方按得到邀請
  const web = path.join(__dirname, "../../web/src"), files = fs.readdirSync(web, { recursive: true }).map(f => String(f).replace(/\\/g, "/")).filter(f => f.endsWith(".js") && !f.startsWith("core/mock"));
  const code = files.map(f => [f, fs.readFileSync(path.join(web, f), "utf8")]), all = code.map(x => x[1]).join("\n");
  for (const k of Object.keys(G.PARTY.maxMembers)) assert.ok(G.INVITES[k] && G.INVITES[k].party, `多人隊伍 ${k} 沒登記在 shared/social/invites.js`);
  for (const m of all.matchAll(/ADDONS\.casinoGame\(\{ id: "(\w+)"/g)) assert.ok(G.INVITES[m[1]] || G.NO_INVITE[m[1]], `賭場的遊戲 ${m[1]}：登記在 invites.js，不給邀的寫進 NO_INVITE 和原因`);
  for (const m of all.matchAll(/(?:sendInvite\([\w.]+, |cardInvite\(|friendInvites\(\{ kind: )"(\w+)"/g)) assert.ok(G.INVITES[m[1]], `邀請 ${m[1]} 沒登記`);
  for (const [k, x] of Object.entries(G.INVITES)) {
    assert.ok(!!x.card !== !!x.noCard, `${k}：小卡上的鈕叫什麼（card），不放的寫原因（noCard）`);
    assert.ok(new RegExp(`cardInvite\\("${k}"|friendInvites\\(\\{ kind: "${k}"|sendInvite\\(\\w+, "${k}"`).test(all), `${k}：沒有任何地方按得到邀請`);
    if (x.card) assert.ok(all.includes(`cardInvite("${k}"`), `${k}：表上有小卡的鈕，沒有呼叫 cardInvite`);
  }
  // 館友名單只有一份：別的檔不要自己從 NET.roster 濾一份出來邀人
  for (const [f, src] of code) if (/sendInvite\(|friendInvites\(/.test(src)) assert.ok(!/NET\.roster( \|\| \[\]\))?\.filter\(/.test(src), `${f}：邀館友用 inviteFriends／friendInvites，不要自己濾名單`);
  // 賽馬的邀人那張：換階段、換場不能自己收掉（12-27 兩人實測按了沒反應），名單狀態不能跟催伺服器的 st.asked 撞名
  const raceSrc = fs.readFileSync(path.join(__dirname, "../../web/src/rooms/casino/ui_casino_race.js"), "utf8");
  assert.ok(/sheet === "invite" && r\.view\.step === "run" && st\.view\.step !== "run"/.test(raceSrc), "邀人那張只有開跑那一刻收");
  assert.ok(!/st\.asked = new Set/.test(raceSrc), "st.asked 是催伺服器記時間用的");

  // 德州「坐在桌上」（賽馬的邀請要不要擋）：拿畫面裡那兩行來跑
  const hdSrc = fs.readFileSync(path.join(__dirname, "../../web/src/rooms/casino/ui_casino_holdem.js"), "utf8");
  const atSeat = new Function(["seatMe", "atSeat"].map(n => hdSrc.match(new RegExp(`^const ${n} = .*$`, "m"))[0]).join("\n") + "\nreturn atSeat;")();
  const seated = { view: { seats: [{ me: true }] } };
  assert.strictEqual(atSeat(null), false, "沒開德州");
  assert.strictEqual(atSeat({ view: { seats: [{}] } }), false, "只是在看、還沒坐下");
  assert.strictEqual(atSeat(seated), true, "坐著");
  assert.strictEqual(atSeat({ view: null, loading: true }), true, "正在接回座位");
  assert.strictEqual(atSeat({ ...seated, left: true }), false, "按過離桌");
  assert.ok(hdSrc.includes("sitting: () => atSeat(H)"), "邀請看的是座位，不是框開著");

  // 賽馬邀人視窗開著：走掉的人可以再邀，名單變了自己重畫
  const rc = fs.readFileSync(path.join(__dirname, "../../web/src/rooms/casino/ui_casino_race.js"), "utf8");
  const watchingNow = new Function(rc.match(/^const watchingNow = .*$/m)[0] + "\nreturn watchingNow;")();
  assert.deepStrictEqual(watchingNow({ who: [{ uid: "a", away: false }, { uid: "b", away: true }] }), ["a"], "押了人走掉的可以再邀");
  assert.ok(/st\.sheet === "invite"\)[^]{0,200}inviteFriends\(NET\.roster, watchingNow\(v\)\)/.test(rc), "開著的時候每一拍看名單有沒有變");

  // 伺服器
  const sent = [], db = fakeDb(sent);
  let t = 1000000, n = 0, off = new Set();
  const setOff = () => { db.data.status = { a: { state: off.has("a") ? "offline" : "online" }, b: { state: off.has("b") ? "offline" : "online" } }; };
  setOff();
  const src = fs.readFileSync(path.join(__dirname, "../../functions/coop/party.js"), "utf8").replace(/^import[^;]*;/gm, "").replace(/^export /gm, "");
  const names = { a: "甲", b: "乙" };
  const env = {
    onCall: fn => fn, onSchedule: () => null, getDatabase: () => db.rtdb(), randomUUID: () => `0000-${++n}`, getFirestore: () => ({ doc: p => ({ get: async () => { const u = p.split("/")[1]; return { exists: !!names[u], data: () => ({ nick: names[u] }) }; } }) }),
    HttpsError: class extends Error { constructor(code, msg) { super(msg); this.code = code; } }, Date: { now: () => t },
    INVITES: G.INVITES, INVITE_KINDS: G.INVITE_KINDS, PARTY: G.PARTY, fixParty: G.fixParty, inviteOver: G.inviteOver, inviteProblem: G.inviteProblem, newInvite: G.newInvite, newParty: G.newParty, partyJoin: G.partyJoin, partyLeave: G.partyLeave, partyMembers: G.partyMembers, NUM: G.NUM,
  };
  const { invite, inviteReply } = new Function(...Object.keys(env), src + "\nreturn { invite, inviteReply };")(...Object.values(env));
  const as = (uid, data) => ({ auth: { uid }, data });
  const fails = async (p, re) => assert.rejects(p, re);

  // 兩邊都在別的隊伍裡：看賽馬不能動它
  db.data.parties = { pa: G.newParty({ pid: "pa", kind: "fusion", leader: "a", leaderNick: "甲", now: t }), pb: G.newParty({ pid: "pb", kind: "table", leader: "b", leaderNick: "乙", now: t }) };
  db.data.partyOf = { a: "pa", b: "pb" };
  const before = plain({ parties: db.data.parties, partyOf: db.data.partyOf });
  const r = await invite(as("a", { to: "b", kind: "race" }));
  assert.strictEqual(db.data.invites[r.iid].pid, null, "不帶隊伍");
  await fails(invite(as("a", { to: "b", kind: "race" })), /已經邀請/);
  // 舊網頁（沒帶 game）：不接，邀請留著
  await fails(inviteReply(as("b", { iid: r.iid, accept: true, god: true })), /重新整理/);
  assert.ok(db.data.invites[r.iid], "邀請還在");
  const got = await inviteReply(as("b", { iid: r.iid, accept: true, game: true }));
  assert.deepStrictEqual(plain(got), { ok: true, kind: "race" });
  assert.deepStrictEqual(plain({ parties: db.data.parties, partyOf: db.data.partyOf }), before, "沒開隊伍、沒動現有的隊伍");
  assert.ok(!db.data.invites[r.iid], "回覆了就刪掉");
  assert.strictEqual(sent.at(-1)[0], "a"); assert.strictEqual(sent.at(-1)[1].reason, "came");
  await fails(inviteReply(as("b", { iid: r.iid, accept: true, game: true })), /找不到/);
  // 婉拒
  const r2 = await invite(as("a", { to: "b", kind: "race" }));
  await inviteReply(as("b", { iid: r2.iid, accept: false }));
  assert.strictEqual(sent.at(-1)[1].reason, "declined");
  // 過期
  const r3 = await invite(as("a", { to: "b", kind: "race" }));
  t += G.PARTY.inviteMs + 1;
  await fails(inviteReply(as("b", { iid: r3.iid, accept: true, game: true })), /過期/);
  // 邀的人走了
  const r4 = await invite(as("a", { to: "b", kind: "race" }));
  off = new Set(["a"]); setOff();
  await fails(inviteReply(as("b", { iid: r4.iid, accept: true, game: true })), /離線/);
  off = new Set(["b"]); setOff();
  await fails(invite(as("a", { to: "b", kind: "race" })), /不在線/);
  await fails(invite(as("a", { to: "b", kind: "nope" })), /不認得/);
  // 德州：不是開桌的人（只是坐在桌上）也能邀人進同一桌；人已經離桌就不替他開新的
  off = new Set(); setOff(); t += G.PARTY.inviteMs + 1;
  const table = G.newParty({ pid: "hd", kind: "holdem", leader: "c", leaderNick: "丙", now: t });
  G.partyJoin(table, "a", "甲", t);
  db.data.parties = { hd: plain(table) }; db.data.partyOf = { a: "hd", c: "hd" };
  const r5 = await invite(as("a", { to: "b", kind: "holdem" }));
  assert.strictEqual(db.data.invites[r5.iid].pid, "hd", "邀進自己坐的那桌");
  assert.strictEqual((await inviteReply(as("b", { iid: r5.iid, accept: true, god: true }))).pid, "hd");
  assert.strictEqual(db.data.partyOf.a, "hd", "邀的人沒有被拉下桌");
  db.data.parties = { hd: plain(table) }; db.data.partyOf = { a: "hd", c: "hd" };
  const r6 = await invite(as("a", { to: "b", kind: "holdem" }));
  delete db.data.partyOf.a; delete db.data.parties.hd.members.a;
  await fails(inviteReply(as("b", { iid: r6.iid, accept: true, god: true })), /不在德州桌上/);
  assert.ok(!db.data.invites[r6.iid] && !db.data.partyOf.b, "邀請收掉、沒有開新桌");
  console.log("邀請：通過");
})().catch(e => { console.error(e); process.exit(1); });
