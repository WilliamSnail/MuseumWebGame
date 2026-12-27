// 套件不在要說得清楚；工作副本裡跑 npm ci 不能清到主資料夾（tools/dev/deps.cjs）。全部用暫存的假資料夾，離線。
const fs = require("fs"), os = require("os"), path = require("path"), assert = require("assert");
const { spawnSync } = require("../../tools/dev/child.cjs");
const D = require("../../tools/dev/deps.cjs");

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "deps-"));
const w = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); };
let n = 0;
const test = (name, fn) => { fn(); n++; console.log("✓ " + name); };

try {
  test("少了套件就說在 main 跑 npm ci，functions 沒裝過不算", () => {
    const r = path.join(tmp, "a");
    w(path.join(r, "package.json"), JSON.stringify({ dependencies: { x: "1" }, devDependencies: { "@s/y": "1" } }));
    w(path.join(r, "functions", "package.json"), JSON.stringify({ dependencies: { z: "1" } }));
    fs.mkdirSync(path.join(r, "node_modules"));
    assert.deepStrictEqual(D.missing(r), [{ sub: "", names: ["x", "@s/y"] }]);
    const text = D.start(r);
    assert.ok(text.includes("套件被清空了，在 main 跑 npm ci") && text.includes("x、@s/y"), text);
    w(path.join(r, "node_modules", "x", "package.json"), "{}");
    w(path.join(r, "node_modules", "@s", "y", "package.json"), "{}");
    assert.strictEqual(D.start(r), "");
    fs.mkdirSync(path.join(r, "functions", "node_modules"));
    assert.deepStrictEqual(D.missing(r), [{ sub: "functions", names: ["z"] }]);
    assert.ok(!fs.existsSync(path.join(r, ".npmrc")), "真的資料夾不用擋");
  });

  test("捷徑旁邊補 .npmrc，原本的內容留著，跑兩次不重複", () => {
    const main = path.join(tmp, "b-main"), wt = path.join(tmp, "b-wt");
    fs.mkdirSync(path.join(main, "node_modules"), { recursive: true }); fs.mkdirSync(wt);
    fs.symlinkSync(path.join(main, "node_modules"), path.join(wt, "node_modules"), "junction");
    w(path.join(wt, ".npmrc"), "fund=false");
    assert.strictEqual(D.guard(wt).length, 1);
    assert.strictEqual(D.guard(wt).length, 0);
    const t = fs.readFileSync(path.join(wt, ".npmrc"), "utf8");
    assert.ok(/^fund=false$/m.test(t) && /^dry-run=true$/m.test(t), t);
    assert.ok(!fs.existsSync(path.join(main, ".npmrc")));
  });

  test("擋了以後在副本裡跑 npm ci、npm install，主資料夾的套件還在", () => {
    // 外面是 npm test：npm_config_* 會傳下來蓋掉副本的設定，拿掉才是人直接打指令的樣子
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^npm_/i.test(k)));
    const npm = (cwd, args) => { const r = spawnSync(`npm ${args} --offline --no-audit --no-fund`, { cwd, env, shell: true, encoding: "utf8", timeout: 60000 }); assert.strictEqual(r.status, 0, `npm ${args}：${r.stdout}${r.stderr}`); };
    const main = path.join(tmp, "c-main"), wt = path.join(tmp, "c-wt"), dep = path.join(tmp, "c-dep");
    w(path.join(dep, "package.json"), JSON.stringify({ name: "fakedep", version: "1.0.0" }));
    npm(dep, "pack --pack-destination ..");
    w(path.join(main, "package.json"), JSON.stringify({ name: "fake", version: "1.0.0", dependencies: { fakedep: "file:../fakedep-1.0.0.tgz" } }));
    npm(main, "install");
    const mark = path.join(main, "node_modules", "marker", "x.txt");
    w(mark, "keep");
    fs.mkdirSync(wt);
    for (const f of ["package.json", "package-lock.json"]) fs.copyFileSync(path.join(main, f), path.join(wt, f));
    fs.symlinkSync(path.join(main, "node_modules"), path.join(wt, "node_modules"), "junction");
    D.guard(wt);
    for (const cmd of ["ci", "install"]) {
      npm(wt, cmd);
      assert.ok(fs.existsSync(mark), `npm ${cmd} 清到主資料夾了`);
      assert.ok(D.isLink(path.join(wt, "node_modules")), `npm ${cmd} 把捷徑換掉了`);
    }
  });
} finally {
  // 先拿掉捷徑再刪
  for (const d of ["b-wt", "c-wt"]) { const l = path.join(tmp, d, "node_modules"); if (D.isLink(l)) fs.rmSync(l, { recursive: false, force: true }); }
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(`deps ok（${n} 項）`);
