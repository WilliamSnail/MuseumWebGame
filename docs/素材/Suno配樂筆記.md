# Suno 配樂筆記

> 12-01 翊文用 Suno 把大廳主旋律做成預告片配樂時整理的。下一次要用 Suno 做配樂、重混，先看這份。
> 原聲帶的原檔在 `OST/`（只在 E 槽，不進 git），清單和遊戲裡哪裡放看 `OST/README.md`；遊戲用的檔看 `音效與特效總表.md`。
> AI 聽不到聲音：下面的數字是量出來的，好不好聽要翊文聽過才算。

## 一、遊戲原聲帶在 Suno 的風格

翊文自己的曲子在 Suno 上的 Style 標籤（12-01 從公開頁面讀到，頁面只顯示前幾個，完整的要在 Suno 按「+ Show full styles」）：

| 曲子 | Style（看得到的部分） |
|---|---|
| Welcome to the Lobby | `video game score, instrumental, dynamic` |
| Inviting Loop | `video game, cinematic, instrumental` |

Familiar Melody, Subly Wrong、Lobby Silence 的頁面打不開（可能設成私人）。

**要跟遊戲風格一樣，從這串標籤開始**，或在 Suno 用原曲的「Reuse Prompt」。

## 二、踩過的坑

1. **`epic`、`trailer`、`braams` 這類字會蓋掉遊戲風格**，Suno 會往好萊塢大片預告跑。起伏改用「同樣的樂器，越來越強」描述。要加氣勢的字，一次加一個試。
2. **長度**：Suno 預設常生到三分鐘左右。控制長度的方法：
   - V5.5 起 Create 表單有 Duration 滑桿，是目標，不保證剛好停在那一秒；
   - 歌詞欄的段落越少，曲子越短；
   - 生出來用 Crop 裁、或在剪輯軟體剪；
   - `[End]` 有的教學說是硬停，有的說沒保證，結尾寫白話比較穩（例如 `[Outro: fading softly]`）。
3. **要參照自己的曲子，一定要上傳音檔選 Cover**。只打文字是從零生一首，不會像原曲。
4. **Cover 時不要寫 BPM 和秒數**：原曲的拍子我們不知道，寫錯會把節奏拉走；長度會跟著上傳的檔。
5. **Audio Influence（原曲影響力）**：70～80% 會留住主旋律；想變化大再調低。

## 三、預告片配樂的做法（12-01）

目標：大廳的主旋律一直出現，60 秒裡有起承轉合。

1. **引導音軌**：`OST/LobbyTrailerGuide_60s.mp3`。從 `07 PepeMuseumLobby.mp3` 去掉頭 2.2 秒、切 60 秒，音量照起承轉合調（量出來約 −27 dB → −20 → −16 → −15，最後 5 秒淡出）。指令：

   ```
   ffmpeg -ss 2.2 -t 60 -i "07 PepeMuseumLobby.mp3" -af "volume='if(lt(t,15),0.35+0.15*t/15,if(lt(t,30),0.55+0.15*(t-15)/15,if(lt(t,45),0.7+0.3*(t-30)/15,if(lt(t,55),1.0,1.0-0.9*(t-55)/5))))':eval=frame,afade=t=in:d=2" -b:a 320k LobbyTrailerGuide_60s.mp3
   ```

   主旋律如果不是從開頭就出現，`-ss` 改成主旋律開始的秒數。
2. 上傳引導音軌，選 Cover，Audio Influence 70～80%。
3. **Style**：

   ```
   video game score, instrumental, dynamic, cinematic, same lobby instruments, gradually intensifying, gentle start, emotional peak, soft ending
   ```

4. **歌詞欄**（每段都寫「main theme」，讓同一段旋律換四種樣子出現）：

   ```
   [Intro: main theme, quiet and curious]
   [Verse: main theme, a little fuller]
   [Bridge: main theme, darker and uneasy]
   [Build: main theme, growing stronger]
   [Climax: main theme, fullest and most emotional]
   [Outro: main theme, fading softly]
   [End]
   ```

5. 一次生好幾首挑結尾乾淨的；最後在剪輯軟體把重拍對齊畫面切換。

舊預告片（`docs/素材/預告片/`）的聲音也抽出來了：`OST/PepeMuseumTrailar_audio.mp3`（61 秒、約 −19 LUFS；第 12 秒、第 51 秒最響，第 24 秒和最後 3 秒最安靜）。

## 四、從零生一首（不參照原曲）時

沒有上傳音檔，Suno 沒有秒數概念，要換成小節：90 BPM 的話一小節約 2.7 秒，60 秒約 22 小節。歌詞欄用 `[Instrumental, 8 bars]` 這種寫法排段落；Style 可以寫 `90 bpm, 60 seconds, short`。

## 五、參考

- 社群整理的標籤：<https://niller2005.github.io/suno/guide/meta-tags.html>
- Duration 滑桿：<https://jackrighteous.com/en-gb/blogs/guides-using-suno-ai-music-creation/suno-duration-slider-control-song-length-in-v5-5>
- `[End]` 的爭議：<https://jackrighteous.com/en-gb/blogs/guides-using-suno-ai-music-creation/suno-ai-end-prompt-guide>

這些是第三方整理，Suno 改版後效果可能不同。
