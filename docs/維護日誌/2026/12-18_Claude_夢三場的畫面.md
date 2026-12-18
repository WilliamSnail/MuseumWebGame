---
日期: 2026-12-18 13:54:26
作者: Claude
AI: Claude Sonnet 5.5（Claude Code）
類型: 新功能
範圍: [shared/story/scenes.js, web/src/panels/ui_scene.js, web/src/panels/ui_scene_fx.js, web/src/panels/ui_lookup.js, web/src/css/panels/scene.css, web/src/css/panels/lookup.css, web/src/core/debug_boot.js, content/README.md, test/story/scenes.test.cjs]
PR: 無
版本: 2026.11.11-1
測試: npm test 全過、npm run build 成功、手機 375×740 用 #scene:dream 看過每一步；電腦看過空玻璃；ui:check 沒跑；空玻璃真圖還沒到
狀態: 待合併
相關: []
---

## 為什麼要改

> 「Yuga 轉述：W53 初壹到初三三場夢（幕）要有畫面；d6 只有鉛筆、不畫人；d5、d7 不要圖，用程式（美術統籌的判斷）」

## 改了什麼

- 幕加 dream:true：夢的樣子（全黑、字大、慢慢淡入）
- beat 的 show 新增 pencil（空玻璃、鉛筆一筆一筆寫館友名、敲一下、多一條縫）、lift（畫面往上抬一下）、hat（毛線帽影子落下）、hatin（四周變毛線暗邊）
- 問題選項寫「點頭」「搖頭」：選了之後卡片自己點頭或搖頭一下再往下
- ui_lookup.js 加 pencil 模式：圖 web/public/lookup/clean.webp（git 排除，空玻璃，等翊文生）；沒有圖就用小玻璃（不畫人）加鉛筆字
- 點畫面可以跳到最後
- 開發版 #scene:dream 用假字走完整串
- scenes.test 加 show 和 dream 的檢查

## 怎麼確認的

- 手機：夢的樣子、lift、pencil（寫字、裂縫）、hat、hatin 都看過
- 電腦看過 pencil 最後的樣子
- 空玻璃用的是我把第四版塗掉剪影做的暫時圖（本機），位置對得上，真圖來了要再對名字和裂縫的位置

## 還沒做、要注意

- 空玻璃真圖還沒到：名字位置在 lookup.css 的 .lk-pen，裂縫路徑在 ui_lookup.js 的 CRACK，座標照圖 672×1456
- 點頭搖頭的卡片動作只看了程式沒親眼看動畫
- 聲音：敲一下用了現有的 click，要不要換成敲玻璃的聲音還沒決定
- 沒跑 ui:check

## 給下一個人

- 帳本要把 dream:true 和 show 標籤寫進 d5～d7（pencil、lift、hat、hatin 的名字見 SCENE_SHOWS）
- 到那週才把 clean.webp 放進 web/public/lookup/ 並移除 git 排除
