# 每週劇情的排程：入口

> 最後確認：2026-12-11（Claude：拆成三份、加本週計畫、修過期的時間字句；晚上補沒劇本會擋。各節內容沒有逐節重新確認。改了 tools/content/day、tools/content/story 的工具，這三份要跟著改，`tools/check/flow_docs.cjs` 會擋）

兩個排程：週一排這一週，週二到週日寫今天。先跑 `npm run day:plan`，它會印到期清單、本週計畫、今天要做什麼。

- **每天必讀**：這份，加 [steps.md](steps.md) 裡今天那一節（週一看第一節，週二到週日看第二節）。
- **要排活動、賭場、NPC、地圖、股市時**：查 [rules.md](rules.md)（一之二～一之十一）。
- 失敗、來不及、暫停：steps.md 第五節。上線後出問題：第四節。不能做的事：第六節。
- **故事只看一份**：`npm run story:week -- --week 2026-W52` 印的本週計畫。收線、去處、理智檢定照 extend；`docs/規劃/劇情/卷二深層規劃.md` 只是寫法參考。

> **時間**（翊文 11-16 到 claude.ai 看過確認，維持不改）：排程是**每天 08:23（台灣時間）跑**，claude.ai 上顯示 Runs daily at 8:23 AM GMT+8。一次約 8～30 分鐘：PR 約 08:30 前後開、合併，部署完約 08:35～08:55，之後 ship 的 `--after-deploy` 才叫 Discord 發今日館訊。**遊戲 05:00 換日，所以排程開始時「今天」早就換日了，只是 08:23 以前今天的書還沒上**；每天的內容在 08:23 之後才出現是設計好的，不要寫「05:00 前要好」。這份說明裡其他寫「08:00」的地方，指的是「今天已經換日之後」，不是排程啟動的鐘點。
> 館訊和排程的時間配合（11-16，`tools/content/discord/announce.cjs`）：今天的 `dN.json` 要等排程合併進 `main` 才存在，所以沒有「內容還沒上線就先發舊的」的問題；定時備援的時間、等部署成功才發的規矩看 `steps.md` 第三節「立刻發 Discord」。
> 排程在 https://claude.ai/code/routines/trig_012nRLA2opvSjuzd6zJ7J6bV （「每日排程」，11-27 在這個帳號重建，舊的 trig_015j94DEvD1BZRJxQigtD2Xi 在另壹台電腦暫停；環境 Yi-Wen Cloud Session，模型 Opus 5.5，不接連接器，工具多開 WebSearch、WebFetch 搜新聞；實際用的模型和 `SHIP_AI` 環境變數有沒有設，也要看過設定確認——ship 預設署名 Claude Opus 5.5）。

> **【2026-W48～W53 以帳本 `extend` 為準（翊文 11-22）】**
> 1. 這六週每週都有揭露、加開和收線，**不用「兩週壹次、回聲週不放新細節、大揭曉週」的舊節奏**（下面凡是寫揭露週／回聲週／大揭曉週／兩週壹段的地方，W48～W53 都不適用；2027 年以後新的卷會另外寫）。
> 2. 每天照 `npm run day:plan` 印的「延伸世界」那段：這週的類、問題、三個去處、人物線、四問、這週收哪幾個謎、**今天（dN）照 extend 排的**（帳本 `extend.weeks.<週>.dayPlan`）。
> 3. 收線那天寫 `understand`：`layer` 必填，理智代價的 `san`、`successAside`、`failAside` 從 `cost.understand` 抄；帳本寫了「最多扣到剩幾點」就加 `sanFloor`（12-18，格式見 content/README.md）。
> 4. 八個謎全部在這六週收完（`mysteries[].closeBy`）；全館投票（12-12～12-15，12-16 公布）看 `extend.vote`、`extend.endings`。
> 5. 不確定時以 `extend` 為準，不要自己照舊段落補。
> 6. **照投票結果分三版的日子**：12-16、12-17（之後的收尾不分版，決定 0195），寫什麼看下面第一節的 0c。三版同壹天寫齊，不用查投票結果。
> 7. 帳本那天寫了「幕」（連幾天、照順序演、演完名牌或值班欄會變），照 content/README.md「幕 `scene`」寫進那天的 `dN.json`；寫到「你」的句子只放在幕裡，每日檔其他地方只寫別人也看得到的事（12-18）。

> **【每天指令序列（可以直接照抄；細節看標的節）】**
> ```
> 開始：沒有 node_modules 就 npm ci（不要 npm install）；git fetch origin
> 1 npm run day:plan            今天做什麼；最上面的【本週計畫】是這週唯一要照的故事（延伸週會印：這週的問題、三個去處、人物線、四問、這週收哪些謎、今天 dN 照 extend 排的）
> 2 開分支（day:plan 印的那條）；npm run day:new     週一建 week.json 和 d1 骨架，週二起只建今天的
> 3 npm run ledger -- today     帳本今天要看的（extend 也在裡面）
> 4 查新聞和政治梗（第一節）；週一填 week.json（第一節）；每天寫今天的 dN.json（第二節），照 dayPlan 今天那一項
> 4b 原味（決定 0192，一之四之五）：每天至少壹樣佩佩的東西；週三放 day:plan 印的「原味」那件；說明牌、書用短句，括號裡的你冷靜到荒謬
> 4c 今天只有一件事（2026-12-18 翊文：「不能看起來是流水帳」）：先寫出「因為昨天的什麼，今天發生什麼，什麼回不去了」，書、房間、任務、公佈欄都從這一件長出來；寫不出「因為」就換一件。三條（12-18 審查）：看懂要翻的那句也放公佈欄或書（只在房間 read_check 擋）、NPC 沒有今天的新事實就不出現、答案只在看懂講一次，週末的書不重講整週。一週留一天安靜的：只放必寫句和最少的量。市場新聞只留在財報頁，不當劇情的比喻
> 5 npm run ledger -- day --one "因為…，今天…，回不去的是…" --hook "…" --ties "…" --meme "…" --world "…" --side "…" --touched st-xxx    寫今天的帳本（揭露日自動 reveal）
> 6 npm run svg -- content/weeks/<週>/dN.json      有畫新圖才跑，用 Read 看 PNG
> 7 npm run day:check -- --strict                    要過（「原味（提醒）」那項的警告照改；改不了在 PR 說明寫原因）。2026-W52 起這週帳本沒有劇本、或劇本試讀沒過，這步會擋：不要自己寫劇本，停下來照 steps.md 第五節走備援、開 Issue
> 7b 每天上線前試讀（2026-12-19 起擋；翊文 12-18：「應該都要一天一天讀過」）：node tools/content/story/read_check.cjs --day <週>/dN，派三位讀者（一般玩家、漏看玩家、流水帳讀者），都 7 分以上才記 --day-record；不到就改今天的檔再讀。題目在 docs/規劃/劇情/README.md「寫劇本的流程」第 7 步。讀者叫不動就不上線，照第五節開 Issue
> 8 npm run day:pr；npm run doc:new -- <log.json>
> 9 npm run ship -- --title "…" --body-file <pr_body.md> --no-notice --after-deploy "gh workflow run discord-scheduled.yml --ref main"
> 10 看到 ✓ PR … 部署成功 就完成，不要再手動發 Discord
> 延伸週（W48～W53）每天另外對：extend（這週收哪個謎、三條線索、三個去處、只用審過的人物線）／四問（恐懼、代價、佩佩、嚇人展品，今天那一項）／收線那天的 understand（layer 必填，san 和旁白抄 cost.understand）
> 來不及、失敗、暫停：第五節（含「延伸週的最小集合」）。其他都是參考，要查再看。
> ```

---

## 先看這裡：壹頁清單（每天照這個走；翊文 2026-11-14：「稍微檢查一下每日排程要做的是，能不能優化，讓他方便做完事情，需要腳本也可以」）

**壹開始**：沒有 `node_modules` 就先 **`npm ci`**（**不要 `npm install`**：它會改 `package-lock.json`，11-15 被包進 PR；ship 現在會自動還原，但能不改最好）。`git fetch origin`，然後 `npm run day:plan`。它會印出今天是週幾、這週是揭露週／回聲週／大揭曉週、週包缺什麼、哪些 NPC 該補段、要建立哪些檔、最後要跑的指令（`npm run day:plan -- --week` 看這七天的節日）。**再跑 `npm run fail:check`**：看「自動流程失敗通報」有沒有新的失敗，有就查原因、留言回報（第五節「看自動流程失敗通報」；只查、只回報，不擋今天的劇情）。接著 `npm run ledger -- today`：只印帳本裡今天用得到的（主旨、這季這章、這週 weeks、還沒收的伏筆、提到這週的謎底、選戰線、揭露、季節線），**不用整份讀帳本**（它很大，約 190 KB）；要看別段用 `npm run ledger -- get <路徑>`。`content/schedule/settings.json` 暫停（`pause`、`pauseWeeks`）的話它會寫「暫停」：什麼都不寫，跳到第五節。

| 順序 | 週一（排這壹週，第壹節） | 週二到週日（寫今天，第二節） |
|---|---|---|
| 1 | 開分支（`day:plan` 印的那條）。讀〇的檔。**`npm run day:new`**：**週一先建這週的 `week.json` 骨架**（title／theme／question／summary〔新一季頭一週第壹行自動寫好〕、lines〔這週的線填「待寫」、主線 `main-sN`、季節線〕、5 個 weekly 空殼；`answer` 週日才寫，不放），再產生今天的 `dN.json` 骨架（要填的地方寫「待寫」，沒填完 `--strict` 會擋；已經有檔就不覆蓋，只印還差什麼；週日自動多結局書、主線章節書的空殼；順便印昨天留的鉤子和今天的揭露） | 同左 |
| 2 | **查新聞**（含政治梗）＋**揭露週檢查**（一之四、`docs/規劃/劇情/劇情揭露節奏.md`）→ 定這週的疑點、線、梗＋**挑子主旨**（一之四之二：1 主打、1 陪襯） | 查昨天到今早的新聞和政治梗；照 `weeks.<週>.question／hooks／motifs` 接昨天的鉤子（一之七） |
| 3 | 把 `week.json` 骨架的「待寫」填完（`fest`、`npc` 優先排在有趣味節日的那天，`day:plan` 會列出建議）：標題、疑點、劇情線、本週異狀、5 個每週任務（旁白）、**`events` 活動**（一之二）、**`casino` 賭場收藏**（一之三）、**`npc` 劇情日**（一之九之二）、**`fest` 預告活動**（一之九之三，`day:plan` 會建議店） | 寫今天的 `dN.json`：書、每日任務、今日特展（至少 1～2 幅 `svg` 新畫）、公佈欄、房間／`cellar` |
| 4 | 寫 `d1.json`（同右）＋`靈感來源.md` | **每天都要有**：至少 1 條 `clue`（一之四）、1 個政治梗、世界觀 `world／sideRefs`；`market` 世界股市新聞（一之十，週末可略）、`policy` 拚經濟政策卡（一之十之三，選填）、`real` 現實世界（一之六）、有的話季節線的書、賭場加碼 `casino`、Yuga 交任務（一之四） |
| 5 | NPC：補故事段、不夠 25 位旅客就補新的（一之十一） | NPC：推 1～2 位（一之十一）；週日放結局書＋**主線章節書**（第二節第 3 點） |
| 6 | 更新帳本（**用 `npm run ledger -- set／push <路徑> <值>`，壹次改壹個欄位，不要整份重寫**；例：`npm run ledger -- push weeks.2026-W47.hooks "d1：…"`）：`weeks.<週>`（main、subthemes、ties、news、question、motifs、hooks、world、sideRefs、memes、plan、beat）、foreshadow、lines | 更新帳本：**`npm run ledger -- day --one "因為…，今天…，回不去的是…" --hook "…" --ties "…" --meme "…" --world "…" --side "…" --touched st-count,st-outside`**（今天那幾行壹次寫完，自動補「dN：」，重跑會換掉不會變兩行；順便跑 `written`；今天是揭露日而且今天的檔有 clue，就自動 `reveal`）；同壹天有兩筆揭露想各自指定 clue：`npm run ledger -- reveal b01=c-a,c-b b24=c-x`；季節線、主線章、這壹段的 `written` 單獨補用 `npm run ledger -- written`；零散的多個欄位用 `npm run ledger -- apply 檔.json`（壹串 set／push 壹次做完）；伏筆收了標 `closed`（`ledger -- set foreshadow.<id>.closed true`）；GDP 公布期查壹下（一之九） |
| 7 | `npm run svg -- content/weeks/<週>/dN.json`（有畫新圖才跑，用 Read 打開它印的 PNG 親眼看過；雲端無頭 Chrome 截不到時它會自己改用 Playwright，不用另外寫截圖程式）→ **`npm run day:check -- --strict`**（也可以 `npm run day:check:strict`）：所有內容檢查壹次跑完，加上「今天一定要有的」（第三節第 1 點的清單）；沒過不要往下 | 同左 |
| 8 | **`npm run day:pr`**：照今天的 git diff 產生 PR 說明（`pr_body.md`，含警告）和日誌草稿（`log.json`），印出兩個檔的路徑；再 `npm run doc:new -- <log.json>`（類型「內容」，要補充的話改完再跑）；最後 `npm run recent`（重寫 `docs/維護日誌/最近上線.md`，現況靠它跟上進度，11-29） | 同左 |
| 9 | `npm run ship -- --title "…" --body-file <day:pr 印的 pr_body.md> --no-notice --after-deploy "gh workflow run discord-scheduled.yml --ref main"`（合併、等部署、**部署成功後發今日館訊**都在裡面。**只動內容的 PR，ship 在本機會跳過 npm test 和 build，改跑 `npm run day:check`**；CI 和部署照跑。劇情內容不用館方公告，所以 `--no-notice`） | 同左 |
| 10 | 看 ship 最後有沒有 `✓ PR … 部署成功`、`部署後` 那條有沒有失敗（今日館訊；揭露那天自動多壹則「館裡有些不壹樣了」）。**印了 `✓ … 部署成功` 又沒有 `✗ 部署後` 就是做完了：不要再手動發 Discord**（W47 週一就因此重複觸發了壹次）。失敗照第五節 | 同左 |

**排程用的腳本（11-16 起；都在 `tools/`，`package.json` 有對應的 npm script）**：`day:plan`（今天要做什麼）、`day:new`（骨架）、`ledger -- today／day／reveal／written／apply`（帳本）、`svg`（特展畫）、`day:check -- --strict`（檢查）、`day:pr`（PR 說明和日誌草稿）、`doc:new`（日誌）、`ship`（上線）、`issue`（失敗開 Issue，第五節）、`fail:check`（看自動流程失敗通報、留言回報，第五節）。能用腳本的就用腳本，不要手打 JSON 結構、不要整份重寫帳本。

**週日清單**：週日除了壹般的每天，還要：(1) 結局書（`"ending": true`）；(2) 主線章節書（`main-sN`，第二節第 3 點）；(3) `week.json` 的 `answer`（疑點簿的答案）；(4) 季節線這週的章若還沒放書，今天一定要放；(5) 回聲週（這壹段的第 2 週）週日再做「這壹段的進展」四件事（一之四之三）；(6) 旅客理智走到 edge 的分岔結局放在這天（一之十一之二）。`day:plan` 週日會印、`day:new` 會建空殼、`day:check --strict` 會擋缺的（1）（2）（3）和回聲週的 `units.written`。

**（W48～W53 不適用，以 extend 為準）兩週壹段（11-16）**：`day:plan` 會印「這週是第 N 段的第 1 或 2 週」。第 1 週放揭露，第 2 週做這壹段的進展（地圖亮壹塊、主線書多壹頁、NPC 日報壹句）。帳本 `weeks.<週>` 要寫 `unit`、`unitRole`。做法看「一之四之三」；旅客理智走到 edge 的結局看「一之十一之二」。

失敗、來不及：第五節。上線後出問題：第四節。不能做的事：第六節。**這張清單只是順序；每壹步的規矩在 steps.md 和 rules.md。**
