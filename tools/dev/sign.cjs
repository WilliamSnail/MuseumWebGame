// 自動署名：誰（人）、哪個 session、哪個模型（翊文 12-22：「是不是應該變更每個都自己屬名AI, SESSION 作者等等的」）。
//   維護日誌（new_doc.cjs）、PR 和自動提交（ship.cjs）、npm run team 都讀這裡，不用每個 AI 自己記得寫。
//   人：gh 登入的帳號（team.cjs 的 whoHere）。session：這台電腦登記過的名字；雲端每次都是新的，沒登記就寫「雲端」。
//   登記一次就好：npm run team -- --me "美術統籌" --ai "Claude Opus 5.6（Claude Code）"。換模型再登記一次。
//   登記表放在 .git/museum-sessions.json：這台電腦的工作副本共用，不進 repo（裡面有 session 的代號）。
const fs = require("fs"), path = require("path"), { spawnSync } = require("./child.cjs");
const ROOT = path.join(__dirname, "..", "..");
const idOf = e => e.CLAUDE_CODE_HOST_SESSION_ID || e.CLAUDE_CODE_SESSION_ID || "";
const bookFile = () => { const r = spawnSync("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd: ROOT, encoding: "utf8" }); return r.status === 0 ? path.join(r.stdout.trim(), "museum-sessions.json") : ""; };
const load = () => { try { return JSON.parse(fs.readFileSync(bookFile(), "utf8")); } catch (e) { return {}; } };
const fullAi = s => (!s || /（/.test(s) ? s || "" : `${s}（Claude Code）`); // 「模型（工具）」
// 從環境和登記表算出來（純函式）：{ session, ai }
function fromEnv(e, book) { const r = book[idOf(e)] || {}; return { session: r.session || (e.CLAUDE_CODE_REMOTE === "true" ? "雲端" : ""), ai: fullAi(e.SHIP_AI || r.ai) }; }
const me = () => Object.assign({ who: require("./team.cjs").whoHere() }, fromEnv(process.env, load()));
const signLine = m => [m.who, m.session, m.ai].filter(Boolean).join("・");
function register(name, ai, id = idOf(process.env)) {
  if (!id) throw new Error("看不出這是哪個 session（不是 Claude Code？）。日誌的 session、ai 自己寫進 spec 就好"); if (!name || name.startsWith("--")) throw new Error("要寫名字：npm run team -- --me \"美術統籌\""); if (/@|local_|[0-9a-f]{8}-/.test(name)) throw new Error("名字會公開，不要寫信箱或代號");
  const f = bookFile(), b = load(); b[id] = Object.assign({}, b[id], { session: name }, ai ? { ai: fullAi(ai) } : {}); fs.writeFileSync(f, JSON.stringify(b, null, 1)); return b[id];
}
// 這台電腦登記過的 session 名字
const names = () => Object.values(load()).map(x => x.session).filter(Boolean);
module.exports = { names, fromEnv, fullAi, idOf, me, register, signLine };
