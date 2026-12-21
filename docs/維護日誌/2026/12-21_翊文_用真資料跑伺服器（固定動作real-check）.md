---
日期: 2026-12-21 13:30:15
作者: 翊文
AI: Claude Opus 5.5（Claude Code）
類型: 修正
範圍: [tools/check/real_check.cjs, test/tools/real_check.test.cjs, tools/fb/fb_task.cjs, tools/fb/fb_run.cjs, .github/workflows/firebase-task.yml, tools/dev/emu/emu_lib.cjs, tools/dev/emu/emulators.cjs, docs/操作/伺服器除錯.md, docs/決定/0158-只讀的固定動作AI自己跑.md]
PR: 無
版本: 2026.11.11-1
測試: real_check 的測試 6 項；本機用假快照跑 exec（兩輪都過、帳差 0）；故意放壞掉的錢包，抓得到、結束碼 1；fb_task、fb_run 的測試
狀態: 待合併
相關: [docs/決定/0158-只讀的固定動作AI自己跑.md]
---

## 為什麼要改

> 「> 「我們有真資料可以直接拿來測試。」「測試改用真資料」」

## 改了什麼

- 新的只讀固定動作 real-check：帶金鑰那步只讀幾個集合（錢包、莊家、行情、牌桌、跟單、最近的日報和世界紀錄；members 只留暱稱和加入時間），存在 GitHub 那台機器的暫存檔
- 下一步刪掉金鑰，在同一台機器開模擬器，把資料放進去，用伺服器真正的程式（playCore＋shape，跟按銀行廳一樣）替每個錢包跑：現在一輪、隔天 05:10 換日一輪
- 看三件事：有沒有丟錯、回答裡有沒有 NaN／Infinity、全館的錢跑前跑後對不對得上（casBookGap 要是 0）
- 紀錄只印通過幾個、哪裡壞：錢包用 #1、#2（照籌碼排）；伺服器自己印的警告先收起來，遮掉暱稱、email、uid 才印前 5 行。資料不下載到本機、不進 repo
- 找 Java 的程式從 emulators.cjs 搬到 emu_lib.cjs 的 javaEnv()，模擬器和 real_check 共用
- npm run fb 也收「做這個動作（模擬器，不帶金鑰）」那步的輸出
- 伺服器除錯的表、決定 0158 的只讀清單加上 real-check

## 怎麼確認的

- 本機假快照（4 個錢包，含負的籌碼）：兩輪都過，全館的錢差 0，莊家文件 39 KB
- 故意把一個錢包改成壞掉的 JSON：兩輪都報「#2 丟出錯誤」和出錯的程式行，結束碼 1；暱稱有被遮
- run 沒有模擬器（沒設、或設成正式站的網址）就不跑
- Sonnet 審查（只讀、會不會連到正式站、紀錄會不會漏資料、對帳比法）：沒有實質問題。照建議改了四件：單跑 run 也要即時資料庫指到模擬器；錯誤訊息引號裡的字遮掉（JSON.parse 的錯會帶資料片段）；伺服器的警告只印開頭 80 字、物件不印內容；出錯時時鐘和 console 一定還原
- 還沒在 GitHub 上用真資料跑過：要合併後才能按（用還沒合併的分支拿正式站金鑰會被擋）
- 好不好玩：只改檢查工具，不用審
- 好不好玩：只改檢查工具，不用審

## 還沒做、要注意

- 合併後按一次 npm run fb -- real-check，看真資料有沒有問題
- 跑順了再決定要不要每天跑（加進 daily-audit）或每次部署後跑

## 給下一個人

- real_check 只走銀行廳（bankHall）那條路；進賭場（open）、21 點、拚經濟這些動作還沒跑
- run 會把 global.Date 換掉讓伺服器以為是隔天；改伺服器取時間的方式時要確認還吃得到
- 抓的集合寫在 real_check.cjs 的 WHOLE、LATEST：playCore 新讀了別的集合，要加進去，不然模擬器裡那份是空的
