// ================================================================
//  機關房的庫存（決定 0248）：程式排好、試走過、審過的地下場景，沒有劇情場景的日子，day:new 拿一間放進那天。
//  一張一檔 content/cellar/stock/<id>.json：{ id, kind 機關種類, shape 外形代號, words 哪一組字的代號, scene 整份 cellarScene（id 同檔名）, tried 試走過的指紋, nums 可以不寫：試走的過關率、回合（這裡不讀）, read 人審過的記號 { score, of: 審的時候的指紋 } }。
//  沒審過的不拿：這一間自己人審 7 分以上，或整批抽審過了（content/cellar/stock_gate.json：{ samples: 6 張 { id, score, of } }，平均 7 分以上、沒有一張低於 6）。
//  用過哪天不另外記：掃 content/weeks/*/d?.json 的 cellarScene.id。庫存檔放進去以後不改。
// ================================================================
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const ROOT = path.join(__dirname, "..", "..", "..");
const KINDS = ["shelf"]; // 上線了的機關。新的機關上線才加
const LOW = 4, NEAR = 14, APART = 9; // 剩不到幾間要補；跟最近幾天比；地圖至少差幾格

const PASS = 7, FLOOR = 6, SAMPLES = 6; // 人審的門檻（決定 0248）

const sorted = v => (Array.isArray(v) ? v.map(sorted) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sorted(v[k])])) : v);
// 試走過的指紋：手改過場景就對不上，要重試走
const stamp = scene => crypto.createHash("sha1").update(JSON.stringify(sorted(scene))).digest("hex").slice(0, 12);

const readJson = f => JSON.parse(fs.readFileSync(f, "utf8"));
// 整批抽審過了沒：抽到的要在庫存裡、而且跟審的時候一樣
function gateOpen(gate, items) {
  const s = (gate && gate.samples) || [];
  if (new Set(s.map(x => x.id)).size < SAMPLES) return false;
  return s.every(x => x.score >= FLOOR && items.some(i => i.id === x.id && i.tried === x.of && stamp(i.scene) === x.of)) && s.reduce((a, x) => a + x.score, 0) / s.length >= PASS;
}
function loadStock(root = ROOT) {
  const dir = path.join(root, "content", "cellar", "stock");
  const items = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith(".json")).sort().map(f => Object.assign(readJson(path.join(dir, f)), { file: f.slice(0, -5) })) : [];
  const gate = path.join(root, "content", "cellar", "stock_gate.json"), open = fs.existsSync(gate) && gateOpen(readJson(gate), items);
  return items.map(x => Object.assign(x, { open })); // open 只看整批抽審，檔案裡自己寫的不算
}
// 已經寫好的每一天裡的地下場景：[{ date, scene }]
function loadDays(root = ROOT) {
  const dir = path.join(root, "content", "weeks"), out = [];
  for (const w of fs.existsSync(dir) ? fs.readdirSync(dir).sort() : []) {
    for (let n = 1; n <= 7; n++) { const f = path.join(dir, w, `d${n}.json`); if (!fs.existsSync(f)) continue; const d = readJson(f); if (d.cellarScene) out.push({ date: d.date, scene: d.cellarScene }); }
  }
  return out;
}

const boss = sc => ((sc.put || []).find(p => p.foe && !p.extra) || {}).foe || "";
const trio = x => (x && x.kind && x.shape ? [x.kind, x.shape, boss(x.scene)].join("／") : "");
// 同樣大小的兩張地圖差幾格；大小不一樣當作差很多
const diff = (a, b) => (!a || !b || a.length !== b.length || a[0].length !== b[0].length ? Infinity : a.reduce((n, row, y) => n + [...row].filter((c, x) => c !== b[y][x]).length, 0));
// 左右翻過來也要比：鏡像的房間玩起來是同一間（跟 map_make.mjs 的 unlike 同一個算法）
const apart = (a, b) => Math.min(diff(a, b), diff(a, b && b.map(row => [...row].reverse().join(""))));
const daysBetween = (a, b) => Math.abs(Date.parse(a + "T00:00:00Z") - Date.parse(b + "T00:00:00Z")) / 86400000;
// 這一間放在這一天會不會跟最近的重複；會就回一句原因
function dupe(item, date, days, stock) {
  const byId = new Map(stock.map(x => [x.id, x]));
  for (const d of days) {
    if (d.date === date || daysBetween(d.date, date) > NEAR) continue;
    const other = byId.get(d.scene.id);
    if (other && trio(other) === trio(item)) return `跟 ${d.date} 的外形、機關、牠都一樣`;
    if (other && other.words === item.words) return `跟 ${d.date} 用同一組字`;
    const n = apart(item.scene.map, d.scene.map); if (n < APART) return `地圖跟 ${d.date} 只差 ${n} 格`;
  }
  return "";
}
// 這一間能不能用（跟哪天無關）；不能就回原因
function broken(item) {
  if (!item.scene || item.id !== item.file || item.scene.id !== item.id) return "id 要跟檔名、場景的 id 一樣";
  if (!KINDS.includes(item.kind) || (item.scene.machine || {}).kind !== item.kind) return `機關「${item.kind}」還沒上線，或跟場景寫的不一樣`;
  if (!Array.isArray(item.scene.map)) return "場景要自己帶地圖";
  if (!item.shape || !item.words) return "要寫 shape、words（擋重複要用）";
  if (item.tried !== stamp(item.scene)) return "沒試走過，或試走以後改過（用 stock 指令重試）";
  return "";
}
// 人審過了沒；沒有就回原因。審完又改過（指紋不一樣）要重審
function unread(item) {
  if (item.open === true) return "";
  const r = item.read;
  return r && r.score >= PASS && r.of === item.tried ? "" : `還沒審過（要人審 ${PASS} 分以上，寫在 read）`;
}
// 還沒被別天用掉、沒壞、審過的
const unused = (stock, days, date) => stock.filter(x => !broken(x) && !unread(x) && !days.some(d => d.date !== date && d.scene.id === x.id));
// 這一天拿哪一間。照日期選，同一批庫存選出來的永遠一樣；沒得選回 null
function pick(date, stock, days) {
  const list = unused(stock, days, date).filter(x => !dupe(x, date, days, stock));
  return list.length ? list[crypto.createHash("sha1").update(date).digest().readUInt32BE(0) % list.length] : null;
}
// day:check 用：這天放的如果是庫存的（st- 開頭），有沒有問題
function dayErrors(day, stock, days) {
  const sc = day && day.cellarScene; if (!sc || !/^st-/.test(sc.id || "")) return [];
  const item = stock.find(x => x.id === sc.id); if (!item) return [`庫存沒有「${sc.id}」這一間`];
  const why = broken(item) || unread(item); if (why) return [`${sc.id}：${why}`];
  const out = [];
  if (stamp(sc) !== item.tried) out.push(`${sc.id}：cellarScene 要跟庫存一模一樣（day:new 會放好，不要改字）`);
  if (days.some(d => d.date !== day.date && d.scene.id === sc.id)) out.push(`${sc.id}：別天用過了`);
  const d = dupe(item, day.date, days, stock); if (d) out.push(`${sc.id}：${d}`);
  return out;
}

module.exports = { KINDS, LOW, stamp, loadStock, loadDays, dupe, broken, unread, gateOpen, unused, pick, dayErrors };
