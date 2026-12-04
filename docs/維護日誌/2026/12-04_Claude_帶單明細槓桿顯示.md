---
日期: 2026-12-04 17:37:34
作者: Claude
AI: Claude Opus 5.5（Claude Code）
類型: 修正
範圍: [web/src/rooms/bank/bank_copy.js]
PR: 無
版本: 2026.11.11-1
測試: npm test 全過；npm run build 成功；假伺服器 #bank:跟單 開老K的明細照過
狀態: 待合併
相關: []
---

## 為什麼要改

> 「12-04 翊文截圖：帶單者的明細「現在的比例」下面印出 [object HTMLHeadingElement],[object HTMLUListElement]。」

## 改了什麼

- leadDetail 的槓桿那段是陣列，直接傳給 DOM 的 append 不會攤平，被轉成字串；改成展開（...）。只有帶單者有槓桿時才會出現。

## 怎麼確認的

- 掃過 bank_copy.js 和其他畫面：其他陣列都在 h() 裡（h 會攤平），只有這一處在 append。
- 假伺服器開老K（有一筆放空）的明細：「槓桿・放空 1 筆」和保證金比例正常。

## 還沒做、要注意

- 沒寫成檢查：append 裡帶條件陣列很難用規則抓準，先不加。

## 給下一個人

- 無。
