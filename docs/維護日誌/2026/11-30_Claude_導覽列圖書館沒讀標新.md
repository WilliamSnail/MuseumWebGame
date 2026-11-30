---
日期: 2026-11-30 14:42:28
作者: Claude
AI: Claude Opus 5.5（Claude Code）
類型: 修正
範圍: [shared/core/fresh.js, web/src/core/ui_core.js, web/src/panels/ui_story.js, web/src/rooms/ui_lobby.js, web/src/rooms/ui_rooms_main.js, test/game/logic.test.cjs]
PR: 無
版本: 2026.11.11-1
測試: npm test 全過、build 過；無頭瀏覽器電腦 1366、手機 375：進圖書館再回大廳，導覽列和大廳導覽圖的「圖書館」都還有「新」
狀態: 待合併
相關: []
---

## 為什麼要改

> 「翊文 11-30：「導覽列的圖書館也一樣改」（接 PR 1158：頁籤、書背已經是這週沒讀就一直標新）」
>
> 「導覽列的「新」只看存檔裡標的，進過圖書館就消掉」

## 改了什麼

- freshRooms 多一個 extra 參數：存檔外另外算的房間也標新
- ui_story.js 登記 ADDONS.freshExtra：這週還沒讀的劇情書有幾本，放在 origin
- 導覽列（markFreshNav）、大廳導覽圖（ui_lobby、ui_rooms_main 的 floorPlan）都傳 extra
- logic.test 加一條 extra 的測試

## 怎麼確認的

- 電腦、手機各照一張大廳

## 還沒做、要注意

- 正式站還沒開來看

## 給下一個人

- ui_core.js 是只准變小的大檔，這次只改一行，不加行；要加東西先搬到 shared 或用 ADDONS
- 讀完這週的書，導覽列要等下一次 updateStatus 才拿掉「新」
