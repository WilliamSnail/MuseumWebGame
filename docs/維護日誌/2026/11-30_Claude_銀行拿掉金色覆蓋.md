---
日期: 2026-11-30 23:04:51
作者: Claude
AI: Claude Opus 5.5（Claude Code）
類型: 修正
範圍: [web/src/css/fx/mood.css]
PR: 無
版本: 2026.11.11-1
測試: npm test 全過；npm run build 成功；無頭照 #bank 電腦 1650×1120
狀態: 待合併
相關: []
---

## 為什麼要改

> 「翊文 11-30 截圖：銀行整個畫面像蓋了一層金色，要拿掉。」

## 改了什麼

- 原因：房間效果層（ui_mood.js 的 .rm-bank）疊在銀行面板上面（z-index 3）。景氣好時暖光 .rm-warmglow（金色 soft-light）和兩角吊燈 .rm-lamps（金色 screen）會把字和面板都染黃。
- mood.css 加一行：銀行裡的 .rm-warmglow、.rm-lamps 不顯示。冷、暗兩層和下緣看板的漲跌光沒動。

## 怎麼確認的

- 無頭照 #bank 股票頁：面板回到深藍、字不再發黃。

## 還沒做、要注意

- 本機假資料的景氣不一定是「好」，沒有在景氣好的狀態下照到前後對比；正式站還沒看。
- 沒有另外照手機寬度（只改一行 CSS，不動版面）。

## 給下一個人

- 景氣差時的冷色、變暗兩層也一樣疊在面板上面；如果也嫌顏色怪，同一行加上 .rm-coldveil、.rm-dimveil 就好。
