// 用程式模擬玩 1,000 次，看解鎖速度和傳說級出現率：node test/sim/core/sim.cjs [次數]
// 第 4 版：規則改讀 shared/ 的模組（load_shared.cjs）
const heavy = require("../../../tools/dev/heavy.cjs"); heavy.low(); heavy.waitTurn("模擬 sim"); // 低優先、跟別的大量計算排隊
const { load } = require("../../load_shared.cjs");
const G = load();
const RUNS = +process.argv[2] || 1000;
// 每天玩幾分鐘（DAY_MIN）。11-09 起遊戲裡的一天＝真實的一天（台灣時間 05:00 換日，決定 0019），所以這裡模擬「每天玩 N 分鐘、玩完就等明天」。
// 預設 20：設計基準是每天玩 20 分鐘（翊文 11-08：「每天玩大概20分鐘左右比較好」）。以前一天＝玩 15 分鐘時，DAY_MIN=15 就是那時的算法
const SESSION = (+process.env.DAY_MIN || 20) * 60;
// 每天第一次進館簽到（11-09，決定 0030）。SIGNIN=0 不簽，用來比較簽到讓節奏快了多少
const SIGNIN = process.env.SIGNIN !== "0";
// 主題展辦完（11-09，決定 0035）：SHOW=0 不算，用來比較靈感多了多少、全部解鎖有沒有變快
const SHOW = process.env.SHOW !== "0";
// 每個動作大約要幾秒（含走路、看說明牌、擲骰動畫、揭曉動畫）
const COST = { view: 25, san: 10, make: 40, pillow: 25, deliver: 20, unlock: 8, read: 60, hug: 6, idle: 10, start: 90 };
// 每週劇情（11-09，shared/story/core.js）：STORY=0 不算。照備用週「常青1」真的內容算每天拿到多少（每日任務、全做完的那份、書、今日特展、B1 的房間、每週任務平均到每天），
// 假設每天都做完；花的時間：讀書 60 秒一本、看特展 25 秒一幅、走一間房 90 秒。每日任務本身（做佩佩、交委託、看畫）本來就在下面的玩法裡，不另外算時間
const STORY = process.env.STORY !== "0";
// 館友來參觀（11-09，決定 0020）：VISITS=每天有幾位館友來（照 gifts.js 的 visitGain 算，一天最多 SOCIAL.visitInspMax 次），假設謝禮的信每天都領。預設 0：一個人玩
const VISITS = Math.max(0, +process.env.VISITS || 0);
// 星盤鎖和銅門（規劃 docs/規劃/玩法/星盤鎖和銅門規劃.md）：LOCK=每天解開星盤鎖給幾靈感（0 ＝不算）、DOOR=每週開銅門給幾靈感。
// 假設每天都解、每週都開（最多的情況）；花的時間：星盤 90 秒、銅門 150 秒（規劃估的，還沒人試過）。LOCK_P=每天有解的機率（預設 1）
const LOCK = Math.max(0, +process.env.LOCK || 0), DOOR = Math.max(0, +process.env.DOOR || 0), LOCK_P = process.env.LOCK_P != null ? +process.env.LOCK_P : 1;
const STORY_DAYS = (() => {
  if (!STORY) return null;
  const { readWeeks } = require("../../../tools/content/day/week_check.cjs");
  const F = readWeeks().files, wk = F["備用/常青1/week.json"], S = G.NUM.story;
  const ins = r => (r && r.insp) || 0, choice = r => Math.max(0, ...(r.choices || []).map(c => (c.success && c.success.insp) || 0));
  const weekly = (wk.weekly.reduce((n, t) => n + ins(t.reward), 0) + ins(wk.weeklyBonus) + (wk.anomaly ? ins(wk.anomaly.room.reward) + choice(wk.anomaly.room) : 0)) / 7;
  return [1, 2, 3, 4, 5, 6, 7].map(n => {
    const d = F[`備用/常青1/d${n}.json`], b1 = (d.adds || []).filter(r => r.floor === 1);
    const show = Math.min(S.showInspDay, d.show.works.reduce((s, w) => s + S.showInsp[w.san ? 1 : 0], 0));
    const insp = d.daily.reduce((s, t) => s + ins(t.reward), 0) + ins(d.dailyBonus) + d.books.length * S.bookInsp + show + b1.reduce((s, r) => s + ins(r.reward) + choice(r), 0) + weekly;
    return { insp, sec: d.books.length * 60 + d.show.works.length * 25 + b1.length * 90 };
  });
})();
// 兌換所（11-09，決定 0032）：SHOP=0 不算。每天多 1 枚週章（每週全做完 7 枚的上限），夠了就買會多賺靈感的裝備穿上（圍裙、算盤）。
// 上課只會花靈感，試煉房間、跟館友學不給靈感，都不會讓解鎖變快，所以不用模擬。
// GEAR=abacus,apron：第一天就穿著（最壞的情況，比真的玩快很多），看裝備最多能快多少
const SHOP = process.env.SHOP !== "0";
const GEAR0 = (process.env.GEAR || "").split(",").filter(Boolean);
const SHOP_BUY = ["apron", "abacus"];
const baseLocked = P => G.CATS.reduce((n, c) => n + G.PEPE_PARTS.find(p => p.name === c).options.filter(o => !o.forbidden && !o.mutant && !o.mix && !o.gift && !o.limited && !o.key && !P.unlocked[c].includes(o.name)).length, 0);
const LOCKED0 = baseLocked(G.newProfile("challenge"));
// 帽子素材（決定 0231，規劃 docs/規劃/玩法/帽子素材和換帽子規劃.md）：HATS=1 開。直接把 NUM.hats.open 打開、用 shared/social/hatcraft.js 真的函式
//   （造、修、解開送一頂、舊玩家送帽、做新的磨耗、簽到給帽布），規則改了這裡跟著變。地下是簡化的：隊伍三頂，照 CREW_HAT 的等級和機率磨。
//   固定跑 WEEKS 週（預設 4）。REUSE=1 做完把帽子拿下來；RUNS_DAY 一天下幾場地下；VET=1 開局解開全部帽子（舊玩家，打開那天每頂送 START 頂）
//   可改：START＝打開那天每頂送幾頂、CLOTH／CLASP＝造一頂、SUB＝一個帽扣用幾塊帽布抵、MAKE_WEAR、BIG／SMALL／PASSIVE、CHANCE＝磨的機會、USE＝一場用到招的機會（假設）、
//   OLD＝舊玩家另外解開過幾種限定帽、CHEST、WIN＝地下走贏的機會、NOSOURCE＝不給的來源（task,win,chest,week；簽到用 SIGNIN=0）、HAT_DOLLS＝一週最多幾隻要用帽子、EXTRA＝帽布每週多給、NINE＝每週花幾塊帽布在九頂
//   沒算：融合（可以選不用自己的帽子）、送人、中途離開（磨的量不會比走完多）。
const HATS = !!process.env.HATS, REUSE = !!process.env.REUSE, VET = !!process.env.VET, HDAYS = 7 * (+process.env.WEEKS || 4);
const num = (k, d) => (process.env[k] != null ? +process.env[k] : d);
const NH = G.NUM.hats;
if (HATS) {
  NH.open = true; NH.start = num("START", NH.start); NH.make = num("MAKE_WEAR", NH.make); NH.claspCloth = num("SUB", NH.claspCloth);
  NH.cost.base = { cloth: num("CLOTH", NH.cost.base.cloth), clasp: num("CLASP", NH.cost.base.clasp) };
  Object.assign(NH.wear, { big: num("BIG", NH.wear.big), small: num("SMALL", NH.wear.small), always: num("PASSIVE", NH.wear.always) }); NH.wearOdds = num("CHANCE", NH.wearOdds / 100) * 100;
}
const K = { make: num("MAKE_WEAR", NH.make), passive: num("PASSIVE", NH.wear.always), chance: num("CHANCE", NH.wearOdds / 100), use: num("USE", 0.7), chest: num("CHEST", 0.45), win: num("WIN", 1), runs: num("RUNS_DAY", 0) };
const OFF = (process.env.NOSOURCE || "").split(",");
const hatTier = h => { const x = G.CREW_HAT[h] || {}; return x.cap || x.tentacle ? "big" : G.HAT_TRICKS.some(k => x[k]) ? "small" : Object.keys(x).length ? "always" : null; };
const zeroWeek = () => ({ made: 0, want: 0, stuck: 0, craft: 0, swap: 0, fix: 0, broke: 0, runs: 0, noTeam: 0 });
function hatState(rng) {
  const H = { team: [], week: [], cur: zeroWeek(), day1: null };
  const bag = P => G.hatHave(P);
  const spend = (P, key, n) => { const id = G.HAT_MATS[key]; P.story.bag[id] = Math.max(0, P.story.bag[id] - n); };
  const fixHand = (P, h) => { const x = G.hatsInHand(P, h)[0]; if (!x) return false; const r = G.mendHats(P, [{ id: x.id }], "cloth").ok || G.mendHats(P, [{ id: x.id }], "clasp").ok; if (r) H.cur.fix++; return r; };
  const craft = (P, h) => { const c = G.hatNeed(P, h); if (!c || !c.ok) return false; const r = G.craftHat(P, h).ok; if (r) { H.cur.craft++; if (c.swap) H.cur.swap++; } return r; };
  // 做之前：手上有能用的就好；不然先修、再造。回傳 false ＝ 沒帽可用
  H.ready = (P, h) => {
    if (!G.isUsedHat(h)) return true;
    const cap = num("HAT_DOLLS", 0); if (cap && H.cur.want >= cap) return false;
    H.cur.want++;
    if (G.hatFor(P, h) || (fixHand(P, h) && G.hatFor(P, h)) || craft(P, h)) return true;
    H.cur.stuck++; return false;
  };
  // 做完：拿下來重用的人把帽子放回手上
  H.after = (P, key) => { if (!REUSE || !P.hats) return; const x = P.hats.list.find(y => y.on === key); if (x) { x.on = null; P.limited.stock[x.hat] = (P.limited.stock[x.hat] || 0) + 1; } };
  const fixTeam = (P, x) => { const b = bag(P); if (b.cloth >= NH.mend) spend(P, "cloth", NH.mend); else if (b.clasp >= NH.mendClasp) spend(P, "clasp", NH.mendClasp); else return false; x.d = 100; H.cur.fix++; return true; };
  H.day = (P, day) => {
    if (day === 0) H.first = { want: H.cur.want, stuck: H.cur.stuck };
    const give = why => { if (!OFF.includes(why)) G.hatGive(P, why); }; // 簽到的那塊 signIn 自己會給
    give("task");
    const ex = num("EXTRA", 0), more = Math.floor((day % 7 + 1) * ex / 7) - Math.floor(day % 7 * ex / 7);
    if (more) { P.story.bag[G.HAT_MATS.cloth] = (P.story.bag[G.HAT_MATS.cloth] || 0) + more; }
    if (K.runs) {
      let won = false, good = false;
      for (let r = 0; r < K.runs; r++) {
        while (H.team.length < 3) { // 隊伍缺人：從手上挑一頂戴到佩佩頭上，沒有就造
          const have = [...new Set((P.hats.list || []).filter(x => x.on === null && x.d > 0 && !H.team.some(t => t.h === x.hat)).map(x => x.hat))];
          let h = have.length ? have[Math.floor(rng() * have.length)] : null;
          if (!h) { const can = P.unlocked.帽子.filter(n => G.isUsedHat(n) && G.CREW_HAT[n] && !H.team.some(t => t.h === n) && (G.hatNeed(P, n) || {}).ok); if (!can.length) break; h = can[Math.floor(rng() * can.length)]; if (!craft(P, h)) break; }
          const i = P.hats.list.findIndex(x => x.on === null && x.hat === h), x = P.hats.list.splice(i, 1)[0]; P.limited.stock[h]--; H.team.push({ h, d: x.d });
        }
        H.cur.runs++; if (H.team.length < 3) H.cur.noTeam++;
        for (const x of H.team) {
          if (x.d <= 0 && !fixTeam(P, x)) continue;
          const t = hatTier(x.h); if (!t) continue;
          const lv = t === "always" ? "always" : rng() < K.use ? t : null;
          if (lv && rng() * 100 < NH.wearOdds) { x.d = Math.max(0, x.d - NH.wear[lv]); if (!x.d) H.cur.broke++; }
        }
        if (rng() < K.win) { won = true; if (rng() < K.chest) good = true; }
      }
      if (won) give("win");
      if (good) give("chest");
    }
    if (day % 7 === 6) {
      const b = bag(P); if (num("NINE", 0)) spend(P, "cloth", Math.min(b.cloth, num("NINE", 0)));
      give("week");
      const hats = P.hats.list.filter(x => x.on === null).concat(H.team), m = bag(P);
      H.week.push(Object.assign(H.cur, { own: hats.length, ready: hats.filter(x => x.d >= NH.make).length, zero: hats.filter(x => x.d <= 0).length, cloth: m.cloth, clasp: m.clasp }));
      H.cur = zeroWeek();
    }
  };
  return H;
}
// 九頂鴨舌帽的最後一隻（翊文 12-24）：不能修；剩 LAST_AT % 以下可以花 1 塊帽布做最後一隻，那頂剩最後一次，下一次在地下用到就壞，壞了才能再拿。
// 剩最後一次的不算「還能用」，再做到那件事就能再拿一頂（總 session 12-24）。NINE_AGAIN=1：不下地下的人 120 天拿幾頂（一天做 MAKE_DAY 隻或 MAKE_EVERY 天做一隻；那件事當天就做得到）
// NINE_DAYS=1 只算這個：一頂九頂從拿到到壞掉要幾天。RUNS_DAY 一天幾場（戴著它下去）、MAKE_EVERY 幾天做一隻戴它的（0＝拿到當天能做幾隻就做幾隻）
function nineDays() {
  const runs = num("RUNS_DAY", 0), every = num("MAKE_EVERY", 0), at = num("LAST_AT", 50), N = 2000, DAYS = 120;
  const rng = G.mulberry32(7); const out = []; let made = 0, never = 0;
  for (let i = 0; i < N; i++) {
    let d = 100, last = false, end = null;
    const makeOne = () => { if (last || d <= 0) return false; if (d > at && d >= K.make) { d -= K.make; made++; return true; } if (d <= at) { last = true; made++; return true; } return false; }; // 1～LAST_AT % 都要花帽布做最後一隻（剛好 50 也是）
    for (let day = 1; day <= DAYS && end == null; day++) {
      if (every ? (day - 1) % every === 0 : day === 1) { do { if (!makeOne()) break; } while (!every); }
      for (let r = 0; r < runs && d > 0; r++) { if (last) d = 0; else if (rng() < K.chance) d = Math.max(0, d - K.passive); }
      if (d <= 0) end = day;
    }
    if (end == null) never++; else out.push(end);
  }
  out.sort((a, b) => a - b);
  console.log(`九頂（${N} 次）：一天下 ${runs} 場、${every ? every + " 天做一隻" : "拿到當天做完"}、做一隻磨 ${K.make}%　|　做出 ${(made / N).toFixed(1)} 隻；壞掉要 ${out.length ? "中位數 " + out[out.length >> 1] + " 天" : "—"}；${DAYS} 天都沒壞 ${(never / N * 100).toFixed(0)}%`);
}
if (process.env.NINE_DAYS) { nineDays(); process.exit(0); }
function nineAgain() {
  const at = num("LAST_AT", 50), every = num("MAKE_EVERY", 1), perDay = num("MAKE_DAY", 1), KINDS = num("KINDS", 4), DAYS = 120; // KINDS：不下地下拿得到的九頂（股票那三頂＋深刻反省帽）
  let d = 0, hats = 0, dolls = 0, cloth = 0;
  for (let day = 1; day <= DAYS; day++) {
    if ((day - 1) % every) continue;
    for (let i = 0; i < perDay; i++) {
      if (d <= 0) { d = 100; hats++; }
      dolls++;
      if (d > at && d >= K.make) d -= K.make; else { cloth++; d = 0; } // 最後一隻：這頂留著還能發功一次，下一隻用新拿的
    }
  }
  console.log(`九頂不下地下 120 天：${every} 天做 ${perDay} 隻、磨 ${K.make}%　|　每種拿 ${hats} 頂、做 ${dolls} 隻、花帽布 ${cloth}；頭上留著「剩最後一次」的 ${cloth} 頂（${KINDS} 種都這樣做＝${cloth * KINDS} 頂、帽布 ${cloth * KINDS}）`);
}
if (process.env.NINE_AGAIN) { nineAgain(); process.exit(0); }
function pickRandom(P, rng) { const p = {}; G.CATS.forEach(c => { const u = G.usable(P, c); p[c] = u[Math.floor(rng() * u.length)]; }); return p; }
function sim(seed) {
  const rng = G.mulberry32(seed);
  G.setRng(rng);
  const P = G.newProfile("challenge");
  let t = 0, day = 0, date = G.addDays("2026-11-08", 0);
  let dayStart = 0;
  G.setNowClock(() => Date.UTC(2026, 10, 8, 3, 0, 0) + day * 86400000 + (t - dayStart) * 1000); // 「現在」：模擬的每一天隔 24 小時，玩的那段照模擬的秒數走（怪癖 7 天、兩個遊戲日才算得對；決定 0046）
  G.ensureDay(P, date);
  if (GEAR0.length) { G.storyState(P).stamps = 999; GEAR0.forEach(id => { G.buyGear(P, id, date); G.wearGear(P, id); }); G.storyState(P).stamps = 0; }
  const shopDay = () => { if (!SHOP) return; G.storyState(P).stamps += 1; SHOP_BUY.forEach(id => { if (G.buyGear(P, id, date).ok) G.wearGear(P, id); }); };
  const SV = { signin: G.newSignin() }; // 簽到的紀錄是帳號的（SAVE.signin）
  const showToday = () => { if (!SHOW) return; G.syncShow(P, date).forEach(e => { if (e.type === "showDone") { out.shows++; if (e.tier > out.showBest) out.showBest = e.tier; e.gains.forEach(g => { if (g.kind === "insp") INC.show += g.n; }); } }); P.themeShow.pending.length = 0; };
  const signToday = () => { if (!SIGNIN) return; const r = G.signIn(SV, P, date); if (r.ok) r.gains.forEach(g => { if (g.kind === "insp") INC.sign += g.n; if (g.kind === "item" && g.insp) INC.sign += g.insp; }); };
  const hats = HATS ? hatState(rng) : null;
  if (hats && VET) { // 舊玩家：帽子都解開了，打開那天才送
    G.CATS.forEach(c => G.partOf(c).options.forEach(o => { if (!(o.forbidden || o.mutant || o.mix || o.gift || o.limited || o.key) && !P.unlocked[c].includes(o.name)) P.unlocked[c].push(o.name); }));
    // OLD=n：舊玩家另外解開過 n 種限定、突變這類帽子（九頂不算）
    const more = G.partOf("帽子").options.map(o => o.name).filter(h => G.isUsedHat(h) && !G.isCapMat(h) && h !== "觸手帽" && !P.unlocked.帽子.includes(h));
    for (let i = 0; i < +(process.env.OLD || 0) && more.length; i++) P.unlocked.帽子.push(more.splice(Math.floor(rng() * more.length), 1)[0]);
    P.hats = { seq: 0, list: [] }; G.hatLoad(P);
    hats.day1 = P.hats.list.length;
  }
  signToday();
  const out = { shows: 0, showBest: 0, t4: null, tAll: null, made: 0, legends: 0, epics: 0, perfects: 0, failed: 0, endings: 0, quirks: 0, minSan: 99, days: 1, unlockAt10: null };
  let visitorClock = 0;
  const storyDay = () => { if (!STORY_DAYS) return; const s = STORY_DAYS[day % 7]; P.insp += Math.round(s.insp); INC.story += Math.round(s.insp); t += s.sec; };
  const lockDay = () => { if (!LOCK && !DOOR) return; if (LOCK && rng() < LOCK_P) { P.insp += LOCK; INC.lock += LOCK; t += 90; } if (DOOR && day % 7 === 6) { P.insp += DOOR; INC.lock += DOOR; t += 150; } };
  const friendsDay = () => { let paid = 0; for (let i = 0; i < VISITS; i++) { const g = G.visitGain({ open: true, paidToday: paid }); if (g) { paid++; P.insp += g; INC.friends += g; } } };
  const spend = sec => {
    t += sec; visitorClock += sec;
    G.tickAction(P); // 每個動作讓瘋狂發作倒數
    while (visitorClock >= G.NUM.visitorEvery) { visitorClock -= G.NUM.visitorEvery; const v = G.visitorArrive(P, rng); if (v) INC.visit += v.gain; }
    if (t - dayStart >= SESSION) { if (hats) hats.day(P, day); day++; dayStart = t; date = G.addDays("2026-11-08", day); G.ensureDay(P, date); G.moodRecovery(P); signToday(); out.days++; storyDay(); lockDay(); shopDay(); friendsDay(); showToday(); }
  };
  const san = (spec, src) => {
    const r = G.sanCheck(P, spec, src);
    let loss = r.loss;
    if (!r.success && loss >= 4 && P.mood >= loss * 2 + 20) { P.mood -= loss * 2; loss = Math.ceil(loss / 2); }
    const ev = G.applySan(P, loss, src);
    spend(COST.san);
    if (ev.temp && G.understandCheck(P).success) G.startBout(P);
    if (ev.indef && G.gainQuirk(P)) out.quirks++;
    out.minSan = Math.min(out.minSan, P.sanity);
    if (ev.zero) { out.endings++; G.nextVisitor(P); }
  };
  const fillHall = () => {
    const items = Object.entries(P.pepes).map(([k, e]) => ({ kind: "pepe", key: k, pick: G.fromKey(k), perfect: e.perfect }))
      .sort((a, b) => G.RARITY_ORDER.indexOf(b.pick.稀有度) - G.RARITY_ORDER.indexOf(a.pick.稀有度));
    items.slice(0, 6).forEach((it, i) => G.placeInHall(P, i, it));
    showToday(); // 擺好就開始算展期（照稀有度排，湊到兩隻傳說級牆上就是「傳說殿堂」）
  };
  const make = pick => {
    if (hats && !hats.ready(P, pick.帽子)) pick = Object.assign({}, pick, { 帽子: "棒球帽" });
    const s = G.startMake(P, pick);
    if (!s.ok) return null;
    spend(COST.make);
    const n = s.roll.total;
    let spent = 0;
    const range = G.spendRange(P, n, false);
    // 想要傳說級：差 10 點以內就花；想要超稀有：差 4 點以內
    if (n > 2 && n - 2 <= 10 && range >= n - 2 && G.usable(P, "稀有度").includes("傳說級稀有")) spent = n - 2;
    else if (n > 12 && n - 12 <= 4 && range >= n - 12 && G.usable(P, "稀有度").includes("超稀有")) spent = n - 12;
    let natural = n, pushed = false;
    if (n === 100) { const p = G.pushRoll(P); natural = p.total; pushed = true; if (G.rarityOfRoll(P, natural, natural).failed) san(G.NUM.pushSan, null); }
    const res = G.finishMake(P, pick, { natural, spent, pushed }); res.events.forEach(e => { if (e.type==="badge") INC.badge += e.insp||0; if (e.type==="insp") INC.badge += e.gain; });
    out.made++;
    if (hats) { hats.cur.made++; hats.after(P, res.key || G.keyOf(res.pick)); }
    if (res.failed) out.failed++;
    else if (res.pick.稀有度 === "傳說級稀有") out.legends++;
    else if (res.pick.稀有度 === "超稀有") out.epics++;
    if (res.perfect) out.perfects++;
    if (Object.keys(P.pepes).length % 5 === 1) fillHall();
    return res;
  };
  let guard = 0;
  spend(COST.start); // 開場、擲心情、3 步引導
  storyDay(); // 第一天的每週劇情
  while (guard++ < (HATS ? 200000 : 20000)) {
    const unlocks = LOCKED0 - baseLocked(P);
    if (unlocks >= 4 && out.t4 == null) out.t4 = t / 60;
    if (out.unlockAt10 == null && t >= 600) out.unlockAt10 = unlocks;
    if (hats) { if (day >= HDAYS) break; } else {
    if (unlocks >= LOCKED0) { out.tAll = t / 60; break; }
    if (t > 12 * 3600) break;
    }
    // 1. 能解鎖就解鎖
    const buy = [];
    G.CATS.forEach(c => G.PEPE_PARTS.find(p => p.name === c).options.forEach(o => { const st = G.unlockState(P, c, o.name); if (st.state === "buy" && st.ok) buy.push([c, o.name]); }));
    if (buy.length) { const [c, n] = buy[Math.floor(rng() * buy.length)]; G.doUnlock(P, c, n); spend(COST.unlock); continue; }
    // 2. 委託：收藏裡有就交，沒有就照單做
    const list = G.dailyCommissions(P, date);
    let did = false;
    for (let i = 0; i < list.length && !did; i++) {
      const c = list[i];
      if (c.done) continue;
      const items = c.kind === "pillow" ? Object.keys(P.pillows).map(k => ({ kind: "pillow", key: k })) : Object.keys(P.pepes).map(k => ({ kind: "pepe", key: k }));
      const hit = items.find(it => G.checkDelivery(P, c, it));
      if (hit) { INC.deliver += G.deliver(P, i, hit).reward; spend(COST.deliver); did = true; break; }
      if (c.kind !== "pillow" && !c.need.perfect && !c.need.failed && !("稀有度" in c.need) && P.insp >= G.NUM.costPepe) {
        const pick = pickRandom(P, rng);
        let ok = true;
        G.CATS.forEach(k => { if (k in c.need) { const allow = G.usable(P, k).filter(v => { const sp = c.need[k]; return typeof sp === "string" ? sp === v : Array.isArray(sp) ? sp.includes(v) : !([].concat(sp.not)).includes(v); }); if (!allow.length) ok = false; else pick[k] = allow[0]; } });
        if (ok && make(pick)) { did = true; break; }
      }
      if (c.kind === "pillow" && P.insp >= G.NUM.costPillow + 1 && Object.keys(P.pepes).length) {
        const need = c.need || {};
        const pick = {}; G.PILLOW_PARTS.forEach(p => { const sp = need[p.name]; pick[p.name] = typeof sp === "string" ? sp : Array.isArray(sp) ? sp[0] : p.options[0].name; });
        const pk = Object.keys(P.pepes).find(k => !need.print || G.checkDelivery(P, { kind: "pepe", need: need.print }, { kind: "pepe", key: k }));
        if (pk && G.makePillow(P, pick, "p:" + pk).ok) { spend(COST.pillow); did = true; }
      }
    }
    if (did) continue;
    // 3. 沒看過的展品、沒讀的章節
    const unseen = G.EXHIBITS.map(e => G.exhibitById(e.id)).find(ex => G.exhibitOpen(P, ex) && !P.seen[ex.id]);
    if (unseen) { const v = G.viewExhibit(P, unseen); INC.view += v.insp; spend(COST.view); if (v.san) san(v.san, unseen.id); if (v.myth) G.addMyth(P, v.myth); continue; }
    const ch = [1, 2, 3].find(id => G.chapterOpen(P, id) && !P.chaptersRead[id]);
    if (ch) { INC.read += G.finishChapter(P, ch); spend(COST.read); continue; }
    // 4. 做新的佩佩
    if (P.insp >= G.NUM.costPepe + 0) {
      let pick = null;
      for (let k = 0; k < 20; k++) { const p = pickRandom(P, rng); if (!P.pepes[G.pepeKey(Object.assign({}, p, { 稀有度: "普通" }))]) { pick = p; break; } }
      if (make(pick || pickRandom(P, rng))) continue;
    }
    // 5. 再看不扣理智的展品拿靈感
    const re = ["portrait", "rare"].map(G.exhibitById).find(ex => G.reviewsLeft(P, ex) > 0);
    if (re) { INC.view += G.viewExhibit(P, re).insp; spend(COST.view); continue; }
    // 6. 抱抱枕、等參觀者
    if (P.sanity < 50) { const k = Object.keys(P.pillows).find(k => !P.day.hugs[k]); if (k) { G.hug(P, k); spend(COST.hug); continue; } }
    spend(COST.idle);
  }
  G.setRng(null);
  if (hats) out.hats = hats;
  return out;
}
const INC={visit:0,deliver:0,view:0,read:0,badge:0,sign:0,story:0,friends:0,show:0,lock:0};globalThis.INC=INC;
const runs = Array.from({ length: RUNS }, (_, i) => sim(1000 + i));
const q = (arr, p) => { const a = arr.filter(x => x != null).sort((x, y) => x - y); return a.length ? a[Math.floor((a.length - 1) * p)] : NaN; };
const f = n => n.toFixed(1);
if (HATS) {
  const avg = (w, k) => (runs.reduce((a, r) => a + ((r.hats.week[w] || {})[k] || 0), 0) / RUNS).toFixed(1);
  console.log(`帽子素材（${RUNS} 次）：一天 ${SESSION / 60} 分鐘、下 ${K.runs} 場${VET ? "、舊玩家每頂送 " + NH.start + "（打開那天手上 " + runs[0].hats.day1 + " 頂；第一天想戴 " + runs[0].hats.first.want + "、沒戴到 " + runs[0].hats.first.stuck + "）" : ""}、${REUSE ? "拿下來重用" : "帽子留在頭上"}${K.win < 1 ? "、走贏 " + K.win * 100 + "%" : ""}`);
  console.log("  週｜做幾隻｜想戴／沒戴到｜造｜其中帽扣用布抵｜修｜地下磨到 0%｜週末手上帽子（能做的／0%）｜剩帽布／帽扣｜地下湊不滿三頂的場數");
  for (let w = 0; w < HDAYS / 7; w++) console.log(`  ${w + 1}｜${avg(w, "made")}｜${avg(w, "want")}／${avg(w, "stuck")}｜${avg(w, "craft")}｜${avg(w, "swap")}｜${avg(w, "fix")}｜${avg(w, "broke")}｜${avg(w, "own")}（${avg(w, "ready")}／${avg(w, "zero")}）｜${avg(w, "cloth")}／${avg(w, "clasp")}｜${avg(w, "noTeam")}`);
  process.exit(0);
}
const t4 = runs.map(r => r.t4), tAll = runs.map(r => r.tAll), at10 = runs.map(r => r.unlockAt10);
const made = runs.reduce((s, r) => s + r.made, 0);
console.log(`模擬 ${RUNS} 次（每天玩 ${SESSION / 60} 分鐘${SIGNIN ? "，每天簽到" : "，不簽到"}）${STORY_DAYS ? `；每週劇情照備用週算，每天 ${STORY_DAYS.map(s => Math.round(s.insp)).join("、")} 靈感（STORY=0 不算）` : "；不算每週劇情"}${SHOP ? "；兌換所每天 1 枚週章（SHOP=0 不算）" : ""}${GEAR0.length ? `；第一天就穿著 ${GEAR0.join("、")}` : ""}${VISITS ? `；每天 ${VISITS} 位館友來參觀` : ""}`);
console.log(`玩 10 分鐘時解鎖了幾個：中位數 ${q(at10, .5)}（10%–90%：${q(at10, .1)}–${q(at10, .9)}）　目標 3–4`);
console.log(`解鎖 4 個要幾分鐘：中位數 ${f(q(t4, .5))}（10%–90%：${f(q(t4, .1))}–${f(q(t4, .9))}）`);
console.log(`全部解鎖（${LOCKED0} 個）要幾小時：中位數 ${f(q(tAll, .5) / 60)}（10%–90%：${f(q(tAll, .1) / 60)}–${f(q(tAll, .9) / 60)}）　目標 2–3 小時；沒解完 ${runs.filter(r => r.tAll == null).length} 次`);
console.log(`做了 ${made} 隻：傳說級 ${f(runs.reduce((s, r) => s + r.legends, 0) / made * 100)}%、超稀有 ${f(runs.reduce((s, r) => s + r.epics, 0) / made * 100)}%、完美作品 ${f(runs.reduce((s, r) => s + r.perfects, 0) / made * 100)}%、失敗作 ${f(runs.reduce((s, r) => s + r.failed, 0) / made * 100)}%`);
console.log(`理智最低中位數 ${q(runs.map(r => r.minSan), .5)}；有得到怪癖的 ${f(runs.filter(r => r.quirks).length / RUNS * 100)}%；理智歸零結局 ${f(runs.filter(r => r.endings).length / RUNS * 100)}%；平均玩了 ${f(runs.reduce((s, r) => s + r.days, 0) / RUNS)} 天`);

if (SHOW) console.log(`主題展（解完之前）：平均辦完 ${f(runs.reduce((s, r) => s + r.shows, 0) / RUNS)} 場；有辦完的 ${f(runs.filter(r => r.shows).length / RUNS * 100)}%（到銅 ${f(runs.filter(r => r.showBest === 1).length / RUNS * 100)}%、到銀 ${f(runs.filter(r => r.showBest === 2).length / RUNS * 100)}%、到金 ${f(runs.filter(r => r.showBest === 3).length / RUNS * 100)}%）`);
console.log("每次平均靈感來源：", Object.fromEntries(Object.entries(INC).map(([k,v])=>[k,(v/RUNS).toFixed(0)])));
