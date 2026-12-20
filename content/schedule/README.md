# 每週劇情的排程：入口

> 最後確認：2026-12-20（Claude：週二到週日改成只讀 `day:brief`、大表只留週一；決定 0203。各節內容沒有逐節重新確認。改了 tools/content/day、tools/content/story 的工具，這三份要跟著改，`tools/check/flow_docs.cjs` 會擋）

兩個排程：週一排這一週，週二到週日寫今天。週二到週日先跑 `npm run day:brief`（今天寫這張）；週一先跑 `npm run day:plan`，它會印到期清單、本週計畫、要排什麼。

- **週二到週日**：跑 `npm run day:brief`，照它印的那張和 [steps.md](steps.md) 第二節寫。別的都不用先讀。**週一**：這份加 steps.md 第一節。
- **要排活動、賭場、NPC、地圖、股市時**：查 [rules.md](rules.md)（一之二～一之十二）。
- 失敗、來不及、暫停：steps.md 第五節。上線後出問題：第四節。不能做的事：第六節。
- **故事只看一份**：`npm run story:week -- --week 2026-W52` 印的本週計畫。收線、去處、理智檢定照 extend；`docs/規劃/劇情/卷二深層規劃.md` 只是寫法參考。

> **時間**（翊文 11-16 到 claude.ai 看過確認，維持不改）：排程是**每天 08:23（台灣時間）跑**，claude.ai 上顯示 Runs daily at 8:23 AM GMT+8。一次約 8～30 分鐘：PR 約 08:30 前後開、合併，部署完約 08:35～08:55，之後 ship 的 `--after-deploy` 才叫 Discord 發今日館訊。**遊戲 05:00 換日，所以排程開始時「今天」早就換日了，只是 08:23 以前今天的書還沒上**；每天的內容在 08:23 之後才出現是設計好的，不要寫「05:00 前要好」。這份說明裡其他寫「08:00」的地方，指的是「今天已經換日之後」，不是排程啟動的鐘點。
> 館訊和排程的時間配合（11-16，`tools/content/discord/announce.cjs`）：今天的 `dN.json` 要等排程合併進 `main` 才存在，所以沒有「內容還沒上線就先發舊的」的問題；定時備援的時間、等部署成功才發的規矩看 `steps.md` 第三節「立刻發 Discord」。
> 排程在 https://claude.ai/code/routines/trig_012nRLA2opvSjuzd6zJ7J6bV （「每日排程」，11-27 在這個帳號重建，舊的 trig_015j94DEvD1BZRJxQigtD2Xi 在另壹台電腦暫停；環境 Yi-Wen Cloud Session，模型 Opus 5.5，不接連接器，工具多開 WebSearch、WebFetch 搜新聞；實際用的模型和 `SHIP_AI` 環境變數有沒有設，也要看過設定確認——ship 預設署名 Claude Opus 5.5）。

> **【2026-W48～W53 以帳本 `extend` 為準（翊文 11-22）】**
> 1. 這六週每週都有揭露、加開和收線，**不用「兩週壹次、回聲週不放新細節、大揭曉週」的舊節奏**（下面凡是寫揭露週／回聲週／大揭曉週／兩週壹段的地方，W48～W53 都不適用；2027 年以後新的卷會另外寫）。
> 2. 每天照 `npm run day:brief` 印的寫：這週的故事、昨天留的、今天的事、今天收不收線。週一另外看 `npm run day:plan` 的「延伸世界」那段。
> 3. 收線那天寫 `understand`：`layer` 必填，理智代價的 `san`、`successAside`、`failAside` 從 `cost.understand` 抄；帳本寫了「最多扣到剩幾點」就加 `sanFloor`（12-18，格式見 content/README.md）。
> 4. 八個謎全部在這六週收完（`mysteries[].closeBy`）；全館投票（12-12～12-15，12-16 公布）看 `extend.vote`、`extend.endings`。
> 5. 不確定時以 `extend` 為準，不要自己照舊段落補。
> 6. 分三版的日子（12-16、12-17）已經過了，之後都寫一版（決定 0195）。
> 7. 帳本那天寫了「幕」（連幾天、照順序演、演完名牌或值班欄會變），照 content/README.md「幕 `scene`」寫進那天的 `dN.json`；寫到「你」的句子只放在幕裡，每日檔其他地方只寫別人也看得到的事（12-18）。

> **【每天指令序列（可以直接照抄；細節看標的節）】**
> ```
> 開始：沒有 node_modules 就 npm ci（不要 npm install）；git fetch origin
> 1 npm run day:brief           今天寫這張（週二到週日只讀這張）；週一先 npm run day:plan，再看這張寫 d1
> 2 開分支 claude/週劇情-<週>-dN（週一 claude/週劇情-<週>）；npm run day:new     週一建 week.json 和 d1 骨架，週二起只建今天的
> 3 npm run fail:check          有新的自動流程失敗就照 steps.md 第五節留言回報，不擋今天的劇情
> 4 查新聞和一個梗；寫今天的 dN.json（steps.md 第二節；週一先填 week.json，第一節）
> 4b 一週留一天安靜的：只放必寫句和最少的量。週三放 day:brief 印的館藏那件。市場新聞只留在財報頁，不當劇情的比喻；時事搭得上才寫進劇情（決定 0204）
> 5 npm run day:carry -- save …     留給明天的一張（寫法在 steps.md 第二節第 6 點）；npm run ledger -- day --meme "…"（揭露日自動 reveal）
> 6 npm run svg -- content/weeks/<週>/dN.json      有畫新圖才跑，用 Read 看 PNG
> 7 npm run day:check -- --strict                    要過（「原味（提醒）」那項的警告照改；改不了在 PR 說明寫原因）。2026-W52 起這週帳本沒有劇本、或劇本試讀沒過，這步會擋：不要自己寫劇本，停下來照 steps.md 第五節走備援、開 Issue
> 7b 每天上線前試讀（2026-12-19 起擋；翊文 12-18：「應該都要一天一天讀過」）：node tools/content/story/read_check.cjs --day <週>/dN，讀者都過了才記 --day-record；不到就改今天的檔再讀。讀者、題目、門檻都在 docs/規劃/劇情/README.md「寫劇本的流程」第 7 步。讀者叫不動就不上線，照第五節開 Issue
> 8 npm run day:pr；npm run doc:new -- <log.json>
> 9 npm run ship -- --title "…" --body-file <pr_body.md> --no-notice --after-deploy "gh workflow run discord-scheduled.yml --ref main"
> 10 看到 ✓ PR … 部署成功 就完成，不要再手動發 Discord
> 來不及、失敗、暫停：第五節（含「延伸週的最小集合」）。其他都是參考，要查再看。
> ```

---

## 週一的清單（週二到週日照上面的指令序列就好）

**壹開始**：沒有 `node_modules` 就先 **`npm ci`**（**不要 `npm install`**：它會改 `package-lock.json`，11-15 被包進 PR；ship 現在會自動還原，但能不改最好）。`git fetch origin`，然後 `npm run day:plan`。它會印出今天是週幾、這週是揭露週／回聲週／大揭曉週、週包缺什麼、哪些 NPC 該補段、要建立哪些檔、最後要跑的指令（`npm run day:plan -- --week` 看這七天的節日）。**再跑 `npm run fail:check`**：看「自動流程失敗通報」有沒有新的失敗，有就查原因、留言回報（第五節「看自動流程失敗通報」；只查、只回報，不擋今天的劇情）。接著 `npm run ledger -- today`：只印帳本裡今天用得到的（主旨、這季這章、這週 weeks、還沒收的伏筆、提到這週的謎底、選戰線、揭露、季節線），**不用整份讀帳本**（它很大，約 190 KB）；要看別段用 `npm run ledger -- get <路徑>`。`content/schedule/settings.json` 暫停（`pause`、`pauseWeeks`）的話它會寫「暫停」：什麼都不寫，跳到第五節。

| 順序 | 週一（排這壹週，第壹節） |
|---|---|
| 1 | 開分支（`day:plan` 印的那條）。讀〇的檔。**`npm run day:new`**：**週一先建這週的 `week.json` 骨架**（title／theme／question／summary〔新一季頭一週第壹行自動寫好〕、lines〔這週的線填「待寫」、主線 `main-sN`、季節線〕、5 個 weekly 空殼；`answer` 週日才寫，不放），再產生今天的 `dN.json` 骨架（要填的地方寫「待寫」，沒填完 `--strict` 會擋；已經有檔就不覆蓋，只印還差什麼；週日自動多結局書、主線章節書的空殼；順便印昨天留的鉤子和今天的揭露） |
| 2 | **查新聞**（含政治梗）＋**揭露週檢查**（一之四、`docs/規劃/劇情/劇情揭露節奏.md`）→ 定這週的疑點、線、梗＋**挑子主旨**（一之四之二：1 主打、1 陪襯） |
| 3 | 把 `week.json` 骨架的「待寫」填完（`fest`、`npc` 優先排在有趣味節日的那天，`day:plan` 會列出建議）：標題、疑點、劇情線、本週異狀、5 個每週任務（旁白）、**`events` 活動**（一之二）、**`casino` 賭場收藏**（一之三）、**`npc` 劇情日**（一之九之二）、**`fest` 預告活動**（一之九之三，`day:plan` 會建議店） |
| 4 | 寫 `d1.json`（照第二節）＋`靈感來源.md` |
| 5 | NPC：補故事段、不夠 25 位旅客就補新的（一之十一） |
| 6 | 更新帳本（**用 `npm run ledger -- set／push <路徑> <值>`，壹次改壹個欄位，不要整份重寫**；例：`npm run ledger -- set weeks.2026-W47.question "…"`）：`weeks.<週>`（main、subthemes、ties、news、question、motifs、memes、plan、beat；每天的用 `day:carry`）、foreshadow、lines |
| 7 | `npm run svg -- content/weeks/<週>/dN.json`（有畫新圖才跑，用 Read 打開它印的 PNG 親眼看過；雲端無頭 Chrome 截不到時它會自己改用 Playwright，不用另外寫截圖程式）→ **`npm run day:check -- --strict`**（也可以 `npm run day:check:strict`）：所有內容檢查壹次跑完，加上「今天一定要有的」（第三節第 1 點的清單）；沒過不要往下 |
| 8 | **`npm run day:pr`**：照今天的 git diff 產生 PR 說明（`pr_body.md`，含警告）和日誌草稿（`log.json`），印出兩個檔的路徑；再 `npm run doc:new -- <log.json>`（類型「內容」，要補充的話改完再跑）；最後 `npm run recent`（重寫 `docs/維護日誌/最近上線.md`，現況靠它跟上進度，11-29） |
| 9 | `npm run ship -- --title "…" --body-file <day:pr 印的 pr_body.md> --no-notice --after-deploy "gh workflow run discord-scheduled.yml --ref main"`（合併、等部署、**部署成功後發今日館訊**都在裡面。**只動內容的 PR，ship 在本機會跳過 npm test 和 build，改跑 `npm run day:check`**；CI 和部署照跑。劇情內容不用館方公告，所以 `--no-notice`） |
| 10 | 看 ship 最後有沒有 `✓ PR … 部署成功`、`部署後` 那條有沒有失敗（今日館訊；揭露那天自動多壹則「館裡有些不壹樣了」）。**印了 `✓ … 部署成功` 又沒有 `✗ 部署後` 就是做完了：不要再手動發 Discord**（W47 週一就因此重複觸發了壹次）。失敗照第五節 |

**排程用的腳本（11-16 起；都在 `tools/`，`package.json` 有對應的 npm script）**：`day:brief`（今天寫這張）、`day:carry`（留給明天）、`day:plan`（週一排週）、`day:new`（骨架）、`ledger -- today／day／reveal／written／apply`（帳本）、`svg`（特展畫）、`day:check -- --strict`（檢查）、`day:pr`（PR 說明和日誌草稿）、`doc:new`（日誌）、`ship`（上線）、`issue`（失敗開 Issue，第五節）、`fail:check`（看自動流程失敗通報、留言回報，第五節）。能用腳本的就用腳本，不要手打 JSON 結構、不要整份重寫帳本。

**週日清單**：週日除了壹般的每天，還要：(1) 結局書（`"ending": true`）；(2) 主線章節書（`main-sN`，一之十二）；(3) `week.json` 的 `answer`（疑點簿的答案）；(4) 季節線這週的章若還沒放書，今天一定要放；(5) 回聲週（這壹段的第 2 週）週日再做「這壹段的進展」四件事（一之四之三）；(6) 旅客理智走到 edge 的分岔結局放在這天（一之十一之二）。`day:plan` 週日會印、`day:new` 會建空殼、`day:check --strict` 會擋缺的（1）（2）（3）和回聲週的 `units.written`。

**（W48～W53 不適用，以 extend 為準）兩週壹段（11-16）**：`day:plan` 會印「這週是第 N 段的第 1 或 2 週」。第 1 週放揭露，第 2 週做這壹段的進展（地圖亮壹塊、主線書多壹頁、NPC 日報壹句）。帳本 `weeks.<週>` 要寫 `unit`、`unitRole`。做法看「一之四之三」；旅客理智走到 edge 的結局看「一之十一之二」。

失敗、來不及：第五節。上線後出問題：第四節。不能做的事：第六節。**這張清單只是順序；每壹步的規矩在 steps.md 和 rules.md。**
