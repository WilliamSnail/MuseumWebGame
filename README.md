# 佩佩博物館2（第 4 版，多人版）

> 最後確認：2026-12-25（Claude：加了多個 AI 協作；其餘 11-29 新人演練走過）

朋友之間的網頁遊戲。第 4 版＝**多人版**。

- 主旨是「客製化自己的佩佩」：在博物館裡解鎖選項、做佩佩、收藏、擺展廳，選項彼此組合出很多可能性。
- 規則借用克蘇魯的呼喚（CoC）：擲 d100、理智檢定、瘋狂、怪癖。
- 第 4 版要做成大家登入同一間線上博物館，一起參觀展廳、送佩佩、一起融合、組隊下地下收藏庫、比賽（`docs/規劃/總規劃/README.md`）。
- 多人版已經上線：館友在線、參觀展廳、送佩佩、合作下地下、賭場、銀行、股票、每週劇情都在正式版。做到哪看 `docs/現況.md`，誰在做什麼跑 `npm run team`（每組一份 `docs/進度/`）。
- 正式網址：`pepe-museum.web.app`（Firebase，決定 0021、0023）。合併到 `main` 就自動部署。

## 這也是多個 AI 協作的測試

這個專案有兩個目的：做一個朋友之間玩的遊戲，也測試**好幾個 AI agent（session）能不能一起做好一個真的在線上的專案**。

- **人決定，AI 做**：方向、規則由翊文決定，設定和感覺由翊文和總 session（AI）一起決定，用字由總 session 決定；寫程式、畫面、數值、劇情草稿、測試、上線大多由 AI 做。
- **各有分工**：一個總 session 接需求、派工、放行，其他的分別負責劇情、美術、立體動畫、數值、程式、測試，彼此傳訊息、交接。每天的內容另外由雲端的排程做。
- **靠 repo 合作，不靠記憶**：誰在做什麼寫在路線圖，為什麼這樣做寫在決定紀錄，做了什麼、測了什麼寫在維護日誌。
- **錯過的事寫成檢查**：同樣的錯不只提醒一次，寫成自動檢查，沒過就不合併。
- **看得到是誰做的**：每篇日誌和 commit 都寫是哪個 AI 模型，日誌還寫是哪個 session。

想看怎麼合作：`docs/操作/session分工.md`（誰負責什麼）、`docs/操作/一起開發.md`（兩個人和他們的 AI）、`docs/維護日誌/README.md`（每次改了什麼）。

## 從這裡開始

| 你是 | 先看 | 接著 |
|---|---|---|
| 第一天來的人 | 下面「第一次怎麼開始」把遊戲跑起來 | `docs/README.md`（文件地圖）→ `docs/規則/架構.md`（程式怎麼分） |
| 想照著做一次完整流程 | `docs/操作/加一個新展品.md`（從改程式到上線） | `docs/操作/新人演練.md`（每月檢查一次文件找不找得到） |
| 一起開發的人（翊文、Yuga）和他們的 AI | `docs/操作/一起開發.md`（開工先看什麼、撞檔、交接、誰決定什麼） | `AGENTS.md` |
| 要改文字的人（例如 Yuga） | `docs/操作/改文字.md`（哪句字在哪個檔、怎麼看） | 改完 `npm run ship` |
| 正在做的人 | `docs/進度/`（每組一份，誰在做什麼；一起看：`npm run team`）、`docs/現況.md`（坑和已知問題） | `docs/決定/README.md`（為什麼這樣做，照系統分） |
| 寫劇情的人 | `docs/規劃/劇情/README.md`「寫劇本的流程」 | `docs/規劃/劇情/世界規則重塑.md` |
| AI | `AGENTS.md` | 它列的讀序 |
| 找某個腳本 | `tools/README.md` | |

---

## 第一次怎麼開始（一起開發的朋友看這段）

1. 裝好：**Git**、**Node.js 22.13 以上**、**Java 21**（Firebase 模擬器要用；Windows：`winget install --id EclipseAdoptium.Temurin.21.JDK -e`）、**GitHub 的指令工具 `gh`**（Windows：`winget install --id GitHub.cli -e`，裝好跑 `gh auth login` 登入自己的帳號；`npm run team`、`npm run ship` 都靠它）。
   - repo 是公開的，commit 上的信箱大家看得到。不想公開，就到 GitHub 的 Settings → Emails 打開「Keep my email addresses private」，把那個 noreply 信箱填進 `git config --global user.email`。
2. 把 repo 抓下來：`git clone <repo 網址>`，進到資料夾。
3. 裝套件（第一次）：

   ```bash
   npm install
   npm --prefix functions install
   ```

4. 開兩個終端機：

   ```bash
   npm run emulators   # Firebase 模擬器（登入、存檔、館友都在這裡；第一次會下載約 100 MB）
   ```

   ```bash
   npm run dev         # 遊戲，打開 http://localhost:5173/?user=小明
   ```

   - 網址帶 `?user=名字` 就是用那個名字登入；開好幾個分頁、用不同名字，就是好幾個人。
   - 模擬器的管理畫面：http://127.0.0.1:4400（看登入的人、資料庫）。
   - 第一次登入會問「要把這台電腦的存檔搬上去嗎」：測試帳號按「從頭開始」。
5. 叫你的 AI 先讀 `AGENTS.md`（Antigravity、Claude Code 都會讀），照裡面的步驟：`npm run team` 看誰在做什麼 → 開分支、在自己那份 `docs/進度/<組>.md` 加一行（沒有的寫 `docs/未來更新.md`） → 改 → `npm run quick` → 寫維護日誌 → 開 PR。測試過 AI 就可以自己合併（決定 0024），合併就會部署到正式版。
6. **不要**從自己電腦 `firebase deploy`，也不要直接改正式的資料庫；部署只由 GitHub 的自動流程做。

## 怎麼跑起來

需要 **Node.js 22.13 以上**。在這個資料夾裡執行：

```bash
npm install          # 第一次要裝
npm run emulators    # Firebase 模擬器（要 Java 21）
npm run dev          # 打開 http://localhost:5173
```

其他指令：

```bash
npm test         # 跑全部的測試
npm run build    # 打包到 dist/
npm run preview  # 看打包後的樣子
```

- 開發時網址加 `#畫面`（例如 `http://localhost:5173/#lobby`）會直接進那個畫面、放好假收藏。**這會清掉這個瀏覽器裡的存檔**，不要拿平常在玩的瀏覽器試。
- 版本號在 `version.json`，遊戲的設定頁看得到。

---

## 資料夾

```
MuseumWebGame/
├─ README.md       ← 這份（給人看的入口）
├─ AGENTS.md       ← 給 AI 的規則（人也可以看）
├─ CLAUDE.md       ← @AGENTS.md 加一句指引（給 Claude Code）
├─ docs/           ← 說明文件：現況、未來更新在第一層；進度/（每組一份）、規劃/、規則/、操作/、素材/、決定/（下面）
├─ docs/維護日誌/        ← 每次改動一篇；格式照 範本.md
├─ shared/         ← 規則（純函式），照系統分資料夾；網頁和伺服器共用（shared/README.md）
├─ content/        ← 劇情、公告、NPC 台詞這類內容（JSON）；帳本 content/story/帳本.json（content/README.md）
├─ assets/         ← 美術素材的原圖（assets/README.md）
├─ web/            ← 網頁：index.html 是外殼，畫面、美術、聲音在 src/
├─ functions/      ← Cloud Functions：伺服器說了算的事（規則照舊在 shared/）
├─ firebase.json、firestore.rules、database.rules.json ← Firebase 的設定和規則
├─ test/           ← 測試和模擬
├─ tools/          ← 腳本：上線、檢查、內容、素材、開發（tools/README.md）
├─ .github/        ← CI、PR 模板、自動流程
├─ package.json、vite.config.js、version.json
└─ dist/           ← npm run build 打包出來的（不進 repo）
```

**想改文字的人**（例如 Yuga）：看 `docs/操作/改文字.md`。選項、數值在 `shared/core/config.js`，改數值先問翊文。

---

## 文件在哪

| 文件 | 寫什麼 |
|---|---|
| `docs/README.md` | **文件地圖**：每個資料夾放什麼、什麼時候看 |
| `docs/現況.md` | 〈現況〉、接手先看的坑、已知問題 |
| `docs/進度/<組>.md` | 每組還沒做完的事、做到哪（決定 0302） |
| `docs/未來更新.md` | 還沒派給誰的事、進度檔的寫法 |
| `docs/規則/界線.md` | 每一版都要守的事、「不要改回去」清單 |
| `docs/規則/架構.md` | 程式怎麼分、每個檔做什麼、會踩的坑 |
| `docs/決定/README.md` | 決定紀錄的索引（為什麼這樣做），照系統分 |
| `docs/規劃/README.md` | 規劃的索引，照系統分；寫劇情從這裡進 |
| `docs/操作/` | 怎麼做某件事的步驟：測試、模擬器、除錯、GitHub 流程 |
| `docs/維護日誌/` | 每次改了什麼、怎麼確認的 |
| `AGENTS.md` | 一起開發的規矩（給 AI，也給人） |

一起開發的 AI 是 Claude（Claude Code）和 Google Antigravity，規則都以 `AGENTS.md` 為準。

---

## 以前的版本

這幾個在翊文電腦 OneDrive 的 `yu program/` 資料夾（不在這個資料夾旁邊），不在 repo 裡：

| 版本 | 在哪 | 說明 |
|---|---|---|
| 第 1 代 | `yu program/PepeMuseumTest.exe` | Yuga 2021 年的原作 |
| 第 2 代、進階版 | `yu program/佩佩博物館2/` | 凍結 |
| 第 3 版 | `yu program/佩佩博物館3/` | 凍結。`PepeMuseum3.html` 是單一檔案，離線就能玩；維護說明是那邊的 `說明.md` |
| 往來紀錄 | `yu program/_AI_Note/yu program_Claude紀錄.md` | 第 1 代到第 4 版規劃的經過、翊文的原話 |

想離線玩，就玩第 3 版。第 4 版只做多人版，不做單一 HTML 檔（`docs/決定/0014-只做多人版.md`）。
