// 小房間後面的畫面：鏡頭（web/src/panels/walk_view.js）在各種大小都不會露出圖的外面，要看的那塊都在畫面裡
const { test } = require("node:test"), assert = require("node:assert"), path = require("path"), { pathToFileURL } = require("url");
const load = () => import(pathToFileURL(path.join(__dirname, "../../web/src/panels/walk_view.js")).href);
const SIZE = [1152, 864], SCREENS = [[360, 640], [375, 740], [390, 844], [600, 960], [820, 1180], [1024, 768], [1366, 650], [1707, 850], [1920, 1080], [2560, 1080]];
const BOXES = [[356, 85, 440, 500], [429, 431, 227, 118], [560, 380, 300, 230], [0, 0, 80, 80], [1072, 784, 80, 80]];
test("圖鋪滿，邊邊不會露出來", async () => {
  const { place } = await load();
  for (const [W, H] of SCREENS) for (const box of BOXES) {
    const A = H - 200, F = H - 100, v = place(SIZE, box, W, A, F), e = .01, at = W + "×" + H + " " + box;
    assert.ok(v.x <= e && v.y <= e && v.x + SIZE[0] * v.k >= W - e && v.y + SIZE[1] * v.k >= F - e, at);
  }
});
test("靠近看的那塊整塊在字的上面", async () => {
  const { place } = await load();
  for (const [W, H] of SCREENS) {
    const [x, y, w, h] = BOXES[1], A = H - 200, v = place(SIZE, BOXES[1], W, A, H - 100), e = .01;
    assert.ok(v.x + x * v.k >= -e && v.x + (x + w) * v.k <= W + e && v.y + y * v.k >= -e && v.y + (y + h) * v.k <= A + e, W + "×" + H);
  }
});
