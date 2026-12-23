# web：網頁

| 在哪 | 是什麼 |
|---|---|
| `index.html` | 外殼 |
| `src/core/` | 共用的畫面工具（`ui_core.js`）、開機（`boot.js`、`main.js`）、連線、開發用（`debug_boot.js`、`mock/`） |
| `src/rooms/` | 每個廳的畫面：大廳、畫廊、圖書館、展廳…；`bank/`、`casino/` 各有子資料夾 |
| `src/panels/` | 浮在上面的面板：任務板、館友證、劇情書架、主題展、投票… |
| `src/fx/` | 特效、聲音 |
| `src/css/` | 樣式，照畫面檔分 `core/`、`rooms/`（`bank/`、`casino/`）、`panels/`、`fx/`（12-05 起；npm test 會擋放錯）。新的 class 前綴先查 `docs/規則/class名單.md`；全部由 `src/core/main.js` 照順序 import，順序有意義 |
| `public/` | 直接給瀏覽器的素材（圖、音效） |

規矩（`docs/規則/架構.md` 第 4.1 節）：`ui_core.js` 不 import 後面的檔；畫面檔之間用 `PANELS`、`ADDONS` 登記；新畫面檔加進 `src/core/main.js`。改畫面前讀 `docs/規則/介面設計原則.md`，上線前跑 `npm run ui:check`。
帶數字的舊檔名（`ui_rooms_main.js`、`ui_lobby.js`）是歷史留下的，新檔不要再這樣取名。
