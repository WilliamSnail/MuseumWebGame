# test：測試和模擬

`npm test` 跑 `run_all.cjs` 列的全部（要全過才能合併）。

| 在哪 | 是什麼 |
|---|---|
| `run_all.cjs` | 全部檢查的清單；新的測試、檢查加在這裡 |
| `load_shared.cjs` | 在 node 裡載入 `shared/` 給測試用 |
| `tools/fake_date.cjs` | 把「現在」撥到別天再跑測試：`npm test -- --date 2026-12-28`（或 `--date 1`＝明天）。每天 20:10 的自動流程健康檢查會跑明天和七天後 |
| `<系統>/` | 照原始碼分：`shared/casino/` 的測試放 `casino/`… |
| `tools/` | `tools/` 裡腳本和檢查的測試 |
| `web/` | 畫面程式的測試 |
| `sim/` | 數值模擬（說明在 `sim/README.md`） |

測試加在檔案最後的 `console.log(…passed…)` 和 `process.exit` 前面；數字讀 `NUM`，不寫死；用到亂數要固定骰子（`G.setRng(...)`）。要打包結果用 `test/tmp_dir.cjs` 的 `copyShared()`，不要寫到真的 `functions/shared/`。
