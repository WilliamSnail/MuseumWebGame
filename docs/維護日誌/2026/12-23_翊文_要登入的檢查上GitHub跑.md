---
日期: 2026-12-23 15:03:50
作者: 翊文
AI: Claude Sonnet 5.6（Claude Code）
session: 測試
類型: 文件
範圍: [tools/check/cloud_check.cjs, .github/workflows/browser-check.yml, tools/check/ui_reach_mid.cjs, tools/check/crate_party_cases.cjs, tools/dev/qa/qa_seed_save.cjs, tools/dev/qa/qa_user.cjs, docs/操作/本機模擬器實測.md]
PR: 無
版本: 2026.11.11-1
測試: npm run cloud -- mid 六組在 GitHub 上跑過；npm run code:check
狀態: 待合併
相關: []
---

## 為什麼要改

> 「翊文 12-23：檢查要補。要登入、多人的畫面原本只能在這台電腦開模擬器量，常常沒人量」

## 改了什麼

- npm run cloud -- mid：GitHub 上開模擬器、備帳號，跑 ui_reach_mid.cjs 各組和 crate_party.cjs --case reach，分六台
- 沒走到的步驟算沒過
- 新帳號也走得到：關掉選職業、--extras 給道具和自己的畫、沒有拍賣場次就放假的
- 順便量「拿自己的畫去拍」

## 怎麼確認的

- 六組跑得完，整趟約 6 分鐘
- 最後一次跑地下小窗、地下多人、拍賣、走棋盤：沒有「沒走到」。賭場、銀行、基金、信箱那兩組在前一次跑過，之後只改了地下、拍賣的走法

## 還沒做、要注意

- 量到的點不到、捲不到是畫面本身的事，回報給總 session，這次不修

## 給下一個人

- GitHub 上每次都是新帳號：要先有的東西，寫進腳本或 qa:user --extras
