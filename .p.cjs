const fs = require("fs"), dir = "docs/維護日誌/2026/";
const F = dir + fs.readdirSync(dir).find(f => f.includes(process.argv[2]));
let s = fs.readFileSync(F, "utf8").replace(/\n*$/, "\n");
s += process.argv.slice(3).map(x => "- " + x + "\n").join("");
fs.writeFileSync(F, s);
