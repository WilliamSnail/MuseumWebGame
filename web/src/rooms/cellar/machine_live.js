// ================================================================
//  地下大機關接到場上：看 s.machine 把東西擺上去、照狀態擺好，收到 e.t === "machine" 的事件就演（樣子 board_machine.js、動作 machine_play.js）
//    makeLive({ st, view, s, top, riders, snd, still })   top(y) 柱子多高、riders(who) 轉台上的東西在畫面上是哪幾個
//      still()    開了「減少動態」沒有。開了就不演：直接換成演完的樣子，不晃、不震、不揚灰，聲音只留最後壹個
//      .sync(s)   直接擺好，不演（剛進來、斷線回來、演完）；正在演的時候不動
//      .play(e)   → { hit, end }：hit 是碰到的那壹刻（疼、扣不安等它），end 是整個演完
//      .ready(on) 現在這隻拉得到：影子亮金框
//      .hint(on)  還沒拉，先看看會壓到哪裡：影子變紅
//      .levers    [{ g, at: [x, y] }] 拉桿在哪，點得到用的（board_view.js 的 under）
//      .free()    收掉，形狀和材質都釋放
//    s.machine（規則寫的）：{ kind: "hang"／"deck", at: [x, y] 左上角, levers } 或 { kind: "shelf"／"cart", at: [[x, y], …] }
//      used 用過幾次、armed 拉了還沒掉、down 框在地上、fell[i] ＝ null 或 { dir, cells, up }、now[i] 推車現在在哪格
//    兩支拉桿是連著的：拉哪壹支，兩支都會動。還可以再拉的，扳完自己彈回來。
// ================================================================
import { Vector3 } from "three";
import { makeBooks, makeCart, makeDeck, makeHang, makeLever, makeRail, makeShelf } from "./board_machine.js";
import { freeAll } from "./gl_kit.js";
import { fallRow, playCart, playDeck, playHang, playLever, playShelf } from "./machine_play.js";

const TIMES = { hang: 1, deck: 2 }; // 拉桿總共拉得動幾次
// 每次要演的時候才看設定：玩到壹半去打開，下壹個動作就不演了
function quiet({ st, view, snd, still }) {
  const slow = new Map(); let last = null;
  return {
    st: Object.assign(Object.create(st), { run(sec, fn, ease) { if (!still()) return st.run(sec, fn, ease); fn(1, 1); st.kick(); return Promise.resolve(); } }),
    view: Object.assign(Object.create(view), { shake: (...a) => (still() ? Promise.resolve() : view.shake(...a)), burst: (...a) => (still() ? Promise.resolve() : view.burst(...a)), alive: { add(fn) { const f = (t, k) => fn(t, still() ? 0 : k); slow.set(fn, f); view.alive.add(f); }, delete(fn) { view.alive.delete(slow.get(fn)); slow.delete(fn); } } }),
    snd(k) { if (!still()) return snd(k); if (!last) queueMicrotask(() => { snd(last); last = null; }); last = k; },
  };
}
export function makeLive({ st, view, s, top, riders = () => [], snd = () => {}, still = () => false }) {
  const K = s.machine.kind, W = s.map[0].length, H = s.map.length, all = [], at = (x, y) => [x - (W - 1) / 2, y - (H - 1) / 2]; let busy = 0, books = [], laid = ""; // laid：現在地上的書是照哪個樣子鋪的；沒變就不重鋪
  const put = (g, x, y, h = 0) => { const [a, b] = at(x, y); g.position.set(a, h, b); view.world.add(g); all.push(g); return g; }, same = (a, b) => a[0] === b[0] && a[1] === b[1], calm = quiet({ st, view, snd, still }), kit = g => ({ ...calm, g });
  const poles = (s.machine.levers || []).map(p => ({ at: p, g: put(makeLever(), p[0], p[1], top(p[1])) })), levers = poles.map(({ g }) => playLever(kit(g))), mid = () => [s.machine.at[0] + 0.5, s.machine.at[1] + 0.5];
  const hang = K === "hang" ? playHang(kit(put(makeHang(), ...mid()))) : null, deck = K === "deck" ? playDeck(kit(put(makeDeck(), ...mid()))) : null;
  const shelves = K === "shelf" ? s.machine.at.map(([x, y], i) => playShelf(kit(put(makeShelf(5 + i * 3), x, y)))) : [], carts = K === "cart" ? s.machine.at.map(([x, y]) => { const g = put(makeCart(), x, y); return { g, ...playCart(kit(g)) }; }) : [];
  // 掛畫間的後牆有壹段矮欄杆：在後面那支拉桿那壹邊，左右對調也跟著。貼著牆壓扁，那幾格走得進去；放進 tall，轉地圖的時候跟著牆壹起變矮
  if (hang) { const g = makeRail(1.5), [lx] = s.machine.levers.slice().sort((a, b) => a[1] - b[1])[0], c = (W - 1) / 2; g.scale.z = 0.26 / 0.84; const [x, z] = at(c + Math.sign(lx - c) * 1.3, 0); g.position.set(x, 0, z - 0.5 + 0.26 / 5); (view.tall || view.world).add(g); all.push(g); }
  // 吊著的框擋到誰：把框的四個角、每壹隻的身體都投到畫面上比。地圖轉過去也對
  const box = [-1, 1].flatMap(x => [-1, 1].map(z => new Vector3(x * 0.96, 1.5, z * 0.96)));
  function peek() { if (!hang || !view.at || s.machine.down || !s.units) return; const g = all[levers.length], c = box.map(v => view.at(0, 0, 0, g.localToWorld(v.clone()))), in1 = (v, i) => v > Math.min(...c.map(q => q[i])) - 6 && v < Math.max(...c.map(q => q[i])) + 6; hang.thin(s.units.some(u => !u.gone && [0.15, 0.55, 0.9].some(h => { const p = view.at(u.x, u.y, h); return in1(p[0], 0) && in1(p[1], 1); }))); }
  let beat = 0; const look = () => { if (!(beat++ % 12)) peek(); }; if (hang) view.alive.add(look);
  let near = false, see = false; const paint = () => hang && hang.warn(see || s.machine.armed ? "red" : near ? "gold" : "");
  const spent = m => (m.used || 0) >= (TIMES[K] || 1);
  // 書鋪在哪幾格：第壹格是書架的上半身，不用鋪；有人站著的那格也不鋪（up 是真的變高的）
  const spill = f => f.cells.slice(1).filter(c => f.up.some(u => same(u, c))).map(([x, y]) => { const b = put(makeBooks(x * 7 + y), x, y); books.push(b); return b; });
  function sync(next) {
    s = next; const m = s.machine; if (busy || !m) return; levers.forEach(l => l.rest(spent(m)));
    if (hang) { hang.rest(!!m.down); paint(); peek(); } if (deck) deck.rest(m.used || 0); carts.forEach(({ g }, i) => { const [a, b] = at(...m.now[i]); g.position.set(a, 0, b); });
    if (shelves.length) { shelves.forEach((p, i) => { const f = m.fell[i]; p.rest(!!f, f ? f.dir : undefined); }); const now = JSON.stringify(m.fell); if (now !== laid) { books.forEach(b => { all.splice(all.indexOf(b), 1); freeAll(b); }); books = []; m.fell.forEach(f => f && spill(f)); laid = now; } }
  }
  async function act(e, hit) {
    if (e.k === "pull") { await Promise.all(levers.map(l => l.pull())); if (hang) hang.warn("red"); if (!spent(s.machine)) return Promise.all(levers.map(l => l.back())); }
    if (e.k === "drop" && hang) return hang.drop({ hit });
    if (e.k === "tip") { // 書先藏起來，輪到那座倒平了才撒出來
      const row = e.list.map((f, i) => ({ play: shelves[s.machine.at.findIndex(c => same(c, f.at))], books: spill(f), hit: i === e.list.length - 1 ? hit : undefined })); row.forEach(r => r.books.forEach(b => { b.visible = false; }));
      await fallRow(st, row, e.dir); laid = JSON.stringify(s.machine.fell); return;
    }
    if (e.k === "roll") { const c = carts.find(({ g }) => same(at(...e.from), [g.position.x, g.position.z])); return c && c.roll(e.dir, Math.abs(e.to[0] - e.from[0]) + Math.abs(e.to[1] - e.from[1]), { bump: !!e.bump, hit }); }
    if (e.k === "turn" && deck) return deck.turn({ riders: riders(e.who), last: e.last, hit });
  }
  sync(s);
  return {
    sync, levers: poles, hint(on) { see = !!on; paint(); }, ready(on) { near = !!on; if (!busy) paint(); },
    // next：演完以後的樣子（轉台要知道這是第幾次）
    play(e, next) { if (next) s = next; busy++; let hit; const land = new Promise(r => { hit = r; }), end = act(e, hit).then(() => { busy--; hit(); }, x => { busy--; hit(); throw x; }); return { hit: land, end }; },
    free() { view.alive.delete(look); [hang, ...carts].forEach(p => p && p.free()); all.forEach(freeAll); all.length = books.length = 0; },
  };
}
