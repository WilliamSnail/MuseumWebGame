// 現在聊不聊得到他（web/src/panels/ui_giver_talk.js 的 giverChat）：地圖名字旁邊的「可以聊聊」和卡上的「聊聊」鈕都問它。node test/web/giver_chat.test.cjs
const assert = require("assert");
global.document = { addEventListener() {} };
(async () => {
  const { giverAway, giverChat, giverLoad, giverSlot } = await import("../../web/src/panels/ui_giver_talk.js"), { NET } = await import("../../web/src/core/net_firebase.js"), { setNowClock } = await import("../../shared/core/logic_base.js");
  const at = hour => setNowClock(() => Date.parse(`2026-12-25T${String(hour).padStart(2, "0")}:30:00+08:00`)), taps = async n => { NET.call = async () => ({ ok: true, giver: { givers: [{ id: "scale", taps: n }] } }); giverLoad(true); await new Promise(r => setTimeout(r, 5)); };
  let n = 0; const T = (name, f) => { f(); n++; console.log("  ✓ " + name); };
  let inn = false; Object.defineProperty(NET, "loggedIn", { get: () => inn });
  at(19); T("沒登入：聊不到", () => { assert.strictEqual(giverChat("scale"), false); });
  inn = true; await taps(0);
  T("他在、今天還沒聊夠：聊得到", () => { assert.strictEqual(giverSlot(), "evening"); assert.strictEqual(giverChat("scale"), true); });
  T("去館裡了：聊不到", () => assert.strictEqual(giverChat("scale", true), false));
  at(13); T("這個時段不在、只留字條：聊不到", () => { assert.strictEqual(giverAway("scale"), true); assert.strictEqual(giverChat("scale"), false); });
  at(19); await taps(7); T("今天聊了七下：還聊得到", () => assert.strictEqual(giverChat("scale"), true));
  await taps(8); T("今天聊夠了：聊不到", () => assert.strictEqual(giverChat("scale"), false));
  T("不是交代人：聊不到", () => assert.strictEqual(giverChat("沒有這個人"), false));
  console.log(`現在聊不聊得到：${n} 項都過`); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
