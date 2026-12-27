// 整套測試分幾份同時跑（test/run_all.cjs --part 1/3）：照 test/tools/times.json 記的秒數，長的先分、每次分給目前最輕的那一份。
// 同一份清單、同一份秒數，三台機器算出來一樣；沒記秒數的新測試當 1 秒。
function splitSteps(keys, n, times) {
  const sec = k => (times && times[k] > 0 ? times[k] : 1), parts = Array.from({ length: n }, () => []), load = new Array(n).fill(0);
  keys.map((k, i) => i).sort((a, b) => sec(keys[b]) - sec(keys[a]) || a - b).forEach(i => {
    const p = load.indexOf(Math.min(...load));
    parts[p].push(i); load[p] += sec(keys[i]);
  });
  return parts.map(x => x.sort((a, b) => a - b));
}
module.exports = { splitSteps };
