// 推之前的快檢查：npm run quick（12-25）。GitHub 的測試最常擋、本機幾秒就查得出來的那些，一次同時跑完；ship 用同一份。
//   npm run quick                    先 commit 再跑：跟 main 比的那幾支只看 commit 過的
//   npm run quick -- --slow          順便印最慢的幾支；--all 不管改到什麼，清單全部跑
//   node tools/release/quick.cjs --vs-main   只跑跟 main 比的（ship 只改內容、或本機已經全跑過的時候用）
// 放什麼進來：照 GitHub 上真的沒過的紀錄挑（12-24 那天 55 個分支沒過，大多是這幾項），而且本機用不到幾秒。
//   不放整套測試、不放跑模擬的（經濟自我檢查要二十幾秒）。這裡過了不代表 GitHub 會過，GitHub 照舊全部跑。
// 這個分支改到的測試檔也一起跑（最多 12 支）；25 秒還沒跑完的就停掉，說一聲，交給 GitHub。
const fs = require("fs"), path = require("path"), { spawnSync } = require("../dev/child.cjs"), { par } = require("../dev/par.cjs");
const ROOT = path.join(__dirname, "..", ".."), TEST_MAX = 12, TEST_MS = 25000;
const PARSE = "1,3,15,18", DIFF = "4,11,14,17,22,23,24"; // 程式的規矩拆成三份同時跑：要把每支檔讀懂的、要問 git 的、剩下的；新加的規矩會自己落在「剩下的」
// 改到什麼才跑：沒寫 on 的每次都跑。只改文件、日誌的分支不用等遊戲那幾支。
//   on 要包住那支檢查會讀的檔，不要用猜的：加一支、改 on 以後跑 node tools/release/quick_reads.cjs，它會真的跑一次、列出漏的（12-25：猜的，漏了 5 支）
const GAME = /^(web|shared|functions|content)\//, CODE = /^(web|shared|functions|content|tools|test)\/|^package\.json$/, also = (a, b) => new RegExp(a.source + "|" + b.source);
// 改到劇情帳本、場景工具：會讀帳本的都跑（12-25：改了帳本，推上去 scene_tool 才紅）。名單用 node tools/release/quick_reads.cjs --who content/story/帳本.json 量，不要用猜的
//   它們也讀別的檔，改到別的時候交給 GitHub（part）
const STORY = /^content\/story\/|^tools\/content\/(scene|story)\//;
const BOOK = ["test/tools/scene_tool.test.cjs", "test/tools/story_threads.test.cjs", "test/npc/npc_check.test.cjs", "tools/content/day/week_check.cjs", "test/story/vote.test.cjs", "test/web/map.test.cjs", "test/tools/extend_check.test.cjs", "tools/check/npc_check.cjs", "test/tools/givers_check.test.cjs", "test/discord/announce.test.cjs",
  "test/tools/registry_check.test.cjs", "tools/content/day/registry_check.cjs", "tools/content/story/read_check.cjs", "tools/check/givers_check.cjs", "test/tools/story_flavor.test.cjs", "tools/content/world/canon_check.cjs", "test/tools/world_check.test.cjs", "test/tools/event_check.test.cjs", "test/tools/term_check.test.cjs", "test/web/walk_date.test.cjs", "tools/content/story/device_check.cjs"];
const BOOKS = [...BOOK.map(f => [f]), ["tools/content/story/story_board.cjs", "--strict"]].map(run => ({ run, on: STORY, part: true }));
// 改到上線的工具（這支自己也算）：會用到它們的測試（12-25：這支加了清單，推上去 sched_tools 才紅）。main_folder.test 要 7 秒，不放
const RELEASE = /^tools\/release\//, REL = ["quick", "sched_review", "tools", "ci_skip", "gh_wait", "deploy_gate", "fn_hash"].map(n => ({ run: [`test/tools/${n}.test.cjs`], on: RELEASE, part: true }));
REL.push({ run: ["test/tools/sched_tools.test.cjs"], on: also(STORY, RELEASE), part: true }); // 也讀帳本
// 改到拍賣的伺服器、規則、信箱：拍賣的測試都跑（12-25：改了寄信的編號，推上去 auction_hit 才紅）
const AUC = /^functions\/casino\/art\.js$|^shared\/casino\/(auction|art_npc)\.js$|^web\/src\/(panels\/ui_board|rooms\/visit_news|rooms\/ui_visit|rooms\/gallery\/auction_hit|fx\/hammer_3d)\.js$/;
REL.push(...["test/web/auction_hit.test.cjs", "test/casino/casino_auction.test.cjs", "test/web/visit_news.test.cjs"].map(f => ({ run: [f], on: AUC, part: true })));
// 也讀帳本，可是太慢，不放：寫幾秒、為什麼不要緊
const SLOW = {
  "test/story/week_check.test.cjs": "10 秒，試的是檢查擋不擋得住壞的例子；真的內容由 week_check.cjs 看",
  "test/tools/code_rules.test.cjs": "13 秒，同上，真的內容由 code_rules.cjs 看",
};
const CHECKS = [ // 慢的排前面，才不會最後只剩一支在跑
  { run: ["tools/check/code_rules.cjs", "--not", `${PARSE},${DIFF}`] }, { run: ["tools/check/code_rules.cjs", "--only", DIFF] }, { run: ["tools/check/code_rules.cjs", "--only", PARSE], on: CODE },
  { run: ["tools/check/check_imports.cjs"], on: GAME },
  { run: ["test/tools/cloud_check.test.cjs"], on: also(CODE, /^\.github\/workflows\//) }, // 新畫面有沒有分到份
  { run: ["tools/check/retired.cjs"] }, /* 程式、文件都看：停用的說法還寫著就擋 */ { run: ["tools/check/books_sign_check.cjs"], on: GAME },
  { run: ["tools/assets/gen_index.cjs", "--check"], on: /^web\/|^docs\/素材\// }, { run: ["test/tools/find_asset.test.cjs"], on: /^web\/|^docs\/素材\// }, // 素材索引、每張圖都有關鍵字
  { run: ["test/stock/holders_follow.test.cjs"], on: GAME }, // 存股數的新檔要登記
  { run: ["test/casino/flow_hub.test.cjs"], on: GAME }, // 錢的新來源要歸到一條線
  { run: ["tools/check/pass_sources.cjs"], on: also(GAME, /^tools\/check\/pass_gaps\.json$/) }, { run: ["tools/check/comment_swallow.cjs"], on: CODE }, { run: ["test/content/check_systems.cjs"], on: GAME },
  { run: ["test/tools/find_tool.test.cjs"], on: /^tools\/|^test\/sim\/|^package\.json$/ },
  { run: ["test/tools/ui_check.test.cjs"], on: also(CODE, /^AGENTS\.md$/) }, // 畫面清單有沒有登記
  { run: ["test/tools/ui_ink.test.cjs"], on: /^tools\/check\/ui_/, part: true }, // 舊問題清單每一件有沒有寫誰在修
  { run: ["test/npc/npc.test.cjs"], on: /^content\/npc\/|^shared\/npc\// }, // 網頁的旅客名單有沒有跟上
  { run: ["test/tools/tmp_dir.test.cjs"], on: /^test\// },
  { run: ["test/tools/undef_names.test.cjs"], on: /^(tools|functions|test)\// }, // 伺服器用到沒宣告的名字，要跑到那一行才知道
  { run: ["tools/check/repo_rules.cjs"] }, { run: ["test/tools/indexes.test.cjs"] }, // 檔案表、決定索引
  { run: ["test/tools/plan_index.test.cjs"] }, // 規劃的狀態對得上路線圖
  { run: ["test/web/holdem_item_fx.test.cjs"], on: GAME }, // 道具演出看很多支檔，改到別處也會弄紅
  { run: ["tools/check/fx_report.cjs", "--check"], on: also(GAME, /^tools\/check\/fx_report\.cjs$/) }, // 新音效要登記在 content/sound/fx_notes.json
  { run: ["tools/check/doc_shape.cjs"] }, { run: ["tools/check/index_cover.cjs"] }, { run: ["tools/check/test_list.cjs"] },
];
CHECKS.unshift(BOOKS[0]); CHECKS.push(...BOOKS.slice(1), ...REL); // scene_tool 最慢，第一個跑
// 跟 main 比的：ci.yml 裡帶 --base 的那幾支，一支都不能少（test/tools/quick.test.cjs 會對）
const VS_MAIN = ["doc_paths", "log_check", "routine_guard", "flow_docs", "log_proof"].map(n => [`tools/check/${n}.cjs`, "--base", "origin/main"]);

const git = args => { const r = spawnSync("git", ["-c", "core.quotepath=false", ...args], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26, timeout: 20000 }); return r.status === 0 ? (r.stdout || "").trim() : ""; };
const lines = t => t.split("\n").map(x => x.trim()).filter(Boolean);
// 這個分支相對 origin/main 改到哪些檔（已 commit、沒 commit、新檔都算）
const pendingFiles = () => [...new Set([...lines(git(["diff", "--name-only", git(["merge-base", "origin/main", "HEAD"]) || "origin/main"])), ...lines(git(["ls-files", "--others", "--exclude-standard"]))])];
// 這次要跑清單裡的哪幾支（純函式，測試用）：改到那支檢查自己也跑；看不出改了什麼就全部跑
const pick = files => CHECKS.filter(c => !c.on || !files.length || files.some(f => c.on.test(f) || f === c.run[0])).map(c => c.run);
// 改到的測試檔裡，要另外跑的（清單裡已經有的不重複）
const listed = new Set(CHECKS.map(c => c.run[0])), quickTests = files => files.filter(f => /^test\/.+\.test\.cjs$/.test(f) && !listed.has(f) && fs.existsSync(path.join(ROOT, f)));
// 過了也要知道的事（純函式，測試用）
const notes = ({ dirty = 0, behind = 0, dropped = 0 }) => [
  dirty ? `⚠ 還有 ${dirty} 個檔沒有 commit：跟 main 比的那 ${VS_MAIN.length} 支看不到。commit 完再跑一次` : "",
  behind ? `⚠ 落後 main ${behind} 個提交：GitHub 是併好 main 才測，檔案表、索引常常這樣才過期。先 git merge origin/main，再 node tools/content/regen.cjs` : "",
  dropped ? `⚠ 改到的測試太多，還有 ${dropped} 支沒跑，交給 GitHub` : "",
].filter(Boolean);
async function main(argv) {
  const gone = require("../dev/deps.cjs").start(ROOT); if (gone) { console.log(gone); return 1; } // 套件不在，下面只會是一串看不懂的錯
  const has = k => argv.includes(k), t = Date.now(); if (!has("--no-fetch")) git(["fetch", "-q", "origin", "main"]);
  const files = pendingFiles(), all = has("--vs-main") ? [] : quickTests(files), tests = all.slice(0, TEST_MAX);
  const list = has("--vs-main") ? [] : pick(has("--all") ? [] : files); list.splice(3, 0, ...tests); // 改到的測試最該看，插在前面，才不會排到最後被停掉
  const r = await par([...list, ...VS_MAIN], { cwd: ROOT, soft: new Set(tests), softMs: TEST_MS });
  const bad = r.filter(x => x.code !== 0), late = r.filter(x => x.late).map(x => x.file), sec = Math.round((Date.now() - t) / 1000);
  for (const x of bad) console.log(`✗ ${x.file} 沒過：\n${x.text.trim().split("\n").filter(l => !/^✓/.test(l)).join("\n")}\n`); // 過的那幾行不印
  for (const x of r) if (x.code === 0 && /log_proof/.test(x.file)) { const w = x.text.split("\n").filter(l => /^⚠/.test(l)); if (w.length) console.log(w.join("\n") + "\n"); } // 提到這次改的東西的句子：不擋，給人看
  if (has("--slow")) r.slice().sort((a, b) => b.ms - a.ms).slice(0, 8).forEach(x => console.log(`　${(x.ms / 1000).toFixed(1)} 秒　${x.file}`));
  if (late.length) console.log(`⚠ ${TEST_MS / 1000} 秒還沒跑完，停掉了，交給 GitHub：${late.join("、")}`);
  notes({ dirty: lines(git(["status", "--porcelain"])).length, behind: +git(["rev-list", "--count", "HEAD..origin/main"]) || 0, dropped: all.length - tests.length }).forEach(x => console.log(x));
  console.log(bad.length ? `✗ 快檢查 ${r.length} 項，${bad.length} 項沒過（${sec} 秒）：改好再推` : `✓ 快檢查 ${r.length} 項都過${tests.length ? `，裡面 ${tests.length} 支是這個分支改到的測試` : ""}（${sec} 秒）`);
  return bad.length ? 1 : 0;
}
module.exports = { CHECKS, SLOW, VS_MAIN, TEST_MAX, pendingFiles, pick, quickTests, notes };
if (require.main === module) main(process.argv.slice(2)).then(c => { process.exitCode = c; });
