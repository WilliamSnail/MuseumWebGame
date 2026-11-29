// 決定紀錄的索引：docs/決定/README.md（照系統分，壹行壹篇；11-29，翊文：「新人跟在做的人都能 navigate 嗎」）
// 用法：node tools/content/decision_index.cjs        重寫索引
//       node tools/content/decision_index.cjs --check 只檢查索引是不是最新、編號有沒有重複（npm test 跑）
// doc:new 新增決定時會自己重寫。
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..");
const DIR = path.join(ROOT, "docs", "決定"), OUT = path.join(DIR, "README.md");
// 舊的重號（已經有人引用，不改名）；新的不准重號
const DUP_OK = { "0073": "11-14 兩個 session 同時開號", "0097": "11-16 兩個 session 同時開號" };
// 照標題的關鍵字分系統，先對到的算；都沒對到放「其他」
const GROUPS = [
  ["基本規矩和名字", /Pepe|真錢|課金|第 1 代|破梗|名字是|名字叫|提示至少|天＝|「現在」|怪癖|節日|用壹/],
  ["劇情和世界觀", /劇情|劇本|故事|世界觀|世界規則|卷|謎|讀懂|看懂|揭露|延伸世界|投票|結局|主線|禁書|書架|手記|讀者|門檻那晚|館外地圖/],
  ["賭場", /賭場|21 點|二十壹點|牌桌|德州|轉盤|差壹畫|餐車|荷官|籌碼/],
  ["銀行、股票、經濟", /銀行|股票|股價|經濟|價格|台幣|幣值|債券|定存|財報|拍賣|畫的買賣|景氣|GDP|薪水|稅|借錢|借款|莊家|館外股|館內股|集團股|美股|台股|散客|投資|股息|配股|館債|預算池|博物館資金|修繕基金|海外帳|家計|手續費|槓桿|放空|零碎股|水位|文化部|政府|撥款|盤前|賣出上限|已知世界|跨海/],
  ["地下收藏庫和打怪", /地下|打怪|怪物|守門|選路|合作/],
  ["NPC 和交代人", /NPC|交代人|旅客|館員|熟識/],
  ["館友和多人", /館友|多人|參觀|送禮|送佩佩|在線|登入|帳號|稱號|榜單|排行榜|實況|斗內/],
  ["畫面和聲音", /介面|畫面|大廳|音樂|聲音|音效|特效|動畫|手機|版面|頁籤|美術|素材|海報/],
  ["展廳、收藏、主題展", /展廳|主題展|展覽|收藏|圖鑑|配件|帽子|融合|抱枕|失敗作|特展/],
  ["任務、簽到、館友證", /任務|簽到|館友證|兌換|積分|理智|心情|靈感/],
  ["Discord 和公告", /Discord|公告|館訊|發文|Yuga Bot/],
  ["開發流程和 AI", /AI|PR|合併|上線|部署|測試|日誌|排程|規則|流程|Firebase|伺服器|固定動作|檢查|session|資料夾|tune|statView|錯誤回報/],
];
function read(dir = DIR) {
  return fs.readdirSync(dir).filter(f => /^\d{4}-.*\.md$/.test(f)).sort().map(f => {
    const t = fs.readFileSync(path.join(dir, f), "utf8");
    const head = (t.match(/^#\s*\d{4}\s*(.+)$/m) || [])[1] || f.slice(5, -3);
    const status = ((t.match(/^-\s*狀態：(.+)$/m) || [])[1] || "").trim();
    const date = ((t.match(/^-\s*日期：(\d{4}-\d{2}-\d{2})/m) || [])[1] || "");
    return { num: f.slice(0, 4), file: f, title: head.trim(), status, date };
  });
}
const groupOf = d => (GROUPS.find(([, re]) => re.test(d.title)) || ["其他"])[0];
const short = s => (s.length > 40 ? s.slice(0, 40) + "…" : s);
function render(list) {
  const by = new Map([...GROUPS.map(g => [g[0], []]), ["其他", []]]);
  list.forEach(d => by.get(groupOf(d)).push(d));
  const live = d => !/取代|作廢|不再|撤回/.test(d.status);
  const row = d => `| [${d.num}](${encodeURI(d.file)}) | ${d.title}${live(d) ? "" : "（" + short(d.status) + "）"} | ${d.date} |`;
  const out = ["# 決定紀錄：索引", "", "一個決定一檔，編號照順序；被取代的不刪，狀態寫「被第 N 篇取代」。新的用 `npm run doc:new`（spec 加 `decision`）。",
    "這份由 `node tools/content/decision_index.cjs` 產生（doc:new 會自己更新），**不要手改**；分類照標題的關鍵字，分錯就改腳本的 GROUPS。", "",
    `共 ${list.length} 篇。`, ""];
  for (const [g, ds] of by) { if (!ds.length) continue; out.push(`## ${g}（${ds.length}）`, "", "| 編號 | 標題 | 日期 |", "|---|---|---|", ...ds.map(row), ""); }
  return out.join("\n");
}
function dupes(list) { const c = {}; list.forEach(d => { c[d.num] = (c[d.num] || 0) + 1; }); return Object.keys(c).filter(n => c[n] > 1 && !DUP_OK[n]); }
function check() {
  const list = read(), errs = [];
  dupes(list).forEach(n => errs.push(`docs/決定/：編號 ${n} 重複了，新的改用下壹號`));
  const want = render(list), have = fs.existsSync(OUT) ? fs.readFileSync(OUT, "utf8") : "";
  if (want !== have) errs.push("docs/決定/README.md 不是最新的：跑 node tools/content/decision_index.cjs");
  return errs;
}
function write() { fs.writeFileSync(OUT, render(read())); }
module.exports = { read, render, dupes, check, write, groupOf, DUP_OK };
if (require.main === module) {
  if (process.argv.includes("--check")) { const e = check(); e.forEach(x => console.log("✗ " + x)); console.log(e.length ? `決定索引：${e.length} 處沒過` : "決定索引：最新、編號沒重複"); process.exit(e.length ? 1 : 0); }
  write(); console.log("寫好 docs/決定/README.md");
}
