# 給 AI 重複用的腳本

> 最後確認：2026-12-22（Claude：地下換新以後，地下的腳本和 retired 檢查對過；其他列沒有逐列確認）

翊文 11-09：

> 「有各種需要腳本加速，讓AI不用太多一步步做的地方都可以寫來重複利用」
>
> 「這個只要以後有發現可以寫來加速的，以後就自己寫，自己改腳本」

> 「自動收集各種可能多步驟但其實可以用腳本加速的地方，讓子代裡需要也可以共用這些腳本」

**發現重複的步驟，就自己寫進這裡、自己改，不用先問。子代理和每天的排程也一樣：動手前先 `npm run tool -- 關鍵字` 找現成的，做到一半覺得「這幾步下次還要再來一遍」就加一支。** 會再用到的進 repo（加測試 `test/tools/tools.test.cjs`、更新這份），只用一次的放暫存資料夾。動手前先看這裡有沒有現成的。

## 資料夾（11-20 資料夾結構第二輪）

第一層只留這份 README，新腳本放進下面的子資料夾（`npm test` 的資料夾規矩會擋）。

| 資料夾 | 放什麼 |
|---|---|
| `tools/release/` | 上線和部署：ship、merge_main、merge_rows（路線圖兩邊的行都留）、deploy_gate、stuck_rerun（測試卡住逾時自動重跑一次）、bump_version、changed_files、gh_lib、wf_run、issue、copy_shared、art_data（登記過的畫）、fn_hash |
| `tools/check/` | 檢查和報表：holdem_full（德州手機坐滿六個人量誰蓋到誰，ui_reach_mid 會用）、check_imports、secret_seed（伺服器的亂數種子要走共用的一支）、ui_scale（間距、圓角、按鈕高度的尺度，code_rules 第 25 條用；要改值改這支）、undef_names（工具、伺服器用到沒宣告的名字）、repo_rules、test_list（測試檔都要登記進 run_all；開頭說 npm test 會擋的檢查，run_all 要真的跑它）、real_check（用真資料跑伺服器：固定動作 real-check，資料只在 GitHub 那台機器上）、log_*、actions_health、econ_*、books_sign_check、fx_report、fx_source、snd_check、npc_check、world_check、world_health、doc_paths（引用的文件路徑要存在）、doc_nums（文件的數字跟程式一樣）、comment_swallow（行尾註解吃掉後面的程式） |
| `tools/content/` | 每天排程和內容（12-05 起分子資料夾：`day/` 每天排程和內容檢查、`world/` 世界經濟、`discord/` 發文和公告排程、`notice/` 館方公告、`pack/` 打包成 shared 的資料、`stock/` 股價抓取；第一層留 new_doc、regen、file_index、decision_renumber（決定撞號，上線時自動換下一號）、decision_index）：day_*、week_check、choice_check、term_check、tic_check、scene_day、book_web、player_text、weekly_board、notice*、*_pack、new_doc、ledger、repeat_check（同一句一週最多三天）、world_check（世界擴展準則：定案事實原句、帳本的規則編號、階梯、方向）、registry_check（故事設定追蹤表 content/story/registry.json：登記了沒出現、到期沒收、沒登記的 3 位數字；`--report` 印每個設定出現在哪幾天）、world_* 內容工具、Discord 發文（say、announce、discord_*）、股價抓取發布 |
| `tools/assets/` | 素材：black_to_alpha（黑底轉透明）、build_panel_kits（九宮格）、cellar_layers／cellar_papers（地下地板和紙）、cut_sheet／cut_frames（切圖）、make_tile（無縫磚）、map_assets（地圖）、trailer/audio_mix 和 cdp（預告片）、flat_prompts、svg_preview、sfx_add、lobby_cellar（大廳地圖地下那一格）、got_medals（結果卡的小銅章） |
| `tools/dev/` | 開發和實測：12-05 起分三組子資料夾 `qa/`（qa_*）、`emu/`（emu_*、emulators、local_game）、`shot/`（shot*）；其他留第一層：who_runs（誰在用電腦、開著哪些本機網頁；`npm run who -- --close 5497` 關掉自己開的）、web_idle（本機網頁沒人用 30 分鐘自己關、說得出是哪個資料夾開的；vite.config.js 掛著）、team（誰在做什麼、會不會撞檔）、nearby（這台電腦上誰正在改哪裡，team、wt、cloud、ship 會叫）、sign（自動署名：人、session、模型）、heavy（低優先、排隊）、browser_watch（看著測試瀏覽器，開它的程式死了就收掉；child.cjs 會自己開）、perf_idle、wt_clean、main_folder（把主資料夾拉到最新，ship 和 wt 共用）、handoff_tidy、clean_stale（搬家前的舊檔，ship 會跑）、new_worktree、deps（套件在不在、副本裡擋 `npm ci`；quick、ship 一開始叫）、owners（這塊是誰負責的；wt 和 log_proof 會問）、now、edit_lib、apply_edits、tune、move_paths（搬檔改名，順便改所有引用）、rename_names（改檔名，連只寫檔名的引用一起改，歷史不改，寫進 docs/規則/改名對照.md）、split_doc（大文件照段落拆，原檔留當索引） |
| `tools/check/fail_report.cjs` | `npm run fail:check`：每日排程看「自動流程失敗通報」、留言回報（12-06） |
| `tools/check/daily_browser.cjs` | 每天在 main 跑一次瀏覽器檢查（`browser-daily.yml` 叫），兩次都沒過才通報；`node tools/check/daily_browser.cjs history` 看哪個畫面不穩 |
| `tools/fb/` | 正式 Firebase 的固定動作：fb_run、fb_task、cellar_status（新的地下大家走到哪、九頂帽子和借佩佩各幾人，只印人數）、more_lines（拍賣場數、每一支美股、拚經濟的卡怎麼印）、fn_latency（fn-latency 量冷啟動的算法）、fxa_audit（外資帳戶對帳的算法，fb_task 的 fxa-audit、每天定時的 daily-audit 用）、fx_status（外匯每分鐘的匯率有幾分鐘沒新報價，stock-status 印的那一段）、fn_watch（伺服器錯誤巡查：部署完和每 15 分鐘看有沒有新的 ERROR，有就寫進 issue「自動流程失敗通報」；fn-watch.yml 叫）、art_backfill（補館藏名冊，fb_task 的 art-backfill 用，不填 write 只看）、auction_unlock（退版前退公開拍賣鎖住的籌碼，fb_task 的 auction-unlock 用，不填 write 只看） |

模擬和回測腳本（*_sim.cjs、*_backtest.cjs）搬到 `test/sim/`。

| 要做什麼 | 指令 |
|---|---|
| 上線：commit → 併 main → 快檢查（`npm run quick` 同一份）→ 推 → 開 PR → 等 CI（整套測試和打包在這裡跑；本機全跑加 `--full`）→ 合併 → 等部署（被後一次取消就改等後一次）→ 回到 main 拉最新 | `npm run ship -- --title "標題" --body "內容"`（放背景跑；`--no-merge` 不合併；沒給 `--body` 就拿新加的維護日誌兩段；`--say-now "文字"` 或 `--say-now-file 檔案` 部署成功後馬上發 Discord（只給大更新，多行一定用檔案；平常只加館方公告，每天 18:17 合併發）；`--after-deploy "指令"` 部署後再跑一條；改了 web／shared／functions 沒加公告會警告，不用公告的（含介面優化、動畫、小錯）加 `--no-notice`；在 worktree 裡不切回 main） |
| 公告從遊戲以外的機器發：小程式（預覽、發送、更正、撤回、看狀態、定時）和假的接收端（`docs/操作/公告從Homelab發.md`） | `node tools/content/discord/announce_remote.cjs 看狀態`；試用：`node tools/content/discord/announce_receiver.cjs --key-file 假鑰匙.txt` |
| **發 Discord**：發一則手動公告，等到成功或失敗 | `npm run say -- "文字"`（`--file 檔案`、`--dry` 只印；擋空的、太長、@ 人） |
| **加館方公告**（寫成 `content/notices/<id>.json`，一則一個檔，不會撞） | `npm run notice -- --area 賭場 --level 一般 --title "標題" "第壹句" "第二句"`（`--level` 一定要寫：主打、搬家、一般（決定 0286）；主打要加 `--miss "不知道的人少玩到什麼"`；介面小改、動畫不加公告，上線用 `ship --no-notice`。area 要是 NOTICE_AREAS 其中一個；`--id`、`--section`、`--importance`、`--expire`、`--dry`，看 tools/content/notice/notice.cjs 開頭） |
| **經濟三支**：價格總表（玩家看得到的價格和上限，名字、值、路徑）；寫死金額掃描（文字裡的「1,000 萬」跟 NUM 對不上的，列檔名:行；白名單 `tools/check/econ_scan_allow.json`）；正式站帳面一鍵拿（按固定動作 econ-status → 存 log → 餵 `econ_check --ledger`，只讀，AI 自己跑（決定 0158），要加 `--yes`） | `npm run econ:prices [-- --md]`；`npm run econ:scan [-- --all --strict]`；`npm run econ:status -- --yes` |
| 館方投資策略回測（真實日線 5 年，比較追高、平均買、跌深加碼等） | `node test/sim/bank/invest_backtest.cjs --fetch` 抓資料，再 `node test/sim/bank/invest_backtest.cjs [交易日數]`（決定 0099） |
| **`npm run tune`（調數值的總入口，決定 0089）**：一張清單改好幾處（`NUM.路徑=值`、`unit:id.欄位=值`、`npc:id.欄位=值`，或 `--file 清單.txt`），自己找到檔案（config.js 用 acorn 只換那個值）、改完自動跑 world:check、econ:check、相關測試，再模擬 30 天（景氣 0 和 −1）印「改之前 → 改之後」；任何一項沒過就還原，`--dry` 只看不留。**以後改數字一律用它** | 要改 NUM、單位、NPC 的數字時（`tools/dev/tune.cjs`） |
| **`npm run world:event`（排程填世界事件，決定 0092）**：`san`／`unrest`／`mood` 三種（某位 NPC 那天的理智 ±、某集團的集體不安 ±、那天展廳氣氛 ±）寫進 week.json，寫之前先過 week_check 的規則，寫完重新打包 `shared/world/events.js`；`list`、`clear`、`--dry` | 排程要放劇情事件的時候（只放數字和 id，理由寫在帳本；`tools/content/world/world_event.cjs`、`tools/content/pack/world_events_pack.cjs`） |
| **世界經濟八支**（決定 0086；加 `world:budget` 集團預算總表、`world:sim` 改數字前跑預覽（`--scan` 景氣 −1／0／+1 各跑 30、90 天；也印錢包、NPC 理智）、`world:health` 各集團的健康值和狀態（離緊縮、裁員還差幾週）、`world:news` 世界市場新聞寫進 market（`draft` 從集團換狀態產生草稿）、`world:card` 拚經濟的政策卡寫進 policy（`add／check／list／clear`，排程說明一之十之三）；正式站用固定動作 `world-status`）：`npm run world:check`（名單檢查：單位的樹、兩層加總、股票只掛一處、NPC 的隸屬）；`world:unit -- list --tree／add／set／move`（加、改、掛單位）；`world:npc -- assign／list／orphans`（NPC 的隸屬）；`world:gdp -- --quarter … --yoy … --published …`（台灣 GDP 數字寫進 content/world/economy.json，不倒退、自動推近四季）。都有 `--dry`，寫之前會檢查，只改 repo 的檔案 | 加單位、掛 NPC、更新 GDP 時用；排程更新 GDP 也用 `world:gdp`，不手改 JSON（`tools/content/world/world_*.cjs`、`tools/check/world_*.cjs`） |
| 開本機測試環境：模擬器、規則、網頁 | `npm run local -- --set 8 --port 5288`（放背景跑；`--stop` 關掉；測試請換到還沒開的 `--set`，不然會測到別的分支） |
| 測限時活動：把一場移到 90 秒後開始 | `npm run local -- --event-now double11`（測完 `git checkout` 還原，不要 commit） |
| **放著不動還有沒有動畫一直在跑（手機會燙）**：賭場不准有；被賭場、公佈欄、信箱蓋住的大廳要停；其他廳只列出來 | `npm run cloud -- ui --screens 放著不動`、`放著不動:全部`；要比省多少，在這台用顯示卡量：`node tools/check/idle_anim.cjs --look --only 手機 --url http://localhost:5871`（改以前、改以後各開一個網頁） |
| **每間房整頁重做一次卡多久**：組畫面、排版幾毫秒，收藏 200 隻，手機照慢 4 倍算；`--css` 加一段樣式再量一次 | `npm run cloud -- ui --screens 重畫時間:全部`（工具 `tools/check/redraw_cost.cjs`） |
| **誰都沒有在用的函式、常數**：收掉一套舊的東西以前先查。從網頁和伺服器的入口一路走，走不到的列出來，寫是沒有人叫、還是只剩測試在叫 | `node tools/dev/who_calls.cjs shared/資料夾`（或檔案、名字；`--why` 印還在用的是從哪裡走到的） |
| **誰提到它**（反向連結現查，不要手寫在文件裡）：改規則、換決定、搬函式以前，看誰會受影響 | `npm run links -- 檔案｜決定編號｜名字｜NUM.a.b`（`tools/dev/who_links.cjs`）；`npm run tune` 改完會自己印 |
| **這件事做過沒**：路線圖有沒有很像的一行、最近的日誌有沒有做過（`npm run wt`、`doc:new` 會自己印；日誌做完、那行沒動，合併前擋） | `node tools/dev/road_match.cjs "要做什麼"` |
| **路線圖今天該看哪幾行**：等著的行到期了沒（`npm run team`、`npm run wt`、`ship` 會自己印；沒寫哪天看、一行超過 220 字，`npm test` 擋） | `node tools/dev/road_due.cjs`，看那天的加日期 |
| **讀路線圖只有這一支**：`docs/未來更新.md` 加各組的 `docs/進度/<組>.md`，回傳每一項在哪個檔、第幾行、誰的、等什麼；別的工具都用它。`--move <組>` 把一組的行搬過去（逐行對，對不起來就不寫）。一項只能在一份：重複的、搬走又被舊分支帶回來的，`npm test` 擋 | `node tools/dev/road_read.cjs` |
| **改了程式，哪幾份文件還寫著舊的**：設定改了數字、匯出名字改了，列出提到它、這個分支沒改也沒交代的句子（數字的合併前擋，名字的只提醒）。對文件從 `--since 日期` 開始 | `node tools/check/doc_gap.cjs` |
| **文件的數字**：寫在 `NUM.名字` 旁邊的數字跟程式一樣、`npm run wt` 的例子收得下 | `node tools/check/doc_nums.cjs` |
| **規劃做到哪**：狀態只寫在規劃開頭一行，索引自動填；寫「還沒做」的要在 `docs/未來更新.md` 找得到（npm test 會擋） | `node tools/content/plan_index.cjs` |
| 寫日誌、決定：時間、版本、號碼、索引都自動；寫決定要交代 `outdated`（哪些說法不能再出現），操作、規則文件還寫著就擋 | `npm run doc:new -- spec.json`（格式看 `tools/content/new_doc.cjs` 開頭。原因寫 `why`，不加引號；翊文或 Yuga 的原話才放 `said`，會加引號，一字不改） |
| 日誌標題寫錯：很接近的改成範本的寫法，「還沒做、要注意」「給下一個人」漏了補「- 沒有」；只動這個分支的日誌 | `npm run log:fix`（`ship` 跑測試前會先跑，格式還是不對就先停，11-22） |
| **畫面重做完，把舊樣式拿掉**：給 class 名字（結尾 `*` 是開頭一樣的都算），先 `--dry` 看清單；程式還在用的它不刪 | `node tools/dev/css_drop.cjs --class 舊名-*,另一個 --keep 例外 --dry` |
| 一次改很多檔：找不到或不只一處會丟錯 | `require("./tools/dev/edit_lib.cjs")` 的 `editor` |
| **改很多處文字（首選）**：寫純文字計畫檔，反引號、`$`、引號都不用跳脫；有一處對不上就一個檔都不寫 | `npm run edits -- 計畫檔`（格式在 `tools/dev/apply_edits.cjs` 開頭，`--check` 只檢查） |
| 一張好幾格的綠底素材切成一條（怪物姿勢、特效、圖示） | `~/anaconda3/python.exe tools/assets/cut_frames.py 原圖 輸出.webp --rows 6 [--cell 200]`（`--rows 4,3` 每排幾格；用法在檔案開頭） |
| **預告片**（翊文 11-22）：照遊戲畫面 → 逐格畫 → 兩種配樂（原創合成、web/public/sfx 素材）合成 mp4，放 `docs/素材/預告片/` | 先開 dev server（port 5391），`node tools/assets/trailer/shots.cjs`；關掉 dev server 再 `node tools/assets/trailer/render.cjs`（`--stills 2,13,54` 只畫幾格看、`--skip-frames` 只重做配樂、`--serve` 自己用瀏覽器看）。分鏡和秒數在 `docs/素材/預告片/分鏡.md` |
| 給翊文生素材：Prompt 做成網頁，每張有參考圖、「複製參考圖」「複製 Prompt」兩顆鈕 | `node tools/assets/flat_prompts.cjs --src 清單.md --out 網頁.html`（清單可以寫自己的參考圖；沒播的劇情放 `.claude/`）。不寫就是 `docs/素材/地下室素材Prompt.html`（從 `docs/素材/地下室素材清單.md` 產生，不要手改） |
| 開工作資料夾、接好依賴（同時做好幾件事、子代理一人一個） | `npm run wt -- --name 名字 --branch claude/主題 --road "要做什麼"`（`--remove` 收掉）。`--road` 會先寫進 `docs/未來更新.md`，沒寫不給開。主資料夾太舊會順便更新，不能更新的提醒一句。放在工作副本資料夾：主資料夾叫 `main` 時是它旁邊的 `wt\`，不然是 `.claude\worktrees\`；合併以後 `wt_clean` 會自己收（下次有人開副本、或 `ship` 上線時；6 小時內動過的先不收）。副本裡不要跑 `npm ci`：`node_modules` 是連到主資料夾的捷徑，會清空主資料夾的套件（放了 `.npmrc` 擋著，在裡面 `npm ci`、`npm install` 只演不做；要加新套件用 `npm install 套件名 --no-dry-run`）。哪些分支和副本會自動收、刪錯怎麼救，看 `docs/操作/GitHub流程和金鑰.md` 第六節。現在有哪些可以收、哪些放很久沒併（這台電腦的、GitHub 上的）：`node tools/dev/wt_clean.cjs`（只看不刪）。要放別的地方才用 `--dir 路徑`（那種不會自己收）。只是要看別組的分支（照圖、開本機網頁）：`npm run wt -- --look 分支`，固定開在 `review`，看完 `--name review --remove`；用完的自動收（`.claude/` 裡的暫存檔先搬到 `to_delete/`） |
| 整理 session 交接信箱 `.claude/交接/`（不進 git；12-11 翊文：「很亂」） | `npm run handoff:tidy` 列清單，`-- --do` 搬到 `to_delete/交接/`（7 天沒動的；交接資料夾放了 `自動搬.txt` 以後，`npm run wt` 順便搬），`-- --now 名字` 做完馬上搬，`-- --find 名字` 找檔。素材原檔、玩家回報、劇情、repo 或記憶提到的不搬 |
| 按 GitHub 的手動流程，只認新的那一次、照結束碼回報 | `npm run wf -- discord-log.yml -f hours=2 --grep "^2026-"`（多行文字用 `--file 名字=檔案`） |
| 看、改模擬器的資料（莊家破產、隱身、次數歸零） | `npm run emu:doc -- --set 8 data casinoHouse/main bankroll=-500000` |
| Yuga Bot 每個指令花多久（正式環境的真實紀錄） | `npm run wf -- discord-log.yml -f hours=2 --grep "^2026-\|^=="` |
| 併 main：公告、日誌索引、測試清單、路線圖（兩邊的行都留，做完刪掉的不帶回來）的衝突自動解 | `npm run merge:main`（`ship` 也會用） |
| 不開瀏覽器，直接用某人身分叫模擬器的 Functions（登入跟網頁一樣，同名字同一個人；共用零件 `emu_lib.cjs`） | `npm run emu:call -- --set 8 --user 小明 casino '{"act":"peek"}'` |
| **一個指令備好測試帳號**：登入、建 members、放挑戰存檔（N 隻佩佩）、建錢包文件 | `npm run qa:user -- --set 7 --nick 聊乙 --pepes 12`（`--no-save`、`--no-wallet`） |
| **交代人互動測試**：把熟識度改成指定級、算今天誰有臨時拜託（找剛好有拜託的帳號） | `npm run qa:giver -- --set 7 --nick 聊乙 --lv clerk=1,scale=2 --offers`；`npm run qa:giver -- --offers --uid <uid>` |
| **瀏覽器 console 的 `window.__qa`**（只有開發版）：進房間、換帳號、叫伺服器、撥前端日期 | `await __qa.enter("銀行")`；`__qa.as("聊乙")`；`await __qa.casino({act:"giver",op:"info"})`；`__qa.date(1)`（`web/src/core/qa_hooks.js`） |
| **德州／牌桌守恆快照**：錢包＋桌上（扣旅客）＋莊家＋已知世界＋預算＋館＋政府，每手對 `--base` 看差是不是 0 | `npm run qa:holdem -- --set 7 --pid <牌桌號碼> --base <第壹次的 total>` |
| **兩個帳號在網頁上打完一輪德州**，每一步照一張圖（要真的顯示卡，在自己的電腦跑） | `npm run qa:holdem-web -- --set 8 --url http://localhost:5520 --size 1366x650 --out 資料夾` |
| **德州離桌馬上再開**，桌子會不會是假的（網頁：上一列加 `--reopen`；只測伺服器用這支） | `node tools/dev/qa/qa_holdem_reopen.cjs --set 8`；同一個動作送兩次會不會做兩次：加 `--twice` |
| **跟單實測**（決定 0169）：假造今天的美股盤中價、叫一次每分鐘的跟單排程 `copyRun`、看帶單和跟單帳戶、查帳（`casBookGap`）。模擬器沒有行情也不跑排程 | `npm run qa:copy -- --set 6 market redclaw=1.2`；`run --full`；`show 帶單甲 跟單乙`；`book --save`／`book` |
| **外匯實測**（決定 0171）：假造匯率歷史、推進下一分鐘的新價（或這分鐘抓不到）、真的去 CNBC 抓一次、看錢包裡的排隊單／掛單／部位。模擬器不跑抓價排程 | `npm run qa:fx -- --set 6 seed`；`tick USDTWD=32.6`（`--n 3`、`--gap`）；`real`；`show 甲 乙` |
| **一整串模擬器實測寫成情境檔**：同一個行程裡叫賭場／跟單、備帳號、推匯率和美股行情、跑跟單排程、查帳（比每步一次 `npm run` 快很多）。有假時鐘 `q.clock("2026-12-07 10:00")`，換日、週末、跳空不用等；台股美股假行情 `q.market`、留倉掃描 `q.holdRun()` | `npm run qa:run -- --set 6 .claude/scratch/情境.cjs`（寫法看 `tools/dev/qa/qa_run.cjs` 開頭） |
| 改了 `shared/`、`functions/`：整套重開（開之前先載一次 functions，語法錯馬上報行號） | `npm run local -- --set 6 --port 5396 --restart` |
| 看哪幾套本機模擬器有人在用、是誰開的 | `npm run local -- --list` |
| **賭場、銀行不用登入就能看**（假伺服器 `web/src/core/mock_net.js`，網址 `#casino:餐車`、`#bank:財報`；`ui:check` 也用它）；重錄假資料、比對形狀跟不跟得上伺服器 | `npm run mock:record -- --set 6`（`--check` 只比對） |
| 用假的 Discord 簽名打模擬器的 `discordBot`，走完綁定、加入、獎勵、各個指令、整手 21 點（按鈕、seq、別人的按鈕）、遊戲和 Discord 接續、次數共用、存檔、outbox（冷卻、失敗、沒 token）（不連真的 Discord，模擬器的 Function 把「會發的訊息」寫進 `discordTestSent`） | 先 `npm run local -- --set 5 --port 5285`（背景），再 `node tools/content/discord/discord_fake.cjs --set 5`（`--show` 印幾則回覆看長相）；單打一個指令：`--cmd 'pepe-莊家' --user 12345`（Git Bash 不要寫開頭的 /）。**改了 `shared/` 或 `functions/` 要重開模擬器**（規則是開的時候才複製進去的） |
| 把 `/pepe-…` 指令註冊到 Discord 伺服器 | `node tools/content/discord/discord_commands.cjs --print`（只印）；真的註冊要 `DISCORD_BOT_TOKEN`、`DISCORD_APPLICATION_ID`、`DISCORD_GUILD_ID`，或在 GitHub 按「註冊 Discord 斜線指令」（`discord-commands.yml`，只能手動） |
| **找現成的圖**（翊文 12-22）：搜圖裡看得到什麼；或做一頁看得到圖的圖庫 | `npm run asset -- 傘`、`npm run asset -- --page`（find_asset.cjs）→ `.claude/素材圖庫.html` |
| **用眼睛看今天新畫的 `svg`**：一天或整週的畫排成一張 PNG（太暗、跑版、看不出是什麼，這裡看得出來），再用 Read 打開看 | `npm run svg -- content/weeks/2026-W46/d2.json`（給資料夾就是整週；`--out x.png`；無頭 Chrome 截不到或找不到時改用 Playwright，`SVG_PW=1` 直接走 Playwright；都沒有才只印 HTML） |
| **劇情帳本只看今天用得到的、一次改一個欄位**（帳本 很大，不用整份讀、整份重寫） | `npm run ledger -- today`；`get／keys／set／push <路徑> [值]`（路徑用點，陣列可用 id，例 `foreshadow.f-page.closed`） |
| **找現成的工具**（寫新的以前一定要先找；從每支的檔頭說明、指令名、這份清單找） | `npm run tool -- 排隊`；`--like 檔案` 看跟哪幾支最像；`--all` 全部列出來（`tools/dev/find_tool.cjs`） |
| **把畫面照成 PNG**（電腦、手機、好幾種大小一次照完；可以先按幾下再照、照整頁、每種大小量一個數字） | 先開 dev server，再 `npm run shot -- "http://localhost:5287/#lobby"`（預設照規定要看的四種；`--size p375,d1366` 或 `all`、`--out 資料夾`、`--js`、`--measure`、`--full`），用 Read 打開 PNG 看。程式 `tools/dev/shot/shot.cjs`；量底部狀態列放不放得下：`--measure tools/dev/shot/measure_status.js` |
| **重排畫面以後，對一遍有沒有漏字**（舊的、新的兩個網址，畫面上的字逐條對，列出少了哪些） | `npm run shot:words -- "舊的網址" "新的網址" --in .cas-body --size d1366,p375` |
| **登入後的畫面照成 PNG**（賭場每一頁、銀行、展廳…；先用 `emu:call` 建帳號、`emu:doc` 給籌碼，最後才照；說明在 `docs/操作/本機模擬器實測.md`） | `node tools/dev/shot/shot_login.cjs --url http://localhost:5393 --user 賭場甲 --room 賭場 --tab 精品部 --size 375x740 --out a.png`（`--mode 新參觀者`、`--size 1366x768`） |
| **平板直拿有沒有換成手機的排法、換不換得回來**（直拿、放大、打字、平板橫著拿、分割畫面、手機、電腦各走一次） | `node tools/check/tablet_view.cjs --url http://localhost:5501`（先開網頁） |
| **要登入、玩到一半才看得到的畫面，`ui_reach.cjs` 的 `SIZES` 每種大小真的點**（先開模擬器、備帳號；做法看 `docs/操作/本機模擬器實測.md` 5.5） | `node tools/check/ui_reach_mid.cjs --port 5393 --only 賭場,銀行`；共用的量法在 `ui_reach_live.cjs`；地下走到一半的 `crate_party.cjs --case reach` |
| 畫的買賣走一遍：館方拍賣從出價到收標、架上搶同一幅、旅客喊價和拿出來拍、滿 14 天再開一場、會核對名冊時買到賣回；看錢的總數、畫、名冊、信（只叫模擬器的伺服器，不開瀏覽器） | `node tools/check/auction_walk.cjs --set 7`；雲端：`npm run cloud -- mid --screens 拍賣` |
| 量某個畫面放著不動時瀏覽器有多忙（重畫幾次、幾毫秒、顯示卡用掉幾 %；改前改後比效能）。自己的工具要量顯示卡，用 `tools/dev/gpu_use.cjs` 的 `meter` | `node tools/dev/perf_idle.cjs "http://localhost:5287/?x=1#lobby" --size 1920x1080 --secs 10`；加 `--top 15` 列出最吃 CPU 的函式，加 `--js "…"` 先在頁面跑一段（例如停掉動畫比較），加 `--after "…"` 量完印出頁面上的值 |
| 量立體的牌桌、骰子、手作坊的帽子打開時，平面的會不會先閃一下、時間花在哪 | `node tools/dev/perf_gl.cjs 21點`（或 `賽跑`：連跑 60 秒看順不順、`骰子`、`自動骰`、`帽子`；`--cold` 是一進館就打開） |
| 量賽馬跑的時候卡不卡，分開寫「掉幀」和「停著等伺服器」 | `node tools/dev/perf_race.cjs --lag 0.2,1.5,3 --list`（假伺服器回得慢幾秒；`perf_race` 一次約 40 秒）；隨機賽道跑一整場、量平均幾格和三角形：加 `--course 7x105 --size 375x740 --sec 75`；再加 `--why`，最久的幾格會寫瀏覽器在忙什麼、停在哪支函式（錄的時候會變慢，秒數只能看比例） |
| 離開地下的立體棋盤會不會卡住、記憶體有沒有一直漲；卡住就印現場 | `node tools/dev/board_leave.cjs --mode app`（跟玩家一樣在同一頁進出）；`--mode nav` 每次換網頁；`--mode check --screens a,b --sizes phone,desktop` 照版面檢查的順序；Homelab-testbed 用內顯加 `--igpu` |
| 自己寫的檢查卡住時，印出哪支程序在忙、程式停在哪一行 | `require("../dev/stuck_scene.cjs")`：`within(指令, 毫秒)` 等不到回 `late`，`autopsy(B, 哪一步)` 印現場 |
| **賽馬改伺服器或改畫面的催，好幾個人同時在場會不會卡**（開不開得出名次、帳對不對、交易鎖逾時幾行） | 先 `npm run local -- --set 3 --port 5393`（背景），再 `node tools/dev/race_load.cjs --set 3 --port 5393 --repeat 2`（2 個畫面＋6 個只叫 Functions 的帳號、每輪 3 場，約 8 分鐘） |
| **單人 21 點連按「要牌」會不會卡**：最慢的幾格在忙什麼（哪個函式、顯示卡在做什麼）。用假牌局，每次發一樣的牌 | `npm run qa:bj-lag -- --url http://localhost:5520`（`--size 375x740 --slow 4` 像手機、`--cold` 一進遊戲就衝進賭場、`--gpu` 看顯示卡） |
| 布包和裡面東西的小圖，照立體的樣子拍（改了造型就重拍；先開 dev server） | `node tools/dev/shot/things_shot.cjs 5399` |
| 立體的小東西算成去背的圖（例如展廳的寶箱展台；加一樣東西寫在 props.page.js） | `npm run dev` 開著，`node tools/dev/shot/props_bake.cjs 埠` |
| 四個雕花角拼成整個畫框、換三種金屬色 | `python tools/assets/orn_frame.py` |
| 立體材料的花紋和反光存成圖（改花紋、升級 three.js 就重跑） | `node tools/dev/shot/mats_bake.cjs` |
| 立體材料的樣本圖（加了材料、調了材料就重照） | `npm run dev` 開著，`node tools/dev/shot/mats_sheet.cjs`，存成 `docs/素材/立體材質.webp` |
| 德州桌上道具的圖（改了造型就重拍） | `node tools/dev/shot/props_bake.cjs --page desk.models.js` |
| **QA：給模擬器裡的玩家放佩佩、放招領單、算餐車期望值**（做回歸測試用，清單在 `docs/操作/測試清單.md`） | `node tools/dev/qa/qa_seed_save.cjs --set 3 --nick 小明 --pepes 14`；`node tools/dev/qa/qa_lost_card.cjs --set 3 --owner <uid> [--n 2]`；`node tools/dev/qa/qa_casino_ev.cjs 400000` |
| 看某個時間 Discord 會發什麼（不會真的發） | `npm run announce:preview -- "2026-11-10 08:30"` |
| **按 Firebase 固定動作、存結果、跟上次比**（改正式資料的前後對照；會寫東西的要翊文要求） | `npm run fb -- house-ledger --save W4前`、`--diff W4前`；`--show 名字` 不按只看。查錯：`npm run fb -- fn-errors`；量大小：`house-size`。整份在 `docs/操作/伺服器除錯.md`。排隊超過 10 分鐘還沒開始會自己取消、重按一次（`gh_lib` 的 `dispatch`） |
| **排程檢視（11-22）**：`ledger -- today` 延伸世界排最前、謎／新聞線／揭露只印標題（`--full` 才全文）；`day:plan -- --week --next` 看下一週；`day:plan` 底下多印延伸世界（四問、extend.items、collect）；`day:check --strict` 查今天排到的四問真的放了；ship 失敗印可貼進 issue 的報告；早上 06:07～11:52 每 15 分鐘 `tools/check/schedule_health.cjs` 看今天的 dN.json 有沒有放（`.github/workflows/schedule-health.yml`） | `npm run ledger -- today [--full]`、`node tools/check/schedule_health.cjs` |
| **測試檔不准把測試寫在 `process.exit` 後面**（`npm test` 會跑） | `node tools/check/test_exit.cjs` |
| **館友證的來源檢查**（登記表 `shared/social/pass_sources.js`、白名單 `tools/check/pass_gaps.json`；新增存檔欄位或玩家拿得到的東西要登記；`npm test` 會跑） | `npm run pass:check` |
| **程式的規矩**（shared/ 純函式、無限動畫白名單、`.replace(字串, 字串)`、新加的畫面文字用一、改名對照；`npm test` 會跑；改規矩或白名單看 `tools/check/code_rules.cjs` 開頭） | `npm run code:check [-- --base origin/main --only 1,4]`（第 4 項只看跟 base 比新加的行；沒給 base 就用 origin/main 和 HEAD 的共同祖先） |
| **畫面版面檢查（改了畫面，上線前一定要跑）**：自己起 dev server、無頭瀏覽器開主要畫面（`#畫面` 假資料，自動靜音），手機 375×740 和電腦 1440×960；報超出視窗、按鈕被切、字變直排等。要登入的畫面跳過。要瀏覽器，不在 `npm test`。舊問題列在 `tools/check/ui_check_known.json`，不擋 | `npm run ui:check [-- --screens lobby,today --sizes phone --shots 資料夾 --url http://localhost:5173]`（`tools/check/ui_check.cjs`；有新問題 exit 1；`--all` 連舊問題也印；畫面清單是檔案開頭的 SCREENS，新房間、新頁籤沒列 `npm test` 會擋） |
| **真的去點（改了畫面，上線前一定要跑）**：16 種視窗大小，每個能按的東西點五個點（p360 另外量手指滑不滑得動：`ui_swipe.cjs`；館友證在兩種手機大小量換頁有沒有從開頭看起：`ui_turn.cjs`）；報點不到（誰擋住）、突出去、一打開就被浮鈕壓到、字被蓋住、字疊字、字太淡（`ui_ink.cjs`，用截圖算）、捲不到、太小、兩層捲、整頁左右跑。玩到一半的狀態（輪到我、確認窗、邀請卡）也會量，要加新的寫在 `ui_states.cjs`。開網頁都帶 `?taskbar`：每個有任務的廳固定出一條「這裡有任務」的範例，不用等今天剛好排到（新的廳有了任務，`test/web/taskbar_sample.test.cjs` 會提醒加進來）。名詞和做法在 `docs/規則/介面開發問題筆記.md`。全部約 11 分鐘，只看改到的不用一分鐘；邊改邊量加 `--fast`（不重開網頁，直接換大小）；加 `--shots 資料夾` 有問題的一件照一張。**圖還沒載完時字看不看得到**：加 `--no-images`，把圖擋掉、只印看不清楚的字（12-25，不擋上線）。舊問題和誰在修列在 `tools/check/ui_reach_known.json`，不擋，修好就刪 | `npm run ui:reach -- --screens crate,crate:pick --sizes p360,d1366`（`tools/check/ui_reach.cjs`） |
| **手機手指往上推，捲不捲得動**、按住有沒有反應（模擬手指，印出哪個框捲了多少） | `node tools/check/touch_scroll.cjs --screen pillow --at ".pl-stage"` |
| 手作坊說明卡的立體帽子一張照完：每頂平常的樣子、發動的動作四個時間點 | `npm run shot -- "http://localhost:5173/?hs=0-14#workshop:hats" --size 1400x1000 --js tools/dev/shot/hat_sheet.page.js` |
| 量每頂帽子的平面圖實際多大（加新帽子、改畫法要重跑） | `npm run heavy -- run node tools/assets/hat_fit.cjs` |
| **立體動畫（three.js）拍照**：每一種照幾個時間點，看有沒有演、演完收乾淨（開著「減少動態」跑，照演）。改了 `web/src/fx/*_3d.js` 就跑。速度不能用這支量（GitHub 沒有顯示卡）。每開一次網頁都用新的瀏覽器、限時 180 秒；`--same` 是同一個瀏覽器、只記錄不擋（每天那份「換頁卡不卡」） | `npm run cloud -- ui --screens 立體動畫:展廳亮燈 --photos 資料夾`，全部就寫 `立體動畫`（`tools/check/fx_shot.cjs`；加一種在 `CASES` 加一行）。全部跑時拆成幾份（`cloud_check.cjs` 的 `FX_PARTS`），某份超過 10 分鐘就加一份 |
| 裝置開著「減少動態」時，賽馬和拆布包照樣演、演得完、按鈕不卡住 | `npm run cloud -- ui --screens 減少動態 --photos 資料夾`（`tools/check/motion_walk.cjs`） |
| **書拉著翻**：真的拉一遍（翻過去、彈回、甩、選字、捲頁、取消、讀完只算一次、左右兩頁、拉寬拉窄停在同一頁、收乾淨、沒有顯示卡）。改了書的翻頁就跑 | `npm run cloud -- ui --screens 圖書館:拉著翻 --photos 資料夾`（`tools/check/page_drag.cjs`；本機量快慢加 `--slow 4`） |
| **籌碼怎麼掉，先算好存成數字**：用物理套件算六種掉法，寫進 `web/src/rooms/casino/casino_chip_fall.js`，遊戲只照著播。想換重力、高度才跑；套件要另外裝，不進 package.json | `node tools/dev/chip_fall_bake.cjs`（怎麼裝看檔頭） |
| 有檔案沒載到時玩家看到什麼：打包版一次擋一個檔，看「重新整理」看不看得到、按不按得到、檔案回來後開不開得了館；也看網路很慢、後來才載的沒載到 | `npm run cloud -- ui --screens 檔案沒載到 --photos 資料夾`（`tools/check/load_fail_check.cjs`） |
| 舊網頁一定要重新整理（`NUM.need`）：打包版假裝館裡換了新的，看有沒有蓋住、按得到、拿到舊的時候進不進得去 | `npm run cloud -- ui --screens 檔案沒載到:舊網頁 --photos 資料夾` |
| 同上，登入以後的：有沒有先存好、斷線會不會說、別處的新存檔有沒有被蓋掉（開模擬器） | `npm run cloud -- mid --screens 舊網頁登入 --photos 資料夾`（`tools/check/old_page_walk.cjs`） |
| 畫面交換的動畫（畫廊的畫放大）有沒有演對：照中途的樣子，飛到一半點別幅，播完收乾淨，不支援和減少動態直接換 | `npm run cloud -- ui --screens 畫面交換 --photos 資料夾`（`tools/check/swap_check.cjs`，在 GitHub 上跑；`cloud -- ui` 全部跑的時候也會帶到。GitHub 上分「看畫」「換房」兩份，卡住的那份重跑一次） |
| 賭場等待的大標誌淡出有沒有演對：照三張（等、淡到一半、淡完），淡到一半真的按籌碼，換頁籤、關掉、出錯都要收乾淨 | `npm run cloud -- ui --screens 大標誌 --photos 資料夾`（`tools/check/casino_wait_check.cjs`，在 GitHub 上跑；`cloud -- ui` 全部跑的時候也會帶到） |
| **銀行有沒有按到舊資料**：同一筆新資料，用「只換有變的」和「整頁重做」各畫一次，每顆按鈕都按，比對送出去的東西、按完的畫面。改了銀行的畫面上線前跑（只跑改到的頁籤；全部要跑就一次兩三個頁籤） | `npm run bank:same -- --tabs stock,save`（`tools/check/patch_same.cjs`；測試資料在 `bank_cases.cjs`，查到新的壞法就加一種） |
| **銀行資料一直在更新時還好不好用**：按著的時候剛好更新、連續更新 40 次看計時器、捲動、鍵盤焦點。改了 `quiet_patch.js`、`quiet_render.js`、銀行的外框，上線前跑（約一分鐘） | `npm run bank:live`（`tools/check/bank_live.cjs`） |
| **一個指令，哪裡有空就送哪裡跑測試**：`npm run send`。整套測試和打包先給 Homelab-testbed、桌機備用；改到畫面的版面和點擊送 GitHub，`--screens` 只先看幾個。同一份過了當天不再跑；沒看到「過了」一律當沒測到。不取代 CI | `tools/dev/send.cjs` |
| **整套測試和打包，送到家裡的 Homelab-testbed 跑**（決定 0289；那台 8 緒、最多 6 GB，整套約 90 秒）：只送提交過的、先併最新的 main、大件一次一個；量幾個畫面的版面（12 個內）、點擊（6 個內，`--jobs 1`）是小件，可以跟一件大的同時跑、記憶體不夠會說。不取代 CI。主機別名放環境變數 `MUSEUM_BOX` 或主資料夾 `.claude/box.json`（`{ "host": "別名" }`），沒接的電腦會說一聲 | `npm run box`、`npm run box -- econ:check`、`npm run box -- run node 腳本.cjs`；跑超過上限（單一指令 20 分、整套 30 分，排隊不算）會自己停，要更久加 `--max 分鐘`（`tools/dev/box.cjs`、`box_remote.cjs`） |
| **PR 貼標籤就送 Homelab-testbed**：`dev/relay.cjs` 在那台常駐，查過作者和版本才用 `box.cjs --sha` 跑、結果寫回 PR；`dev/relay_ssh.cjs` 讓 PR 的程式換另一個帳號跑。做法和安全：`docs/操作/小測試機轉送.md` | `tools/dev/relay.cjs`、`relay_ssh.cjs` |
| **在 Homelab-testbed 開整個遊戲**，瀏覽器開在這台（決定 0290）：一行開好、接好連接埠；`--stop` 或停掉指令就兩邊收乾淨；跟整套測試排同一個隊 | `npm run box -- game`（放背景跑）、`npm run box -- game --stop` |
| **點擊、版面、銀行的檢查，搬到 GitHub 上很多台同時跑**：不佔這台電腦、不用排隊。先 commit。要登入的用 `cloud -- mid`。同一個分支、同一種檢查一次只能跑一個，後送的會把前一個取消（報告寫「只回來 0 份」就是這樣），所以要看的畫面一次寫完。排隊的時間不算進等待上限；放棄等或抓不到紀錄時，照它印的 `npm run cloud -- see 編號` 接著看，不要重按 | `npm run cloud -- reach`、`cloud -- ui`、`cloud -- bank`，ui、reach 不寫畫面＝只量這個分支改到的、四種大小（決定 0304），全部加 `--all`；指名加 `--screens crate,lobby`（`tools/check/cloud_check.cjs`） |
| **不用下指令，PR 貼標籤就量**：貼 `ui-check`，GitHub 量這個 PR 改到的畫面、四種大小（認不出來量全部畫面）、結果留言回 PR（決定 0304） | `.github/workflows/ui-check-label.yml`、`tools/check/changed_screens.cjs`（`shared/` 的檔照改到的函式、資料找：`changed_names.cjs`） |
| **點擊檢查快滿了**：哪幾種樣子重複、誰還在量；分台用的倍數跟實際差多少。只列出來，不刪 | 先全部跑一次（`npm run cloud -- reach`），用 `gh run download 編號 -D 資料夾` 抓回來，再 `node tools/check/reach_same.cjs 資料夾`；看倍數加 `--heavy` |
| 請 GitHub 照整張照片（這台電腦開不了瀏覽器的時候）：指名畫面，16 種大小各一張，跑完抓回來 | `npm run cloud -- reach --screens casino --photos 資料夾` |
| iPhone 的 Safari 看畫面（`iphone_shot.cjs`）：GitHub 的 Mac 開 iPhone 模擬器，大小兩支各看五個畫面，量下面那排鈕、整頁捲動、立體畫面，照片抓回來。要 35 分鐘，手動按，一次一台 | `npm run cloud -- iphone --photos 資料夾`（`--screens lobby,codex` 只看幾個） |
| **換日、換週、跨年、節日那天會不會壞**：把 GitHub 那台機器的時間整個撥到那天，登入、開著頁面等 05:00 換日、十二個房間走一遍；錯誤、伺服器失敗、畫面上的 undefined 都會列出來，每一格存照片和文字。要走哪幾天改檔案裡的 `TIMES`。只動一個行程的時間用 `qa_clock.cjs`；只跑測試用 `npm test -- --date` | `npm run cloud -- mid --screens 撥時鐘年底,撥時鐘年初 --photos 資料夾`（`tools/check/clock_walk.cjs`，約 15 分鐘，自己的電腦上會拒絕） |
| **網頁開著過了早上五點，某一件事對不對**：昨天做到一半、昨天讀到的東西，換日以後算哪一天。用假伺服器加撥日期，不用登入；修了一種就在 `CASES` 加一格。伺服器那一半（錢包、撥款）用 `tools/dev/qa/qa_five.cjs`，要開模擬器 | `npm run cloud -- ui --screens 過五點:網頁`；伺服器那一半 `npm run cloud -- mid --screens 過五點伺服器`；本機 `node tools/check/five_walk.cjs --only 籌碼` |
| 日誌有沒有交代：改了樣式寫點擊檢查的結果、加了新工具寫找過什麼、修了東西寫坑記在哪份筆記、改了程式寫「文件改了／不用改」（沒寫會列出提到它的句子）、路線圖同一件事的那行有沒有收（CI 和 ship 會擋） | `node tools/check/log_proof.cjs --base origin/main` |
| 換版本號（version.json） | `npm run version:bump` |
| 在本機重產日誌索引（不進 git，不要手改） | `npm run log:index` |
| 換掉舊的玩法以後，舊程式還留著會漏接：標 `// @retired 名字 到期 年-月-日 原因` … `// @retired-end`，檢查擋四種（功能只剩舊的在用、活的還在叫舊的、玩家看得到的字還是舊說法 `WORDS`、開關打開了說明還寫玩家看不到 `FLAGS`）。換掉一套玩法時，標退役、加 `WORDS`、加 `FLAGS` 三件一起做。旅客改名時把舊名字加進 `NAMES`（`content/` 和程式裡都擋） | `node tools/check/retired.cjs`（npm test 會跑） |
| 地下重造的畫面檢查：真的走一遍，量停著重畫幾次、顯示卡叫幾次、進出十次記憶體、慢 4 倍時每秒幾格、按鈕大小、字的對比，順便照圖（先開 `npm run dev -- --port 5488`） | `node tools/check/crate_check.cjs`（`--size 1440x960`、`--fast`） |
| `tools/check/crate_film.cjs` | 把地下的一段動畫錄成影片或抽格，自己檢查用（要 ffmpeg）；翊文自己在遊戲裡看，不用傳給他。 |
| 地下（單人）自動試玩、亂按切走實測（先開 dev server）。`--scene home` 從木箱頁把列出來的每個地方都走一遍，小房間和試煉也走到「回到地面」 | `node tools/check/crate_bot.cjs --port 5173`、`node tools/check/crate_abuse.cjs --port 5173` |
| 地下哪些格子在手機上點不到（高的東西擋住後面那格）：每一格掃 81 點，列出 0 點的（先開 dev server；不寫 `--scene` ＝底圖、常設場景、排好的每日場景全部） | `node tools/check/crate_pick.cjs --port 5173` |
| 在線狀態實測：另開分頁再關掉、在賭場、登出、最後一個分頁關掉，看隊友的名單對不對（先開模擬器和兩個帳號） | `node tools/check/presence_check.cjs --port 5393 --users 甲,乙` |
| 地下重造幾個人一起玩：真的開兩個瀏覽器，邀請、準備、進場、打完，比對兩邊狀態一不一樣，順便量別人多久看到、照圖（先開模擬器、備帳號，檔頭有寫） | `node tools/check/crate_party.cjs --port 5507 --users 甲,乙 [--npc 1] [--fake-npc 3] [--case reload（各種狀況，清單在 crate_party_cases.cjs）] [--quit 2] [--idle 1]` |
| 帽子的兩人實測：說明卡、換帽子、送人、兩人融合（一個人的存檔還是舊的）、一起下去磨帽子、走到一半離開 | `npm run cloud -- mid --screens 帽子兩人,帽子下去,帽子離開`；本機照 `tools/check/hat_party.cjs` 檔頭 |
| 兩個人真的打一遍某個新玩法（不佔這台電腦） | `npm run cloud -- mid --screens 腳本:名字 --photos 資料夾`（腳本放 `tools/check/walk/`，寫法看 本機模擬器實測.md 5.6） |
| 誰在用電腦：照工作副本列開著幾支程式、記憶體、開多久；`--sweep` 把沒人控制的測試瀏覽器收掉 | `npm run who [-- --sweep]` |
| 兩個人、好幾個 AI 一起做：開著的 Issue（有沒有人接）、誰在做什麼、跟我改到同一個檔的（這台電腦上還沒開 PR 的也看得到）。`--who 賭場` 派工作前先問誰正在改那裡、`--start` 開工先說一聲、`--to Yuga` 交接、`--done 號碼 "回覆"` 做好、上線、確認過（先留言再關）、`--reply` 還要等的（只留言）、`--status` 看 Issue 狀態會改成什麼、`--me` 登記署名（`docs/操作/一起開發.md`）。直接跑的最後印「可以派的」：路線圖的 ⬜ 照「誰」分，總 session、整理名下的另外列 | `npm run team [-- --start "主題"]` |
| **推之前的快檢查**：GitHub 最常擋、本機幾秒就查得出來的（日誌、規劃狀態、檔案表、素材索引、import、測試登記、程式的規矩…），加這個分支改到的測試。先 commit、併 `main` 再跑；`ship` 用同一份 | `npm run quick`（最慢的幾支：`-- --slow`；清單在 `tools/release/quick.cjs`） |
| 快檢查的「改到什麼才跑」有沒有漏：每支檢查真的跑一次，看它讀了哪些檔。在 `quick.cjs` 加一支、改條件以後跑（約一分鐘）。反過來問「改到這個檔，哪些檢查會讀它、各要幾秒、快檢查有沒有跑」用 `--who`（約三分鐘） | `node tools/release/quick_reads.cjs`、`node tools/release/quick_reads.cjs --who content/story/帳本.json` |
| **推之前自己修、修不了的擋**：重新產生就好的（檔案表、決定索引、素材索引、音效清單…，`tools/release/autofix.cjs`）自己重產、commit，請你再推一次（`ship` 不用再推）；沒宣告的名字、德州道具演出、音效清單沒過就推不上去。只要幾秒。掛鉤 `tools/release/githooks/pre-push` 由 `npm run wt`、`ship` 設好（`core.hooksPath`，自己設過別的就不動） | `tools/release/pre_push.cjs` |
| 幾支互不相干的檢查同時跑，壞的印出來（推之前的快檢查用這支） | `node tools/dev/par.cjs 檔1 檔2 …` |
| 大量計算、整套測試的共用零件：`low()` 低優先、`jobs()` 開幾支、`waitTurn(名字)` 全部 session 最多兩組、滿了排隊。`npm run heavy -- 1 18:00` 調低到幾點、`-- run node 腳本` 包著臨時腳本排隊。什麼時候要用看 [session分工](../docs/操作/session分工.md) | `tools/dev/heavy.cjs` |
| 看今天的館訊（館方公告標題）長怎樣 | `node tools/content/discord/discord_digest.cjs [--date 2026-11-15]`（只印；每天的館訊是 18:17 跟傍晚行情合成一則，伺服器 `functions/stock/evening_post.js` 發；以前 20:00 的 `discordDigestTick` 11-28 起不做事；GitHub 的 `discord-digest.yml` 只留手動補發） |
| 寫新腳本要叫 GitHub（觸發流程、等跑完、讀紀錄、找 gh） | 用 `tools/release/gh_lib.cjs` 的 `dispatch`、`runLog`、`ghRun`，**不要再自己寫一份**；雲端擋 GraphQL，只用 `gh workflow／run／api` |

**腳本要寫就寫、重複的要合併**（翊文 11-15：「記得有什麼腳本要寫都要寫，如果腳本需要合併也記得」）：同樣的邏輯有兩份以上，就抽成共用的（例：`tools/release/gh_lib.cjs` 是 wf_run、fb_run、say、ship 合併出來的），舊的改成叫它；新腳本一定要加進上面這張表和測試。

**規矩要寫成檢查**（翊文 11-20）：AI 被糾正一次，先問「這能不能寫成檢查？」。能的就加進 `tools/check/`、配測試放 `test/tools/`、加進 `test/run_all.cjs`。加檢查前先全掃現有程式，違規的修掉或列白名單（寫原因）。失敗訊息要寫清楚怎麼改；**寫好檢查，就把 `AGENTS.md` 裡那條刪掉**。

**不要用腳本去改另一支腳本，也不要把大段文字塞進程式字串或 shell 指令**（翊文 11-09：「修補腳本因為跳脫字元失敗，有沒有辦法以後不要發生」）。文字放純文字檔：改現有檔用 `npm run edits`；`doc:new` 的 JSON 用 Write 工具直接寫檔，或用 `JSON.stringify` 產生。`ship` 的訊息長就用 `--body-file`。

**瀏覽器分頁是大家共用的**：預設分頁可能被別的子代理導走，畫面會莫名其妙關掉。要測就自己開新分頁（`tabs_create`，之後每個動作都帶 `tabId`）。怎麼快速進遊戲、測難走到的情況，看 `tools/dev/browser_snippets.md`。

**動手前先看 `docs/規則/踩過的坑.md`**：部署、Discord、測試、改檔踩過的坑都在那裡。又踩到新的就寫進去。

**要拿 `ship` 的結果，別接 `| tail`**（結束碼會被吃掉）：`npm run ship -- ... > log 2>&1; echo $?`，再找 `✓ PR`。

`ship` 會真的合併、部署到正式站：只在該上線的分支跑。不准做的事照 `AGENTS.md` 第 6 節，腳本也不能繞過（不直接推 main、不跑 `firebase deploy`、不碰正式資料）。

## 自動產生的索引（11-29）

| 腳本 | 做什麼 |
|---|---|
| `tools/content/regen.cjs` | 重產會進 git 的索引：`docs/規則/檔案表.md`（`file_index`）、`docs/決定/README.md`（`decision_index`）、`docs/規劃/` 各索引的「狀態」欄（`plan_index`）。ship 跑測試前、併 main 後自己會叫，撞到也自己重產。在 `main` 上部署時表過期（含素材索引）只提醒、不擋（`blocking`，12-24）；表裡不寫「共幾個」，合併才不會撞 |
| `tools/content/scene/scene.cjs`（`npm run scene`） | 地下重造的場景（決定 0207）：`rooms` 列常設房、`new --day` 照那天的劇情產生骨架、`look` 畫成字圖、`check` 檢查加試走、`play` 試走細節、`stock` 排機關房庫存（排圖、套字、試走、存起來）。排程用 `day:new` 自動帶入帳本的場景，寫的人用 `new`／`check`／`look`（格式看 `content/cellar/README.md`） |
| `tools/content/scene/scene_draft.cjs`（`npm run scene:draft`） | 一整週的地下場景草稿：`check` 同時檢查、`pack` 印讀者題本、`shots` 照手機和電腦、`save` 審過以後放進帳本。草稿有謎底，放 `.claude/交接/` |
| `tools/content/scene/scene_later.cjs`（`npm run scene -- later`） | 寫好、時間還沒到的常設場景（帳本 `extend.scenesLater`）：看哪場到了，`--put` 搬進場景檔、重新打包 |
| `tools/content/scene/scene_play.cjs` | 上面那支用的自動試走：三種過法各走很多次，看太難、太簡單、只有一種過得了 |
| `tools/content/scene/party_play.cjs` | 幾個人一起下去的模擬：一到四個人、加不加旅客，各走很多場，看人多會不會太簡單、帶旅客會不會變難；`--set party.hp=0.2` 可以試別的數字；`--hat 神山帽` 讓第一個人戴一頂帽子，跟 `--hat 沒有` 比；`--combo 2+0,2+1` 只跑這幾列 |
| `tools/content/scene/scene_bench.cjs` | 多核心一起試走很多場：比改數字前後、帶道具和帽子差多少（設定寫法在檔頭） |
| `tools/content/scene/scene_gauge.cjs` | 量機關房：剛起步、中期兩種隊伍各過法的過關率、回合、機關推幾次；`early2` 量第 2 回合就贏的比例 |
| `tools/content/scene/scene_stock.cjs`、`stock_lib.cjs`、`stock_take.cjs`（把 `--print` 的紀錄寫回檔案）（`npm run scene -- stock`） | 機關房庫存（決定 0248）：排圖、套字、試走刷掉、存進 `content/cellar/stock/`；`day:new` 從庫存拿一間 |
| `tools/content/pack/cellar_pack.cjs` | `content/cellar/maps/` 打包成 `shared/cellar/scene_maps.js`（地下常設房） |
| `tools/content/notice/highlights.cjs` | 每週主打圖卡（`content/highlights/<週一日期>.json`，決定 0286）的格式檢查，`notices:build` 會叫；怎麼挑看 `content/schedule/highlights.md` |
| `tools/content/scene/map_make.mjs`、`map_check.mjs`、`map_edit.cjs` | 地下常設房：排草圖（用法在 `map_make.mjs` 開頭）、格式和點得到的檢查（npm test 和畫地圖的頁共用）、畫地圖的頁 `#sceneedit`（開發版）的讀寫 |
| `tools/content/day/board_see.cjs` | 公佈欄每一句，玩家在遊戲裡哪裡看得到（每天檔的 `boardSee`；`day:check --strict` 會查） |
| `tools/content/day/recent.cjs`（`npm run recent`） | 從維護日誌產生 `docs/維護日誌/最近上線.md`，每天排程上線前跑 |

## 其他腳本和指令（11-29 補齊；`tools/check/index_cover.cjs` 會擋漏列的）

| 腳本或指令 | 做什麼 |
|---|---|
| `tools/assets/origin_art.cjs` | 畫圖書館六種書封面和「地圖」頁籤：顏色和紋章在 `web/src/rooms/origin/origin_art.js`，用無頭瀏覽器轉成 webp。裡面的 `svgToWebp(清單, 資料夾, 品質)` 可以給別的工具用。 |
| `tools/assets/hat_sheet.cjs` | 帽子總覽圖：每頂 × 每種姿勢，加兩排館友證小圖大小的，照成一張 PNG；新帽子畫好先看這張。預設照做到一件事就送的那幾頂，也可以指定帽子名或 `--all`，`--out` 指定存哪。 |
| `tools/assets/nav_icons.py` | 房間圖示：`nav.models.js` 算好的大圖縮成 96px 寫進 `web/public/lobby/nav-*.webp`（用法看檔頭） |
| `tools/assets/casino_mark.cjs` | 把 Hamachi Casino 的標誌存成透明底的 webp（橫、直各一張），放 `web/public/casino/`。畫法只有一份，在 `web/src/rooms/casino/casino_mark.js`，改了再跑這支。 |
| `tools/assets/bank_mark.cjs` | 畫 Yuga Bot 銀行的標誌和「昱佩嵐卡」（小標誌、行名、卡上的大 Y、晶片、拉絲），放 `web/public/bank/`；大廳的兩個銀行小圖示也是它畫的。要改顏色、線條就改這支再跑；`--no-brush` 不開瀏覽器。 |
| `tools/assets/gen_index.cjs` | 素材索引的清單部分：掃 web/public 和 web/src/assets 的圖，照用途分類，寫進 docs/素材/README.md 的 AUTO 區；git 不收的圖不列。 |
| `tools/check/doc_fresh.cjs` | 入口文件要寫「最後確認」日期（11-29，翊文：新人跟在做的人都能 navigate 嗎；研究：過期的文件比沒有更糟） |
| `tools/check/doc_shape.cjs` | 兩份狀態頁的寫法（11-27，翊文同意參考 hub 寫法；npm test 會擋）： |
| `tools/check/givers_check.cjs` | 交代人互動台詞的檢查：node tools/check/givers_check.cjs（npm test 會跑） |
| `tools/check/index_cover.cjs` | 索引要列齊（11-29：tools/README 漏了腳本和 npm 指令、content/README 漏了資料夾）。npm test 擋。 |
| `tools/dev/emu/idle_fn.cjs` | 模擬器裡閒著的功能程序收掉，省記憶體；模擬器會自己叫 |
| `tools/content/decision_index.cjs` | 決定紀錄的索引：docs/決定/README.md（照系統分，一行一篇；11-29，翊文：「新人跟在做的人都能 navigate 嗎」） |
| `tools/content/day/extend_check.cjs` | 帳本 extend（延伸世界：六週表、人物線、旁證審查；翊文 2026-11-22）的格式檢查。 |
| `tools/content/day/extend_view.cjs` | day:plan 底下多印的延伸世界段（11-22，Yuga 排程檢視第 3 項）：這週要放的掉落／禁書附頁（extend.items）、今天排到的四問、這週總表 collect … |
| `tools/content/file_index.cjs` | 逐檔表：docs/規則/檔案表.md（每支程式一行：路徑＋檔頭註解的第一句；11-29，架構.md 的逐檔表漏了 90 支） |
| `tools/content/pack/givers_pack.cjs` | 把 content/givers/*.json 打包成 shared/npc/givers.js（網頁和伺服器共用的交代人互動資料，決定 0151）。 |
| `tools/content/pack/map_pack.cjs` | 把 content/map/館外.json 打包成 shared/world/map_data.js（圖書館「地圖」頁籤讀的點，11-16；規格 docs/規劃/劇情/主線拓展規劃稿.md… |
| `tools/check/map_people.cjs` | 地圖上平常在哪裡找得到旅客（`content/map/旅客.json`）：每位都要有地方或寫原因、句子長度和用字、還沒到的日期不能先寫。`week_check` 會叫它 |
| `tools/content/pack/map_draw.cjs` | 館外地圖的底圖怎麼畫（街、房子、河、館），map_pack 會叫它，不用自己跑 |
| `tools/content/pack/market_pack.cjs` | 把 content/world/markets/*.json 打包成 shared/world/markets.js（景氣分市場，決定 0121）。內容改了就跑 node tool… |
| `tools/content/pack/npc_pack.cjs` | 把 content/npc/*.json 打包成 shared/npc/roster.js（網頁和伺服器共用的館內 NPC 名單，11-14）。 |
| `tools/content/day/pool_levels.cjs` | 館門口池子的水位（決定 0132、0133）：印出每日排程要讀的那份公開 JSON。 |
| `tools/content/day/recent.cjs` | 最近上線：從維護日誌產生 docs/維護日誌/最近上線.md（翊文 11-29：現況要自己跟上進度，選「提醒＋自動最近上線」） |
| `tools/content/day/san_levels.cjs` | 旅客理智等級（決定 0103）：印出每日排程要讀的那份公開 JSON（週結算的分級、前一次的分級、新走到 edge 的）。 |
| `tools/content/stock/stocks_fetch.cjs` | 館外股票的每日資料（11-13）：抓真實的每日收盤，算成漲跌幅（%），合進 daily.json。 |
| `tools/content/stock/stocks_publish.cjs` | 把館外股票的每日資料寫進正式資料庫的一份文件 stocksDaily/latest（翊文 11-13 同意「讓伺服器讀」，建議的 (a) 做法）。 |
| `tools/content/day/vote_check.cjs` | 全館投票的內容分版（決定 0166；格式 content/README.md「照投票結果分版」；遊戲這邊在 shared/story/vote.js 的 voteDay） |
| `tools/dev/child.cjs` | 開外部程式（git、gh、npm、firebase、node…）一律從這裡開，不要直接 require("child_process")（npm test 會擋：tools/che… |
| `tools/dev/doc_yi_fix.cjs` | 文件裡引號外的「一」改成一般的「一」（AGENTS.md：文件、日誌、註解用「一」；code_rules 第 11 條擋新加的行） |
| `tools/dev/hook_log_write.cjs` | Claude Code 的 hook（.claude/settings.json 的 PreToolUse、Write）：不准用 Write 新建維護日誌，要用 npm run d… |
| `tools/dev/mock_record.cjs` | 錄「假伺服器」的假資料（翊文 11-22：「賭場要登入才打得開，有沒有辦法不用登入」；web/src/core/mock_net.js 用）。 |
| `tools/dev/npc_avg.cjs` | 館內 NPC 每家店平均每天幾位：node tools/dev/npc_avg.cjs [天數=400]（行程規則 shared/npc/trip.js；目標每家都接近 NUM.c… |
| `tools/dev/quote_lag.cjs` | 真實報價源的落後量測（只讀，不碰遊戲、不寫任何東西）：node tools/dev/quote_lag.cjs [--mk us／tw] [--minutes 5] [--ever… |
| `tools/dev/us_quote_probe.cjs` | 美股盤外時段（盤後、夜盤、盤前）的報價長什麼樣：印 CNBC、Nasdaq、Yahoo 回的原始欄位（只讀公開報價）：node tools/dev/us_quote_probe.cjs [代號,代號…]。改盤外時段的抓價之前先在那個時段跑一次（決定 0186、0187） |
| `npm run books:sign` | `node tools/check/books_sign_check.cjs` |
| `npm run day:check:strict` | `node tools/content/day/day_check.cjs --strict` |
| `npm run day:brief` | `node tools/content/day/brief.cjs`（每天寫劇情只讀這一張，決定 0203） |
| `npm run day:carry -- save` | `node tools/content/day/carry.cjs save`（寫完留給明天的一張，決定 0203） |
| `npm run day:new` | `node tools/content/day/day_new.cjs` |
| `npm run story:due` | `node tools/content/day/due.cjs`（7 天內到期或過期的地圖點、伏筆、設定回收、要交的檔；day:plan 開頭也會印） |
| `npm run story:arc` | `node tools/content/story/arc_view.cjs`（長線藍圖和漏看節錄，從帳本產生到 .claude/交接/） |
| `npm run flow:check` | `node tools/check/flow_docs.cjs`（流程說明跟著工具改：content/schedule 三份和 docs/規劃/劇情/README.md 寫的指令、檔都存在；day:check 的每項檢查、每個 day:／story: 指令說明都有提到；CI 加 `--base`：PR 改了 tools/content/day、story 卻沒改說明就擋，真的不用改在日誌寫「流程說明不用改：原因」，12-11） |
| `node tools/check/routine_guard.cjs --base origin/main` | 每日排程只能動今天：新增當天檔的 PR 改到舊的天、別週、定稿的劇本就擋（CI 和 `day:check -- --strict` 會跑，12-22） |
| `npm run story:threads` | `node tools/content/story/thread_check.cjs`（追梗：線索有主、謎收線和 registry 的 paid 要有看懂、看懂要的線索玩家那天還拿得到、信仰線放過的要登記；W52 起是錯，以前的只警告，`--all` 列出舊帳，12-11；收線週過了還沒寫看懂，加 `--due` 才擋，`day:check` 有加） |
| `npm run map:plan` | `node tools/content/story/map_plan.cjs`（館外地圖的計畫表：哪個地方哪天會變、任務的提示寫了沒、那兩天地下演什麼、哪些地方一次都不變；`-- --add 檔.json` 加一件、`-- --move o-xxx 2027-03-04` 改到別天、`-- --task 檔.json` 寫提示，大事表和週表一起改，有錯就不寫；`--dry` 只看不寫。印出來的含還沒演的句子，不要貼到公開的地方，12-24） |
| `npm run story:events` | `node tools/content/story/event_check.cjs`（劇情大事照日期印出來；週表和大事表不同週、需要的事還沒發生、原句提早寫出來、新的週沒靠上一週的事、館外那條線斷掉或沒接館裡，都會擋；`-- --outside` 只印館外，`-- --text` 印館外全文給讀者看。跟著 canon_check 跑，12-22） |
| `node tools/content/story/device_check.cjs` | 帳本劇本一週用了兩種以上的老手法就擋（2027-W06 起；npm test 會跑） |
| `npm run story:board` | `node tools/content/story/story_board.cjs`（線的總表：一條線一行，玩家最後看到哪一句、下一次、收線週；`--strict` 在收線週各處對不上時擋，npm test 用；寫週劇本前先跑，12-11） |
| `npm run story:whole` | `node tools/content/story/whole_read.cjs`（整體審查：把整條劇情從頭印成一份給三位讀者；`-- --record 一般玩家= 克蘇魯和哲理= 故事結構=` 記分數；滿 4 週沒跑，新的一週不能記試讀） |
| `npm run story:web [-- --week 週]` | 每樣東西被哪幾本書講過、每本書接到哪幾本舊書、哪些書跟別本沒關係（寫書以前先看，12-18） |
| `npm run npc:web [-- --who 名字]` | 旅客誰認識誰：互相提到幾次、上次動、下一段、多久沒動；`--who` 列出所有提到他的句子（`tools/content/story/npc_web.cjs`，12-25） |
| `node tools/content/npc/holdem_talk.cjs v-wei,v-bin [--find 就是遜]` | 幾位旅客同桌打德州，每 20 手各句話、口頭禪大約出現幾次；寫台詞時看會不會太多、哪句一直重播（12-25） |
| `npm run story:flavor` | `node tools/content/story/flavor.cjs`（佩佩克蘇魯的原味量測：每週提到佩佩、迷因的東西、規則字、括號句、句長，跟第 1、2 代比；`--week`、`--asides`、`--text 草稿`；只印警告，12-11） |
| `npm run story:week` | `node tools/content/story/week_plan.cjs --week 2026-W52`（本週計畫：故事、城裡、週三館藏，從帳本印；day:plan 和 ledger -- today 也會印，12-11） |
| `npm run day:pr` | `node tools/content/day/day_pr.cjs` |
| `npm run announce:sync` | `node tools/content/discord/announce.cjs --sync`（只有改固定的定時才要跑；預約公告 12-06 起不用） |
| `npm run notices:build` | `node tools/content/notice/notices_build.cjs --verbose` |
| `npm run notices:migrate` | `node tools/content/notice/notices_migrate.cjs` |
| `npm run functions:shared` | `node tools/release/copy_shared.cjs` |
| `npm run fx:report` | `node tools/check/fx_report.cjs` |
| `npm run snd:check` | `node tools/check/snd_check.cjs` |
| `npm run sfx:add` | `node tools/assets/sfx_add.cjs` |
| `npm run san:levels` | `node tools/content/day/san_levels.cjs` |
| `npm run pool` | `node tools/content/day/pool_levels.cjs` |
| `npm run recent` | `node tools/content/day/recent.cjs` |
