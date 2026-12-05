// QA：假時鐘。把這個行程的 Date.now()、new Date() 往前或往後挪，讓換日、週末、跳空不用等真的時間（12-05 槓桿留倉實測）。
//  只動「這個行程」：模擬器裡的 Functions 還是真的時間（登入權杖認真的時間，不能整套挪）。所以挪了時鐘之後，賭場函式要在同一個行程裡直接叫（qa_run.cjs 的 q.clock 會自動切過去）。
//  fakeClock()：回 { set("2026-12-07 10:00")（台北時間；回現在的假毫秒）, advance(分鐘), reset() }
const RealDate = Date;
const taipeiMs = s => {
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2})?)$/.exec(String(s));
  const t = m ? RealDate.parse(`${m[1]}T${m[2].length === 5 ? m[2] + ":00" : m[2]}+08:00`) : NaN;
  if (!Number.isFinite(t)) throw new Error(`時間要寫 YYYY-MM-DD HH:MM（台北時間）：${s}`);
  return t;
};
function fakeClock(root = globalThis) {
  let off = 0, on = false;
  class FakeDate extends RealDate {
    constructor(...a) { if (a.length) super(...a); else super(RealDate.now() + off); }
    static now() { return RealDate.now() + off; }
  }
  const use = () => { if (!on) { root.Date = FakeDate; on = true; } };
  return {
    set(s) { off = taipeiMs(s) - RealDate.now(); use(); return FakeDate.now(); },
    advance(min) { off += min * 60000; use(); return FakeDate.now(); },
    reset() { off = 0; root.Date = RealDate; on = false; },
    get on() { return on; },
  };
}
module.exports = { fakeClock, taipeiMs };
