---
日期: 2026-12-24 18:51:41
作者: 翊文
AI: Claude Sonnet 5.6（Claude Code）
session: 數值平衡
類型: 新功能
範圍: [shared/casino/econ_card.js、拚經濟頁、week_check.cjs、content/README.md]
PR: 無
版本: 2026.11.11-1
測試: casino_econ_card（31 過）、story_words、code:check、build；開發版假伺服器看 1366×650 和 375×740
狀態: 待合併
相關: []
---

## 為什麼要改

主 session 交代做路線圖上的接口；規劃在賭場規劃 四之七。

## 改了什麼

- week.json 多一個選填的 econArc（up、flat、down 各一行，60 字以內；備用週不寫）
- 拚經濟頁本週的尺下面，照上一週全館的結果顯示其中一行；沒寫就什麼都不顯示
- week_check 擋：少一版、用「一」、太長、大括號、備用週寫了

## 怎麼確認的

- 塞測試用的字在電腦和手機寬度看過，沒有跑版；看完改回去了
- 現在還沒有任何一週寫 econArc，玩家看到的畫面沒有變，所以沒有加館方公告
- ui:check、ui:reach 沒跑：沒有內容時畫面跟原本一樣
- 好不好玩：沒改玩法和數字，不用審查。

## 還沒做、要注意

- 字由延伸劇情世界寫
- 上一週沒什麼人拚時算普通

## 給下一個人

- 坑寫在：沒有
