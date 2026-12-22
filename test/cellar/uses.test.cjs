// 說好「在地下有效果」的東西，真的有效果嗎：node test/cellar/uses.test.cjs（npm test 也會跑）
//   翊文 12-22：「有沒有地方應該用數據連結的，這要每次更改才不會一直遺漏」。這裡是登記表：說明寫到「地下」的每一條都要登記，附一個真的算一次的 probe（有它、沒有它，結果要不一樣）。
//   新加一件東西、說明寫了地下：沒登記會擋。換掉規則、忘了接：probe 會擋。說明裡的數字跟規則對不上：也會擋。
//   只是提到、沒有效果的寫進 SAY（寫原因）。
const assert = require("assert"), { load } = require("../load_shared.cjs"); let G = load(), pass = 0, fail = 0;
const T = (name, fn) => { try { G = load(); fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 4).join("\n    ")); } };
const D = "2026-12-22", P0 = (o = {}) => Object.assign(G.newProfile("challenge"), { insp: 100, sanity: 60 }, o), J = x => JSON.stringify(x);
const pepe = o => ({ key: "k" + J(o), pick: Object.assign({ 稀有度: "稀有", 心情: "開心", 顏色: "紅", 帽子: "沒有", 姿勢: "站著" }, o) }), worn = id => { const P = P0(); P.shop = { gear: { [id]: D }, trials: {} }; P.gear = [id]; return P; }, trait = id => P0({ perk: id, flaw: null });
// 走一場：扣了多少理智、受傷幾天、拿到什麼
const settle = (P, r = {}, o = {}) => G.crateSettle(P, G.SCENE_FLOORS[1], Object.assign({ over: "win", how: "push", way: 0, marks: [], used: [], hurt: [], san0: 60, san: 60, players: 1, id: "t" }, r), Object.assign({ day: D, when: "base" }, o));
const team = P => J(G.crewBoost([pepe({}), pepe({ 稀有度: "普通" })].map(G.crewUnit), G.traitSum(P, "power")).map(u => u.pw)), hurtDays = P => { const it = pepe({}); P.pepes[it.key] = { n: 1 }; return settle(P, { over: "left", hurt: [it.key] }).injured[0].days; }, sanLoss = P => settle(P, { san0: 60, san: 50 }).sanLoss, differ = (f, a, b) => f(a) !== f(b);
const USES = {
  "TRAIT_TEXT.strong": () => differ(team, trait("strong"), P0()), "TRAIT_TEXT.weak": () => differ(team, trait("weak"), P0()), "GEAR_TEXT.gloves": () => differ(team, worn("gloves"), P0()),
  "TRAIT_TEXT.nimble": () => differ(hurtDays, trait("nimble"), P0()), "TRAIT_TEXT.butter": () => differ(hurtDays, trait("butter"), P0()),
  "TRAIT_TEXT.darkfear": () => differ(sanLoss, trait("darkfear"), P0()), "GEAR_TEXT.lamp": () => differ(sanLoss, worn("lamp"), P0()),
  "NPC_BOND_TEXT.how": () => { const run = { id: "x", s: { over: "win", players: [{ id: "a" }, { id: "n", npc: "t1", san: 50, san0: 60 }] } }, b = G.bpBack(run); return b.over === "done" && b.members.some(m => m.id === "a") && G.bpBack({ id: "x", s: Object.assign({}, run.s, { over: "lost" }) }).over !== "done"; },
  "STORY_ITEMS.dn:熱可可": () => G.STORY_ITEMS["dn:熱可可"].desc.includes(` ${G.NUM.cellarBoard.item.cocoa} 點`) && G.BD_TEXT.items.cocoa[1].includes(` ${G.NUM.cellarBoard.item.cocoa} 點`), "STORY_ITEMS.dn:小抄": () => G.STORY_ITEMS["dn:小抄"].desc.includes(`${G.NUM.cellarBoard.item.crib}%`) && G.BD_TEXT.items.crib[1].includes(`${G.NUM.cellarBoard.item.crib}%`),
  "EVENT_KINDS.cellarChips": () => /boost/.test(G.casCellarDive.toString()), "CAS_FX_TEXT.cellar": () => /casFxPolicy|fx/i.test(G.casCellarDive.toString() + G.casCellarFind.toString()),
};
const SAY = { "BOARD_TEXT.tips": "每週榜叫大家下去看看，不是效果", "LOST_TEXT.mailNote": "信的內文", "CAS_TEXT": "欠錢去地下打工，跟玩法無關" };
const TABLES = ["TRAIT_TEXT", "GEAR_TEXT", "UPGRADE_TEXT", "SKILL_TEXT", "JOBS", "JOB_TEXT", "NPC_BOND_TEXT", "STORY_ITEMS", "EVENT_KINDS", "CAS_FX_TEXT", "CAS_MENU", "LIMITED_TEXT", "BOARD_TEXT", "LOST_TEXT", "CAS_TEXT", "SHOP_TEXT", "SIGNIN_TEXT", "LEGACY_TEXT"];
// 一張表裡提到地下、又像在講效果的：[路徑, 原文]
const said = table => { const out = [], go = (o, p, d) => { if (d > 6 || o == null) return; if (typeof o === "string") { if (/地下/.test(o) && /[+＋−×%]|\{\w+\}|\d|[多少早晚] /.test(o)) out.push([p, o]); return; } if (typeof o === "object") for (const k of Object.keys(o)) go(o[k], p + "." + (Array.isArray(o) && o[k] && o[k].id ? o[k].id : k), d + 1); }; go(G[table], table, 0); return out; };

T("說明寫到地下的，每一條都登記了", () => { const miss = TABLES.flatMap(t => { assert.ok(G[t], "表不見了：" + t); return said(t); }).filter(([p]) => ![...Object.keys(USES), ...Object.keys(SAY)].some(k => p === k || p.startsWith(k + "."))); assert.deepStrictEqual(miss, [], "在 test/cellar/uses.test.cjs 的 USES 加一條（附 probe），或寫進 SAY 說為什麼不是效果"); });
for (const [k, probe] of Object.entries(USES)) T(k + " 真的有效果", () => { const [t, ...r] = k.split("."); assert.ok(G[t] && G[t][r.join(".")] !== undefined, "這條說明不見了：從 USES 拿掉"); assert.ok(probe(), "說明寫了，但新的地下沒有效果（或數字對不上）"); });
T("每頂帽子、每種顏色姿勢心情，在地下會什麼都說得出來（只有館內能力、只是好看的除外）", () => {
  const plain = { 沒有: 1, 站著: 1, 紙箱頂: 1, 白布頭罩: 1, 等門的小帽: 1 }, miss = G.PEPE_PARTS.filter(p => ["心情", "姿勢", "顏色", "帽子"].includes(p.name)).flatMap(p => p.options.filter(o => !G.crewPartFx(p.name, o.name).length && !plain[o.name] && !(G.LIMITED_FX[o.name] || {}).home).map(o => p.name + "：" + o.name)); assert.strictEqual(miss.join("、"), "");
});
T("怎麼玩的字只有一份：大廳的提示就是 CELLAR_HOW", () => { assert.strictEqual(G.ROOM_HINTS3.cellar, G.CELLAR_HOW.hint); assert.strictEqual(G.CELLAR_HOW.team, `1～${G.bpQuota(1)} 隻佩佩`); assert.strictEqual(G.CELLAR_HOW.ways.length, 3); });
console.log(`地下的效果登記表：${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
