"use strict";
const http = require("http"), U = require("../check/ui_check.cjs"), { spawn } = require("./child.cjs"), path = require("path");
(async () => {
  const srv = await U.startServer(await U.freePort()), up = new URL(srv.url);
  for (const [what, bad, times] of [["reset", 1, 1], ["reset", 9, 9], ["404", 1, 1]]) for (const only of ["德州滿桌莊家5", "拿下帽子"]) {
    let page = 0; const p = http.createServer((q, r) => { if (/^\/\?f=/.test(q.url)) page++; if (page && page <= bad && /theme_skin\.css/.test(q.url)) { if (what === "404") { r.writeHead(404); return r.end(); } return q.socket.resetAndDestroy(); }
      const x = http.request({ host: up.hostname, port: up.port, path: q.url, method: q.method, headers: { ...q.headers, host: up.host } }, y => { r.writeHead(y.statusCode, y.headers); y.pipe(r); }); x.on("error", () => r.destroy()); q.pipe(x); });
    await new Promise(r => p.listen(0, "localhost", r)); console.log(`=== ${what}，前 ${times} 頁，${only}`);
    const code = await new Promise(r => spawn(process.execPath, [path.join(__dirname, "../check/fx_shot.cjs"), "--only", only, "--url", `http://localhost:${p.address().port}`], { stdio: "inherit" }).on("exit", r)); console.log("結束碼", code); p.closeAllConnections(); p.close();
  }
  srv.proc.kill(); process.exit(0);
})().catch(e => { console.error(e.stack); process.exit(1); });
