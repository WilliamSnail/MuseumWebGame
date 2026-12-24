// 主資料夾拉到最新（tools/dev/main_folder.cjs）：真的開小 repo 走一遍。動到別人正在做的東西就糟了
const assert = require("assert"), fs = require("fs"), path = require("path"), { tmpDir } = require("../tmp_dir.cjs");
const { spawnSync } = require("../../tools/dev/child.cjs"), { syncMainFolder } = require("../../tools/dev/main_folder.cjs");
for (const k of ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE"]) delete process.env[k];
const box = fs.realpathSync(tmpDir("mainfolder-")), M = path.join(box, "main"), O = path.join(box, "other"), A = path.join(M, "a.txt");
const env = Object.assign({}, process.env, { GIT_AUTHOR_NAME: "t", GIT_COMMITTER_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_EMAIL: "t@t" });
const git = (cwd, ...a) => { const r = spawnSync("git", a, { cwd, env, encoding: "utf8" }); assert.strictEqual(r.status, 0, a.join(" ") + "：" + r.stderr); return r.stdout.trim(); };
const sync = o => { const said = []; syncMainFolder(M, Object.assign({ say: t => said.push(t), wait: 1 }, o)); return said.join("\n"); };
const head = () => git(M, "rev-parse", "HEAD"), tip = () => git(M, "rev-parse", "origin/main");
let n = 1; const push = () => { fs.writeFileSync(path.join(O, "a.txt"), String(++n)); git(O, "commit", "-qam", "新的" + n); git(O, "push", "-q"); git(M, "fetch", "-q"); };
try {
  git(box, "init", "-q", "--bare", "-b", "main", "o.git"); git(box, "clone", "-q", path.join(box, "o.git"), "other"); git(O, "checkout", "-q", "-B", "main");
  fs.writeFileSync(path.join(O, "a.txt"), "1"); git(O, "add", "."); git(O, "commit", "-qm", "起"); git(O, "push", "-q", "-u", "origin", "main"); git(box, "clone", "-q", path.join(box, "o.git"), "main");
  assert.strictEqual(sync({ stay: true }), "", "沒落後就不說話");
  push(); assert.match(sync({ stay: true }), /拉到最新了/); assert.strictEqual(head(), tip(), "乾淨、可以往前：自己更新"); assert.strictEqual(fs.readFileSync(A, "utf8"), "2");
  push(); fs.writeFileSync(A, "別人改到一半"); let was = head();
  assert.match(sync({ stay: true }), /主資料夾是舊的（少 1 個提交），先更新.*沒存的改動/); assert.strictEqual(head(), was); assert.strictEqual(fs.readFileSync(A, "utf8"), "別人改到一半", "沒存的不能動");
  git(M, "checkout", "-q", "--", "a.txt"); git(M, "checkout", "-q", "-b", "claude/剛開的");
  assert.match(sync({ stay: true }), /主資料夾是舊的.*在分支 claude\/剛開的/); assert.strictEqual(git(M, "branch", "--show-current"), "claude/剛開的", "開副本的不切分支");
  assert.match(sync({}), /拉到最新了/); assert.strictEqual(git(M, "branch", "--show-current"), "main", "上線完的照舊：併進去的分支切回 main"); assert.strictEqual(head(), tip());
  fs.writeFileSync(path.join(M, "b.txt"), "b"); git(M, "add", "b.txt"); git(M, "commit", "-qm", "自己的"); push(); was = head();
  assert.match(sync({ stay: true }), /主資料夾是舊的.*沒能拉到最新/); assert.strictEqual(head(), was, "不能直接往前的不動");
} finally { fs.rmSync(box, { recursive: true, force: true }); }
const src = f => fs.readFileSync(path.join(__dirname, "..", "..", f), "utf8");
assert.ok(/main_folder\.cjs"\)\.syncMainFolder\(root, \{ stay: true \}\)/.test(src("tools/dev/new_worktree.cjs")), "開副本要叫");
assert.ok(/main_folder\.cjs"\)\.syncMainFolder\(/.test(src("tools/release/ship.cjs")), "上線完要叫");
console.log("main_folder ok");
