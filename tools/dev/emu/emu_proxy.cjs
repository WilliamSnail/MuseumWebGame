// 雲端開得起模擬器（12-22）：環境有設代理時，firebase-tools 連「連自己這台」的請求也送去代理，被擋回來，Functions 就載不起來。
// 它用 undici 的 ProxyAgent，不看 NO_PROXY。這裡換成會看 NO_PROXY 的 EnvHttpProxyAgent：連自己直接連，連外面照樣走代理。
// 只有環境設了代理才會用到（emulators.cjs 叫 proxyArgs）；沒有代理的電腦（翊文的 Windows）什麼都不加，跟以前一樣。代理的位址從環境讀，不寫在這裡。
const LOCAL = ["localhost", "127.0.0.1", "::1"];
const hasProxy = env => ["HTTPS_PROXY", "https_proxy", "HTTP_PROXY", "http_proxy"].some(k => env[k]); // 跟 firebase-tools 的 apiv2.js 看一樣的四個
const proxyArgs = env => (hasProxy(env) ? ["--require", __filename] : []); // 加在 node 後面的參數
const noProxyOf = env => [...new Set(String(env.no_proxy || env.NO_PROXY || "").split(/[\s,]+/).filter(Boolean).concat(LOCAL))].join(",");

function patch(undici, env) {
  const Base = undici.EnvHttpProxyAgent;
  if (!Base) return undici; // 以後的版本拿掉了：照原本的跑，不要自己壞掉
  undici.ProxyAgent = class extends Base { constructor(o) { const uri = typeof o === "string" ? o : String((o && o.uri) || o); super({ httpProxy: uri, httpsProxy: uri, noProxy: noProxyOf(env) }); } };
  return undici;
}
module.exports = { hasProxy, noProxyOf, patch, proxyArgs };

// 用 --require 載入的時候（不是被別的檔 require）：firebase-tools 拿 undici 時換掉
if (module.parent && module.parent.id === "internal/preload") {
  const Module = require("module"), load = Module._load, done = new WeakSet();
  Module._load = function (id) { const m = load.apply(this, arguments); if (id === "undici" && !done.has(m)) { done.add(m); patch(m, process.env); } return m; };
}
