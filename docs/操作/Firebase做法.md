# Firebase 的做法

> 2026-11-08，Claude 寫。決定：`docs/決定/0021-部署改用Firebase.md`（翊文：「我目前想部屬在Firebase好了」「就用Firebase的網域」「然後兩個人的不同AI可以共同維護這個專案」）。
> 這份寫資料放哪裡、誰能讀寫、哪些事由 Cloud Functions 做、畫面的 `NET` 怎麼對過去。多人玩法的順序照 `docs/規劃/多人/多人實作.md`。

---

## 一、整體

```
瀏覽器（web/，Vite 打包）
  │  NET（web/src/core/net_firebase.js）：介面跟原本的 net.js 一樣
  ├─ Authentication：Google 登入
  ├─ Firestore：存檔、帳號、展廳、信箱
  ├─ Realtime Database：在線名單、給我的通知、邀請、隊伍
  └─ Cloud Functions（functions/）：伺服器說了算的事 → import shared/ 同一份規則
Hosting：放 dist/，網址 專案名.web.app
```

- **一個專案**：`pepe-museum`（網址 `pepe-museum.web.app`，決定 0023）。測試都在模擬器，不另外開測試專案。
- **本機**：Firebase 模擬器，專案名用 `demo-pepe4`。`demo-` 開頭的專案不用登入 Firebase、不會連到真的專案（官方的設計），兩個人的 AI 在自己電腦都可以跑。
- 原本的 Node 伺服器（`server/`、`db/`）11-20 翊文決定刪掉（要看舊程式去 git 歷史找）。

## 二、資料放哪裡

### Firestore

| 路徑 | 放什麼 | 誰能讀 | 誰能寫 |
|---|---|---|---|
| `members/{uid}` | 這個帳號是館友：`nick`、`invisible`、`joinedAt` | 館友 | 只有 Functions（`join` 檢查邀請名單之後建） |
| `invites/{email}` | 邀請名單；`admin: true` 的是管理員（第八節） | 沒有人（只有 Functions） | 翊文在 Firestore 後台（AI 碰不到） |
| `saves/{uid}` | 整份存檔：`data`（JSON 字串）、`rev`、`updatedAt` | 自己 | 自己，`rev` 一定要加一（防兩個分頁互相蓋）；Functions 改別人的存檔時也加一 |
| `halls/{uid}` | 訪客簿（M2）：誰哪一天來過、按讚、留言，格式見 `shared/social/visit.js`。展廳本身不另外存，別人來的時候 Functions 當場讀存檔、只取展廳那一部分（決定 0034） | 沒有人（只有 Functions） | 只有 Functions |
| `coopRuns/{pid}` | 舊的合作地下完整的一趟。12-24 收掉了，遊戲不再讀寫（只剩只讀的固定動作 `coop-status` 會數）；舊資料留著不刪 | 沒有人（只有 Functions） | 沒有人 |
| `casinoWallets/{uid}` | 賭場的籌碼錢包（`data`：JSON 字串，籌碼、成就、財產、統計；決定 0040） | 沒有人（只有 Functions） | 只有 Functions |
| `casinoRounds/{uid}` | 賭場現在這一手：洗好的牌、莊家的底牌都在裡面 | 沒有人（只有 Functions） | 只有 Functions，交易 |
| `casinoTables/{pid}` | 賭場同桌完整的一桌（`data`：JSON 字串：牌組、莊家底牌、每個座位的注和牌） | 沒有人（只有 Functions） | 只有 Functions，跟座位的錢包同一個交易 |
| `casinoHoldem/{pid}` | 德州撲克壹桌（決定 0150；`data`：JSON 字串：牌組、雙方底牌、座位的籌碼和投入） | 沒有人（只有 Functions） | 只有 Functions，跟座位的錢包同一個交易；全館日報算「打牌中」 |
| `casinoHoldemLog/{自動編號}` | 德州撲克每手的紀錄（桌、輸贏、抽水；給管理介面看串通） | 沒有人（只有 Functions） | 只有 Functions |
| `casinoHouse/main` | 莊家的錢（大家共用，可以破產） | 沒有人（只有 Functions） | 只有 Functions |
| `casinoLive/main` | 賭場「實況」現在的實況主和最近一則感謝（`data`：JSON 字串；決定 0053）。斗內時跟兩邊的錢包在同一個交易裡改；實況主還沒有錢包就當場補開場籌碼再加 | 沒有人（只有 Functions） | 只有 Functions，交易 |
| `casinoLegacy/{小寫 email}` | 舊 Discord 21 點的資料：`chips`、`achievements`、`properties`；翊文之後放。認領後多 `claimedBy`。**不放進 repo** | 沒有人（只有 Functions） | 翊文（後台）；Functions 只標 `claimedBy` |
| `mail/{uid}/items/{id}` | 伺服器的信（送佩佩、來訪的謝禮，之後的補償）。領了標 `claimed`，不刪 | 沒有人（瀏覽器叫 Functions 的 `socialNews` 拿） | 只有 Functions |
| `calls/{uid}/items/{id}` | 「請你去看我的展廳」（11-09）：編號 `call-日期-請的人`，同一天同一位只有一則（再請就蓋過去、變回沒看過）。看過標 `seen`，不刪 | 沒有人（瀏覽器叫 `socialNews` 拿；沒寫進規則，走「一律不准」） | 只有 Functions |
| `boards/{週}`、`boards/latest` | 每週排行榜（決定 0039）：榜單、建議、提醒、`posted`。只有暱稱和榜上的數字，沒有 uid、email。`latest` 在週一是上週的定稿，其他天每天改成本週到現在的榜單 | 館友 | 只有 `tools/content/discord/weekly_board.cjs`（Admin SDK） |
| `discordLinks/{discordId}`、`discordUids/{uid}` | Discord 聯動（決定 0051）：Discord 帳號 ↔ 遊戲帳號，兩邊都唯一、可以解除 | 沒有人（只有 Functions；走最下面的「一律不准」） | 只有 Functions |
| `discordCodes/{L碼、u uid、J碼、j discordId}` | 綁定碼（6 位數，10 分鐘）、自己加入的連結碼（16 個字，30 分鐘），用掉標記 | 沒有人 | 只有 Functions，交易 |
| `discordTries/{discordId}` | 綁定碼打錯幾次（10 分鐘內 5 次暫時擋） | 沒有人 | 只有 Functions |
| `discordBonus/{uid}` | 綁定獎勵領過了。**解除綁定不會刪**，所以每個遊戲帳號只送一次 | 沒有人 | 只有 Functions，跟錢包同一個交易 |
| `discordJoins/{discordId}`、`discordJoinDay/{台灣日期}` | 這個 Discord 帳號靠連結加入過（或被擋）、今天靠 Discord 加入幾人（上限 5） | 沒有人 | 只有 Functions |
| `discordTest/config` | **只有模擬器**：`tools/content/discord/discord_fake.cjs` 放的測試公鑰和伺服器 ID。正式環境不讀 | 沒有人 | 模擬器的測試 |
| `boards/{週}/private/people` | 那一週每個人的累計數字（圖鑑、書、展廳、地下），下週相減用。用 uid 當 key，所以放另一份：Firestore 的規則不能只擋一個欄位 | 沒有人（走最下面的「一律不准」） | 只有 `tools/content/discord/weekly_board.cjs` |

- 存檔用**一個字串欄位**放整份 JSON：Firestore 一份文件最多 1 MiB，欄位數也有上限；字串不用一層一層建索引（`firestore.indexes.json` 把 `data` 排除）。
- 沒有 `members/{uid}` 的人，什麼都讀不到、寫不了（`firestore.rules`）。這就是邀請制：Google 帳號誰都能登入，但不在名單上就進不了館。

### Realtime Database

| 路徑 | 放什麼 | 誰能寫 |
|---|---|---|
| `/status/{uid}` | `state`（online／away／offline）、`room`、`nick`、`at` | 自己；斷線時 `onDisconnect` 自動改成 offline |
| `/titles/{uid}` | 現在戴的稱號 `{ id, name }`（決定 0050）。只有 `functions/casino/core.js` 在換稱號、進館時寫；名字用錢包裡的，不信存檔 | 只有 Functions；館友讀得到 |
| `/casinoLive` | 賭場「實況」現在的實況主和最近一則感謝（決定 0053）：`{ seq, uid, nick, since, until, msg: { id, at, from, to, toUid, n } }`；沒人在播就沒有 `uid`。只有暱稱和 uid，沒有 email、錢包。真正的狀態在 Firestore `casinoLive/main`，這裡是交易成功後寫的鏡像（用 `seq` 擋晚到的舊資料）；畫面聽這裡，跳「感謝」和大廳的「正在實況」。規則有欄位白名單（`$other` 不准） | 只有 Functions；館友讀得到 |
| `/inbox/{uid}/{id}` | 給我的通知：被邀請、存檔被伺服器改了（`save_changed`）、有新的信（`mail_new`）、有人來過展廳（`hall_news`） | 只有 Functions；自己讀完刪掉 |
| `/invites/{iid}`、`/parties/{pid}` | 邀請、隊伍、一起玩的狀態（M3、M4） | 只有 Functions；成員可以讀 |
| `/sent/{uid}/{iid}`、`/partyOf/{uid}` | 這個人送出去還沒回覆的邀請（找舊邀請用，不用在 `/invites` 建索引）、現在在哪一隊 | 只有 Functions；`/partyOf/{uid}` 他自己讀得到（接回去用），別的誰都不能讀 |
| `/boardGift/{uid}` | 限時活動「一起下去」走完、那場已經收掉：留場次編號，斷線的人回來還領得到籌碼（決定 0236）；一個人一筆，下一場蓋掉 | 只有 Functions（`functions/coop/gift.js`）；誰都讀不到 |
| `/boardRun/{pid}` | 新的地下一起下去走到一半的那一場（`{ r 第幾步, j JSON 字串 }`，決定 0211）；隊伍解散就刪 | 只有 Functions（`functions/coop/board.js`）；隊員讀得到 |
| `/casinoView/{pid}/{uid}` | 賭場同桌給這個人看的樣子（`casTView`，加他自己的籌碼） | 只有 Functions；**只有他自己讀得到** |
| `/holdemTables/{pid}` | 德州現在開著的桌：大小盲、誰在桌上、幾個空位（決定 0267）。不放籌碼、牌、輸贏；隱身的不列 | 只有 Functions；館友都能讀 |
| `/holdemAsk/{uid}` | 他正在要求加入哪一桌（一次一桌） | 只有 Functions |
| `/holdemView/{pid}/{uid}` | 德州撲克給這個人看的樣子（`casHView`，加他自己的籌碼；對方的底牌是 -1） | 只有 Functions；**只有他自己讀得到** |
| `/casinoChat/{pid}`、`/casinoChatAt/{pid}` | 同桌說的話（最近 30 句，隊伍解散就清）、送太快的擋 | 只有 Functions；聊天隊員讀得到，`ChatAt` 誰都不能讀 |
| `/coopTalkLog/{這一趟}/{id}`、`/coopReports/{id}` | 舊的合作地下打的字的紀錄（誰、原文、變形後，不記 email）、檢舉。12-24 收掉了，不再寫（管理頁還會讀舊的檢舉）；舊資料留著不刪 | 誰都不能寫；玩家讀不到 |
| `/traces/...` | 留言牌、影子、幽影、誰借了誰的佩佩、還沒領的讚 | 只有 Functions；館友讀得到 |
| `/coopView`、`/coopChat`、`/coopChatLog`、`/lounge` | 舊的合作地下、交誼廳留下的資料。12-24 收掉入口，不再寫、瀏覽器也讀不到；舊資料留著不刪 | 誰都不能讀寫 |

- 在線名單：每個人聽 `/status`（10 人，一次全讀沒問題）。隱身的人寫 offline。
- 「在哪裡」：換房間寫自己的 `room`。

## 三、Cloud Functions（伺服器說了算）

都用 callable（`onCall`）：瀏覽器呼叫、帶著登入憑證，Functions 檢查是館友才做。（排程和公開 JSON 那幾支不是 callable。）

下表只寫主要的。全部有哪些看 `functions/index.js`，`casino` 有哪些動作看 `functions/casino/core.js`。

| 名字 | 做什麼 | 哪一步 |
|---|---|---|
| `join` | 第一次登入：email 在邀請名單上 → 建 `members/{uid}`。網址帶 `?join=碼`（Discord 的 `/pepe-加入`）時多傳 `{ code }`：碼有效就建館友、建 `invites`（`source: "discord"`）、綁定、發獎勵；沒帶碼完全照舊 | M1、決定 0051 |
| `discordBot` | **不是 callable，是 HTTPS（`onRequest`）**：Discord 的 Interactions Endpoint。驗 ed25519 簽名（`req.rawBody`、`X-Signature-*`），過不了 401；沒設定 503；PING 回 PONG；只收設定的伺服器。`/pepe-…` 指令當場讀寫、回覆（`functions/discord/bot.js`；清單和規則 `shared/discord/core.js`） | 決定 0051 |
| `discordLinkCode`、`discordLinkState`、`discordUnlink` | 遊戲裡的「綁定 Discord」：拿 6 位數碼、看狀態（`configured` 是 false 就是還沒開通，畫面不顯示）、解除（`functions/discord/link.js`） | 決定 0051 |
| `invite`、`inviteReply`、`partyAction` | 邀請、隊伍（準備、挑佩佩、開始、離開）。兩個人一起融合就是 `partyAction` 的 `start`：讀兩份存檔 → `shared/core/systems.js` 的 `fuseTogether` → 兩份都寫回 → 通知 | M3 |
| `boardStep` | 新的地下一起下去（決定 0211）：開隊、帶的道具、出發、動一步、復原、結束回合、時間到。走到一半的那場放 Realtime Database `/boardRun/{隊伍}`；開始時只讀存檔（`shared/cellar/board_party.js`、`functions/coop/board.js`） | 12-22 上線 |
| `coopTrace` | 報告掛展廳；留言牌、按讚、領讚的靈感、影子、幽影（`shared/coop/trace.js`） | M2、M6 |
| `visitHall`、`hallAct` | 走進館友的展廳（給展廳那一部分、記來訪、寄謝禮）、按讚、留言 | M2 |
| `sendGift`、`claimMail` | 送佩佩（同一個交易從自己的收藏拿掉、寄進對方的信箱）、領信（同一個交易放進存檔、把信標成領過） | M2 |
| `hallCall` | 請館友來看我的展廳（11-09，取代分享碼）：沒有獎勵，同一位可以一直請，自己的展廳要開館；寫 `calls`、送 `hall_call` 通知（`shared/social/gifts.js` 的 `checkHallCall`、`shared/social/visit.js` 的 `stepHallCall`） | M2 |
| `visitWeekly` | 跟館友比本週特展（11-09，取代特展碼）：只讀，檢查對方是館友，只回那一週的最高分和展台（`weeklyView` → `stepWeeklyView`，格子走 `cleanHallSlot`）；不算來訪、不寄信；對方沒開館、這週沒擺過就只回旗標 | M2 |
| `socialNews` | 我的新消息：還沒領的信、誰來過我的展廳、誰請我去看展廳（`calls`；`seenCalls` 把處理過的標起來） | M2 |
| `adminCheck` | 我是不是管理員：回傳 `{ admin }`。畫面登入後問一次，決定選單要不要多「管理員」 | 決定 0033 |
| `adminOverview` | 大家的進度（只讀）：讀 `members`、`saves`、`/status`，用 `shared/game/admin.js` 算成摘要。不是管理員回「沒有權限」。不回傳 email、uid、整份存檔 | 決定 0033 |
| `casino` | Hamachi 賭場（決定 0040）：`open`（錢包、舊資料有沒有）、`deal`、`hit`、`stand`、`relief`、`pack`、`buy`、`exchange`、`title`、`hang`、`legacy`（認領）、`econ`（拚經濟，決定 0052）、`live`（誰在實況）、`liveOn`、`liveOff`、`donate`（實況和斗內，決定 0053；實況主離線看 `/status`）。規則 `shared/casino/` | 決定 0040 |
| `casinoTable` | 賭場同桌：`open`（開桌）、`join`（入座）、`bet`、`hit`、`stand`、`tick`（時間到往下走）、`say`（短句、打字）、`npcCancel`（不等別桌那位旅客了，`casinoHoldem`、`casinoRace` 也有；決定 0278）。離桌用 `partyAction` 的 `leave`（掛鉤幫他離桌）。規則 `shared/casino/table.js` | 決定 0040 |

- **規則同一份**：部署前把 `shared/` 複製進 `functions/shared/`（`firebase.json` 的 predeploy），Functions import 它。
- **骰子**：`shared/core/logic.js` 的 `RNG` 是整個程式一個。Functions 每次呼叫自己一個執行環境，算之前 `setRng(這次的骰子)`、算完換回來，中間不 `await`。
- **「今天」**：全部照台灣時間 05:00 換日（決定 0019）。11-09 起遊戲裡的一天也是（不再是 15 分鐘一天）。Functions 要「今天」一律 `taipeiDay(Date.now())`（`shared/core/logic.js`，用伺服器的時間），改存檔前先 `ensureDay(P, 今天)`。Functions 裡 `nowMs()` 就是伺服器的 `Date.now()`（不要在 Functions 用 `setNowClock`、`setDayClock`）。畫面那邊的「現在」登入後也照網路的時間（決定 0026）。

## 四、畫面的 NET

網路的介面（`info`、`login`、`restore`、`logout`、`updateMe`、`loadSave`、`save`、`saveSoon`、`flush`、`saved`（先存檔，最多等幾秒，回有沒有存好）、`connect`、`where`、`send`、`on`、`me`、`state`、`roster`、`rev`、`loggedIn`），`web/src/core/net_firebase.js` 照這個介面接 Firebase：

| NET | Firebase |
|---|---|
| `info()` | `{ auth: "firebase", emulator: true/false }` |
| `login()` | 正式：Google 登入（彈出視窗）。模擬器：打名字就登入（模擬器接受假的 Google 憑證） |
| `restore()` | 等 Auth 告訴我上次登入的是誰 |
| `loadSave()`、`save()` | `saves/{uid}` 的交易：讀到的 `rev` 跟上次的不一樣 → `conflict` |
| `connect()`、`where()`、`roster` | `/status`：寫自己的、聽全部的、`onDisconnect` |
| `send(msg)` | 不用了，固定回 `false`（邀請、隊伍直接叫 Function） |
| `on("message")` | 聽 `/inbox/{uid}` |
| `readBoard()` | 讀 `boards/latest`（本週榜單，決定 0039）。只有 Firebase 版有 |

- 開發時網址帶 `?user=名字`：這個分頁自己登入（登入狀態只放在這個分頁），一台電腦開幾個分頁就是幾個人，跟原本一樣。
- `ui_login.js` 看 `info().auth`：模擬器 → 打名字；正式 → 「用 Google 登入」。

## 五、本機怎麼跑

```bash
npm run emulators   # Firebase 模擬器（要 Java 21；第一次會下載模擬器，約 100 MB）
npm run dev         # 遊戲（Vite），開發時自動連模擬器
```

- 模擬器的管理畫面：http://localhost:4400（看資料、看登入的人）。
- 連接埠（`firebase.json`）：Auth 9099、Firestore 8180、Realtime Database 9100、Functions 5101、Hosting 5050、管理畫面 4400。翊文的電腦 8080、9000、4000 已經有別的程式在用，所以不用預設的。
- **模擬器的 Realtime Database 規則**：`npm run emulators` 把規則放在 `demo-pepe4-default-rtdb`，遊戲用的是 `demo-pepe4`，所以本機其實沒有規則。要測「玩家讀不到」：開好之後跑 `node tools/dev/emu/emu_rules.cjs`（第 N 套前面加 `EMU_SET=N`）。
- 模擬器關掉資料就沒了；要留著用 `--export-on-exit`（`npm run emulators` 已經設好，放在 `.firebase-data/`，不進 repo）。
- 同時開好幾套（好幾個分支各測各的 Functions）：`EMU_SET=1 npm run emulators`，連接埠都加 1000×EMU_SET（管理畫面 5400），資料不存；網頁要連同一套：`VITE_EMU_SET=1 npm run dev -- --port 5190 --strictPort`。會有一行「multiple instances」的警告，沒關係。

## 六、部署（兩個人的 AI 一起維護）

照規劃第七節：

- AI 只改 repo、開 PR；**部署只由 GitHub Actions 做**。
- PR：只跑測試、打包，**不部署**（只有一個專案，預覽網址會連到正式的資料，決定 0023）。
- 合併到 `main`：部署到正式專案（Hosting、Functions、資料庫規則）。測試過 AI 就可以自己合併、壞了也可以自己退版（決定 0024）。
- 部署用的服務帳號金鑰只放 GitHub Secrets；兩邊的 AI 都拿不到。
- 兩邊的 AI 只看本機模擬器。Firebase 官方的 MCP 不要連正式專案（Claude Code：`claude mcp add firebase npx -- -y firebase-tools@latest mcp`；Antigravity：MCP Servers → Firebase）。

### 部署用的服務帳號（翊文做一次，AI 不能做：金鑰是密碼）

1. Google Cloud 主控台（專案選 `pepe-museum`）→「IAM 與管理」→「服務帳戶」→「建立服務帳戶」，名字 `github-deploy`。
2. 給它這些角色：**Firebase 管理員**、**Cloud Functions 管理員**、**服務帳戶使用者**。第一次部署如果說少了權限，照錯誤訊息再加（常見的是「Artifact Registry 管理員」「服務使用情形消費者」）。
   - **Cloud Scheduler 管理員**（11-13 加）：有排程的 Function（台股盤中 `stockTwTick`、美股盤中 `stockUsTick`）要它。專案也要先開 Cloud Scheduler API（https://console.cloud.google.com/apis/library/cloudscheduler.googleapis.com?project=pepe-museum）；部署帳號自己開不了，翊文開。沒有的話整次部署失敗（錯誤：Permissions denied enabling cloudscheduler.googleapis.com，或少 cloudscheduler.jobs.update）。
3. 點進這個服務帳戶 →「金鑰」→「新增金鑰」→ JSON，會下載一個檔。
4. GitHub repo →「Settings」→「Secrets and variables」→「Actions」→「New repository secret」：名字 `FIREBASE_SERVICE_ACCOUNT`，內容貼那個 JSON 檔的全部文字。
5. 下載的那個檔刪掉（不要放進專案資料夾、不要傳給任何人，包括 AI）。

放好之後，下一次合併到 `main`（或在 GitHub 的「Actions」→「Deploy」按「Run workflow」）就會部署。

## 七、要翊文做的（AI 不能做：開帳號、付款、接受條款）

11-08 做到哪：

- [x] 開專案 `pepe-museum`（網址 `pepe-museum.web.app`）。
- [x] Blaze：走 Google Cloud 的免費試用（抵免額 NT$9,727）。**2027-02-07 之前要按「升級」改成付費帳戶，不然服務會停。**
- [x] 註冊網頁應用程式 `PEPE_MUSEUM`，設定寫進 `web/src/core/firebase_config.js` 的 `prod`。
- [x] Authentication 打開 Google 登入（公開名稱「佩佩博物館2」）。
- [x] Firestore（`(default)`、asia-east1、正式版模式、每日備份 30 天）。
- [x] Realtime Database（asia-southeast1、鎖定模式）。
- [x] 設預算通知（Google Cloud →「帳單」→「預算和上限」）：每月 1,000 元，到 50%、90%、100% 各寄一封信（12-25）。
- [x] 開 GitHub repo（公開），把一起開發的朋友加進來。
- [ ] 一起開發的朋友：`pepe-museum` 給「檢視者」（Viewer）。
- [x] 部署用的服務帳號和金鑰（上面「部署用的服務帳號」那一段）。

### 用量和費用怎麼看（2026-12-25）

- **看哪裡**：控制台「用量與帳單」看每一項花多少（台幣，最多晚 24 小時）；Hosting 的「用量」頁一天更新一次。
- **每次部署都會多留一整份舊網站**。一天部署快一百次的時候，一天多大約 10 GB。免費只有 10 GB，超過的每 GB 每月 0.026 美元。
- **翊文 12-25 設成只留 10 個舊版本**（Hosting →「舊有版本」左下角「版本儲存空間設定」），10 個大約 400 MB。從最舊的開始刪，要一點時間。退版走 `git revert` 重新部署，用不到更舊的。
- **最花錢的是 Cloud Functions**，大約佔九成。叫用次數最多的是每分鐘跑的 `copyTick`、`stockUsTick`；`discordBot` 一直開著也要錢。每支跑多久用固定動作 `fn-latency` 看（只讀）。
- **預算通知要把「其他優惠」的勾取消**：不取消的話，抵免額會把費用抵成 0，永遠不會通知。原本就是這樣，12-25 才改好。
- **預算選「僅傳送警告」，不要選「強制執行支出上限」**：超過時 Google 會把服務停掉，遊戲就不能玩。
- 收到通知信，用 `fn-latency` 看是哪一支變多。
- 加新的定時函式、改成常駐以前，先想要不要那麼常跑。

## 八、管理員（翊文在後台設，決定 0033）

管理員只看得到大家的進度，不能改（`functions/game/admin.js`、`shared/game/admin.js`、`web/src/panels/ui_admin.js`）。程式裡不寫死任何 email、uid，名單就是 `invites`。

翊文怎麼把自己設成管理員（AI 不能做，AI 碰不到正式的 Firebase）：

1. Firebase 主控台（專案 `pepe-museum`）→「Firestore Database」→ 集合 `invites`。
2. 打開自己的 email 那一筆。文件 ID 要全部小寫，跟登入的 Google 帳號一樣。沒有那一筆就新增一筆。
3. 按「新增欄位」：名稱 `admin`，類型 `boolean`，值 `true`。要選 boolean，不要打成字串。
4. 回遊戲重新整理：進館後右上角「選單」多一項「管理員」。

- 拿掉：把 `admin` 刪掉或改成 `false`，下次登入選單就沒有了；已經開著的畫面，按「重新整理」會變成「沒有權限」。
- 那一筆有 `disabled` 就不算管理員。
- Functions 看的是登入 token 的 email（小寫，`email_verified` 要是 true）。

在模擬器測（只用假帳號）：

1. 算出假帳號的 email：`node -e "console.log('dev-' + Buffer.from('測試管理').toString('hex').slice(0, 40) + '@dev.local')"`。
2. http://127.0.0.1:4400/firestore → `invites` → 新增文件，文件 ID 是那個 email，欄位 `admin`，類型 boolean，值 true。
3. 開 `http://localhost:5173/?user=測試管理`，進館 → 選單 → 管理員。

## 九、固定動作（決定 0038）

翊文跟 AI 說要做什麼（例如「邀請 xxx@gmail.com」），AI 按 GitHub 上的 `firebase-task.yml`；金鑰在 GitHub Secrets，AI 拿不到。翊文也可以自己到 GitHub 的 Actions 頁按。

| 動作 | 做什麼 |
|---|---|
| `invite` | 把一個 Gmail 加進邀請名單（可以帶名字）；被停用的會恢復 |
| `admin-on`、`admin-off` | 設或取消管理員 |
| `disable`、`enable` | 停用或恢復邀請。停用只擋還沒加入的、讓管理員失效；已經加入的還進得去 |
| `stats` | 合起來的數字：邀請、管理員、館友、有存檔的、最近 24 小時和 7 天有存檔的。沒有 email、名字 |

```bash
gh workflow run firebase-task.yml -f action=stats
```

另外還有查問題、改經濟資料的固定動作（有的會讀存檔，有的會寫正式資料），看 `伺服器除錯.md` 的工具那一節和 `tools/fb/fb_task.cjs` 的 `ACTIONS`。會寫東西的翊文要求才按；只讀的 AI 自己跑（決定 0158）。email、名字在紀錄裡遮掉，不寫進 repo。

## 十、每週排行榜（決定 0039）

`.github/workflows/weekly-board.yml` 跑 `tools/content/discord/weekly_board.cjs`，規則在 `shared/social/board.js`。金鑰照 `firebase-task.yml` 的做法（寫暫存檔、用完 `if: always()` 刪）。

- **什麼時候**：每週一台灣時間 05:15（cron `15 21 * * 0`，UTC 週日 21:15）。GitHub 的排程可能晚幾分鐘，只在預設分支跑。
- **算哪一週**：一律是剛過完的那一週。週三手動按，算的也是上一週。
- **每天更新**：台灣 05:35 把這週到現在的榜單寫進 `boards/latest`，不發 Discord，週一跳過（手動是 `daily` 選項）。
- **順序**：讀 `members`、`saves` → 跟 `boards/{上週}/private/people` 相減 → 先寫快照（`boards/{週}`、`boards/{週}/private/people`、`boards/latest`）→ 再發 Discord → 發了才記 `posted`。
- **Discord 沒放或發失敗**：快照已經寫了。再跑一次會用同一份榜單補發（不重算）。發失敗那次的 Actions 會是紅的；沒放金鑰是綠的。
- **同一週不發兩次**：看 `posted`。`force` 會重算、再發一次，數字會變成現在的。
- **沒有人有進度**：快照照寫，不發。
- **紀錄**：只印榜單文字和幾份存檔讀不了（只有數字）。沒有 email、uid、存檔內容。

手動按（AI 只有翊文要求時才能按，跟固定動作一樣）：

```bash
gh workflow run weekly-board.yml -f dry_run=true             # 只印不發：不寫 Firestore、不發 Discord（手動的預設）
gh workflow run weekly-board.yml -f dry_run=false            # 照正常的流程
gh workflow run weekly-board.yml -f dry_run=false -f force=true   # 這週發過了也重算、再發一次
```

在模擬器測（只用假資料）：

```bash
EMU_SET=4 npm run emulators        # Firestore 在 12180
FIRESTORE_EMULATOR_HOST=127.0.0.1:12180 node tools/content/discord/weekly_board.cjs --dry-run --now 2026-11-16T05:15:00+08:00
```

有 `FIRESTORE_EMULATOR_HOST` 就一定不發 Discord，就算環境變數有金鑰也一樣。`--now` 只有連模擬器時能用。

## 十一、Discord 聯動第一步（決定 0051）

規劃在 `docs/規劃/多人/Discord聯動規劃.md`。程式：`functions/discord/bot.js`（入口 `discordBot`）、`functions/discord/data.js`（Firestore 交易）、`functions/discord/link.js`（遊戲裡的三個 callable）、`functions/discord/config.js`（設定）；規則 `shared/discord/core.js`；畫面 `web/src/panels/ui_discord.js`（選單 → 我的帳號 → Discord）。

- **設定**：`functions/discord/config.js` 的 `DISCORD` 有三個欄位（Application ID、Public Key、Guild ID），**翊文 11-09 給了，已經填好**。都不是密碼。空的時候 `discordBot` 回 503、遊戲裡不顯示「綁定 Discord」，其他 Function 不受影響。Bot token 第一步用不到。
- **3 秒**：不另開 codebase、不用 `FUNCTION_TARGET` 懶載入、不設 `minInstances`。量過：載入整個 `functions/index.js` 1.3 秒、只載入 `options.js` 加 Firebase 兩個套件 1.2 秒，差 0.1 秒，時間幾乎都花在 Firebase 的套件上，拆也省不了。指令都只讀、寫幾份文件就回，不先回「處理中」。正式環境的冷啟動還沒量；若常超過 3 秒，才設 `minInstances: 1`（要先查價再問翊文）。
- **獎勵**：`functions/discord/data.js` 的交易裡讀 `casinoWallets/{uid}`（沒有就用 `casWalletFix` 開一個：開場籌碼照給，再加 `NUM.discord.linkBonus`）和 `discordBonus/{uid}`，沒領過才寫兩份。跟賭場搶同一份文件，Firestore 會讓一邊重試。不從莊家扣。
- **模擬器測試**：`npm run local -- --set 5 --port 5285`（背景）→ `node tools/content/discord/discord_fake.cjs --set 5`。它每次產生新的金鑰組放進模擬器的 `discordTest/config`，`functions/discord/config.js` 只在 `FUNCTIONS_EMULATOR === "true"` 時讀它（環境變數 `DISCORD_TEST_PUBLIC_KEY`、`DISCORD_TEST_GUILD_ID` 也行），repo 裡沒有任何金鑰。
- **Firestore 規則沒改**：這些集合都走最後一條「一律不准」（`test/discord/discord_bot.test.cjs` 擋「規則裡不准出現 discord」）。

### 要翊文做的（AI 碰不到）

1. （做好了）Discord 開發者頁面（discord.com/developers/applications → 選 Yuga Bot → General Information）：複製 **Application ID** 和 **Public Key**，給 AI。
2. （做好了）Discord 軟體 → 使用者設定 → 進階 → 開「開發者模式」→ 對佩佩博物館伺服器按右鍵 → 「複製伺服器 ID」，給 AI。AI 把三個填進 `functions/discord/config.js`、合併部署。
3. 開發者頁面 → OAuth2 → URL Generator：Scopes 勾 `applications.commands`（加上 `bot` 如果還沒邀請過），用產生的網址重新邀請 bot 進伺服器（已經有 `applications.commands` 就不用）。
4. GitHub → Actions →「註冊 Discord 斜線指令」→ Run workflow，填 Application ID 和伺服器 ID（`DISCORD_BOT_TOKEN` 用現有的 Secret）。成功後在 Discord 打 `/pepe` 會列出清單上的指令。
5. 部署之後，開發者頁面 → General Information →「Interactions Endpoint URL」填 `https://asia-east1-pepe-museum.cloudfunctions.net/discordBot`（部署完以 Firebase 主控台 → Functions 顯示的網址為準）→ Save。Discord 會先送 PING 驗證；**第一次可能因為冷啟動超過 3 秒存不起來，再按一次 Save 就好**。
6. 在真的頻道試：`/pepe-莊家`、`/pepe-加入`、遊戲裡拿碼再 `/pepe-綁定 碼`；請 AI 或自己看 Firebase 主控台 → Functions → `discordBot` 的紀錄，每個指令有一行「指令名 加毫秒」，那就是正式環境的回應時間。

## 十二、Discord 聯動第二步、第三步（決定 0051）

規劃和做法在 `docs/規劃/多人/Discord聯動規劃.md` 的第二步、第三步。程式：`functions/discord/out.js`（outbox 和發送）、`functions/discord/play.js`（在 Discord 玩）、`functions/casino/core.js`（`playCore` 和 `act…`）；規則 `shared/discord/out.js`、`shared/discord/play.js`。

### 第二步：遊戲大事發到頻道

- **資料**（都只有 Functions 碰得到，`firestore.rules` 沒動）：`discordOutbox/{事件id}`（`kind`、`text`、`status`：pending → sending → sent／merged／skipped／failed）、`discordOutboxState/{kind}`（`{ at }` 上次發出的時間，冷卻用；21 點是 `bj-{uid}` 存併單的狀態）。模擬器才有的：`discordTest/out`（控制「有沒有 token」「發送會不會失敗」）、`discordTestSent/{id}`（模擬器「會發的訊息」）。
- **寫入**：遊戲交易成功**之後**呼叫 `outHouse`、`outJoin`、`outLiveOn`、`outDonate`、`outBj`；內部包了 try／catch 和 2 秒逾時，寫不進去只記錄，永遠不丟錯。
- **發送**：`discordOutboxSend`（`onDocumentCreated("discordOutbox/{id}")`，地區跟著全域設定 asia-east1，跟 Firestore 同一區）。一個交易裡檢查：還是 pending、不太舊、有 token、冷卻過了，才改成 sending 並記下冷卻時間；然後打 Discord 的 API。失敗記 `failed` 和原因，不重試。
- **Token**：`.github/workflows/deploy.yml` 部署前用 `printf` 把 `DISCORD_BOT_TOKEN`、`DISCORD_CHANNEL_ID`（GitHub Secrets，就是發公告用的那組）寫進 `functions/.env`（`.gitignore` 擋住），部署完不管成不成功都用 `trap` 刪掉。Function 讀 `process.env`；沒有就不發、不報錯。不用 `defineSecret`（secret 不存在會讓整個部署失敗）。`test/discord/discord_out.test.cjs` 檢查這些寫法。換了 token 或頻道，要從 `main` 手動跑一次 Deploy 才會生效（只換金鑰，函式的內容沒變，自動部署不會重新部署函式）。
- **模擬器絕不連真的 Discord**：`FUNCTIONS_EMULATOR === "true"` 時完全不看環境變數裡的 token，也不呼叫 `fetch`。
- **可能卡住的地方**：這是專案第一個 Firestore 觸發的 Function。第一次部署時，Google Cloud 可能要先開 Eventarc API，或給部署用的服務帳號權限；失敗的話看 Actions 的錯誤訊息，其他 Function 不受影響。

### 第三步：在 Discord 玩

- **共用規則**：`playCore(me, email, opts, fn)` 是原本 `play` 的內容；遊戲的 `play(req, …)` 只是 `playCore(me, emailOf(req), …)`。`deal`、`hit`、`stand`、`pack`、`buy` 在交易裡做的事是 `actDeal`、`actHitStand`、`actPack`、`actBuy`，拚經濟是 `econCardDo`，遊戲的 switch 和 Discord 都呼叫它們；實況、斗內是 `liveAct`。
- **3 秒**：每個動作當場做完交易就回，不先回再繼續做。
- **按鈕**：`custom_id` 是 `bj:hit|stand:{seq}:{Discord ID}`（餐車選單是 `food:{Discord ID}`）。按了之後用 type 7 把原本那則訊息換掉。

### 存檔衝突的結論（21 點和餐車會改存檔）

- 伺服器端：`playCore` 在同一個交易裡讀錢包、牌局、莊家、存檔，寫回時存檔的 `rev` 加一，交易成功後才用 `inbox` 通知 `save_changed`（`why: "casino"`）。Discord 和遊戲走同一條路，兩邊同時按，Firestore 會讓其中一邊重試。模擬器實測：餐車加心情後 `saves/{uid}` 的 `rev` 7 → 8、心情真的加了、`inbox/{uid}` 有 `save_changed` 的 `rev: 8`。
- 遊戲分頁同時開著（只讀程式確認，沒有在瀏覽器試）：分頁存檔用交易檢查 `rev`（`web/src/core/net_firebase.js` 的 `save()`），現在的 `rev` 跟手上的不同就不寫、發 `conflict`，不會蓋掉伺服器剛寫的值；分頁連著的話收到 `save_changed` 會先丟掉還沒送出去的存檔再重讀（`reloadSave`，`web/src/panels/ui_login.js`），所以伺服器的值不會被舊的蓋掉。**代價**（原本就有，賭場在別的分頁玩也一樣）：分頁裡「幾秒內還沒存出去」的操作，會在 Discord 動作之後被丟掉。分頁沒連線的話，之後存檔會碰到 conflict，改用伺服器的那份。
- 改哪位參觀者：存檔裡 `profiles.challenge`，跟遊戲裡的賭場一樣。沒有存檔或沒有挑戰模式的人，Discord 只算籌碼，沒有心情、理智的變化。自由模式也沒有。
