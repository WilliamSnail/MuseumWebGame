// 假的接收端：用跟正式入口同一份判斷（functions/discord/announce_core.js），只是紀錄放記憶體、「發出去」只印在畫面上。
// 不連 Discord、不連 Firebase。給小程式試用（Homelab-testbed 也用這支）。Node 20 就能跑。
//
//   node tools/content/discord/announce_receiver.cjs --port 8787 --key-file 假鑰匙.txt [--fail timeout|500|429|drop]
//     假鑰匙自己隨便打一行（16 個字以上），不要用正式的。
//     --fail timeout：Discord 沒回音　500：Discord 壞了　429：Discord 不收　drop：處理完把連線切掉
//   停掉再開，紀錄就沒了。
const fs = require("fs"), path = require("path"), http = require("http"), crypto = require("crypto");
const { pathToFileURL } = require("url");

async function startReceiver({ key, port = 0, log = () => {} }) {
  const C = await import(pathToFileURL(path.join(__dirname, "..", "..", "..", "functions", "discord", "announce_core.js")).href);
  const docs = new Map();
  let tail = Promise.resolve(), n = 0;
  const box = { fail: "", sent: [], docs };
  const deps = {
    cfg: { token: "fake", channel: "fake", hash: crypto.createHash("sha256").update(key).digest("hex") },
    now: () => Date.now(),
    store: {
      tx: fn => (tail = tail.catch(() => {}).then(() => fn({ get: async p => docs.get(p), set: (p, v) => docs.set(p, v) }))),
      list: async (col, k) => [...docs].filter(([p]) => p.startsWith(col + "/")).map(([p, data]) => ({ id: p.slice(col.length + 1), data })).sort((a, b) => b.data.at - a.data.at).slice(0, k),
    },
    discord: async (method, p, body) => {
      if (box.fail === "timeout") throw Object.assign(new Error("timeout"), { name: "AbortError" });
      if (box.fail === "500" || box.fail === "429") throw Object.assign(new Error("fake"), { status: Number(box.fail) });
      const item = { method, content: body && body.content };
      box.sent.push(item);
      log(`——— ${method} ———\n${item.content || ""}`);
      return { id: "m" + ++n };
    },
  };
  const server = http.createServer((req, res) => {
    let s = "";
    req.setEncoding("utf8");
    req.on("data", d => { s += d; if (s.length > 20000) req.destroy(); });
    req.on("end", async () => {
      let body = null;
      try { body = JSON.parse(s); } catch (e) { /* 當成空的 */ }
      const r = await C.anHandle({ method: req.method, auth: req.headers.authorization, body }, deps);
      if (box.fail === "drop") { req.socket.destroy(); return; }
      res.writeHead(r.status, { "content-type": "application/json" });
      res.end(JSON.stringify(r.body));
    });
  });
  await new Promise((ok, bad) => { server.once("error", bad); server.listen(port, "127.0.0.1", ok); });
  box.url = `http://127.0.0.1:${server.address().port}/`;
  box.close = () => new Promise(r => { server.closeAllConnections(); server.close(r); });
  return box;
}

if (require.main === module) {
  const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i >= 0 ? process.argv[i + 1] : d; };
  const file = arg("key-file");
  if (!file) { console.log("要給 --key-file（自己隨便打一行 16 個字以上的假鑰匙）"); process.exit(1); }
  startReceiver({ key: fs.readFileSync(file, "utf8").trim(), port: Number(arg("port", 8787)), log: console.log }).then(b => {
    b.fail = arg("fail", "");
    console.log(`假的接收端開在 ${b.url}${b.fail ? `（假裝 ${b.fail}）` : ""}。Ctrl+C 停。`);
  });
}
module.exports = { startReceiver };
