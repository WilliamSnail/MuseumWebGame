// ================================================================
//  分段配樂（12-22 翊文：「我列出來的是不同階段，愈來愈激昂的，感覺能做我們的一個動態的配樂各種階段」）
//  同壹首歌切成好幾段，每段自己循環，照局勢換段；全部對在同壹個拍子上，換的時候不會亂拍。
//    往上（更緊張）：下壹拍就換，新的那段從頭放（開頭本來就是重音）
//    往下（安靜下來）：等這小節結束，用兩小節慢慢換過去
//  每段的檔案都多留壹拍（xf）：這壹輪的最後壹拍淡出，跟下壹輪的第壹拍疊在壹起，聽不出接縫。
//  切檔：npm run sfx:add -- … --trim 起:迄 --gain -8（起點落在小節第壹拍）
//    stagePlan(現在, 這段什麼時候開始放, 拍長, 往上嗎)  純函式，算換段的時間（test/web/fx_stages.test.cjs）
//    makeStages(c, to, load, song)  → { set(第幾段，0＝安靜), stop() }；load(id) 回傳解好的聲音（用到才下載）
// ================================================================
export const BOARD_SONG = { beat: 60 / 60.5, bar: 4, xf: 60 / 60.5, vol: 0.5, parts: [{ id: "board-quiet", beats: 36 }, { id: "board-found", beats: 40 }, { id: "board-tense", beats: 64 }, { id: "board-last", beats: 64 }] };
const LEAD = 0.12; // 至少留這麼久準備，不然第壹個音會被切掉

// 什麼時候換、淡多久。t0：現在這段的第壹拍是什麼時候；沒有在放就是 null（馬上開始）
export function stagePlan(now, t0, song, up) {
  if (t0 == null) return { at: now + LEAD, fadeIn: song.beat, fadeOut: song.beat };
  const unit = up ? song.beat : song.beat * song.bar, k = Math.ceil((now + LEAD - t0) / unit);
  return { at: t0 + Math.max(0, k) * unit, fadeIn: up ? 0.04 : unit * 2, fadeOut: up ? song.beat : unit * 2 };
}
export function makeStages(c, to, load, song = BOARD_SONG) {
  let cur = null, want = 0, dead = false, timer = 0; const old = new Set();
  const play = (st, buf, at) => { // 放壹輪：頭淡入、最後多留的那壹拍淡出
    const s = c.createBufferSource(), v = c.createGain(), len = st.part.beats * song.beat; s.buffer = buf; s.connect(v); v.connect(st.out);
    v.gain.setValueAtTime(st.n ? 0 : 1, at); if (st.n) v.gain.linearRampToValueAtTime(1, at + song.xf); v.gain.setValueAtTime(1, at + len); v.gain.linearRampToValueAtTime(0, at + len + song.xf);
    s.start(at); s.stop(at + len + song.xf + 0.05); st.srcs.add(s); s.onended = () => { st.srcs.delete(s); try { v.disconnect(); } catch (e) { /* 已經拔掉 */ } }; st.n++; st.next = at + len;
  };
  const kill = st => { st.srcs.forEach(s => { try { s.stop(); } catch (e) { /* 已經停了 */ } }); st.srcs.clear(); try { st.out.disconnect(); } catch (e) { /* 已經拔掉 */ } old.delete(st); };
  const tick = () => { const now = c.currentTime; if (cur && cur.buf && cur.next - now < 9) play(cur, cur.buf, Math.max(now + 0.02, cur.next)); old.forEach(st => { if (now > st.end + 0.2) kill(st); else if (st.next < st.end && st.next - now < 9) play(st, st.buf, st.next); }); };
  async function go(k) {
    const part = song.parts[k - 1], buf = part ? await load(part.id) : null; if (dead || want !== k || (part && !buf)) return;
    const up = !!cur && k > cur.k, pl = stagePlan(c.currentTime, cur ? cur.t0 : null, song, up), was = cur;
    if (was) { was.end = pl.at + pl.fadeOut; was.out.gain.cancelScheduledValues(pl.at); was.out.gain.setValueAtTime(song.vol, pl.at); was.out.gain.linearRampToValueAtTime(0, was.end); old.add(was); }
    cur = null; if (!part) return;
    const out = c.createGain(); out.gain.setValueAtTime(0, c.currentTime); out.gain.setValueAtTime(0, pl.at); out.gain.linearRampToValueAtTime(song.vol, pl.at + pl.fadeIn); out.connect(to);
    cur = { k, part, buf, out, t0: pl.at, next: pl.at, n: 0, srcs: new Set(), end: 0 }; play(cur, buf, pl.at);
    if (song.parts[k]) load(song.parts[k].id); // 先抓下壹段，要換的時候才不會等
  }
  timer = setInterval(tick, 2000);
  return { set(k) { k = Math.max(0, Math.min(song.parts.length, k | 0)); if (k === want || dead) return; want = k; go(k); }, get now() { return want; }, stop() { dead = true; clearInterval(timer); if (cur) kill(cur); [...old].forEach(kill); cur = null; } };
}
