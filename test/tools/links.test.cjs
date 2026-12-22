// 同一件事寫在兩個地方的，兩邊要一樣（翊文 12-22：「有沒有地方應該用數據連結的，這要每次更改才不會一直遺漏」）：node test/tools/links.test.cjs（npm test 也會跑）
//   能合成一份的就合成一份；真的合不起來的（一邊是文字、一邊是圖），在這裡加一條對照。
const assert = require("assert"), fs = require("fs"), path = require("path"), { load } = require("../load_shared.cjs"), G = load(), read = f => fs.readFileSync(path.join(__dirname, "..", "..", f), "utf8"); let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 3).join("\n    ")); } };
const opts = name => G.PEPE_PARTS.find(p => p.name === name).options.map(o => o.name);

T("每頂帽子都有圖（沒有的話 art.js 會默默換成毛帽）", () => { const art = read("web/src/core/art.js"), miss = opts("帽子").filter(n => n !== "沒有" && !new RegExp("(^|[\\s{,\"'])" + n + "[\"']?\\s*:", "m").test(art)); assert.strictEqual(miss.join("、"), ""); });
T("狀態列「理智怎麼恢復」寫的，真的會回理智", () => {
  const how = G.STATUS_TIPS.san.how.join("／"), food = G.CAS_MENU.filter(m => m.san > 0).map(m => m.name);
  if (/餐車/.test(how)) { assert.ok(food.length, "餐車沒有回理智的東西了"); food.forEach(n => assert.ok(how.includes(n), "少寫了" + n)); } if (/躺平/.test(how)) assert.ok(G.crewPartFx("姿勢", "躺平").some(x => /理智/.test(x.say))); if (/毛帽/.test(how)) assert.ok(G.crewPartFx("帽子", "毛帽").some(x => /理智/.test(x.say)));
});
T("交代人在哪裡：帳本和 content/givers 講的是同一個地方", () => { const l = JSON.parse(read("content/story/帳本.json")).taskGivers.list; for (const x of l) { const g = G.GIVERS[x.id]; assert.ok(g, "content/givers 沒有 " + x.id); const a = g.where.split("、"), b = x.where; assert.ok(a.some(w => b.includes(w) || w.includes(b.split("、")[0])), `${x.id}：帳本寫「${b}」，givers 寫「${g.where}」`); } });
T("交代人的位置只有一份（ui_tasks.js 不另外寫）", () => { assert.ok(/GIVER_WHERE = Object\.fromEntries\(Object\.values\(GIVERS\)/.test(read("web/src/panels/ui_tasks.js"))); });
T("改文字的說明寫的字數上限，跟檢查用的一樣", () => { const m = /const LIMITS = \{([\s\S]*?)\};/.exec(read("tools/content/day/week_check.cjs"))[1], n = k => +new RegExp("\\b" + k + ": (\\d+)").exec(m)[1], d = read("docs/操作/改文字.md"); for (const [w, key] of [["書名", "bookTitle"], ["書每一頁", "page"], ["公佈欄", "board"], ["房間每一句", "roomLine"], ["任務那句話", "yugaSays"]]) assert.ok(d.includes(`${w} ${n(key)}`), `${w} 現在是 ${n(key)}`); });
console.log(`同一件事的兩邊：${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
