# 房間圖標（先存起來，還沒接進遊戲）

- 來源：翊文用 AI 生成的 4x2 房間圖標總表（`_sheet-8.webp`），風格同 `assets/icons/`。
- `*.png`：8 張 256x256，圓形外面透明。
- 名字對應大廳的房間：gallery 畫廊、library 圖書館（起源室）、workshop 工坊、board 委託、fusion 融合室、cellar 地下收藏庫、office 館長室、casino 賭場。
- 接進遊戲時房間 id 以 `docs/規則/架構.md` 為準（例如 `origin`、`commission`），名字不一定一樣。
- 授權要翊文確認；不要放 Pepe the Frog 的樣子（決定 0005）。
- 不在 `web/` 底下，不會進 `dist/`。


---
## 原圖已移出 repo（11-20，翊文：只存切好的）
- 移出：`_sheet-8.webp`
- 要找原檔：`git show 41f45c13:assets/rooms/<檔名>`（41f45c13 以前的 commit 都有）。
- 切好的成品在 `web/public/`（哪個檔用在哪、從哪張原圖切的，看 `docs/素材/README.md`）。
