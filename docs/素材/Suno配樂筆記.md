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

目標：大廳的主旋律在 60 秒裡出現好幾次，整首有起承轉合。

### 主旋律是哪一首

**是 06 Lobby Harp Theme（合成），也就是遊戲最早的大廳音樂**，不是 07。12-01 一開始用 07 切引導音軌，翊文聽了說 07 只有一部分旋律，06 才是完整的。
06 的樂譜在程式裡（`web/src/fx/fx_sound.js` 的 `AMB.lobby`），所以拍子、調性是準的：

- D 大調，100 BPM，一圈 8 小節約 19.2 秒。06 這份 62 秒，剛好走三圈。
- 和弦：D → G → Em → A ｜ D → F#m → G → A。
- 長笛旋律：F#–E–D｜D–B｜E–D–B–G｜A——｜D–F#–A｜A–F#–E｜D–E–F#｜E——。豎琴是每拍兩個音的分解和弦，弦樂很輕地墊底。

### 做法

1. **引導音軌**：`OST/LobbyHarpTrailerGuide_60s.mp3`。照 06 的三圈調音量：
   - 第一圈小聲（起）；
   - 第二圈慢慢變大，36～38 秒先壓下來（轉之前停一下）；
   - 第三圈最大聲（合）；
   - 最後 4 秒淡出。

   量出來約 −22 dB → −18 → −15 → 淡出。指令：

   ```
   ffmpeg -i "06 Lobby Harp Theme（合成）.mp3" -t 61.6 -af "volume='if(lt(t,19.2),0.4,if(lt(t,35.5),0.4+0.25*(t-19.2)/16.3,if(lt(t,38.4),0.45,if(lt(t,57.6),0.8+0.2*(t-38.4)/19.2,1.0-0.9*(t-57.6)/4))))':eval=frame" -b:a 320k LobbyHarpTrailerGuide_60s.mp3
   ```

   用 07 切的 `OST/LobbyTrailerGuide_60s.mp3` 是第一版，旋律不完整，不要用。
2. 上傳引導音軌，選 Cover，Audio Influence 70～80%。
3. **Style**：這次拍子、調性、樂器都知道，可以寫進去：

   ```
   video game score, instrumental, dynamic, D major, 100 bpm, harp arpeggios, flute melody, soft strings, gradually intensifying, emotional peak, soft ending
   ```

4. **歌詞欄**：主旋律不要每段都出現。起承轉合要有對比，「轉」那段要離開主旋律，「合」再把它完整帶回來，才有回來的感覺（12-01 翊文：「全部都 main theme 不太對吧?」）：

   ```
   [Intro: harp arpeggios alone, only the first phrase of the main theme, quiet and curious]
   [Verse: full main theme on flute over harp, warm and steady]
   [Bridge: new contrasting melody in B minor, uneasy, main theme broken into fragments]
   [Build: short fragments of the main theme repeating higher and higher, tension rising]
   [Climax: full main theme returns, whole orchestra, biggest and most emotional]
   [Outro: first four notes of the main theme on solo harp, fading]
   [End]
   ```

   - 起：只露主旋律的開頭，讓人覺得熟悉。
   - 承：主旋律完整出現一次。
   - 轉：換成新的旋律，轉到 B 小調（D 大調的關係小調），主旋律只剩碎片。
   - 合：主旋律完整回來，編制最大。
   - 尾：主旋律開頭四個音，接回起頭。
5. 一次生好幾首挑結尾乾淨的；最後在剪輯軟體把重拍對齊畫面切換。

舊預告片（`docs/素材/預告片/`）的聲音也抽出來了：`OST/PepeMuseumTrailar_audio.mp3`（61 秒、約 −19 LUFS；第 12 秒、第 51 秒最響，第 24 秒和最後 3 秒最安靜）。

## 四、從零生一首（不參照原曲）時

沒有上傳音檔，Suno 沒有秒數概念，要換成小節：90 BPM 的話一小節約 2.7 秒，60 秒約 22 小節。歌詞欄用 `[Instrumental, 8 bars]` 這種寫法排段落；Style 可以寫 `90 bpm, 60 seconds, short`。

## 五、參考

- 社群整理的標籤：<https://niller2005.github.io/suno/guide/meta-tags.html>
- Duration 滑桿：<https://jackrighteous.com/en-gb/blogs/guides-using-suno-ai-music-creation/suno-duration-slider-control-song-length-in-v5-5>
- `[End]` 的爭議：<https://jackrighteous.com/en-gb/blogs/guides-using-suno-ai-music-creation/suno-ai-end-prompt-guide>

這些是第三方整理，Suno 改版後效果可能不同。
