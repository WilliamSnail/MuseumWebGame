// 背景資料回來的重畫（web/src/core/quiet_render.js）：框捲到哪裡要留住、好幾次併成壹次
const assert = require("assert");
(async () => {
  const { scrollMarks, scrollBack, quietQueue } = await import("../../web/src/core/quiet_render.js");
  const el = (tag, cls, y = 0, x = 0) => ({ tagName: tag.toUpperCase(), className: cls, scrollTop: y, scrollLeft: x });
  const root = list => ({ querySelectorAll: () => list });
  // 重畫前：外框捲到 300、頁籤列往右捲 40；有兩個同名的框，第二個捲過
  const before = [el("div", "bank-stage", 300), el("div", "bank-tabs", 0, 40), el("ul", "bank-who"), el("ul", "bank-who", 12), el("div", "plain")];
  const marks = scrollMarks(root(before));
  assert.equal(marks.length, 3, "只記捲過的框");
  // 重畫後：新的元素，class 多了 on（狀態），還是同壹個框
  const after = [el("div", "bank-stage"), el("div", "on bank-tabs"), el("ul", "bank-who"), el("ul", "bank-who"), el("div", "plain")];
  assert.equal(scrollBack(root(after), marks), 3);
  assert.equal(after[0].scrollTop, 300, "外框捲回原本的位置");
  assert.equal(after[1].scrollLeft, 40, "頁籤列左右捲的也留住（class 多了 on 也認得）");
  assert.equal(after[2].scrollTop, 0, "同名的照順序對：第壹個沒捲過");
  assert.equal(after[3].scrollTop, 12, "同名的照順序對：第二個捲回 12");
  // 換了頁籤：框的名字不壹樣，就不硬捲
  const other = [el("div", "bank-stage bank-fx")];
  assert.equal(scrollBack(root(other), marks), 0, "不是同壹個框不捲");
  assert.deepEqual(scrollMarks(null), []);
  // 併成壹次
  let runs = 0, pend = null;
  const q = quietQueue(() => { runs++; }, 150, (f) => { pend = f; return 1; });
  q(); q(); q();
  assert.equal(runs, 0, "還沒到時間不跑");
  pend(); assert.equal(runs, 1, "叫了三次只跑壹次");
  q(); pend(); assert.equal(runs, 2, "跑完之後再叫會再跑");
  console.log("quiet_render ok");
})().catch(e => { console.error(e); process.exit(1); });
