# assets：美術素材的原稿

生成和整理的原稿，每個子資料夾有自己的 README（用途、怎麼生的）。**遊戲載入的是處理過的成品，放在 `web/public/`**；`assets/` 不會進 `dist/`。

- 怎麼生、怎麼拆零件：`docs/素材/素材生成.md`；每個成品檔是什麼、用在哪：`docs/素材/` 的素材索引（自動產生）。
- 授權：`授權.md`。
- 不畫 Pepe the Frog 的樣子，不收集、不下載 Pepe 的圖（`docs/規則/界線.md`）。

## 原稿 → 成品對照（12-05）

| 原稿 `assets/` | 成品 `web/public/` | 怎麼轉 |
|---|---|---|
| `cellar/` | `cellar/` | `tools/assets/cut_sheet.py` 去背切開，縮成 webp |
| `panel-kit/`（原圖已移出，只剩 README） | `kit/`、`cellar/kit/` | `tools/assets/build_panel_kits.py` |
| `title/` | `title/` | 手動縮成 webp（12-05 從 web/src/assets/title 搬到 web/public/title） |
| `nav/`、`status/` | 還沒接（頂欄和狀態列用程式畫） | `tools/assets/cut_sheet.py` |
| `badges/`、`icons/`、`props/`、`rooms/`、`ui/` | 還沒接進遊戲 | 先存著 |
| （原圖已移出，見下） | `cellar_fight/`、`ui_skin/`、`map/`、`diner/`、`lobby/` | 見下 |
| （不是圖） | `sfx/` | `npm run sfx:add`，清單在 `shared/game/sfx_files.js` |

## 原圖已移出 repo 的（11-20，翊文：「不用存原圖，只要存裁切好的素材並分類好」）

12-05 以前這幾個資料夾只剩一份說明，現在併進這裡。要找原檔：`git show 41f45c13:assets/<資料夾>/<檔名>`（41f45c13 以前的 commit 都有）。要重切請翊文再給原圖，切好直接放 `web/public/`。

| 以前的資料夾 | 原圖是什麼 | 成品 |
|---|---|---|
| `assets/cellar2/` | 地下室打怪的整張介面圖和零件圖，58 張 | `web/public/cellar_fight/`（foe-、fx-、stage-、ui-…；12-05 從 cellar2 改名） |
| `assets/ui2/` | 介面重塑的 U-（方向圖）、P-（共通零件總表）、B-（房間背景），29 張 | `web/public/ui_skin/`（約 95 個；12-05 從 ui2 改名，檔名的 `ui2-` 前綴沒改） |
| `assets/map/` | 館外地圖 M-1～M-9 的零件原圖，9 張 | `web/public/map/`；`tools/assets/map_assets.py` 要原圖才能重切 |
| `assets/diner/` | 餐車素材（原圖留在翊文的電腦，沒進過 repo） | `web/public/kit/`（共用零件）、`web/public/diner/`（餐車專用） |
| `assets/floorplan/` | 館內導覽圖底圖 `land.webp`（1024x572）、直式 `port.webp`（572x1024） | `web/public/lobby/`；房間位置在 `web/src/rooms/ui_lobby.js` 的 `LOBBY2_ROOMS` |
