// 地圖上平常在哪裡找得到旅客（content/map/旅客.json）的檢查：node tools/check/map_people.cjs（week_check 也會叫；測試 test/web/map_people.test.cjs）
// 每位旅客、委託人都要有地方，沒有的要在 skip 寫原因；同一位不能出現兩次；句子 30 字內、用「壹」；地方要在帳本的地圖計畫裡；日期的句子要寫到那天才能放。
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", ".."), LINE = 30;
const EARLY = /模型|從上面|有人在看|盯著/; // 地圖上的人不能寫得像有人在上面看著（docs/規劃/劇情/世界規則重塑.md）
function peopleErrors(who, npcs, spotIds, { banned = [], latest = "" } = {}) {
  const E = [], w0 = "content/map/旅客.json", live = new Map(npcs.filter(n => n.kind !== "trace").map(n => [n.id, n])), seen = new Set();
  if (!who || who.version !== 1 || !Array.isArray(who.people)) return [`${w0}：要是 { version: 1, people: [], skip: {} }`];
  const skip = who.skip || {};
  const text = (w, s) => {
    if (typeof s !== "string" || !s.trim() || [...s].length > LINE) { E.push(`${w}：要是 1～${LINE} 字的壹句話`); return; }
    if (s.includes("一")) E.push(`${w}：畫面上的字用「壹」，不要用「一」（決定 0001）`);
    if (/[A-Za-z0-9]/.test(s)) E.push(`${w}：不要有英文字母、阿拉伯數字`);
    const hit = banned.find(x => s.includes(x)) || (EARLY.exec(s) || [])[0]; if (hit) E.push(`${w}：不能寫「${hit}」`);
  };
  who.people.forEach((p, i) => {
    const w = `${w0}.people[${i}]（${p && p.id}）`, n = p && live.get(p.id);
    if (!n) { E.push(`${w}：不在 content/npc/ 裡，或是不露面的劇情角色`); return; }
    if (seen.has(p.id)) E.push(`${w}：出現兩次`); seen.add(p.id);
    if (skip[p.id]) E.push(`${w}：skip 寫了他沒有固定的地方`);
    if (!spotIds.includes(p.at)) E.push(`${w}：at「${p.at}」不在帳本 world.mapPlan 裡`);
    text(w, p.line);
    Object.keys(p).filter(k => !["id", "at", "line", "next", "night"].includes(k)).forEach(k => E.push(`${w}：不認得「${k}」`));
    if (p.night) { const g = p.night; text(w + ".night", g.line); if (!Number.isInteger(g.from) || g.from < 6 || g.from > 23) E.push(`${w}.night：from 要是 6～23 點`); if (!spotIds.includes(g.at) || g.at === p.at) E.push(`${w}.night：at 要是另一個地方`); }
    let step = 0, from = "";
    (p.next || []).forEach(x => {
      text(w + ".next", x.line);
      if (("step" in x) === ("from" in x)) E.push(`${w}.next：step（故事第幾段）和 from（日期）寫壹個就好`);
      else if ("step" in x) { if (!Number.isInteger(x.step) || !(x.step > step) || !(n.arc || []).some(a => a.step === x.step)) E.push(`${w}.next：step ${x.step} 不在他的故事裡，或順序不對`); step = x.step; }
      else { if (!/^\d{4}-\d\d-\d\d$/.test(x.from) || !(x.from > from)) E.push(`${w}.next：from 要是日期，照順序`); if (latest && x.from > latest) E.push(`${w}.next：${x.from} 還沒寫到，不能先寫（放帳本 world.mapPlan.people）`); from = x.from; }
    });
  });
  for (const id of live.keys()) if (!seen.has(id) && !(skip[id] && skip[id].why)) E.push(`${w0}：「${id} ${live.get(id).name}」沒有地方。加壹行，或在 skip 寫原因`);
  Object.keys(skip).filter(id => !live.has(id)).forEach(id => E.push(`${w0}.skip：不認得「${id}」`));
  return E;
}
// 真的檔。latest：寫到哪壹天
function check(root = ROOT, o = {}) {
  const read = (...p) => JSON.parse(fs.readFileSync(path.join(root, ...p), "utf8")), dir = path.join(root, "content", "npc");
  const plan = read("content", "story", "帳本.json").world.mapPlan, spots = plan.list.filter(s => s.place !== "clip").map(s => s.id);
  return peopleErrors(read("content", "map", "旅客.json"), fs.readdirSync(dir).filter(f => f.endsWith(".json")).map(f => read("content", "npc", f)), spots, o);
}
module.exports = { peopleErrors, check };
if (require.main === module) { const e = check(); e.forEach(x => console.error(x)); if (e.length) process.exit(1); console.log("地圖上的旅客：都有地方"); }
