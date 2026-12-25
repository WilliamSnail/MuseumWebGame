// 禁書、看懂、每週劇本的檢查和試讀工具（12-11 翊文：看懂句和禁書愈來愈沒衝擊、跟劇情沒關係；其他劇情流程也照這樣改）
//   node tools/content/story/read_check.cjs                      檢查（npm test 會跑）
//   node tools/content/story/read_check.cjs --packet book6a …    出盲測題本（新的和舊的混在一起、不標示）到 .claude/試讀/
//   node tools/content/story/read_check.cjs --record book6a 3 恐怖迷=8 推理迷=8 文學讀者=8 一般玩家=8 老玩家=8 第幾輪、衝擊分數
//   node tools/content/story/read_check.cjs --approve book6a Yuga                                       人改過的字不用重讀（記誰認可的）；劇本用 --approve .claude/試讀/W52.json 翊文
//   node tools/content/story/read_check.cjs --script 2026-W52 .claude/試讀/W52.json                     出每週劇本的兩份題本（全週、漏看四天）
//   node tools/content/story/read_check.cjs --script-record .claude/試讀/W52.json 3 恐怖迷=9 … 漏看玩家=9   第幾輪、分數寫回草稿，順便產生帳本用的 apply 檔
//   node tools/content/story/read_check.cjs --day 2026-W52/d3                                           寫完今天的檔、上線前：出兩份題本（這週到今天、只有今天）
//   node tools/content/story/read_check.cjs --day-record 2026-W52/d3 冷讀書=8 一般玩家=8 漏看玩家=8 流水帳讀者=8 不懂=帽架、牆後數數 怪事=5 輪=2    （讀者派不出來：--day-record 週/dN 沒讀者=原因）記分數到 content/story/day_reads.json（12-20 起；以前只有後三位）
// 流程在 docs/規劃/劇情/README.md「寫禁書和看懂」
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const { fixedLines, choiceNote } = require("../day/day_lib.cjs");

const ROOT = path.join(__dirname, "..", "..", "..");
const READS = "content/story/book_reads.json";
const FROM = "2026-W52"; // 每週內容和劇本從這週起查
const READERS = ["恐怖迷", "推理迷", "文學讀者", "一般玩家", "老玩家"];
const PASS_AVG = 7, PASS_MIN = 5;
const SCRIPT_READERS = ["恐怖迷", "推理迷", "文學讀者", "一般玩家", "漏看玩家"];
const PLAIN_READER = "流水帳讀者", PLAIN_FROM = "2027-W01"; // 只看像不像流水帳的那位（翊文 12-18），這週起多這一位
const readersFor = week => week >= PLAIN_FROM ? [...SCRIPT_READERS, PLAIN_READER] : SCRIPT_READERS;
const SCRIPT_PASS = 7, MIN_ROUNDS = 3; // 每週劇本每位至少 7 分；劇本、禁書和看懂都至少寫改審三輪（翊文 12-11）
// 每天上線前試讀（翊文 12-18）：劇本試讀讀的是必寫句，每天的檔是照劇本另外寫的，書也是。每天寫完，照玩家看到的樣子讀過才上線
const DAY_READS = "content/story/day_reads.json";
const DAY_READERS = ["一般玩家", "漏看玩家", "流水帳讀者"];
const DAY_FROM = "2026-12-19", DAY_PASS = 7; // 這天（W51 d6，翊文 12-18「明天就開始」）起的每日檔都要讀過；每位至少 7 分
// 冷讀（翊文 12-19「今天新增的書本看起來還是有點不知所云」）：排程的三位讀者給 W51 d6 都 8 分，
// 另派兩位不給讀者說明、只問白話題目的讀者，只讀書和只讀今天都 4 分。原因：「當天」題本給兩週全文，等於記性完美的玩家；
// 讀者沒被逼著列出看不懂的名字。這天起多一位只讀今天的書的冷讀書，一般玩家改讀「記不住」題本（前幾天只有前情和公佈欄），
// 漏看玩家數看不懂的名字和怪事，記分時一起記，超過就擋
const DAY_V2 = "2026-12-20";
const DAY_READERS_V2 = ["冷讀書", "一般玩家", "漏看玩家", "流水帳讀者"];
const DAY_UNKNOWN_MAX = 3, DAY_ODD_MAX = 6;
// 保底（翊文 12-20「排程是自動的，停下來就沒人更新了」）：改到第 DAY_FLOOR_ROUND 輪還有人沒過，每位至少 DAY_FLOOR 分、不懂和怪事各多 2 以內，就照最好那輪上線，開 Issue 之後補改
const DAY_FLOOR_ROUND = 8, DAY_FLOOR = 5, DAY_FLOOR_SLACK = 2;
// 遊戲本身的字（翊文 12-19「改了之後試讀看看有比較好就改」）：W51 d6 試讀時，漏看玩家數的「不懂」在 2～8 個之間跳，
// 有一部分是理智檢定、館友、委託櫃台這種每個玩家都懂的字。題本附這張表，表上的字不算；記分時附原句清單，程式自己數
const GAME_WORDS = ["理智", "理智檢定", "擲理智", "館", "博物館", "大廳", "展廳", "畫廊", "特展", "今日特展", "公佈欄", "前情", "書", "任務", "委託", "委託櫃台", "手作坊", "抱枕工作台", "圖鑑",
  "地下收藏庫", "走廊", "樓梯", "B1", "B2", "銀行", "賭場", "餐車", "牌桌", "股市", "存款", "籌碼", "靈感", "館友", "館長", "佩佩", "展品", "說明牌", "失敗作", "展櫃", "市場", "海外", "島上"];
// 每天交代任務的人：任務旁邊會寫名字，玩家每天看得到（名字只放 shared/story/core.js 一處，這裡讀出來）
const giverNames = () => { const m = /TASK_GIVERS = \{([^}]*)\}/.exec(fs.readFileSync(path.join(ROOT, "shared/story/core.js"), "utf8")); return m ? [...m[1].matchAll(/"([^"]+)"/g)].map(x => x[1]) : []; };
// 館外股的名字：銀行看得到（只放 shared/stock/text.js 一處，這裡讀出來）
const stockNames = () => [...fs.readFileSync(path.join(ROOT, "shared/stock/text.js"), "utf8").matchAll(/kind: "stock"[^}]*?name: "([^"]+)"/g)].map(x => x[1]);
const gameWordsAll = () => [...new Set([...GAME_WORDS, ...giverNames(), "郵差", "店員", ...stockNames()])];
const bare = w => String(w).replace(/[「」〈〉《》『』()（）\s：:。，、？！]/g, "");
// 讀者列的字算不算遊戲本身的字：整個字由表上的字拼成（「B1 銀行」），後面可以接骰子、數字（「理智檢定（0/1D3）」）
function gameWord(w, words = gameWordsAll()) {
  const seg = b => { const ok = [true]; for (let i = 1; i <= b.length; i++) ok[i] = words.some(g => i >= g.length && ok[i - g.length] && b.slice(i - g.length, i) === g); return b.length > 0 && !!ok[b.length]; };
  const b = bare(w), dice = /[0-9]*[\/／]?[0-9]*[DＤd][0-9]+$/;
  // 股票名字的簡稱（「機架行」是「腦袋機架行」）：三個字以上、包在某支股票的名字裡
  if (b.length >= 3 && stockNames().some(n => n.includes(b))) return true;
  return dice.test(b) && !b.replace(dice, "") || seg(b) || seg(b.replace(dice, ""));
}
const gameWordsText = () => `# 遊戲本身的字（你本來就懂，不算不懂）\n${gameWordsAll().join("、")}\n（每天的任務旁邊都會寫交代的人是誰；「綠」「開心」「斯拉夫蹲」這種單獨的顏色、心情、姿勢是佩佩圖的標籤）\n`;
const dayReadersFor = date => date >= DAY_V2 ? DAY_READERS_V2 : DAY_READERS;
const DAY_BRIEF = {
  共同: [
    "你是普通玩家：每天上線幾分鐘，記不住細節。只讀派給你的那份題本，不讀別的檔",
    "單獨一個顏色、心情、姿勢的字（像「綠」「開心」「斯拉夫蹲」）是佩佩圖的標籤，不是壞掉的字；市場新聞（股市、海外那幾則）和理智檢定的字也是遊戲本身的，不算不懂。劇情的名字看不懂照列",
    "照實答，不用客氣。打 0～10；7 分以上＝可以上，覺得還不行就打 6 分以下，不要打 7 又寫還不行。最後一行寫「可以上」或「還不行」",
    "每條意見寫：哪一句、問題是什麼、建議怎麼改",
  ],
  冷讀書: "只讀「書」題本（今天的書，沒有前面任何天）：用一句話說這本書在講什麼；照原句列出你不知道在指什麼的字；哪一頁開始跟不上。單讀這本看不懂，就打 6 分以下",
  一般玩家: "只讀「記不住」題本（前幾天只剩你記得的前情和公佈欄，今天是全文）：今天發生什麼（用自己的話一句）、哪個名詞前面沒交代、有沒有佩佩克蘇魯的感受（古老、在睡、館比佩佩晚到）、明天想不想再來",
  漏看玩家: `只讀「漏看」題本（只有今天）：照原句列出所有你不知道在指什麼的名字和東西，寫「不懂：N 個」，一行一個、照原句抄；題本最後那張「遊戲本身的字」不算，今天別的地方交代過是什麼的也不算；列出今天的怪事，看得出是同一個原因的歸成一組，寫「怪事：N 條」＝組數加上歸不進任何組的件數（同一個原因不管出現幾次只算一條）。不懂超過 ${DAY_UNKNOWN_MAX} 個，或怪事超過 ${DAY_ODD_MAX} 條，就打 6 分以下`,
  流水帳讀者: "讀「當天」題本（前面看過的全文＋今天）：因為昨天的什麼、今天什麼回不去了、跟昨天對調會不會壞、NPC 的話有沒有新東西、答案是不是已經講過、前面出現過的人或東西有沒有不見了卻沒人提。書裡為了單讀補的半句交代（那是什麼、在哪）不算重講",
};
const dayBriefText = names => `# 讀者說明（派讀者時整份貼進題目）\n\n## 每位都要照的\n${DAY_BRIEF.共同.map(x => "- " + x).join("\n")}\n\n## 各自讀哪份、看什麼\n${names.map(n => `- ${n}：${DAY_BRIEF[n] || READER_BRIEF[n] || ""}`).join("\n")}\n`;
// 佩佩克蘇魯（翊文 12-18）：初代每千字「佩佩」17 次，W46～W51 剩 1～2 次。翊文說可以延伸世界觀、整週不提佩佩本佩，
// 但要依附「佩佩克蘇魯」的感受、劇情連貫：這靠讀者打分，不數字數；題本上印這週寫到佩佩的天數給讀者參考。
// 克蘇魯只當範本、不寫本人：這些名字出現在玩家看到的字就擋（PEPE_FROM 起）
const PEPE_FROM = "2026-12-21", PEPE_WORD = "佩佩";
const MYTHOS_NAMES = ["克蘇魯", "拉萊耶", "舊日支配者", "Cthulhu", "cthulhu", "R'lyeh"];
// 讀者說明（翊文 12-18「讀者有沒有也根據我們今天所說的來修正」）：以前讀者的題目每次現寫，今天定的規矩沒跟上——
// 恐怖迷一直要刪流程規定要有的看懂句、打 7 分又寫「還不行」。出題本時壹起寫這份，派讀者時整份貼進題目
const READER_BRIEF = {
  共同: [
    "打 0～10。7 分以上＝可以上；覺得還不行就打 6 分以下，不要打 7 又寫還不行。最後壹行寫「可以上」或「還不行」",
    "流程規定要有的東西不評「該不該有」，只評寫法：看懂要給出答案（一般玩家和漏看玩家要答得出來），但用新的東西給：身體的感覺、接上前面留下的壹條小線，不重講前面用過的字，不用「A 就是 B」（W52 比過：不講答案的版本一般、漏看接不上；重講前面標籤的版本恐怖、文學嫌重述）；線索要放在公佈欄或書，不只房間",
    "要有佩佩克蘇魯的感受：古老、很深、在睡、大到講不出名字的秘密，館比佩佩晚到。不用每天出現佩佩，但要依附這個感受；不寫克蘇魯本人和名字",
    "克蘇魯範本（docs/規劃/劇情/克蘇魯範本.md）：只有那壹件怪不寫實、其他都寫實；很大的東西用小東西的變化帶出來，不正面描寫本體（佩佩的樣子不算本體）；關鍵碎片至少兩處、其中壹處是公佈欄或書；公文是被改變了（編號、日期比館早，多壹格空欄，簽名在不可能的地方），不是有人在遮；怪有沒有落到「你」身上；俗的東西還是用當真的口氣，好笑沒被削掉",
    "深度（12-22）：說出這週翻掉哪一樣玩家以前就看過或親手做過的東西、讓你對佩佩多知道什麼、什麼事從此回不去；把佩佩換成別的怪物也說得通，或只是換句話講前幾週講過的事，打 6 分以下",
    "要連貫：前面出現過的人或東西不見了卻沒人提、前後矛盾、NPC 沒有新事實只是打卡、週中開的小線（不見又出現的、翻得開翻不開的、說壹半的）週末前沒下文，都要指出來",
    "每壹條意見寫：哪天、哪壹句、問題是什麼、建議怎麼改",
  ],
  恐怖迷: "看留白和不可名狀：哪壹句最嚇人、哪壹句把東西講成設定說明。看懂句只評夠不夠短、是不是畫面。看整週有沒有毛到，不用每天都恐怖：安靜、好笑、溫柔的天不扣分（翊文 12-22）",
  推理迷: "看線索公不公平：答案前面拿不拿得到、前後有沒有矛盾、單數複數和誰是誰",
  文學讀者: "看句子：節奏、重複的字、哪壹句太長或太平",
  一般玩家: "照壹般玩家讀：今天發生什麼（壹句）、哪個名詞沒交代、看不看得懂答案、有沒有佩佩克蘇魯的感受、明天想不想再來",
  漏看玩家: `只看得到部分天數：關鍵那句在公佈欄或書找得到嗎、猜得到前面發生什麼嗎。另外讀「每天」題本：每一天分開，只看那天的句子，照原句列出不知道在指什麼的名字（最後那張遊戲本身的字不算）；哪天超過 ${DAY_UNKNOWN_MAX} 個就指出來，並說哪個字要帶半句提醒`,
  流水帳讀者: "只看像故事還是像清單：因為前面的什麼、什麼回不去了、跟隔壁對調會不會壞、答案是不是已經講過",
};
const briefText = names => `# 讀者說明（派讀者時整份貼進題目）\n\n## 每位都要照的\n${READER_BRIEF.共同.map(x => "- " + x).join("\n")}\n\n## 各自看什麼\n${names.map(n => `- ${n}：${READER_BRIEF[n] || ""}`).join("\n")}\n`;
const OWNERS = ["翊文", "Yuga"]; // 他們自己改的字以他們為準（AGENTS.md），記下認可就不用重讀；AI 不可以替他們記
const ACTIONS = ["void", "mirror", "window", "beat", "hat", "codex", "cellar"]; // 跟 ui_rooms_main.js 的 BOOK_ACTIONS 對齊（測試會比）
const BODY = /佩佩|腳跟|蹲|運動服|瓜子|帽/;
const PERSON = /[我你他她人]/;
const DIGIT = /[0-9０-９]|第[一二兩三四五六七八九十百千壹貳參]+[格號]/;
const FORMULA = /不是[^。，]*[。，]\s*而?是/;
const OLD = ["strange", "statue", "hidden"]; // 題本裡拿來比的舊看懂（玩家看過展品才讀到的那幾句）

const plain = s => String(s).replace(/\[\[([^|\]]+)\|[^\]]+\]\]/g, "$1");
const hashOf = (book, text) => crypto.createHash("sha1").update(JSON.stringify([book.lines, text])).digest("hex").slice(0, 12);
// 劇本裡玩家看得到的字（每天的必寫句和收尾的選擇）；改了任何一句，試讀分數就不算數
const DAYS = ["d1", "d2", "d3", "d4", "d5", "d6", "d7"];
const scriptHash = script => crypto.createHash("sha1").update(JSON.stringify([DAYS.map(d => ((script[d] || {}).must || []).map(m => [m.where, m.text])), script.choice || null])).digest("hex").slice(0, 12);
// 克蘇魯範本七題（翊文 12-18：「接下來的劇情都要照著全新流程改」）：這週起劇本要寫 selfcheck，七題都答；
// 標「天」的四題（2、3、4、7）要寫到哪天（d1～d7）。題目在 docs/規劃/劇情/克蘇魯範本.md 第四節
const TEMPLATE_FROM = "2026-W53", TEMPLATE_DAY_Q = ["2", "3", "4", "7"];
// 範本出來前已經在帳本的週：寫好 selfcheck 就刪那行（白名單要寫原因）
// 深度三題（翊文 12-22：「我們要的「克蘇魯 佩佩」有沒有做到，我們有準則嗎」）：前七題只管寫法和氣氛，每週都過卻在重講同一件事。
const DEPTH_FROM = "2027-W03", DEPTH_Q = ["8", "9", "10"];
const SELFCHECK_PENDING = {}; // 還沒寫 selfcheck 先放行的週（W53 12-18 已寫，拿掉）
function selfcheckErrors(script, week) {
  if (!(week >= TEMPLATE_FROM)) return [];
  if (SELFCHECK_PENDING[week] && !(script && script.selfcheck)) return [];
  const sc = (script && script.selfcheck) || {}, out = [];
  const miss = ["1", "2", "3", "4", "5", "6", "7", ...(week >= DEPTH_FROM ? DEPTH_Q : [])].filter(q => !(typeof sc[q] === "string" && sc[q].trim().length >= 6));
  if (miss.length) out.push(`script.selfcheck 要寫克蘇魯範本第四節的答案（每題至少壹句，寫哪天哪句），缺第 ${miss.join("、")} 題（docs/規劃/劇情/克蘇魯範本.md）`);
  const noDay = TEMPLATE_DAY_Q.filter(q => !miss.includes(q) && !/d[1-7]/.test(sc[q]));
  if (noDay.length) out.push(`script.selfcheck 第 ${noDay.join("、")} 題是看天的：要寫是哪天（d1～d7）`);
  return out;
}
function scriptReadErrors(script, week = "") {
  const NAMES = readersFor(week);
  const self = selfcheckErrors(script, week);
  if (script && OWNERS.includes(script.approved) && script.readHash === scriptHash(script)) return self;
  const r = (script && script.readers) || {};
  const miss = NAMES.filter(n => !(typeof r[n] === "number" && r[n] >= 0 && r[n] <= 10));
  if (miss.length) return [...self, `script.readers 要寫${NAMES.length === 6 ? "六" : "五"}位讀者的分數（0～10），缺：${miss.join("、")}（流程在 docs/規劃/劇情/README.md「寫劇本的流程」）`];
  const out = [...self], low = NAMES.filter(n => r[n] < SCRIPT_PASS);
  if (low.length) out.push(`${low.join("、")}不到 ${SCRIPT_PASS} 分：改完再給同壹批讀`);
  if (!(Number.isInteger(script.round) && script.round >= MIN_ROUNDS)) out.push(`script.round 要寫試讀到第幾輪，至少 ${MIN_ROUNDS}（每輪：照流程寫、審、改）`);
  if (script.readHash !== scriptHash(script)) out.push("試讀之後必寫句改過了（script.readHash 對不上）：再讀壹輪，用 --script-record 記");
  return out;
}

// 要查的禁書：下面這幾本舊的以外都查（用名單，新書不管怎麼解鎖都跑不掉）
const OLD_BOOKS = ["book1b", "book2b", "book2c", "book3b", "book4b"];
const newBooks = list => (list || []).filter(b => !OLD_BOOKS.includes(b.id));

function checkBooks({ books, understand, reads }) {
  const errors = [], list = newBooks(books), by = {};
  (understand || []).forEach(u => { by[u.id] = u; });
  for (const b of list) {
    const E = m => errors.push(`《${b.title}》（${b.id}）：${m}`);
    const raw = (b.lines || []).join("\n"), text = plain(raw), u = by[b.id];
    if ((b.lines || []).length < 4) E("本文至少四行（要有一件事發生，不是一張表）");
    if (!BODY.test(text)) E("沒有佩佩（佩佩、腳跟、蹲、運動服、瓜子、帽 至少一樣）");
    if (!PERSON.test(text)) E("沒有人（要有一個人經歷一件事）");
    const acts = [...raw.matchAll(/\[\[[^|\]]+\|([^\]]+)\]\]/g)].map(m => m[1]);
    if (!acts.some(a => ACTIONS.includes(a))) E(`沒有可以點的字（[[字|動作]]，動作：${ACTIONS.join("、")}）`);
    if (!u) { E("UNDERSTAND_TEXT 沒有它的看懂"); continue; }
    if (DIGIT.test(u.text)) E("看懂不放數字（數字放書裡當證據）");
    if (!u.see || u.see.length < 4 || !text.includes(u.see)) E("看懂要寫 see：它翻的是書裡哪一句（照原字抄至少四個字）");
    const r = (reads || {})[b.id];
    if (!r) { E("沒有試讀紀錄（--packet 出題本，--record 記分數）"); continue; }
    if (r.hash === hashOf(b, u.text) && OWNERS.includes(r.approved)) continue;
    if (r.hash !== hashOf(b, u.text)) { E("試讀之後書或看懂改過了：再讀一次"); continue; }
    if (!(Number.isInteger(r.round) && r.round >= MIN_ROUNDS)) E(`試讀要滿 ${MIN_ROUNDS} 輪（每輪：寫、審、改）`);
    const s = READERS.map(n => (r.readers || {})[n]);
    if (s.some(v => !(typeof v === "number" && v >= 0 && v <= 10))) E(`試讀分數要有五位：${READERS.join("、")}`);
    else if (s.reduce((a, v) => a + v, 0) / s.length < PASS_AVG || Math.min(...s) < PASS_MIN) E(`衝擊不夠（平均要 ${PASS_AVG}、每位至少 ${PASS_MIN}）：改了再讀`);
  }
  const formula = list.filter(b => by[b.id] && FORMULA.test(by[b.id].text));
  if (formula.length * 2 > list.length) errors.push(`新禁書的看懂有 ${formula.length}／${list.length} 句是「不是 A，是 B」，最多一半（讀者第三篇就猜得到）`);
  return errors;
}

// 每週內容的讀懂（FROM 起）：不放數字，see 要是那週到那天為止玩家看得到的字
// 房間的線索只有當天進那間才看得到；漏看的人補不回，看懂翻的那一句也要放進公佈欄、書、前情或特展（12-18 劇情審查）
const ROOM_ONLY = "see 的出處只在房間：漏看那天的人補不回，公佈欄、書、前情或特展也要帶這一句（劇本已經定稿就補在那天的 script.dN.add，where 寫「公佈欄或書」）";
function checkWeeks(files) {
  const errors = [], weeks = {};
  for (const [rel, d] of Object.entries(files || {})) {
    const m = /^(\d{4}-W\d\d)\/d([1-7])\.json$/.exec(rel);
    if (m && m[1] >= FROM) (weeks[m[1]] = weeks[m[1]] || {})[m[2]] = d;
  }
  for (const [w, days] of Object.entries(weeks)) {
    let seen = "", open = "";
    for (const n of Object.keys(days).sort()) {
      const { understand, ...rest } = days[n] || {}, { adds, ...outside } = rest;
      seen += plain(JSON.stringify(rest));
      open += plain(JSON.stringify(outside));
      (understand || []).forEach(u => {
        const E = msg => errors.push(`${w}/d${n}.json 讀懂 ${u.id}：${msg}`);
        if (DIGIT.test(u.text || "")) E("看懂不放數字");
        if (!u.see || u.see.length < 4 || !seen.includes(u.see)) E("要寫 see：它翻的是這週到今天為止看得到的哪一句（照原字抄至少四個字）");
        else if (!open.includes(u.see)) E(ROOM_ONLY);
      });
    }
  }
  return errors;
}

// 每週要有一塊新拼圖（12-11 審查：四週多的是「怎麼數」，世界沒長）：寫明多知道哪一件事、翻掉哪一句看過的話
function newPieceErrors(week, script, rows) {
  const n = script.new || {}, E = msg => `extend.weeks.${week}.script.new：${msg}`;
  if (typeof n.fact !== "string" || n.fact.length < 10) return [E("要寫 fact：這週玩家多知道哪一件事（一句，不是又一種數法）")];
  if (typeof n.flips !== "string" || n.flips.length < 6) return [E("要寫 flips：這件事讓哪一句玩家看過的話變了意思（照原字抄至少六個字）")];
  return require("./player_text.cjs").before(rows, week).some(r => r.text.includes(n.flips)) ? [] : [E(`flips 在更早的週、禁書、看懂裡找不到：「${n.flips}」`)];
}
// 帳本裡寫好的劇本：script.dN.must 的「讀懂」也一樣（括號旁白不算）
function checkScript(ledger, rows) {
  const errors = [];
  for (const [w, x] of Object.entries((ledger && ledger.extend && ledger.extend.weeks) || {})) {
    if (w < FROM || !x.script) continue;
    if (rows) errors.push(...newPieceErrors(w, x.script, rows));
    let seen = "", open = "";
    for (const d of Object.keys(x.script).filter(k => /^d[1-7]$/.test(k)).sort()) {
      const must = x.script[d].must || [];
      seen += must.filter(m => m.where !== "讀懂").map(m => m.text).join("\n");
      open += fixedLines(x.script[d]).filter(m => m.where !== "讀懂" && m.where !== "房間").map(m => m.text).join("\n");
      must.filter(m => m.where === "讀懂" && !/^[(（]/.test(m.text)).forEach(m => {
        const E = msg => errors.push(`extend.weeks.${w}.script.${d} 讀懂：${msg}`);
        if (DIGIT.test(m.text)) E("看懂不放數字");
        if (!m.see || m.see.length < 4 || !seen.includes(m.see)) E("要寫 see：它翻的是這週到今天為止哪一句必寫句（照原字抄至少四個字）");
        else if (!open.includes(m.see)) E(ROOM_ONLY);
      });
    }
  }
  return errors;
}

// 某天玩家看到的字：那天的每日檔，加那天上架的禁書和看懂
const dateOf = (monday, week, day) => { const m = monday(week); return m ? new Date(Date.parse(m + "T00:00:00Z") + (day - 1) * 864e5).toISOString().slice(0, 10) : ""; };
const dayRowsOf = (rows, week, day, date) => rows.filter(r => r.week === week && ((r.live && r.day === day) || (!r.day && r.on === date)));
const dayHash = rows => crypto.createHash("sha1").update(JSON.stringify(rows.map(r => [r.where, r.text]))).digest("hex").slice(0, 12);
// DAY_FROM 起寫出來的每一天都要讀過：三位分數都到、讀完以後字沒改
function dayReadErrors({ rows, reads, monday }) {
  const errors = [], keys = [...new Set(rows.filter(r => r.live && r.day).map(r => r.week + "/d" + r.day))].sort();
  for (const k of keys) {
    const [w, d] = k.split("/d"), date = dateOf(monday, w, +d);
    if (!date || date < DAY_FROM) continue;
    const E = msg => errors.push(`${k}（${date}）上線前試讀：${msg}（流程在 content/schedule/steps.md 第三節「每天上線前試讀」）`);
    const r = (reads || {})[k];
    if (!r) { E(`還沒讀：--day ${k} 出題本，讀者讀完用 --day-record 記`); continue; }
    const changed = () => { if (r.hash !== dayHash(dayRowsOf(rows, w, +d, date))) E("讀完以後這天的字改過了：再讀一次，用 --day-record 記"); };
    // 讀者派不出來的那天照樣上線（翊文 12-22，決定 0210）：記原因，同一天開 Issue
    if (r.unread) { changed(); continue; }
    const names = dayReadersFor(date);
    const miss = names.filter(n => !(typeof (r.readers || {})[n] === "number"));
    if (miss.length) { E("缺分數：" + miss.join("、")); continue; }
    const floor = date >= DAY_V2 && r.round >= DAY_FLOOR_ROUND, pass = floor ? DAY_FLOOR : DAY_PASS, slack = floor ? DAY_FLOOR_SLACK : 0;
    const low = names.filter(n => r.readers[n] < pass);
    if (low.length) E(`${low.join("、")}不到 ${pass} 分：照讀者說的改今天的檔，再讀一次${floor ? "" : `（改到第 ${DAY_FLOOR_ROUND} 輪還不到 ${DAY_PASS}，每位至少 ${DAY_FLOOR} 分就照最好那輪上線：--day-record 加 輪=N）`}`);
    if (date >= DAY_V2) {
      if (!(typeof r.unknown === "number" && typeof r.odd === "number")) E("缺漏看玩家數的「不懂」「怪事」：--day-record 加 不懂=原句、原句 怪事=N");
      else {
        if (r.unknown > DAY_UNKNOWN_MAX + slack) E(`漏看玩家看不懂的名字 ${r.unknown} 個${r.unknownWords ? "（" + r.unknownWords.join("、") + "）" : ""}，超過 ${DAY_UNKNOWN_MAX} 個：沒交代的名字在今天別處補一句交代，或刪掉，再讀一次`);
        if (r.odd > DAY_ODD_MAX + slack) E(`今天的怪事 ${r.odd} 條（同一個原因算一條），超過 ${DAY_ODD_MAX} 條：各自獨立的小異象刪掉，或讓它們看得出同一個原因，再讀一次`);
      }
    }
    changed();
  }
  return errors.concat(pepeErrors({ rows, monday }));
}
// PEPE_FROM 起：玩家看到的字不寫克蘇魯本人的名字
function pepeErrors({ rows, monday }) {
  const errors = [], keys = [...new Set(rows.filter(r => r.live && r.day).map(r => r.week + "/d" + r.day))].sort();
  for (const k of keys) {
    const [w, d] = k.split("/d"), date = dateOf(monday, w, +d);
    if (!date || date < PEPE_FROM) continue;
    const hit = MYTHOS_NAMES.filter(n => dayRowsOf(rows, w, +d, date).some(r => r.text.includes(n)));
    if (hit.length) errors.push(`${k}：寫了「${hit.join("、")}」：克蘇魯只當範本，不寫本人的名字（content/schedule/steps.md 第三節「佩佩克蘇魯的感受」）`);
  }
  return errors;
}
// 這週到第 day 天，有幾天玩家看到的字寫到「佩佩」（題本參考用，不擋）
const pepeDays = (rows, monday, week, day) => { let n = 0; for (let d = 1; d <= day; d++) if (dayRowsOf(rows, week, d, dateOf(monday, week, d)).some(r => r.text.includes(PEPE_WORD))) n++; return n; };
const rd = f => JSON.parse(fs.readFileSync(path.join(ROOT, f), "utf8"));
const loadGame = () => require("../../../test/load_shared.cjs").load();
function checkAll() {
  const G = loadGame(), { readWeeks } = require("../day/week_check.cjs");
  const reads = fs.existsSync(path.join(ROOT, READS)) ? rd(READS) : {};
  const t = require("./player_text.cjs").load({ G }), days = fs.existsSync(path.join(ROOT, DAY_READS)) ? rd(DAY_READS) : {};
  return [...checkBooks({ books: G.BOOK_SEQUELS, understand: G.UNDERSTAND_TEXT, reads }), ...checkWeeks(readWeeks().files), ...checkScript(rd("content/story/帳本.json"), t.rows), ...dayReadErrors({ rows: t.rows, reads: days, monday: G.isoMonday })];
}

// 盲測題本：指定的新書＋三句舊看懂，固定方式打散、不標示新舊
function packet(ids) {
  const G = loadGame();
  const und = id => (G.UNDERSTAND_TEXT.find(u => u.id === id) || {}).text;
  const items = ids.map(id => { const b = G.BOOK_SEQUELS.find(x => x.id === id); if (!b) throw new Error("沒有這本：" + id); return { k: id, m: "（玩家讀到的書）\n" + plain(b.lines.join("\n")), t: und(id) }; });
  const byEx = id => { const c = G.exhibitById(id) || {}, n = (G.NEW_EXHIBITS || {})[id] || {}; return (n.lines || c.lines || []).join("\n"); };
  OLD.forEach(id => items.push({ k: "舊:" + id, m: "（玩家看到的展品）\n" + byEx(id), t: und(id) }));
  const order = items.map(x => [crypto.createHash("sha1").update(x.k).digest("hex"), x]).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(x => x[1]);
  const dir = path.join(ROOT, ".claude", "試讀");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "題本.txt"), order.map((x, i) => `【第 ${i + 1} 篇】\n${x.m}\n（之後跳出「你看懂了」）\n${x.t}\n`).join("\n"));
  fs.writeFileSync(path.join(dir, "答案.json"), JSON.stringify(order.map((x, i) => ({ 篇: i + 1, id: x.k })), null, 1));
  return path.join(dir, "題本.txt");
}

// AI 不可以替翊文、Yuga 記認可（12-11 審查第 4 條：原本誰都能跑，寫了名字就免讀）。Claude Code 跑的指令都帶 CLAUDECODE
const aiShell = (env = process.env) => !!(env.CLAUDECODE || env.CLAUDE_CODE_SESSION_ID || env.CLAUDE_CODE_ENTRYPOINT);
function approve(target, who, env = process.env) {
  if (aiShell(env)) throw new Error("--approve 只能由翊文或 Yuga 在自己的終端機跑（AI 的終端機不行）；AI 要走試讀：--script-record／--record");
  if (!OWNERS.includes(who)) throw new Error("只有這兩位可以認可：" + OWNERS.join("、"));
  if (/\.json$/.test(target)) {
    const s = readDraft(target), week = weekOf(target);
    Object.assign(s, { approved: who, readHash: scriptHash(s) });
    return writeDraft(week, target, s);
  }
  const G = loadGame(), b = G.BOOK_SEQUELS.find(x => x.id === target), u = G.UNDERSTAND_TEXT.find(x => x.id === target);
  if (!b || !u) throw new Error("沒有這本或沒有看懂：" + target);
  const all = fs.existsSync(path.join(ROOT, READS)) ? rd(READS) : {};
  all[target] = { ...all[target], hash: hashOf(b, u.text), approved: who };
  fs.writeFileSync(path.join(ROOT, READS), JSON.stringify(all, null, 1) + "\n");
  return target;
}
const weekOf = file => { const m = /(\d{4}-W\d\d)/.exec(path.basename(file)); if (!m) throw new Error("草稿檔名要有週，例如 2026-W52.json"); return m[1]; };
function writeDraft(week, file, s) {
  fs.writeFileSync(path.resolve(file), JSON.stringify(s, null, 1) + "\n");
  const apply = path.resolve(file).replace(/\.json$/, "") + ".apply.json";
  fs.writeFileSync(apply, JSON.stringify([{ set: `extend.weeks.${week}.script`, value: s }]));
  return apply;
}

function record(id, round, pairs) {
  const G = loadGame(), b = G.BOOK_SEQUELS.find(x => x.id === id), u = G.UNDERSTAND_TEXT.find(x => x.id === id);
  if (!b || !u) throw new Error("沒有這本或沒有看懂：" + id);
  const readers = {};
  pairs.forEach(p => { const [n, v] = p.split("="); if (!READERS.includes(n) || !(+v >= 0 && +v <= 10)) throw new Error("寫成 名字=分數，名字：" + READERS.join("、")); readers[n] = +v; });
  const all = fs.existsSync(path.join(ROOT, READS)) ? rd(READS) : {};
  all[id] = { hash: hashOf(b, u.text), round: +round, readers };
  fs.writeFileSync(path.join(ROOT, READS), JSON.stringify(all, null, 1) + "\n");
}

function readDraft(file) { return JSON.parse(fs.readFileSync(path.resolve(file), "utf8")); }
function scriptPacket(week, file) {
  const s = readDraft(file), L = rd("content/story/帳本.json"), weeks = L.extend.weeks;
  // 收尾的選擇印在讀懂那天後面（12-22：以前印在整份最後，除夕那題被五位讀者當成週日的）
  const ask = c => c ? `\n最後讓玩家二選一：${c.ask}\n${c.yes.label}：${c.yes.after}\n${c.no.label}：${c.no.after}` : "";
  const picks = sc => { const t = choiceNote(sc); return t ? `\n（選項的結果，引號裡的字玩家看得到）${t}` : ""; };
  const show = (x, days) => days.filter(d => x[d]).map(d => `【${d}】\n` + fixedLines(x[d]).map(m => `${m.where}：${m.text}`).join("\n") + picks(x[d]) + ((x[d].must || []).some(m => m && m.where === "讀懂") ? ask(x.choice) : "")).join("\n\n");
  const prev = Object.keys(weeks).filter(k => k < week && weeks[k].script).sort().pop();
  const full = (prev ? `# 上週（玩家已經看過）\n${show(weeks[prev].script, DAYS)}\n\n` : "") + `# 這週（要審的）\n${show(s, DAYS)}\n`;
  // 每天只看今天（翊文 12-19）：每天的必寫句要照原樣放，提到前幾天的東西，每天寫的人改不了；劇本這步就先數
  const each = DAYS.filter(d => s[d]).map(d => `【${d}，你好幾天沒來，今天只看得到這些】\n` + fixedLines(s[d]).map(m => `${m.where}：${m.text}`).join("\n") + picks(s[d])).join("\n\n") + "\n\n" + gameWordsText();
  const skip = `# 你只看得到這四天（其他天沒上線）\n這週在問：${weeks[week].question || ""}\n\n${show(s, ["d1", "d3", "d6", "d7"])}\n`;
  const dir = path.join(ROOT, ".claude", "試讀"), out = [path.join(dir, week + "_題本.txt"), path.join(dir, week + "_漏看.txt")];
  fs.mkdirSync(dir, { recursive: true });
  // 第三份：這週以前玩家看得到的全部（含上架的禁書和看懂），給沒看過帳本的讀者查爆雷、打架、同一招
  const P = require("./player_text.cjs"), t = P.load({ ledger: L });
  out.push(path.join(dir, week + "_至今.txt"), path.join(dir, week + "_讀者說明.txt"), path.join(dir, week + "_每天.txt"));
  fs.writeFileSync(out[4], each);
  fs.writeFileSync(out[3], briefText(readersFor(week)));
  // 這週中途才上架的禁書也列出來（標上架日），查爆雷用
  const so = P.before(t.rows, week).concat(t.rows.filter(r => r.week === week && r.on)).map(r => `${r.week}${r.day ? " d" + r.day : ""}${r.week === week ? "（" + r.on + " 上架）" : ""} ${r.where}：${r.text}`).join("\n");
  fs.writeFileSync(out[0], full); fs.writeFileSync(out[1], skip); fs.writeFileSync(out[2], `# 玩家到這週以前看得到的（每日檔、週檔、禁書、看懂；章節書、地下、舊展品不在內）\n${so}\n\n# 這週（要審的）\n${show(s, DAYS)}\n`);
  const problems = [...checkScript({ extend: { weeks: { [week]: { script: s } } } }, t.rows), ...require("../day/week_check.cjs").scriptLengthIssues({ extend: { weeks: { [week]: { ...weeks[week], script: s } } } })];
  problems.push(...require("../world/canon_check.cjs").flavourIssues(s));
  return { out, problems };
}
// 每天上線前試讀的題本：上週＋這週到昨天（玩家看過的）＋今天；漏看版只有今天
const dayKey = k => { const m = /^(\d{4}-W\d\d)\/d([1-7])$/.exec(k || ""); if (!m) throw new Error("寫成 2026-W52/d3"); return { week: m[1], day: +m[2] }; };
function dayPacket(key) {
  const { week, day } = dayKey(key), t = require("./player_text.cjs").load({}), date = dateOf(t.G.isoMonday, week, day);
  const today = dayRowsOf(t.rows, week, day, date);
  if (!today.some(r => r.day)) throw new Error(key + " 還沒有每日檔");
  const line = r => `${r.where}：${r.text}`, block = (w, d) => dayRowsOf(t.rows, w, d, dateOf(t.G.isoMonday, w, d)).map(line).join("\n");
  const prev = [...new Set(t.rows.filter(r => r.live && r.day && r.week < week).map(r => r.week))].sort().pop();
  const before = [];
  if (prev) for (let d = 1; d <= 7; d++) { const b = block(prev, d); if (b) before.push(`【${prev} d${d}】\n${b}`); }
  for (let d = 1; d < day; d++) { const b = block(week, d); if (b) before.push(`【${week} d${d}】\n${b}`); }
  const dir = path.join(ROOT, ".claude", "試讀"), base = `${week}_d${day}`, out = [path.join(dir, base + "_當天.txt"), path.join(dir, base + "_漏看.txt")];
  fs.mkdirSync(dir, { recursive: true });
  const pd = pepeDays(t.rows, t.G.isoMonday, week, day);
  fs.writeFileSync(out[0], `# 玩家前面看過的\n${before.join("\n\n")}\n\n# 今天 ${date}（要審的）\n${today.map(line).join("\n")}\n\n（參考：這週到今天有 ${pd} 天寫到「佩佩」。不用湊天數，看的是有沒有佩佩克蘇魯的感受）\n`);
  fs.writeFileSync(out[1], `# 你好幾天沒來，今天 ${date} 進館看到的\n${today.map(line).join("\n")}\n` + (date >= DAY_V2 ? "\n" + gameWordsText() : ""));
  const names = dayReadersFor(date);
  out.push(path.join(dir, base + "_讀者說明.txt")); fs.writeFileSync(out[2], date >= DAY_V2 ? dayBriefText(names) : briefText(DAY_READERS));
  if (date >= DAY_V2) {
    // 冷讀書：只有今天的書；記不住：前幾天只留前情和公佈欄（每天上線幾分鐘的玩家記得的），今天全文
    const books = today.filter(r => /書/.test(r.where));
    if (!books.length) throw new Error(key + " 今天沒有書：冷讀書沒東西讀");
    const recall = before.map(b => b.split("\n").filter((x, i) => i === 0 || /^(前情|公佈欄)：/.test(x)).join("\n"));
    out.push(path.join(dir, base + "_書.txt"), path.join(dir, base + "_記不住.txt"));
    fs.writeFileSync(out[3], `# 今天 ${date} 館裡新上架的書\n（括號裡的字是遊戲的旁白，寫你讀到這裡時的動作）\n\n${bookPacketText(week, day, t.G) || books.map(r => r.text).join("\n\n")}\n`);
    fs.writeFileSync(out[4], `# 前幾天你只記得這些\n${recall.join("\n\n")}\n\n# 今天 ${date}（要審的）\n${today.map(line).join("\n")}\n`);
  }
  return out;
}
// 冷讀書的題本：一本一本分開，標上玩家在書架上看得到的種類（12-20：三本接在一起印，讀者以為是同一本）
function bookPacketText(week, day, G, root = ROOT) {
  const f = path.join(root, "content/weeks", week, `d${day}.json`);
  if (!fs.existsSync(f)) return "";
  const books = JSON.parse(fs.readFileSync(f, "utf8")).books || [];
  const kind = b => b.ending ? "這週的結局書（收這壹週發生的事）" : /^main/.test(b.line || "") ? "館史（主線，壹週壹章；前面幾章在前幾週上架過）" : "今天的書";
  const plain = p => String(p).replace(/\[\[([^|\]]+)\|[^\]]+\]\]/g, (m, x) => x);
  const page = p => G.isChoiceText(p) ? [plain(p.text), ...Object.entries(p.byChoice).filter(([k]) => k !== "from").map(([k, v]) => `（以前選「${k}」的人，上面那一段換成：）${plain(v)}`)].join("\n") : plain(p);
  return books.map((b, i) => `## 第 ${i + 1} 本：《${b.title}》｜${kind(b)}\n${(b.pages || []).map(page).join("\n\n")}`).join("\n\n");
}
function dayRecord(key, pairs) {
  const { week, day } = dayKey(key), readers = {}, counts = {};
  const t = require("./player_text.cjs").load({}), date = dateOf(t.G.isoMonday, week, day), names = dayReadersFor(date);
  const none = pairs.find(p => p.startsWith("沒讀者="));
  if (none) {
    const why = none.slice("沒讀者=".length).trim();
    if (!why || pairs.length > 1) throw new Error("沒讀者=為什麼派不出來（只寫這一項；讀得到讀者就要照常記分數）");
    const all = fs.existsSync(path.join(ROOT, DAY_READS)) ? rd(DAY_READS) : {};
    all[`${week}/d${day}`] = { hash: dayHash(dayRowsOf(t.rows, week, day, date)), unread: why, at: t.today };
    fs.writeFileSync(path.join(ROOT, DAY_READS), JSON.stringify(all, null, 1) + "\n");
    return { unknown: [], game: [] };
  }
  pairs.forEach(p => {
    const [n, v] = p.split("=");
    if (date >= DAY_V2 && n === "不懂") {
      if (/^\d+$/.test(v || "")) throw new Error("不懂 寫漏看玩家列的原句，用「、」隔開（沒有就寫 不懂=）：程式會拿掉遊戲本身的字再數");
      const words = (v || "").split(/[、,，]/).map(x => x.trim()).filter(Boolean);
      counts.不懂 = words.filter(x => !gameWord(x)); counts.遊戲字 = words.filter(x => gameWord(x)); return;
    }
    if (n === "輪") { if (!(Number.isInteger(+v) && +v >= 1)) throw new Error("輪=N，N 是第幾輪（1 起）"); counts.輪 = +v; return; }
    if (date >= DAY_V2 && n === "怪事") { if (!(+v >= 0)) throw new Error(n + "=N，N 是數字"); counts[n] = +v; return; }
    if (!names.includes(n) || !(+v >= 0 && +v <= 10)) throw new Error("寫成 名字=分數，名字：" + names.join("、") + (date >= DAY_V2 ? "；再加 不懂=原句、原句 怪事=N（漏看玩家列的）" : ""));
    readers[n] = +v;
  });
  const miss = names.filter(n => !(n in readers)).concat(date >= DAY_V2 ? ["不懂", "怪事"].filter(n => !(n in counts)) : []);
  if (miss.length) throw new Error("都要記，缺：" + miss.join("、"));
  const all = fs.existsSync(path.join(ROOT, DAY_READS)) ? rd(DAY_READS) : {};
  all[`${week}/d${day}`] = { hash: dayHash(dayRowsOf(t.rows, week, day, date)), readers, ...(date >= DAY_V2 ? { unknown: counts.不懂.length, unknownWords: counts.不懂, odd: counts.怪事 } : {}), ...(counts.輪 ? { round: counts.輪 } : {}), at: t.today };
  const rec = all[`${week}/d${day}`];
  if (date >= DAY_V2 && rec.round >= DAY_FLOOR_ROUND && Object.values(readers).some(x => x < DAY_PASS)) rec.floor = true;
  fs.writeFileSync(path.join(ROOT, DAY_READS), JSON.stringify(all, null, 1) + "\n");
  return { unknown: counts.不懂 || [], game: counts.遊戲字 || [] };
}
function scriptRecord(week, file, round, pairs) {
  const due = require("./whole_read.cjs").wholeDue(JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "..", "content", "story", "帳本.json"), "utf8")), week);
  if (due) throw new Error(due + "：先跑 npm run story:whole，讀完用 --record 記分數");
  const s = readDraft(file), readers = {};
  pairs.forEach(p => { const [n, v] = p.split("="); if (![...SCRIPT_READERS, PLAIN_READER].includes(n) || !(+v >= 0 && +v <= 10)) throw new Error("寫成 名字=分數，名字：" + [...SCRIPT_READERS, PLAIN_READER].join("、")); readers[n] = +v; });
  Object.assign(s, { readers, round: +round, readHash: scriptHash(s) });
  delete s.approved;
  return { errors: scriptReadErrors(s), apply: writeDraft(week, file, s) };
}

// 出題本時先看別的檢查過了沒（12-25：第 3 輪都過了，才發現有一項別的檢查沒過，改字又要重讀一輪）。只留試讀以外的原因
function otherFails(report) {
  const at = report.indexOf("沒過的原因：");
  if (at < 0) return [];
  return report.slice(at).split("\n").slice(1).map(x => x.trim()).filter(x => x && !/^[✓✗]/.test(x) && !x.startsWith("禁書、看懂、劇本的試讀"));
}
function warnBeforeRead(key) {
  const { week, day } = dayKey(key), G = loadGame(), date = dateOf(G.isoMonday, week, day);
  const r = require("../../dev/child.cjs").spawnSync(process.execPath, [path.join(__dirname, "..", "day", "day_check.cjs"), "--strict", "--date", date], { cwd: ROOT, encoding: "utf8", timeout: 60000 });
  if (r.error || r.status === null) return ["別的檢查跑不完，自己跑一次 npm run day:check -- --strict"];
  const bad = otherFails(r.stdout || "");
  return bad.length || r.status === 0 || /沒過的原因：/.test(r.stdout || "") ? bad : ["別的檢查跑到一半壞了，自己跑一次 npm run day:check -- --strict"];
}

module.exports = { otherFails, DAY_FLOOR_ROUND, DAY_FLOOR, DAY_FLOOR_SLACK, GAME_WORDS, gameWord, gameWordsAll, DAY_V2, DAY_READERS_V2, DAY_UNKNOWN_MAX, DAY_ODD_MAX, DAY_BRIEF, dayBriefText, dayReadersFor, selfcheckErrors, TEMPLATE_FROM, DEPTH_FROM, DEPTH_Q, aiShell, approve, FROM, READERS, SCRIPT_READERS, PLAIN_READER, PLAIN_FROM, readersFor, MIN_ROUNDS, DAY_READERS, DAY_FROM, PEPE_FROM, MYTHOS_NAMES, pepeErrors, pepeDays, READER_BRIEF, briefText, bookPacketText, dayRowsOf, dayHash, dayReadErrors, ACTIONS, newBooks, hashOf, scriptHash, scriptReadErrors, checkBooks, checkWeeks, checkScript, checkAll };
if (require.main === module) {
  const argv = process.argv.slice(2), mode = argv[0];
  if (mode === "--packet") console.log("題本：" + packet(argv.slice(1)));
  else if (mode === "--script") { const r = scriptPacket(argv[1], argv[2]); r.out.forEach(f => console.log("題本：" + f)); r.problems.forEach(x => console.log("  ✗ " + x)); process.exit(r.problems.length ? 1 : 0); }
  else if (mode === "--script-record") { const r = scriptRecord(weekOf(argv[1]), argv[1], argv[2], argv.slice(3)); r.errors.forEach(x => console.log("  ✗ " + x)); console.log("寫回草稿；進帳本：npm run ledger -- apply " + r.apply); }
  else if (mode === "--approve") console.log("記好了：" + approve(argv[1], argv[2]));
  else if (mode === "--day") {
    dayPacket(argv[1]).forEach(f => console.log("題本：" + f));
    const w = warnBeforeRead(argv[1]);
    console.log(w.length ? `⚠ 先別派讀者：別的檢查還沒過，改了字又要重讀。改到過、再出一次題本：\n` + w.map(x => "  " + x).join("\n") : "✓ 別的檢查都過了，可以派讀者");
  }
  else if (mode === "--day-record") { const r = dayRecord(argv[1], argv.slice(2)); console.log("記好了：" + argv[1] + (r.unknown.length || r.game.length ? `（不懂 ${r.unknown.length} 個：${r.unknown.join("、") || "無"}；遊戲本身的字不算：${r.game.join("、") || "無"}）` : "")); }
  else if (mode === "--record") { record(argv[1], argv[2], argv.slice(3)); console.log("記好了：" + argv[1]); }
  else { const e = checkAll(); e.forEach(x => console.log("  ✗ " + x)); console.log(e.length ? `禁書和看懂：${e.length} 項沒過` : "禁書和看懂：都過了"); process.exit(e.length ? 1 : 0); }
}
