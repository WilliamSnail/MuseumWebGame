# 0293 Discord公告從Homelab發，走Firebase的小入口由YugaBot發

- 日期：2026-12-28 20:07:13
- 誰決定：翊文
- 狀態：有效

## 背景

定時公告在 GitHub 常晚發；翊文想打字叫 Ludi 發公告，而且要是 Yuga Bot 發的。

翊文：

> 「好啊」

1. Homelab 放一支小程式：定時的準時送，手動的由 Ludi 操作。Ludi 先顯示全文，翊文說發才發。
2. 小程式把字送到 Firebase 的小入口，由 Yuga Bot 發到公告頻道。Homelab 不放 bot 的 token，也不放正式站的金鑰。
3. 入口用專用的鑰匙，只能發公告到那個頻道；鑰匙翊文自己貼，AI 不經手。
4. 同一則只發一次，用伺服器那份紀錄認。
5. 斜線指令、18:17 那則和正式遊戲留在 Firebase。Homelab-testbed 不放這把鑰匙。
