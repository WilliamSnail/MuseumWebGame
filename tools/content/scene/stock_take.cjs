// 把 `scene -- stock --print` 的紀錄裡的庫存檔寫回 content/cellar/stock/（在 Homelab-testbed 排的時候用）。
//   node tools/content/scene/stock_take.cjs 紀錄檔
const fs = require("fs"), path = require("path");
const dir = path.join(__dirname, "..", "..", "..", "content", "cellar", "stock");
let n = 0;
for (const m of fs.readFileSync(process.argv[2], "utf8").matchAll(/^FILE (st-\d{4}) ([A-Za-z0-9+/=]+)\r?$/gm)) {
  const file = path.join(dir, m[1] + ".json");
  if (fs.existsSync(file)) { console.log(`${m[1]} 已經有了，不蓋掉`); continue; }
  fs.writeFileSync(file, Buffer.from(m[2], "base64")); n++; console.log("寫好 " + m[1]);
}
console.log(`共 ${n} 張`);
