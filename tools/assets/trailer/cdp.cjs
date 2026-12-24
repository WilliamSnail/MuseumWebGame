// 預告片用的無頭瀏覽器小工具：開 Edge／Chrome（靜音、無頭），用 DevTools 協定操作壹個分頁。
// shots.cjs（照遊戲畫面）和 render.cjs（逐格輸出）共用。只准開 localhost。
const { openBrowser: open } = require("../../check/ui_check.cjs"); // 開瀏覽器只有那一份

const sleep = ms => new Promise(r => setTimeout(r, ms));

// 開瀏覽器，回傳 { send, run, shot, goto, close }。W×H 是畫面大小（電腦版，不模擬手機）。
async function openBrowser(W, H) {
  const B = await open(false, ["--autoplay-policy=no-user-gesture-required", `--window-size=${W},${H}`]), send = B.send, on = B.on; // on：瀏覽器自己送來的事件（錄時間軸要用）
  const run = async code => {
    const r = await send("Runtime.evaluate", { expression: code, awaitPromise: true, returnByValue: true });
    if (r.result && r.result.exceptionDetails) throw new Error("JS 出錯：" + ((r.result.exceptionDetails.exception || {}).description || r.result.exceptionDetails.text));
    return r.result && r.result.result ? r.result.result.value : undefined;
  };
  await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  const goto = async url => {
    if (!/^https?:\/\/(localhost|127\.0\.0\.1)[:/]/.test(url)) throw new Error("只准開 localhost：" + url);
    await send("Page.navigate", { url });
  };
  const shot = async (format = "png") => Buffer.from((await send("Page.captureScreenshot", { format })).result.data, "base64");
  return { send, run, shot, goto, close: B.close, on };
}

module.exports = { openBrowser, sleep };
