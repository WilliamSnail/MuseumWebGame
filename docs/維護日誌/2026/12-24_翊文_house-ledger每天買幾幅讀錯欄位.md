---
日期: 2026-12-24 11:20:58
作者: 翊文
AI: Claude Sonnet 5.6（Claude Code）
session: 數值平衡
類型: 修正
範圍: [tools/fb/fb_task.cjs, test/tools/fb_task.test.cjs]
PR: 無
版本: 2026.11.11-1
測試: test/tools/fb_task.test.cjs 全過
狀態: 待合併
相關: []
---

## 為什麼要改

> 「12-24 在正式站跑 house-ledger，「每天跟館方買幾幅」印「沒有紀錄」，可是館友手上有畫」

## 改了什麼

- 存檔的玩家資料在 profiles.challenge，原本讀最外層
- 測試的假存檔改成真的樣子

## 怎麼確認的

- test/tools/fb_task.test.cjs 全過；沒在正式站重跑（要合併才跑得到）

## 還沒做、要注意

- 合併後要重跑才看得到每天的數字（紀錄只留 14 天）

## 給下一個人

- 坑寫在：沒有新的，假資料照想像寫、沒對照存檔的寫入端
- 路線圖不用寫：修剛合併的小錯，沒有新的步驟
