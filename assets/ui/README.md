# 介面素材（先存起來，還沒接進遊戲）

- `panel-wide.png`：橫向的鎏金面板框，1024x254，酒紅天鵝絨中間是空的，綠底已去掉。`_panel-wide-src.png` 是原圖。
- 用法：適合大廳的標題橫幅、活動預告條、大按鈕底板。
- 能不能拉伸：左右兩端是尖角和渦卷花紋，上下中間各有壹個裝飾。要拉長時，**兩端和中間的裝飾不能跟著拉**，要切成「左端、中間（可重複或拉長）、右端」三段（三切片），不是九宮格。
- 授權要翊文確認；不要放 Pepe the Frog 的樣子（決定 0005）。
- 不在 `web/` 底下，不會進 `dist/`。

## 待辦卡（三張，橫向約 4:1）

- `card-active.png`：發光的金邊卡，現在要做的那壹件。外圈的光已改成暖金色（原圖是綠底混出來的黃綠色）。
- `card-normal.png`：普通的卡，黃銅邊。
- `card-done.png`：做完的卡，灰綠羊皮紙、右下角有勾勾章（勾勾位置固定，文字要避開右邊）。
- `_cards-3-src.webp`：三張的原圖。
- 邊框是均勻的，四角才有裝飾，可以用九宮格拉伸；`card-active` 外面有光暈，要多留邊。
- 中間都是空的，文字由程式放。

## 大按鈕

- `button-big-pressed.png`：大按鈕「按下」的狀態，1024x254，圓角、只有四角有花紋、中間平，可以九宮格拉伸。酒紅絨面比較暗，像壓進去。原圖 `_button-big-pressed-src.png`。
- 正常、懸停、不能按的版本還沒有檔案（正常的那張只在對話裡看過，沒存）。三個狀態要同尺寸、同位置，才能直接換。

- `button-big-hover.png`：大按鈕「懸停」的狀態，1024x254，銅框比較亮、絨面比較紅，外圈有薄薄的暖金光（原圖的綠色光暈已改成暖金色）。原圖 `_button-big-hover-src.png`。跟 pressed 同尺寸。還缺：正常（沒存）、不能按。

## 兩張總表（原圖，還沒切）

翊文 11-11 壹次生的。都是 JPG，沒有透明；背景是綠色，第壹張還夾著白色的間隔條。切的時候要自己去背（綠變透明、發光的外圈改暖金色，做法看 `card-active.png` 的處理），白色間隔不要當素材。

### `_sheet-stretch-12.jpg`：會拉伸的 12 個（由上到下）

1. 大按鈕：正常（深紅絨面、只有四角有花紋）
2. 大按鈕：不能按（灰褐、無光）
3. 次要按鈕：正常（深木紋膠囊）
4. 次要按鈕：懸停（亮金邊、有光暈）
5. 次要按鈕：按下（更暗）
6. 深色面板（4:3，酒紅褐絨面、金細線邊）
7. 羊皮紙面板（4:3，奶油羊皮紙，胡桃木加金邊）
8. 細橫幅（約 12:1，深絨面、兩端小花紋）
9. 頁籤：選中（金色，凸起）
10. 頁籤：沒選中（深色，較平）
11. 進度條空槽（銅框、兩端圓）
12. 進度條填充（金色，兩端圓）

九宮格拉伸時，只有四角有花紋的才安全（1、2、6、7、8）；膠囊（3～5）、進度條（11、12）要切三片。

### `_sheet-fixed-24.jpg`：固定大小的小東西（左到右、上到下）

- 第 1 列：圓形圖標底座（正常、懸停、按下）、銅名牌（空）、紅點、綠點
- 第 2 列：金色勾勾章、掛鎖、星章、緞帶標籤（空）、角飾、金色空章
- 第 3 列：石頭色空章、綠色空章、酒紅空章；右邊是壹條金色分隔線（很寬）
- 第 4 列：深色空章、淡綠空章、橘紅空章、紅色寶石鈕、箭頭鈕（→）、關閉鈕（×）

### 注意

- 這些素材裡**沒有任何字**，字都由程式放。
- 星章像警長徽章，不要拿去當警察的東西。
- 授權要翊文確認；不要放 Pepe the Frog 的樣子（決定 0005）。

## 從兩張總表切出來的（11-11，`tools/assets/cut_sheet.py`）

用 anaconda 的 python（要 PIL、numpy、scipy）：`python tools/assets/cut_sheet.py 總表.jpg assets/ui 名字…`。只認很亮的純綠當背景（素材本身的綠色不會被去掉）、白色間隔也去掉、每塊只留自己（旁邊的角和雜線不會跟進來）、邊多留 6px。

- 會拉伸的（`_sheet-stretch-12.jpg`，由上到下）：`btn-big-normal`、`btn-big-disabled`、`btn2-normal`、`btn2-hover`、`btn2-pressed`、`panel-dark`、`panel-parch`、`banner-thin`、`tab-on`、`tab-off`、`bar-empty`、`bar-fill`。
- 固定大小的（`_sheet-fixed-24.jpg`，實際是 22 個）：
  - 第 1 列：`ring-normal`、`ring-hover`、`ring-pressed`、`nameplate-brass`、`dot-red`、`dot-green`
  - 第 2 列：`seal-check`、`lock`、`star-badge`、`ribbon`、`corner`、`seal-gold`
  - 第 3 列：`seal-stone`、`seal-green`、`seal-wine`、`divider`
  - 第 4 列：`seal-dark`、`seal-sage`、`seal-orange`、`gem-red`、`btn-arrow`、`btn-close`
- 還要修：`ring-hover`、`btn2-hover` 外圈的光還帶壹點黃綠色（綠底混出來的），正式用之前要再調成暖金色。


---
## 原圖已移出 repo（11-20，翊文：只存切好的）
- 移出：`_button-big-hover-src.png`、`_button-big-pressed-src.png`、`_cards-3-src.webp`、`_panel-wide-src.png`、`_sheet-fixed-24.jpg`、`_sheet-stretch-12.jpg`
- 要找原檔：`git show 41f45c13:assets/ui/<檔名>`（41f45c13 以前的 commit 都有）。
- 切好的成品在 `web/public/`（哪個檔用在哪、從哪張原圖切的，看 `docs/素材/README.md`）。
