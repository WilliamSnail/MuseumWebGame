---
日期: 2026-12-18 14:29:15
作者: Claude
AI: Claude Sonnet 5.5（Claude Code）
類型: 新功能
範圍: [web/src/fx/fx_sound.js, web/src/panels/ui_lookup.js, content/sound/fx_notes.json, docs/規則/架構.md, docs/未來更新.md]
PR: 無
版本: 2026.11.11-1
測試: npm test 全過（fx_notes 補 knock 後）、npm run build 成功、npm run ui:check 24 個問題全在銀行股票畫面（按鈕高 48／56px，不是這次改的）；聲音還沒人聽過
狀態: 待合併
相關: []
---

## 為什麼要改

> 「Yuga 轉述：聲音（敲玻璃）照架構量的方式做，日誌寫還沒人聽過；改了畫面要補跑 ui:check；圖那週要進 repo，未來更新要寫誰哪天放」

## 改了什麼

- fx_sound.js 加 knock：短短一聲清脆的敲玻璃加一點空的回音；空玻璃那幕敲一下時播
- fx_notes.json 補 knock（heard: null）
- 架構.md 聲音清單加 knock
- 未來更新.md 把「幕的畫面」那條寫清楚：clean.webp 12/28 前（W53 開始前）放進 repo，up.webp 2/5 那週；誰＝美術統籌；怎麼放

## 怎麼確認的

- ui:check 跑完 63 個畫面 126 次：問題都在銀行股票買賣（bank:股票:sell、:us）的按鈕高度，跟幕、大廳、鏡 6 無關（幕的畫面本來就不在 ui:check 清單裡，另外用 #scene:dream 看過）

## 還沒做、要注意

- knock 的聲音還沒人聽過（AI 聽不到）：請翊文聽，不好就改 fx_sound.js 的 knock

## 給下一個人

- 銀行股票買賣按鈕高度的問題是舊的，不在這次範圍
