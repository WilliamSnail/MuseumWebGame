---
日期: 2026-12-18 14:06:29
作者: Claude
AI: Claude Sonnet 5.5（Claude Code）
類型: 修正
範圍: [web/src/panels/ui_lookup.js]
PR: 無
版本: 2026.11.11-1
測試: npm test 全過、npm run build 成功、手機 #scene:dream 用翊文的空玻璃真圖看過；電腦沒再看
狀態: 待合併
相關: []
---

## 為什麼要改

> 「Yuga 轉述：翊文生好空玻璃，請換掉假玻璃、對位」

## 改了什麼

- 空玻璃真圖（鏡6_空玻璃.webp）構圖跟第四版一樣，玻璃位置不用改；名字位置照舊
- 新裂縫改細改淡（0.9、灰），不蓋過原本那條

## 怎麼確認的

- 手機：名字在玻璃中下、新裂縫跟原本那條交叉，都在玻璃裡

## 還沒做、要注意

- 圖放在本機 web/public/lookup/clean.webp（git 排除），到那週才進 repo
- 敲玻璃的聲音還沒決定

## 給下一個人

- 真圖要換位置：名字 lookup.css 的 .lk-pen，裂縫 ui_lookup.js 的 CRACK
