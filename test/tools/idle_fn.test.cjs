// 模擬器閒著的功能程序：只挑自己那一套的、真的閒夠久的
const assert = require("node:assert"), { runtimesOf, pickIdle } = require("../../tools/dev/emu/idle_fn.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.error("✗ " + name + "\n  " + e.message); } };
const p = (pid, ppid, cmd, cpu = 1) => ({ pid, ppid, cpu, cmd });
T("只算這一套底下的功能程序", () => {
  const list = [p(1, 0, "firebase.js --config firebase.emu3.json"), p(2, 1, "cmd /c node"), p(3, 2, "node functionsEmulatorRuntime"), p(4, 0, "firebase.js --config firebase.emu4.json"), p(5, 4, "node functionsEmulatorRuntime"), p(6, 1, "java -jar db.jar")];
  assert.deepStrictEqual(runtimesOf(list, 3).map(x => x.pid), [3]);
});
T("閒夠久才收；中間有在做事就重算；不在了就忘掉", () => {
  const seen = new Map(), r = cpu => [p(3, 1, "functionsEmulatorRuntime", cpu)];
  assert.deepStrictEqual(pickIdle(r(5), seen, 0, 300), []); assert.deepStrictEqual(pickIdle(r(5.1), seen, 200, 300), []);
  assert.deepStrictEqual(pickIdle(r(9), seen, 250, 300), [], "剛做過事"); assert.deepStrictEqual(pickIdle(r(9), seen, 500, 300), []);
  assert.deepStrictEqual(pickIdle(r(9), seen, 550, 300), [3]); pickIdle([], seen, 600, 300); assert.strictEqual(seen.size, 0);
});
console.log(`${pass} passed, ${fail} failed（閒著的功能程序）`);
process.exit(fail ? 1 : 0);
