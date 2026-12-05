---
日期: 2026-12-05 20:26:29
作者: Claude
AI: Claude Opus 5.5（Claude Code）
類型: 文件
範圍: [web/src/fx/fx_sound.js, web/src/fx/fx_amb.js, tools/check/fx_report.cjs, tools/check/fx_source.cjs, tools/check/snd_check.cjs, tools/check/repo_rules.cjs, test/web/fx_amb.test.cjs, test/web/amb_mix.test.cjs, test/tools/snd_check.test.cjs, test/run_all.cjs]
PR: 無
版本: 2026.11.11-1
測試: npm test 全過、npm run build 成功；聲音還沒人聽過
狀態: 待合併
相關: []
---

## 為什麼要改

> 「收尾（主 session 12-05 交接，翊文：「可以更新，交給整理 session」）：fx_sound.js 1,322 行是最後一支大檔白名單」

## 改了什麼

- 環境音表 AMB（每個房間的背景聲音、地下樓層，474 行）搬到新的 fx/fx_amb.js：makeAmb(k) 收 fx_sound 閉包裡的合成工具（tone、noise、fileLoop、play…）回傳 AMB 表。表的內容照原樣搬、縮排沒動
- 唯一改的寫法：館友按鈕音效最後響的時間 lastSfxAt 是閉包裡會變的值，改成呼叫 lastSfxAt() 拿現在的值（只用在一處）
- fx_sound.js 1,322 → 851 行；repo_rules 的 BIG 白名單清空（三支舊大檔都拆到 1,200 以下了）
- fx_report、snd_check、fx_source（node 載入測試的檔案順序）、amb_mix 測試改成也讀 fx_amb.js
- 新測試 test/web/fx_amb.test.cjs：用假的 AudioContext 把 AMB 每一項叫一次，用到沒傳進來的名字就擋（故意拿掉一個傳進去的名字試過，會抓到）

## 怎麼確認的

- npm run fx:report 搬前搬後的總表，拿掉檔名和行號之後一字不差（每個音效、環境音、觸發點都還找得到）
- fx_node_check、snd_check、amb_mix、fx_amb 測試都過；npm run build 成功

## 還沒做、要注意

- 聲音還沒人聽過：AI 聽不到。請進幾個房間（大廳、銀行、賭場、地下）聽背景音有沒有照舊；銀行、賭場的環境小聲音在按鈕音效後 4 秒內不響（就是改成 lastSfxAt() 的那一處）

## 給下一個人

- 要加新房間的背景音，改 fx_amb.js 的 AMB；用到 fx_sound 閉包裡新的工具時，要在 fx_sound.js 的 makeAmb({ … }) 傳進去，fx_amb.test 會擋漏傳
