# 館內導覽圖底圖（先存起來，還沒接進遊戲）

- `land.webp`：橫向底圖，1024x572，沒有文字。翊文用 AI 生成。
- 房間怎麼對到遊戲裡的房間（草稿，翊文要確認）：
  - 左上掛空畫框的長廳 → gallery 畫廊
  - 左中深色木地板、書架 → origin 圖書館
  - 左中的小房間 → codex 圖鑑室
  - 左下石地板、鐵砧 → workshop 手作坊
  - 下中偏左軟木板 → commission 委託櫃台
  - 右上兩間金色魔法陣 → fusion 融合室、pillow 抱枕工作台
  - 右中石階往下 → cellar 地下收藏庫
  - 下中紅地毯書桌 → office 館長室
  - 右下綠色牌桌 → casino 賭場
  - 上中的小房間 → hall 我的展廳
- 現在遊戲的導覽圖是 `web/src/core/art.js` 的 `floorPlan`（SVG，畫布 1000x600，橫向 `PLAN.land`、直式 `PLAN.port`）。接進去時：底圖當背景、可以點的區塊疊透明的、文字和館友名牌照舊用程式畫；直式還沒有底圖。
- 授權要翊文確認；不要放 Pepe the Frog 的樣子（決定 0005）。
- 不在 `web/` 底下，不會進 `dist/`。

## 直式（手機直拿用，11-11）

- `port.webp`：翊文用直式 prompt 生的，572x1024，沒有文字。遊戲用 `web/public/lobby/port.webp`。
- 房間位置在 `web/src/rooms/ui_lobby.js` 的 `LOBBY2_ROOMS` 的 `port`（這張圖的像素）：上面一整排畫廊；圖書館、我的展廳；融合室、大廳（八角形）、抱枕工作台；圖鑑室、地下收藏庫；手作坊、委託櫃台；館長室、賭場；最下面是入口。


---
## 原圖已移出 repo（11-20，翊文：只存切好的）
- 移出：`land.webp`、`port.webp`
- 要找原檔：`git show 41f45c13:assets/floorplan/<檔名>`（41f45c13 以前的 commit 都有）。
- 切好的成品在 `web/public/`（哪個檔用在哪、從哪張原圖切的，看 `docs/素材/README.md`）。
