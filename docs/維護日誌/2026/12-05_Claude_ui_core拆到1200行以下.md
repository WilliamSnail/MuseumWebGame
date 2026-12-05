---
日期: 2026-12-05 19:56:13
作者: Claude
AI: Claude Opus 5.5（Claude Code）
類型: 文件
範圍: [web/src/core/ui_core.js, web/src/core/ui_dom.js, web/src, tools/check/check_imports.cjs, tools/check/repo_rules.cjs, test/web/orient.test.cjs]
PR: 無
版本: 2026.11.11-1
測試: npm test 全過、npm run build 成功、npm run ui:check（55 個畫面、手機和電腦）
狀態: 待合併
相關: []
---

## 為什麼要改

> 「收尾（主 session 12-05 交接，翊文：「可以更新，交給整理 session」）：ui_core.js 1,248 行還在大檔白名單，拆到 1,200 以下再刪白名單」

## 改了什麼

- ui_core.js 的 UI 狀態和「建 DOM 的小工具」（h、$、$$、btn、icon、note、snd、sndFile、later、every、celebrate…）往下搬到新的 core/ui_dom.js；ui_core import 它，它不 import ui_core，不繞圈。ui_core 1,248 → 1,168 行，從 BIG 白名單拿掉
- 「說明牌上的字」（pt、ptNode、markText）要讀 P，留在 ui_core
- 84 支畫面檔的 import 改成從 ui_dom 拿這些名字
- check_imports 的同名例外（h）改成 ui_dom.js；orient 測試讀 LANDSCAPE_Q 的檔換成 ui_dom.js
- 函式內容都沒改

## 怎麼確認的

- check_imports（230 個模組）、repo_rules、test/web 全部過
- npm run ui:check：55 個畫面 110 次，只有 fight、route 手機版的開發用預覽框超出 8px；main 上跑一樣有，不是這次造成的

## 還沒做、要注意

- 無。

## 給下一個人

- 新的畫面檔要用 h、btn、note 這些，從 core/ui_dom.js import；ui_core 不再 export 它們
