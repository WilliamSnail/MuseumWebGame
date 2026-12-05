# 狀態列的小圖示（11-11）

- `_icons-11.jpg`：翊文用 prompt B3 生的總表，綠底。
- `*.png`：`tools/assets/cut_sheet.py` 切開的 11 張，照總表順序：day 天數（沙漏）、mood 心情（笑臉金幣）、san 理智（藍綠火焰）、insp 靈感（燈泡）、stamps 週章（綬帶獎章）、chips 籌碼、poss 可能性（星芒）、jobs 委託（蠟封信）、track 追蹤（羅盤）、myth 神話（眼睛徽章）、quirk 怪癖（裂開的面具）。
- 遊戲裡用的是 64px 的 webp：`web/public/lobby/st-*.webp`。
- 沙漏的玻璃原本透出綠底，去背後變透明。
- 授權要翊文確認；不要放 Pepe the Frog 的樣子（決定 0005）。


---
## 原圖已移出 repo（11-20，翊文：只存切好的）
- 移出：`_icons-11.jpg`
- 要找原檔：`git show 41f45c13:assets/status/<檔名>`（41f45c13 以前的 commit 都有）。
- 切好的成品在 `web/public/`（哪個檔用在哪、從哪張原圖切的，看 `docs/素材/README.md`）。
