// tools/dev/who_runs.cjs：照工作副本算誰在用電腦
const assert = require("assert");
const { table } = require("../../tools/dev/who_runs.cjs");
const l = [{ id: 1, pp: 0, n: "node.exe", c: "node E:\\MuseumWebGame\\wt\\alpha\\x.js", mb: 100, min: 5 }, { id: 2, pp: 1, n: "node.exe", c: "node functionsEmulatorRuntime", mb: 50, min: 9 }, { id: 3, pp: 0, n: "msedge.exe", c: "msedge.exe --headless=new --user-data-dir=C:\\T\\crate_ab", mb: 80, min: 1 }, { id: 4, pp: 0, n: "msedge.exe", c: "msedge.exe https://example.test", mb: 999, min: 1 }, { id: 5, pp: 99, n: "node.exe", c: "node other", mb: 7, min: 1 }];
assert.deepStrictEqual(table(l), [{ who: "alpha", n: 2, mb: 150, min: 9 }, { who: "測試瀏覽器", n: 1, mb: 80, min: 1 }]);
assert.deepStrictEqual(table([]), []);
console.log("who_runs：2 passed");
