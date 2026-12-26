// 地下的場景工具（決定 0207；翊文 12-22：「要做好工具讓每日排程能方便更改地下室」）。寫的人只填字，其他的程式代勞
//   npm run scene -- rooms [--floor 1]                          列出常設房（畫成字圖），挑底圖用
//   npm run scene -- new --floor 1 --foe f1b [--hard 2] [--kind foe|walk] [--base 名字] [--day 2026-W53/d1] [--map] [--try] [--must] [--out 檔]
//                                                               產生骨架：底圖（避開最近用過的）、位置、三種過法都擺好，要填的寫「待寫」和字數上限
//                                                               有寫 --day：照那天的劇情（帳本的劇本）帶進「房間」必寫句、故事原因、提到的物件；必寫句 4 句以上自動變成「只走過去看」
//                                                               （翊文 12-22：「根據當時的劇情等等的更改地下室」）。帳本有謎底：印在畫面上的「故事」只給寫的人看，不要貼到公開的地方
//                                                               沒寫 --floor、--foe 就照日子輪；--map 把地圖的字畫也寫進去，今天可以直接改地圖
//                                                               --try 那層每張底圖都試走，直接給過得了難度的那張（約半分鐘）；--must 把必寫句放進場景（預設放 adds 的房間）
//   npm run scene -- room 1a [--out 檔]                          把現在的三選一房間轉成新場景的底稿（舊的字放得下就填好）
//   npm run scene -- look <檔或 2026-W53/d1>                     把場景畫成字圖，加上玩家每壹步會看到的字
//   npm run scene -- check <檔或 2026-W53/d1> [--fast]           格式、走不走得到、字數、用詞、「待寫」；再讓程式試走（--fast 不試走）。有問題結束碼 1
//   npm run scene -- week 2026-W53                              這壹週地下長什麼樣：每層開哪間、那樣東西每天的樣子、每天的場景寫了沒、跟書對得上幾次；有錯結束碼 1
//   npm run scene -- stock [--want 7] [--dry]                     機關房庫存：排圖、套字、試走、存起來（scene_stock.cjs）
//   npm run scene -- later [--put]                              寫好、時間還沒到的常設場景（帳本 extend.scenesLater）：看哪場到了；--put 搬進場景檔
//   npm run scene -- play <檔> [--runs 40] …                     試走的細節（同 scene_play.cjs）
// 檔可以是整份 dN.json（讀裡面的 cellarScene；scene 是「幕」，不一樣）、或只有場景的 json
const fs = require("fs"), path = require("path");
const { load } = require("../../../test/load_shared.cjs");
const ROOT = path.join(__dirname, "..", "..", ".."), WEEKS = path.join(ROOT, "content", "weeks"), TODO = "待寫";
const KIND = { push: "推", find: "還牠缺的", talk: "說話" }, THEN = { stairs: "從樓梯口重新走，擋路的不擋了", follow: "牠跟著你走", san: "擲壹次理智", dark: "燈暗壹格", shut: "這條路關上" };

const fileOf = x => (/^\d{4}-W\d{2}\/d[1-7]$/.test(x) ? path.join(WEEKS, x + ".json") : path.resolve(x));
function read(x) { const j = JSON.parse(fs.readFileSync(fileOf(x), "utf8")), sc = j.cellarScene || j.scene || (j.ways || j.put ? j : null); if (!sc) throw new Error("這個檔沒有 cellarScene（地下的場景）"); return sc; }
// 最近幾天用過的底圖（避開）
function recentBases(n = 14, dir = WEEKS) {
  const out = []; if (!fs.existsSync(dir)) return out;
  for (const w of fs.readdirSync(dir).filter(d => /^\d{4}-W\d{2}$/.test(d)).sort().slice(-4)) for (const f of fs.readdirSync(path.join(dir, w)).filter(x => /^d[1-7]\.json$/.test(x)).sort()) { try { const j = JSON.parse(fs.readFileSync(path.join(dir, w, f), "utf8")); out.push(j.cellarScene ? j.cellarScene.base || null : null); } catch (e) { out.push(null); } }
  return out.slice(-n).filter(Boolean);
}
// 那壹天的劇情：房間的必寫句（照抄）、為什麼發生、提到哪些登記過的物件（可以拿來擺在地圖上）
function storyOf(day, root = ROOT) {
  const m = /^(\d{4}-W\d{2})\/(d[1-7])$/.exec(day || ""); if (!m) return null;
  const led = JSON.parse(fs.readFileSync(path.join(root, "content", "story", "帳本.json"), "utf8")), w = ((led.extend || {}).weeks || {})[m[1]], d = w && w.script && w.script[m[2]]; if (!d) return null;
  const must = (d.must || []).filter(x => /房間|異狀/.test(x.where)).map(x => x.text), all = [d.scene || ""].concat((d.must || []).map(x => x.text)).join("\n"), reg = JSON.parse(fs.readFileSync(path.join(root, "content", "story", "registry.json"), "utf8")).list || [];
  return { must, because: d.because || "", scene: d.scene || "", things: reg.filter(r => r.kind === "物" && (r.words || [r.name]).some(k => k && all.includes(k))).map(r => r.name) };
}
// 字圖：地形、高度、東西。大寫字母是怪物，小寫是東西，S 樓梯口、* 燈
function draw(G, sc) {
  const b = G.scBase(sc), put = sc.put || [], mark = {}, legend = []; let f = 0, t = 0;
  put.forEach(p => { const c = p.foe ? "ABCDEFGH"[f++] : "abcdefghijk"[t++]; mark[p.at.join()] = c; legend.push(`${c} ${p.foe ? `${p.name || (G.FOE_TEXT[p.foe] || {}).name || p.foe}（難度 ${p.hard || 1}${p.hot ? "，走近就發現" : ""}）` : (p.look || p.id) + (p.low ? "（理智低才看得到）" : "") + (sc.goalAt === p.id ? "（走到這裡算完）" : "")}`); });
  b.lamps.forEach(l => { if (!mark[l.join()]) mark[l.join()] = "*"; }); mark[b.start.join()] = "S";
  const rows = b.map.map((r, y) => "  " + [...r].map((c, x) => { const h = b.high ? b.high[y][x] : "0"; return (mark[x + "," + y] || c) + (h === "0" ? " " : h); }).join(" "));
  return rows.concat(["  （數字是高度；S 樓梯口、* 燈、~ 水、# 柱子、= 打過蠟、% 白布）"], legend.map(l => "  " + l));
}
// 怪物的圖跟著種類走（web/public/cellar_fight/foe-*.webp）：取名字要對得上（12-22：叫「水桶」的畫出來是壹疊紙箱）
const FOE_LOOK = { f1a: "壹個紙箱", f1b: "裝滿舊衣服和傘的木箱", f1g: "壹疊紙箱，最上面是皮箱", f2a: "罩著白布的", f2b: "會飛的空白銅牌", f2g: "罩著布的石像", f3a: "深色的空框，會爬出酒紅色", f3b: "金框，畫裡有兩點光、紅顏料往下滴", f3g: "從框裡走下來的畫", f4a: "泡過水的舊紙", f4b: "銅圈裡的算盤珠", f4g: "打開的帳本和羽毛筆", f5a: "圍欄後面還沒刻完的人像", f5b: "紅框裡畫糊掉的人像", f5g: "壹扇紅門，門前站著看不清楚的人（人和門連在壹起動）" };
// 東西的圖（put 的 art）長什麼樣：look 的名字要對得上
const ART_LOOK = { chest: "木頭寶箱，銅邊、有鎖", note: "壹張舊紙", tag: "吊牌、名牌", key: "鑰匙", lantern: "提燈", scroll: "捲起來的紙，兩頭有木軸", medal: "圓的銅章", door: "打開的門", shut: "鎖住的門", stand: "空的展示台", broken: "破掉的展示台", bucket: "水桶", chair: "紅色的椅子", hatstand: "衣帽架", lostbox: "招領的木箱", machine: "取號碼的機器", sewing: "針線盒", shoes: "壹雙舊球鞋", umbrella: "壹把傘", carpet: "捲起來的地毯", oval: "橢圓的空畫框", wide: "橫的空畫框", tall: "直的空畫框", cabinet: "檔案櫃", archive: "檔案盒", binders: "壹排資料夾", carton: "紙箱", memo: "摺過的小抄，幾張疊著", plank: "木板", cup: "茶杯", pin: "紅色的圖釘", stamp: "很淡的長方印框（放在地圖上幾乎看不見，要給人拿的東西不要用）", quill: "羽毛筆和墨水" };
const artLines = sc => (sc.put || []).filter(p => !p.foe).map(p => `「${p.look || p.id}」← 圖是${ART_LOOK[p.art || "note"] || p.art}`).concat((sc.put || []).filter(p => p.foe).map(p => `「${p.name}」← 圖是${FOE_LOOK[p.foe] || p.foe}`));
// 放的東西跟地圖本來的擺設是同一張圖：畫面上會變成兩個（12-22 照圖才發現）。要把 decor 寫進場景、拿掉那個
const twinLines = (G, sc) => { const d = new Set((G.scBase(sc).decor || []).map(x => x[0])); return (sc.put || []).filter(p => p.art && d.has(p.art)).map(p => `「${p.look || p.id}」跟地圖本來的擺設是同壹張圖，畫面上會有兩個：場景加 decor，把擺設那個拿掉`); };
// 沒寫 --floor、--foe 的時候照日子輪（12-22：以前每天都給 B1 同一隻）：這週有指定主場就用主場，沒有就 B1～B3 輪；怪物是那層的小隻輪著來
function dayPick(G, day) {
  if (!day) return { floor: 1, n: 0 }; const [w, d] = day.split("/"), n = Math.floor(Date.parse(G.isoMonday(w) + "T00:00:00Z") / 86400000) + +d.slice(1) - 1; let rooms = null;
  try { rooms = (JSON.parse(fs.readFileSync(path.join(WEEKS, w, "week.json"), "utf8")).cellarWeek || {}).rooms; } catch (e) { /* 還沒有週檔 */ } const main = Object.keys(rooms || {}).map(Number).filter(x => x >= 1 && x <= 5);
  return { floor: main.length ? main[n % main.length] : 1 + (n % 3), n };
}
function skeleton(G, o) {
  const auto = dayPick(G, o.day), floor = +o.floor || auto.floor, used = recentBases(), all = Object.keys(G.SCENE_MAPS).filter(k => G.SCENE_MAPS[k].floor === floor && !G.SCENE_MAPS[k].machine) /* 機關房由劇本指定哪壹週開，不會自己排到 */, list = all.length ? all : Object.keys(G.SCENE_MAPS);
  const base = o.base || list.slice().sort((a, b) => used.lastIndexOf(a) - used.lastIndexOf(b))[0], m = G.SCENE_MAPS[base]; if (!m) throw new Error(`沒有「${base}」這張底圖；npm run scene -- rooms 看有哪些`);
  const lit = p => m.lamps.some(l => Math.abs(l[0] - p[0]) + Math.abs(l[1] - p[1]) <= G.NUM.cellarBoard.lampLight), t = n => `${TODO}（${n} 字內）`, id = o.day ? "s-" + o.day.toLowerCase().split("/").join("-") : "s-new", bright = m.puts.find(lit) || m.lamps[0], hard = m.puts.find(p => p !== bright);
  // 必寫句預設不放進來：地下可以不玩，主線的字放 adds 的房間才人人看得到（劇情試寫三天後定的，12-22）。真的要放加 --must
  const st = o.day && o.must ? storyOf(o.day) : null, musts = st && st.must.length ? st.must : null; if (musts && musts.length >= G.SCENE_LIMIT.mustFull && !o.kind) o.kind = "walk"; // 主線的字多的那天，不跟玩法搶
  if (o.kind === "walk") return { id, floor, title: TODO, hint: `去 B${floor} ${TODO}`, line: TODO, base, goalAt: "place", must: musts ? musts.map((x, i) => (i ? { text: x, on: "place" } : { text: x })) : [{ text: t(50) }, { text: t(50), on: "place" }], open: t(30), end: t(30), put: [{ id: "place", look: TODO, at: lit(m.goal) ? m.goal : bright, text: t(30) }], ways: [], reward: { insp: 2 } };
  const small = Object.keys(G.BD_FOES).filter(k => k[1] === String(floor) && !G.BD_FOES[k].big), foe = o.foe || small[auto.n % small.length]; if (!G.BD_FOES[foe]) throw new Error(`沒有「${foe}」這隻怪物`);
  return { id, floor, title: TODO, hint: `去 B${floor} ${TODO}`, line: TODO, base, must: musts ? musts.map((x, i) => (i ? { text: x, on: "seen" } : { text: x })) : [], open: t(30), end: t(30),
    put: [{ id: "foe", foe, hard: +o.hard || 2, at: m.foes[0], hot: true, name: `${TODO}（圖是${FOE_LOOK[foe]}）` }, { id: "real", look: `${TODO}：牠真正缺的那樣`, text: t(30), at: hard }, { id: "seen", look: TODO, text: t(30), at: bright }],
    ways: [{ kind: "push", to: "foe", do: t(30), ok: t(30), no: t(30), then: "stairs", okMark: ["foe=calm"] }, { kind: "find", need: "real", to: "foe", do: t(30), ok: t(30), okMark: ["foe=given"] }, { kind: "talk", to: "foe", skill: "說服", do: t(30), ok: t(30), no: t(30), then: "san 0/1D3", okMark: ["foe=friend"] }],
    see: [{ mark: "foe=friend", text: t(30) }, { text: t(30) }], keep: "week", mate: { "v-noodle": { when: "push", text: t(30) } }, reward: { insp: 2 } };
}
// --try：同壹份骨架擺到那層每張底圖各試走幾次，挑過得了門檻的那張（都過就挑最久沒用的；都不過挑問題最少的，那隻可能要換）
function tryBases(G, o, runs = 12) {
  const used = recentBases(), floor = skeleton(G, Object.assign({}, o)).floor, rows = [];
  for (const hard of o.hard ? [o.hard] : [2, 3, 1]) { // 沒指定難度：2 都不過，太簡單就試 3、太難就試 1
    if (hard === 1 && rows.length && !rows.some(r => r.bad.some(b => b.startsWith("太難")))) break;
    for (const base of Object.keys(G.SCENE_MAPS).filter(k => G.SCENE_MAPS[k].floor === floor)) { const sc = skeleton(G, Object.assign({}, o, { base, hard })), j = judge(G, sc, runs); rows.push({ base, hard, sc, bad: j.bad, rows: j.rows }); } if (rows.some(r => !r.bad.length)) break;
  }
  return rows.sort((a, b) => a.bad.length - b.bad.length || used.lastIndexOf(a.base) - used.lastIndexOf(b.base));
}
// --map：把底圖的字畫直接寫進場景，今天就改這張（加一灘水、搬一根柱子、換樓梯口）；改完一樣用 look 看、check 查
function withMap(G, sc, day) { const x = G.scDaily(sc, day || "2026-01-01"); return x === sc ? Object.assign({}, sc, (({ map, high, lamps, start }) => ({ map, high, lamps, start }))(G.SCENE_MAPS[sc.base])) : x; }
// 現在的三選一房間 → 新場景的底稿：舊的字放得下就填好，放不下、本來沒有的寫「待寫」。三個選項變三種過法：比力氣 → 推；技能 → 找東西（擲那個技能）；理智 → 說話；不用檢定 → 找東西（不擲）
// 舊房間沒有怪物，照那層的小隻輪著放一隻；字、名字、那樣東西都要有人看過再用（規劃第八節：「由人挑好的改」）
function fromRoom(G, id) {
  const fl = G.CELLAR.find(f => f.rooms.some(r => r.id === id)); if (!fl) throw new Error(`沒有「${id}」這間。有：${G.CELLAR.flatMap(f => f.rooms.map(r => r.id)).join("、")}`);
  const r = fl.rooms.find(x => x.id === id), n = fl.rooms.indexOf(r), bases = Object.keys(G.SCENE_MAPS).filter(k => G.SCENE_MAPS[k].floor === fl.floor && !G.SCENE_MAPS[k].machine), base = bases[n % bases.length], m = G.SCENE_MAPS[base], max = G.SCENE_LIMIT.line, old = [];
  const fix = s => String(s || "").split("一").join("壹"), fit = (s, w) => { const t = fix(s); if (t && [...t].length <= max && !/倒下|打倒|流血/.test(t)) return t; if (t) old.push(w + "：" + t); return `${TODO}（${max} 字內）`; };
  const foe = Object.keys(G.BD_FOES).filter(k => k[1] === String(fl.floor) && !G.BD_FOES[k].big)[n % 2], spots = m.puts.concat([m.goal]), put = [{ id: "foe", foe, hard: 1, at: m.foes[0], hot: true, name: `${TODO}（圖是${FOE_LOOK[foe]}）` }], ways = [];
  r.choices.forEach((c, i) => { const k = c.check.type, kind = k === "power" ? "push" : k === "san" ? "talk" : "find", w = { kind, to: "foe", do: fit(c.label, "選項" + (i + 1)), ok: fit(c.success && c.success.text, "過了" + (i + 1)) };
    if (kind === "find") { w.need = "t" + (i + 1); put.push({ id: w.need, look: TODO, text: `${TODO}（${max} 字內）`, at: spots[put.length - 1] }); if (k === "skill") { w.skill = c.check.skill; if (c.check.mod) w.mod = c.check.mod; } } if (kind === "talk") w.skill = "說服";
    if (kind !== "find" || w.skill) { w.no = fit(c.fail && c.fail.text, "沒過" + (i + 1)); w.then = kind === "push" ? "stairs" : `san 0/${/^\d+D\d+$/.test((c.fail || {}).san) ? c.fail.san : "1D2"}`; } ways.push(w); });
  if (!ways.some(w => w.kind === "push" || (w.kind === "find" && !w.skill)) || new Set(ways.map(w => w.kind)).size < 2) old.push("過法太像或都要擲骰：把其中一種改成推，或不用擲的");
  put.push({ id: "seen", look: r.title.slice(0, 8).split("一").join("壹"), text: fit(r.lines[1], "第二句"), at: spots.find(p => !put.some(q => q.at.join() === p.join())) || m.entry[0] });
  return { sc: { id: "r-" + id, floor: fl.floor, title: fix(r.title), base, open: fit(r.lines[0], "第一句"), end: `${TODO}（${max} 字內）`, put, ways }, old };
}
// 還有哪些地方沒填
function todos(o, at = "", out = []) { if (typeof o === "string") { if (o.includes(TODO)) out.push(at); } else if (o && typeof o === "object") Object.entries(o).forEach(([k, v]) => todos(v, at ? at + "." + k : k, out)); return out; }
function lookText(G, sc) {
  const L = [`〈${sc.title}〉 B${sc.floor}　底圖 ${sc.base || "自己畫的"}`].concat(draw(G, sc), [""]); (sc.must || []).filter(m => !m.on).forEach(m => L.push("走進去　" + m.text)); if (sc.open) L.push("走進去　" + sc.open); if ((sc.see || []).length) sc.see.forEach(x => L.push(`${x.mark ? `有記號 ${x.mark}` : "沒有記號"}　${x.text}`));
  (sc.put || []).filter(p => !p.foe).forEach(p => { const m = (sc.must || []).filter(x => x.on === p.id).map(x => x.text); if (p.text || m.length) L.push(`看${p.look || p.id}　${m.concat(p.text || []).join(" ")}${p.clue ? `〔線索 ${p.clue}〕` : ""}`); });
  (sc.ways || []).forEach((w, i) => { L.push(`過法 ${i + 1} ${KIND[w.kind]}${w.skill ? `（擲${w.skill}）` : w.kind === "talk" ? "（擲說服）" : "（不用擲）"}${w.hide ? "〔看過才出現〕" : ""}　${w.do}`, `　　過了　${w.ok}${w.okMark ? `　→ 記 ${w.okMark.join("、")}` : ""}`); if (w.no) { const [k, a] = String(w.then || "").split(" "); L.push(`　　沒過　${w.no}　→ ${THEN[k] || k}${a ? " " + a : ""}${w.follow ? `（${w.follow}）` : ""}`); } });
  Object.entries(sc.mate || {}).forEach(([k, m]) => L.push(`隊友 ${k}（你選「${KIND[m.when]}」時）　${m.text}`)); if (sc.end) L.push("最後　" + sc.end); return L;
}
// 壹整週的地下（劇情 12-22：壹週壹層當主場、同壹樣東西慢慢變、至少兩次跟書對得上）
function weekText(G, name, dir = WEEKS) {
  const d = path.join(dir, name), rd = f => (fs.existsSync(path.join(d, f)) ? JSON.parse(fs.readFileSync(path.join(d, f), "utf8")) : null), wk = rd("week.json") || {}, days = [1, 2, 3, 4, 5, 6, 7].map(n => rd(`d${n}.json`)), L = [], bad = G.scWeekCheck(wk).slice(), pick = (wk.cellarWeek || {}).rooms || {};
  const y = +name.slice(0, 4), w = +name.slice(6), jan4 = new Date(Date.UTC(y, 0, 4)), monday = new Date(jan4.getTime() + ((w - 1) * 7 - ((jan4.getUTCDay() + 6) % 7)) * 86400000).toISOString().slice(0, 10);
  L.push(`${name}（${monday} 起）`); for (const f of [1, 2, 3, 4, 5]) { const b = G.scWeekBase(f, monday, pick); L.push(`  B${f}　${b ? `${G.SCENE_MAPS[b].name}（${b}）${pick[f] ? "　← 主場，劇本指定" : "　照順序輪"}` : "還沒有常設房（第四步補）"}${G.scFixed(f).map(k => "　固定：" + G.SCENE_MAPS[k].name).join("")}`); }
  if ((wk.cellarWeek || {}).thing) L.push(`  這週那樣東西：${wk.cellarWeek.thing.look}（B${wk.cellarWeek.thing.floor}）`); else L.push("  這週那樣東西：還沒寫（week.json 的 cellarWeek.thing）");
  days.forEach((j, i) => { const t = G.scWeekThing(wk, i + 1), st = storyOf(`${name}/d${i + 1}`), sc = j && j.cellarScene; L.push(`  第 ${i + 1} 天　${sc ? `場景〈${sc.title}〉` : j && (j.adds || []).length ? `舊格式的房間：${j.adds.map(a => a.title).join("、")}` : "沒有新的，走常設房"}${t ? `　｜${t.changed ? "變：" : "不變："}${t.text}` : ""}${st && !j ? `　｜劇本有 ${st.must.length} 句房間必寫句` : ""}`); });
  const k = G.scWeekLinks(days.filter(Boolean)); k.wrong.forEach(x => bad.push(`from 寫的「${x}」不是這週的書`)); L.push(`  跟書對得上：${k.n} 次${k.n < k.need ? `（建議至少 ${k.need} 次；只提醒）` : ""}`); return { L, bad };
}
// 試走的門檻（數值平衡定的，12-22；都是拿「普通玩家」的程式比，不是真人）。用哪壹種收藏試走看樓層：越下面的層，走到的人收藏越多。
//   大的（守門）：至少兩種過法 55% 以上；每壹種都 90% 以上＝太簡單；最好的比第二好的多 35% 以上＝只有壹種過法
//   小的：至少兩種過法 75% 以上；硬推不到 3 回合就打完＝太簡單（找牠缺的本來就快，不看）
const GATE = { stage: { 1: "early", 2: "mid", 3: "mid", 4: "late", 5: "late" }, runs: 30, two: 2, big: { ok: 0.55, easy: 0.9, lead: 0.35 }, small: { ok: 0.75, easyRounds: 3 } };
function judge(G, sc, runs = GATE.runs) {
  const P = require("./scene_play.cjs"), kinds = [...new Set((sc.ways || []).map(w => w.kind))]; if (!kinds.length) return { bad: [], rows: [] };
  const big = (sc.put || []).some(p => p.foe && !p.extra && (G.BD_FOES[p.foe] || {}).big), T = big ? GATE.big : GATE.small, stage = GATE.stage[sc.floor] || "mid";
  // 常設場景（r- 開頭）每天換擺法（scDaily），玩家看到的不是檔案裡寫的位置：分 10 天試（12-24：以前只試寫的那一種，數字跟玩家碰到的不一樣）
  const days = /^r-/.test(sc.id || "") ? Array.from({ length: 10 }, (_, i) => G.scDaily(sc, G.addDays("2027-01-04", i))) : [sc];
  const rows = kinds.map(k => { const l = days.map(x => P.trial(G, x, k, stage, Math.ceil(runs / days.length), 1)), avg = f => l.reduce((a, t) => a + t[f], 0) / l.length; return { kind: k, win: avg("win"), rounds: avg("rounds"), san: avg("san") }; }), wins = rows.map(r => r.win).sort((x, y) => y - x), bad = [];
  if (wins.filter(w => w >= T.ok).length < Math.min(GATE.two, kinds.length)) bad.push(`太難：過得了的過法不到 ${GATE.two} 種（${rows.map(r => KIND[r.kind] + Math.round(r.win * 100) + "%").join("、")}）。把 hard 調低，或把東西放近壹點`);
  const push = rows.find(r => r.kind === "push");
  if (big ? kinds.length > 1 && wins[wins.length - 1] >= T.easy : push && push.win >= 0.95 && push.rounds < T.easyRounds) bad.push("太簡單：" + (big ? "每壹種過法幾乎都會過" : "推兩下就安靜了") + "。把 hard 調高，或多放壹隻");
  if (big && wins.length > 1 && wins[0] - wins[1] > T.lead) bad.push("只有壹種過法過得了，其他的等於沒有");
  return { bad, rows };
}
// 那天的必寫句已經在 adds 的房間裡了（那就不用再放進場景）
const mustElsewhere = (file, x) => { try { return (JSON.parse(fs.readFileSync(file, "utf8")).adds || []).some(r => JSON.stringify(r).includes(JSON.stringify(x).slice(1, -1))); } catch (e) { return false; } };
// 場景有沒有照抄那天的必寫句（漏了、改了字都算）
function mustMissing(sc, day) { const st = storyOf(day); return st ? st.must.filter(x => !(sc.must || []).some(m => m.text === x)) : []; }
module.exports = { ART_LOOK, FOE_LOOK, artLines, twinLines, tryBases, mustElsewhere, dayPick, fromRoom, withMap, weekText, storyOf, mustMissing, read, draw, skeleton, todos, lookText, judge, recentBases, GATE };
if (require.main === module) {
  const [cmd, ...rest] = process.argv.slice(2), val = k => { const i = rest.indexOf("--" + k); return i >= 0 ? rest[i + 1] : undefined; }, target = rest[0] && !rest[0].startsWith("--") ? rest[0] : null, G = load();
  try {
    if (cmd === "rooms") { const fl = val("floor"); for (const [k, m] of Object.entries(G.SCENE_MAPS)) if (!fl || m.floor === +fl) console.log([`${k}　B${m.floor} ${m.name}`].concat(draw(G, { base: k, put: [] }), [""]).join("\n")); const u = recentBases(); if (u.length) console.log("最近用過：" + u.join("、")); }
    else if (cmd === "new") { const opt = { floor: val("floor"), foe: val("foe"), hard: val("hard"), kind: val("kind"), base: val("base"), day: val("day") , must: rest.includes("--must") }, tried = rest.includes("--try") && opt.kind !== "walk" ? tryBases(G, opt) : null; if (tried) tried.forEach((x, k) => console.error(`${k ? "　" : "→"} ${x.base}　難度 ${x.hard}　${x.rows.map(r => `${KIND[r.kind]} ${Math.round(r.win * 100)}%`).join("、")}${x.bad.length ? "　✗ " + x.bad[0].split("。")[0] : "　過"}`)); const sk = tried ? tried[0].sc : skeleton(G, opt), sc = rest.includes("--map") ? withMap(G, sk, val("day")) : sk, out = val("out"), text = JSON.stringify(sc, null, 1); if (out) { if (fs.existsSync(path.resolve(out))) throw new Error("這個檔已經有了，不蓋掉"); fs.writeFileSync(path.resolve(out), text + "\n"); console.log(`寫好 ${out}：${todos(sc).length} 處要填`); } else console.log(text); console.error(draw(G, sc).join("\n")); const st = storyOf(val("day")); if (st) console.error(`\n故事（只給寫的人看，不要公開）\n  今天：${st.because}\n  畫面：${st.scene}\n  必寫句 ${st.must.length} 句${rest.includes("--must") ? "，已經放進 must" : "：放 adds 的房間，這裡只寫旁邊的事（要放進來加 --must）"}${st.things.length ? `\n  可以擺出來的物件：${st.things.join("、")}` : ""}\n  選擇只放在新加的那壹樣東西上，主線的字走進去就看得到`); else if (val("day")) console.error("（帳本這天沒有劇本，照空白骨架寫）"); }
    else if (cmd === "stock") { require("./scene_stock.cjs").main(rest).catch(e => { console.error("✗ " + e.message); process.exit(1); }); }
    else if (cmd === "room") { const { sc, old } = fromRoom(G, target), out = val("out"), text = JSON.stringify(sc, null, 1); if (out) { if (fs.existsSync(path.resolve(out))) throw new Error("這個檔已經有了，不蓋掉"); fs.writeFileSync(path.resolve(out), text + "\n"); console.log(`寫好 ${out}：還有 ${todos(sc).length} 處待寫`); } else console.log(text); if (old.length) console.log("\n放不下的舊字：\n  " + old.join("\n  ")); }
    else if (cmd === "look") console.log(lookText(G, read(target)).join("\n"));
    else if (cmd === "check") {
      const sc = read(target), left = todos(sc), bad = left.length ? [`還有 ${left.length} 處「${TODO}」：${left.slice(0, 6).join("、")}`] : G.scCheck(sc); if (/^\d{4}-W\d{2}\/d[1-7]$/.test(target || "")) mustMissing(sc, target).filter(x => !mustElsewhere(fileOf(target), x)).forEach(x => bad.push(`今天的必寫句，場景和 adds 的房間都沒有（要照抄）：${x}`));
      console.log("名字跟圖對得上嗎：\n  " + artLines(sc).join("\n  ")); twinLines(G, sc).forEach(x => console.log("！" + x));
      if (!bad.length && !rest.includes("--fast")) { const j = judge(G, sc); j.rows.forEach(r => console.log(`試走　${KIND[r.kind]}　過 ${Math.round(r.win * 100)}%　${r.rounds.toFixed(1)} 回合　理智 −${r.san.toFixed(1)}（程式玩的）`)); bad.push(...j.bad); }
      if (bad.length) { console.error("✗ 沒過：\n  " + bad.join("\n  ")); process.exit(1); } console.log("✓ 場景過了");
    } else if (cmd === "week") { if (!/^\d{4}-W\d{2}$/.test(target || "")) throw new Error("要寫哪壹週，例如 2026-W53"); const r = weekText(G, target); console.log(r.L.join("\n")); if (r.bad.length) { console.error("✗ " + r.bad.join("\n✗ ")); process.exit(1); }
    } else if (cmd === "later") { require("./scene_later.cjs").main(rest, G.todayStr());
    } else if (cmd === "play") { const r = require("../../dev/child.cjs").spawnSync(process.execPath, [path.join(__dirname, "scene_play.cjs")].concat(rest), { stdio: "inherit" }); process.exit(r.status || 0); }
    else { console.log("用法：npm run scene -- rooms｜week｜new｜room｜stock｜look｜check｜later｜play（看檔案開頭）"); process.exit(cmd ? 1 : 0); }
  } catch (e) { console.error("✗ " + e.message); process.exit(1); }
}
