// 網站的快取設定（firebase.json，12-22）：上線以後，大家開到的要是新的
// 以前只有 /index.html 寫不要快取，大家開的卻是 /，所以上線後一小時內可能拿到舊頁；舊頁要抓的檔已經換掉，抓到的是首頁的 HTML，就變成「打不開」
const assert = require("assert"), fs = require("fs"), path = require("path");
const H = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "firebase.json"), "utf8")).hosting, cache = s => ((H.headers.find(x => x.source === s) || { headers: [] }).headers.find(x => x.key === "Cache-Control") || {}).value;
assert.strictEqual(cache("/"), "no-cache", "大家開的是 /，要寫不要快取"); assert.strictEqual(cache("/index.html"), "no-cache"); assert.match(cache("/assets/**"), /immutable/);
const last = H.rewrites[H.rewrites.length - 1]; assert.strictEqual(last.destination, "/index.html"); assert.strictEqual(last.source, "!/assets/**", "找不到的程式檔要回 404，不能回首頁（還會被記住一年）");
console.log("網站的快取設定：2 passed, 0 failed");
