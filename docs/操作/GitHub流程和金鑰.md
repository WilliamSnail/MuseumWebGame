# GitHub 上的手動流程和金鑰

> 給接手的 AI 和人看：要發 Discord 公告、註冊斜線指令、碰正式的 Firebase，都是「按 GitHub 上的手動流程」，不是自己拿金鑰做。
> 翊文 11-12 問「其他 AI 怎麼用 Discord 的 secrets」後寫的。

## 一、金鑰在哪裡

- 金鑰都放在 GitHub repo 的 **Settings → Secrets and variables → Actions**，只有翊文能看、能改：
  - `DISCORD_BOT_TOKEN`：Yuga Bot 的 token。
  - `DISCORD_CHANNEL_ID`：發公告的頻道。
  - `FIREBASE_SERVICE_ACCOUNT`：正式 Firebase 的服務帳號。
  - `YUGA_BOT_ANNOUNCE_KEY_HASH`：公告小入口用的（`公告從Homelab發.md`）。還沒放也能部署。
- **AI 拿不到、也不要拿**：不要叫翊文貼 token，不要寫進 repo、`.env`、日誌、聊天（`docs/規則/界線.md`）。
- 流程在 GitHub 的機器上跑，那邊才讀得到金鑰。AI 只負責「按下去」和「傳要發的文字」。

## 二、AI 要怎麼按

要能按流程，AI 要有這個 repo「執行 Actions」的權限，三種情況：

| AI 在哪裡 | 怎麼按 |
|---|---|
| 翊文電腦上（Claude Code、Antigravity） | 用電腦上登入好的 `gh`：`npm run -s wf -- 流程.yml -f 欄位=值`（`tools/release/wf_run.cjs`，會等跑完、照結果回報）。多行文字寫進檔案，用 `--file 欄位=檔案` |
| 雲端、接得上 GitHub | 要翊文給它這個 repo 的權限，而且包含執行 Actions；只能讀的話發不出去 |
| 接不上 GitHub | 把要發的文字寫好給翊文，翊文到 GitHub 的 **Actions → 流程名字 → Run workflow** 貼上、按執行 |

`gh` 在 Windows 上可能不在 PATH：`"/c/Program Files/GitHub CLI/gh.exe"`。

## 三、有哪些流程

| 流程 | 做什麼 | 什麼時候按 |
|---|---|---|
| `discord-announce.yml` | 發一則公告到 Discord（欄位 `message`，最多 2000 字，不會 @ 人） | 可以直接發，先 dry run 看過（第四節）。例：`npm run -s wf -- discord-announce.yml --file message=公告.txt` |
| `discord-commands.yml` | 註冊 Yuga Bot 的斜線指令（清單在 `shared/discord/core.js`，整份取代） | 改了指令清單之後。欄位 `application_id=300999289197428737`、`guild_id=291221925571854347`（不是密碼） |
| `discord-test.yml` | 發一則測試訊息，確認 token、頻道、權限對不對 | 懷疑 bot 壞了的時候 |
| `discord-log.yml` | 看 Yuga Bot 每個指令花多久（只印時間、狀態碼、耗時） | 查 bot 慢、沒回應 |
| `firebase-task.yml` | 正式 Firebase 的固定動作（決定 0038、0158） | 只讀的 AI 自己跑；**會寫東西的只有翊文要求時** |
| `ci.yml`、`browser-check.yml`、`ui-check-label.yml`、`browser-cancel.yml`、`actions-health.yml`、`fn-watch.yml`、`schedule-health.yml` | PR 的測試和打包；`npm run cloud` 的瀏覽器檢查和取消；每天的自動流程健康檢查（第六節）；伺服器錯誤巡查（`伺服器除錯.md`）；早上看今天的劇情有沒有放 | 自動跑，或由工具按 |
| `stuck-rerun.yml` | CI、部署的測試卡住逾時（不是沒過）就重跑一次；已經開始部署、或 main 往前了不重跑 | 自動跑，不用按 |
| `discord-digest.yml` | 手動補發館訊（欄位 `dry` 填 true 只印） | 漏發的時候 |
| `discord-scheduled.yml`、`weekly-board.yml`、`deploy.yml` | 定時館訊、每週榜單、合併後部署（部署完補發到期的館訊；還沒到時間，由 `discord-wait.yml` 等到 08:30）。預約公告 12-06 起每 15 分鐘檢查一次（台灣每小時 05、20、35、50 分），改 `announce.json` 不用再跑 `announce:sync` | 自動跑，不用按 |

## 四、發 Discord 公告的規矩

> **11-15 起，平常上線不發 Discord**（翊文：「Discord更新太洗板了，可不可以調一下」→「晚上8點發」）：要公告的改動只加館方公告（`npm run notice`，哪些要公告看決定 0286），**11-28 起每天 18:17 發一則**（翊文 11-27「整合壹起 就18:17發壹次」）：上面是館訊（最近 3 天發布、還沒發過的館方公告），下面是傍晚行情（台股收盤＋美股盤前），由伺服器排程發（`functions/stock/evening_post.js`，掛在 `stockDivTick`）；沒有新公告、兩邊都沒開盤就不發。以前 20:00 的館訊彙整（`functions/discord/digest.js`）11-28 起不發。早上另有「美股晨間行情」跟今日館訊一起發（`announce.cjs`）。`ship --say` 只印提醒、不發。**只有大更新才馬上發**：新廳開放、全館活動開跑、壞掉修好要通知大家，用 `ship --say-now "…"` 或 `npm run say`。**多行文字一定放檔案**：`ship --say-now-file 檔案`、`npm run say -- --file 檔案`（Windows 上 npm run 經過 cmd.exe，參數裡換行後面會被切掉；11-17「集團股開放買賣」只發出標題）。今日館訊（`discord-scheduled.yml`）照舊：08:30 以後才發（清晨部署完由 `discord-wait.yml` 等到時間），定時備援的鐘點看 `tools/content/discord/announce.cjs` 的 `FIXED_CRONS`、`PERIODIC_CRON`。

1. **可以直接發，不用先問**（翊文 12-18：「可以直接發Discord不用再問我了」）。發出去就收不回來，先 dry run 看過全文。這是遊戲的 session 從 GitHub 發的規矩；從 Homelab 發的：約好時間的不用先給翊文看（決定 0298），臨時請 Ludi 發的、改正、收回，要翊文看過全文說「發」（`公告從Homelab發.md`）。
2. 遊戲裡也要有館方公告（`npm run notice`，檔在 `content/notices/`），不能只發 Discord。
3. 先上線、確認部署成功，再發公告（除非翊文說先發）。
4. 文字照遊戲畫面的寫法：介面字用「壹」，短句，一行一件事。不要放謎底、玩家的資料。
5. 發完把全文給翊文看。

## 五、雲端排程（自動的，不用按）

- **每週劇情的 Claude 排程**：每天 03:37（台灣，翊文 12-23 改）在雲端跑，週一排這週、週二到週日寫今天，開 PR、合併、部署。
  - 做法全部寫在 `content/schedule/README.md`（排程網址、環境、失敗了怎麼辦都在那裡）。
  - 限時活動、預約公告也是它寫進 `content/weeks/<週>/week.json` 的 `events`、`content/schedule/announce.json`；到時間由 `discord-scheduled.yml` 發到 Discord（預約公告在下一次 15 分鐘檢查發，時間排在 05、20、35、50 分最準）。
- **部署完**：`deploy.yml` 補發到時間還沒發的今日館訊、預約公告；時間還沒到（清晨部署完），就叫 `discord-wait.yml` 等到 08:30 再發。GitHub 的定時只當備援，常晚兩個多小時。館方公告不在這裡發（第四節）。
- 所以：**每週內容、每天的館訊、活動開跑的通知都是自動的**。手動的 `discord-announce.yml` 用在自動訊息以外的公告（例如改版說明），可以直接發，做法看第四節。
- 臨時加活動（例如 11-12 的「掉進地下的找零」）：寫進這週的 `week.json` 的 `events`，跑 `node tools/content/day/week_check.cjs content/weeks/<週>`，走 PR 上線；開跑時 Discord 會自己發。

## 六、repo 設定（GitHub 上的，不在 repo 裡）

GitHub 的設定不在 repo 裡，下一個人看不到，所以寫在這裡。12-05 翊文：「防止分支堆積」。

| 設定 | 值 | 為什麼 |
|---|---|---|
| 合併後自動刪分支（`delete_branch_on_merge`） | 開 | 以前合併後不刪，遠端堆到 1,100 多支 |
| 一般的 merge（`allow_merge_commit`） | 開 | `ship` 用的就是這個 |
| squash 合併（`allow_squash_merge`） | 關 | squash 合併的分支 git 認不出「已併」，會一直堆著（PR 870～954 那批就是這樣） |
| rebase 合併（`allow_rebase_merge`） | 關 | 同上 |

- main 的保護設定不動（AGENTS.md 第 6 節）。
- 流程自己修（翊文 12-27）：重新產生就好的檔，`ship` 和推之前的掛鉤自己重產、commit（`tools/release/autofix.cjs`），不只報紅。不自動改規則、數值、測試的容許值，也不跳過沒過的測試；要改程式的照樣開 PR、測試過才合併。
- `tools/check/actions_health.cjs`（「自動流程健康檢查」，排在每天 20:10，GitHub 常常拖到隔天清晨才跑）會查：過去 24 小時失敗、之後同一件事還沒成功過的流程（「瀏覽器檢查」是手動送去量畫面的，不算）、定時的流程太久沒跑、上面的設定被改掉、整套測試當成明天和七天後會不會變紅、整套測試有沒有哪一項明顯變慢（最近 5 次成功的 CI 取中位數，先除掉那一次機器普遍的快慢，比 `test/tools/times.json` 多一半以上而且多 15 秒；沒有基準的超過 45 秒）、超過 7 天沒併也沒開 PR 的遠端分支。有就寫進 issue「自動流程失敗通報」；都沒有、那則最後一次留言也超過 24 小時，就留一句、關掉（決定 0233）。
- **每天瀏覽器檢查**（`browser-daily.yml`、`tools/check/daily_browser.cjs`，台灣 05:00～07:00，GitHub 會晚；過了 07:00 不開新的一種，剩下的隔天先跑）：`main` 有新的合併才跑，`reach`、`ui`、`mid` 各一次，一種跑完才排下一種，一次最多佔 9 台，三種量同一版，別人在排就讓他們先（到 07:00 還輪不到就記「沒跑到」，隔天先跑）。沒過的只再跑一次那幾個畫面（少一份、整份超時就跑那一份的），兩次都有才算壞；超過時間沒量完的另外寫成「沒跑完」（不知道有沒有壞，也算紅）。寫進「自動流程失敗通報」：畫面、大小、哪一類問題、版本、看照片的指令（不抄畫面上的字）。同一個問題不重開，接在原來那張（關掉的重新打開）。第二次過了記成「不穩」：`node tools/check/daily_browser.cjs history`。不自動改東西、不改舊問題清單。手動跑：GitHub 的 Actions 按「每天瀏覽器檢查」。 有壞的、或有哪一種沒跑到，那次流程顯示紅色；看一天的結果要看有真的跑的那一次，不是後面跳過的那幾次（跳過是綠的）。
- 用完的工作副本和本機分支由 `tools/dev/wt_clean.cjs` 收，開新副本（`npm run wt`）和 `ship` 上線後都會在背景跑，不用自己記：工作副本收掉時一起刪它的分支；已併進 main、或剛好是已合併 PR 的 head（squash 合併的）、沒有工作副本在用、6 小時內沒 commit 的分支也刪。`node tools/dev/wt_clean.cjs` 只列出來，`--do` 才刪。收了什麼記在 `.git/wt_clean.log`，分支有寫提交的代號，刪錯了用 `git branch 名字 代號` 救回來。
  只卡在 `.claude/` 暫存檔的，先搬到主資料夾旁邊的 `to_delete/工作副本留下的/` 再收（那個資料夾不在就不收）。
- GitHub 上的分支它也收（12-25）：沒開 PR 直接推的、合併後又推一筆的，GitHub 不會自己刪。只收 `claude/` 開頭、內容全在 main、沒有工作副本在用、6 小時內沒動的；沒併的、別人開的只列出來。刪錯了用 `git push origin 代號:refs/heads/名字` 救回來。審查時抓的 `refs/remotes/pr/*` 放超過 6 小時也收。
- 兩種副本不會自己收：有沒進 git 的檔（照片、資料）的，和鎖住的。一直要用的副本自己鎖：`git worktree lock 路徑 --reason "誰在用"`；不用了跑 `git worktree unlock 路徑`。
- 超過 7 天沒動、還沒併的分支和副本，工具只列在清單最後面，不會刪：要不要留問翊文。
- 要改回來：repo 的 Settings → General → Pull Requests；或 `gh api -X PATCH repos/WilliamSnail/MuseumWebGame -F allow_squash_merge=true`。改之前先改這張表和 actions_health 的 `REPO_WANT`。
