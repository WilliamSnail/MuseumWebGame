---
日期: 2026-12-25 00:26:33
作者: 翊文
AI: Claude Opus 5.6（Claude Code）
session: 美術重審
類型: 新功能
範圍: [tools/check/iphone_shot.cjs、cloud_check.cjs、browser-check.yml]
PR: 無
版本: 2026.11.11-1
測試: `npm run cloud -- iphone` 真的跑：iPhone 17e、17 Pro Max（iOS 26.5）各五個畫面，10 個過 9 個。`test/tools/cloud_check.test.cjs` 過（挑手機、判斷有沒有問題）。點擊檢查：沒有改畫面，不用跑。整套測試交給 GitHub
狀態: 待合併
相關: []
---

## 為什麼要改

總 session 照路線圖派的：「真的手機和 iPhone 的 Safari 各看一次」。以前只在電腦的瀏覽器縮成手機大小看，看不到 Safari 自己的工具列。

## 改了什麼

- `npm run cloud -- iphone`：GitHub 的 Mac 開模擬器，手動按，一次最多一台，不跟著 PR 跑
- 網頁自己量好回報，不靠 safaridriver：Intel 的 Mac 上它接不上。arm64 的 Mac 兩次都排不到，所以用 Intel 的
- 停在標題不算過；地下要等立體畫面畫好才量；沒載到檔會說是哪一支，重新整理一次
- 找過工具：看了 `ui_reach.cjs`、`ui_swipe.cjs`、`load_fail_check.cjs`。都是指揮電腦上的 Chrome，連不到模擬器的 Safari，也只能在 Windows 上跑，所以另外寫一支。分台、抓照片、印結果還是用 `cloud_check.cjs`。
- 文件改了：docs/規則/介面開發問題筆記.md、tools/README.md、docs/規則/檔案表.md

## 怎麼確認的

- 下面那排鈕：大廳、手作坊、圖鑑都剛好停在工具列上面，沒有被蓋住
- 捲到底再捲回來，沒有歪、沒有左右跑
- 地下、賭場的立體畫面都開得了
- 20 張照片看過，放在總 session 的筆記資料夾；裡面是假資料
- 好不好玩：不適用：只加檢查，遊戲沒有改

## 還沒做、要注意

- 小手機的地下，捲到底以後立體畫面被系統收走一次，有跳出「再打開」。是模擬器撐不住還是真的手機也會，要真的手機才知道
- 不該捲的畫面能捲 40px：寫在路線圖，另外修
- 大手機五個畫面第一次就開得起來；小手機的大廳第一次沒載到 `main.js`，重新整理就好。當時模擬器剛開機、很慢，沒有再查

## 給下一個人

- 坑寫在：介面開發問題筆記.md
