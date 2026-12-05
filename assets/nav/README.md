# 頂欄的房間圖示（11-11）

- `_sheet-16.jpg`：翊文用 prompt A1（沒有外圈、物件填滿格子）生的 4x4 總表，綠底。
- `*.png`：用 `tools/assets/cut_sheet.py` 去背切開的 16 張，照總表順序：lobby 大廳、today 今天、pass 館友證、shop 兌換所、board 公佈欄、gallery 畫廊、origin 圖書館、workshop 手作坊、fusion 融合室、pillow 抱枕工作台、hall 我的展廳、codex 圖鑑室、cellar 地下收藏庫、casino 賭場、office 館長室、menu 選單。
- 遊戲裡用的是補成正方形、縮成 96px 的 webp：`web/public/lobby/nav-*.webp`。
- 玻璃罩（hall）裡面原本透出綠底，去背後變透明；魔法陣（fusion）的金色帶壹點黃綠。
- 授權要翊文確認；不要放 Pepe the Frog 的樣子（決定 0005）。


---
## 原圖已移出 repo（11-20，翊文：只存切好的）
- 移出：`_sheet-16.jpg`
- 要找原檔：`git show 41f45c13:assets/nav/<檔名>`（41f45c13 以前的 commit 都有）。
- 切好的成品在 `web/public/`（哪個檔用在哪、從哪張原圖切的，看 `docs/素材/README.md`）。
