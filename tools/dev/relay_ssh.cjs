// 轉送（relay.cjs）用的「假 ssh」：box.cjs 以為在連另一台，其實是同一台換成 yuga 這個帳號跑。
// PR 的程式只能用 yuga 跑：sudo 預設不帶環境變數過去，轉送的金鑰本來也不在環境裡。
const { spawnSync } = require("./child.cjs");
function line(argv) { const a = argv.slice(); while (a[0] === "-o") a.splice(0, 2); a.shift(); /* 主機名 */ return a.join(" "); }
if (require.main === module) {
  const user = process.env.RELAY_RUN_AS || "yuga";
  const r = spawnSync("sudo", ["-n", "-u", user, "-H", "--", "sh", "-c", `cd "$HOME" && ${line(process.argv.slice(2))}`], { stdio: "inherit" });
  process.exitCode = r.status === null ? 255 : r.status;
}
module.exports = { line };
