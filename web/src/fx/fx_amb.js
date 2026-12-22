// fx 的環境音表 AMB（每個房間的背景聲音、地下的樓層和狀態）。
// 12-05 從 fx_sound.js 拆出來（收尾：單檔不超過 1,200 行）。表的內容照原樣搬，縮排也沒動（tools/check/fx_report.cjs 照縮排掃）；
// 唯一改的：館友按鈕音效最後響的時間 lastSfxAt 是 fx_sound 閉包裡會變的值，這裡改成呼叫 lastSfxAt() 拿現在的值。
// makeAmb(k)：k 是 fx_sound 閉包裡的合成工具（tone、noise、fileLoop、play…），回傳 AMB 表。
import { now, pick, rand } from "./fx_core.js";
import { makeStages } from "./fx_stages.js";

export function makeAmb(k) {
  const { tone, tonef, noise, want, every, lfo, bed, fileLoop, fileOnce, fileBuf, songCycle, creepyHook, murmur, farSteps, echoSend, play, lastSfxAt } = k;
    const AMB = {
      // ---- 翊文 11-08：每個房間都有自己的背景音 ----
      // 大廳：優雅、慢慢走的博物館門廳音樂（Claude 自己寫的，不是任何現成的歌）。
      // 11-08 翊文：「大廳也可以有音樂嗎」→ 原本只有遠處的人聲和腳步，加上音樂，人聲、腳步改小留著。
      // D 大調 D → G → Em → A ｜ D → F#m → G → A，豎琴分解和弦＋長笛般的旋律＋很輕的弦樂墊底，壹圈 8 小節約 19 秒。
      // 大廳待最久，所以不要太吵：慢、圓、沒有鼓。
      lobby(c, g, own) {
        const E8 = 0.3;
        const ARP = {
          D: [146.83, 220, 293.66, 369.99, 440, 369.99, 293.66, 220], G: [196, 293.66, 392, 493.88, 587.33, 493.88, 392, 293.66],
          Em: [164.81, 246.94, 329.63, 392, 493.88, 392, 329.63, 246.94], A: [220, 329.63, 440, 554.37, 659.25, 554.37, 440, 329.63],
          Fm: [185, 277.18, 369.99, 440, 554.37, 440, 369.99, 277.18],
        };
        const PAD = { D: [293.66, 369.99, 440], G: [293.66, 392, 493.88], Em: [329.63, 392, 493.88], A: [329.63, 440, 554.37], Fm: [277.18, 369.99, 440] };
        const PROG = ['D', 'G', 'Em', 'A', 'D', 'Fm', 'G', 'A'];
        const MEL = [ // 每小節 4 拍；0 ＝前壹個音繼續響
          [739.99, 0, 659.25, 587.33], [587.33, 0, 493.88, 0], [659.25, 587.33, 493.88, 392], [440, 0, 0, 0],
          [587.33, 0, 739.99, 880], [880, 0, 739.99, 659.25], [587.33, 0, 659.25, 739.99], [659.25, 0, 0, 0],
        ];
        // 11-16 翊文：「大廳有限定活動時可以改成這首」「人潮很多的時候用這首」：旋律接在 mel 上，換成那兩首時 mel 淡出（下面的 mix）
        const mel = c.createGain(); mel.gain.value = 1; mel.connect(g);
        const send = echoSend(c, mel, 0.45, 0.3);
        let next = c.currentTime + 0.1, bar = 0;
        const play = (t0, b) => {
          const ch = PROG[b];
          ARP[ch].forEach((f, i) => { const t = t0 + i * E8; tone(t, { f, g: 0.032, a: 0.004, d: 0.9, to: send }); tone(t, { f: f * 2, g: 0.008, a: 0.003, d: 0.35, to: send }); }); // 豎琴
          const m = MEL[b];
          m.forEach((f, i) => { // 長笛：慢慢吹進來，響到下壹個音
            if (!f) return;
            let len = 1; while (i + len < m.length && !m[i + len]) len++;
            const t = t0 + i * E8 * 2;
            tone(t, { f, g: 0.045, a: 0.07, d: len * E8 * 2 + 0.5, to: send });
            tone(t, { f: f * 2, g: 0.005, a: 0.08, d: len * E8 * 2, to: send });
          });
          PAD[ch].forEach((f) => tone(t0, { f, g: 0.007, a: 1, d: E8 * 8 + 0.6, to: mel })); // 弦樂墊底
        };
        const sched = every(() => { while (next < c.currentTime + 3) { play(next, bar); bar = (bar + 1) % PROG.length; next += E8 * 8; } }, () => 1000);
        const steps = every(() => farSteps(c, g, 0.01), () => rand(8000, 15000));
        const ck = creepyHook(c, g, own);
        // 兩首翊文用 Suno 做的（11-16）：限時活動進行中放 lobby-event、人潮很多放 lobby-crowd（活動優先）；都沒有放原本的旋律。第壹次要放才下載
        // 11-16 翊文：「平常時大廳可以放這首」（Welcome Lobby）：平常放 lobby-normal，原本的合成旋律收起來（mel ＝ 0，程式留著）
        // 11-16 翊文：照理智換：低於 55「Familiar Melody, Subly Wrong」、低於 30「Lobby Silence」、低於 15 到 0 放原本的合成旋律（門檻 NUM.ui.lobbySan，理智優先於活動、人潮）
        const SONG_ID = { night: 'lobby-night', normal: 'lobby-normal', event: 'lobby-event', crowd: 'lobby-crowd', wrong: 'lobby-wrong', silence: 'lobby-silence' };
        const song = { night: null, normal: null, event: null, crowd: null, wrong: null, silence: null }, state = { event: false, crowd: false, night: false, tier: null }; // tier：理智那壹段（"wrong"／"silence"／"synth"／null），門檻在 ui_core.js 算
        const songStop = { stop() { for (const k of Object.keys(song)) if (song[k]) song[k].n.stop(); } };
        mel.gain.value = 0;
        const apply = () => {
          const t = c.currentTime, pick = state.tier || (state.event ? 'event' : state.crowd ? 'crowd' : state.night ? 'night' : 'normal'); // 11-20 翊文：深夜（台灣 23:30～05:00）大廳平常放 lobby-night；理智低、活動、人潮優先
          mel.gain.setTargetAtTime(pick === 'synth' ? 1 : 0, t, 1.2); want.night = pick === 'night' ? song.night : null;
          if (pick !== 'synth' && !song[pick]) song[pick] = fileLoop(c, g, SONG_ID[pick], 0, true);
          for (const k of Object.keys(song)) if (song[k]) song[k].v.gain.setTargetAtTime(pick === k ? (k === 'night' ? 0.7 : 0.45) : 0, /* 11-21 翊文：深夜那首「音量再調高」：只拉高這首 */ t, k === pick && t < 2 ? 0.3 : 1.2);
        };
        const mix = (m) => {
          ck.mix(m);
          if (!m || !('event' in m || 'crowd' in m || 'night' in m || 'tier' in m)) return;
          if ('event' in m) state.event = !!m.event;
          if ('crowd' in m) state.crowd = !!m.crowd; if ('night' in m) state.night = !!m.night;
          if ('tier' in m) state.tier = ['wrong', 'silence', 'synth'].includes(m.tier) ? m.tier : null;
          apply();
        };
        apply();
        return { nodes: [...murmur(c, g, 0.004), fileLoop(c, g, 'museum-hall', 0.18).n, songStop], timers: [sched, steps, ck.timer], mix }; // 11-15：大廳也墊壹點博物館人聲錄音（Pixabay），比展廳小聲
      },
      // 手作坊：輕快的木琴＋撥弦低音（Claude 自己寫的，不是任何現成的歌）。
      // 11-08 翊文：「手作坊的音樂聽不太到，可以換壹首嗎」→ 原本只有剪刀、鉛筆、敲木頭的零星聲音，換成真的音樂。
      // F 大調，F → Dm → B♭ → C 四小節壹輪，旋律 A、B 兩段輪流（壹圈 8 小節約 17 秒）；低音放在 116–262 Hz，筆電喇叭也聽得到
      workshop(c, g) {
        const E8 = 0.27; // 八分音符
        const BASS = [[174.61, 261.63], [146.83, 220], [116.54, 174.61], [130.81, 196]]; // 每小節：根音、五度
        const CHORD = [[349.23, 440, 523.25], [293.66, 349.23, 440], [293.66, 349.23, 466.16], [329.63, 392, 523.25]];
        const MEL = [
          [523.25, 0, 440, 523.25, 698.46, 0, 659.25, 587.33], [523.25, 0, 440, 0, 587.33, 0, 523.25, 440],
          [466.16, 0, 587.33, 698.46, 0, 587.33, 523.25, 466.16], [440, 392, 0, 329.63, 392, 0, 523.25, 0],
          [698.46, 0, 659.25, 698.46, 783.99, 0, 698.46, 659.25], [587.33, 0, 440, 0, 587.33, 659.25, 698.46, 0],
          [587.33, 0, 466.16, 587.33, 523.25, 0, 466.16, 440], [392, 0, 523.25, 0, 329.63, 0, 349.23, 0],
        ];
        // 11-17 翊文：「這首手作坊多人的時候可以放」：木琴、低音、和弦、沙鈴接在 mus 上，人多（mix busy）時淡出換 workshop-crowd；剪刀聲照舊
        const mus = c.createGain(); mus.connect(g);
        const ws = { song: null };
        const send = echoSend(c, mus, E8 * 3, 0.18);
        let next = c.currentTime + 0.1, bar = 0;
        const play = (t0, b) => {
          const ch = b % 4;
          MEL[b].forEach((f, i) => { // 木琴：圓的基音＋很短的亮泛音
            if (!f) return;
            const t = t0 + i * E8;
            tone(t, { f, g: 0.065, a: 0.002, d: 0.55, to: send });
            tone(t, { f: f * 3.98, g: 0.008, a: 0.001, d: 0.07, to: send });
          });
          [0, 2, 4, 6].forEach((i, k) => { // 撥弦低音：根音、五度、根音、五度
            const f = BASS[ch][k % 2], t = t0 + i * E8;
            tone(t, { type: 'triangle', f, g: 0.06, a: 0.004, d: 0.3, to: mus });
            tone(t, { f: f * 2, g: 0.018, a: 0.004, d: 0.18, to: mus });
          });
          [2, 6].forEach((i) => CHORD[ch].forEach((f) => tone(t0 + i * E8 + 0.01, { type: 'triangle', f, g: 0.014, a: 0.003, d: 0.16, to: mus }))); // 反拍的小和弦
          if (b % 2 === 0) noise(t0 + 4 * E8, { type: 'highpass', f: 6000, q: 0.7, g: 0.008, a: 0.001, d: 0.03, to: mus }); // 輕輕的沙鈴
        };
        const sched = every(() => { while (next < c.currentTime + 3) { play(next, bar); bar = (bar + 1) % MEL.length; next += E8 * 8; } }, () => 1000);
        const snip = every(() => { const t = c.currentTime + 0.05; [0, 0.09].forEach((dt) => noise(t + dt, { type: 'highpass', f: 3500, q: 1.5, g: 0.018, a: 0.001, d: 0.025, to: g })); }, () => rand(7000, 14000)); // 偶爾剪刀喀擦
        const songStop = { stop() { if (ws.song) ws.song.n.stop(); } };
        return {
          nodes: [songStop], timers: [sched, snip],
          mix(m) {
            if (!m || !('busy' in m)) return;
            const on = !!m.busy, t = c.currentTime;
            if (on && !ws.song) ws.song = fileLoop(c, g, 'workshop-crowd', 0, true);
            mus.gain.setTargetAtTime(on ? 0 : 1, t, 1.2);
            if (ws.song) ws.song.v.gain.setTargetAtTime(on ? 0.45 : 0, t, 1.2);
          },
        };
      },
      // 抱枕工作台：軟綿綿的搖籃曲小圓舞曲（Claude 自己寫的，不是任何現成的歌）。
      // 11-08 翊文：「抱枕區音樂也要」→ 原本只有布料聲和縫紉機，換成真的音樂，布料聲、縫紉機留著當點綴。
      // G 大調 3/4 拍，G → Em → C → D 四小節壹輪，旋律 A、B 兩段輪流（壹圈 8 小節 12 秒）；鋼片琴的旋律，底下「嗯—啪—啪」
      pillow(c, g) {
        const E8 = 0.25; // 八分音符；壹小節 6 個
        const BASS = [196, 164.81, 130.81, 146.83];
        const CHORD = [[246.94, 293.66, 392], [246.94, 329.63, 392], [261.63, 329.63, 392], [293.66, 369.99, 440]];
        const MEL = [
          [493.88, 0, 0, 587.33, 523.25, 493.88], [440, 0, 0, 392, 0, 329.63], [392, 0, 0, 523.25, 0, 493.88], [440, 0, 0, 0, 0, 0],
          [587.33, 0, 0, 493.88, 0, 587.33], [659.25, 0, 0, 587.33, 0, 493.88], [523.25, 0, 493.88, 440, 0, 392], [369.99, 0, 440, 0, 392, 0],
        ];
        const send = echoSend(c, g, E8 * 1.5, 0.25);
        let next = c.currentTime + 0.1, bar = 0;
        const play = (t0, b) => {
          const ch = b % 4;
          MEL[b].forEach((f, i) => { // 鋼片琴：圓圓的、慢慢消失
            if (!f) return;
            const t = t0 + i * E8;
            tone(t, { f, g: 0.06, a: 0.003, d: 1.1, to: send });
            tone(t, { f: f * 2, g: 0.011, a: 0.002, d: 0.45, to: send });
          });
          tone(t0, { type: 'triangle', f: BASS[ch], g: 0.055, a: 0.01, d: 0.9, to: g }); // 嗯
          tone(t0, { f: BASS[ch] * 2, g: 0.016, a: 0.01, d: 0.5, to: g });
          [2, 4].forEach((i) => CHORD[ch].forEach((f) => tone(t0 + i * E8, { type: 'triangle', f, g: 0.013, a: 0.01, d: 0.4, to: g }))); // 啪、啪
        };
        const sched = every(() => { while (next < c.currentTime + 3) { play(next, bar); bar = (bar + 1) % MEL.length; next += E8 * 6; } }, () => 1000);
        const rustle = every(() => noise(c.currentTime + 0.05, { type: 'bandpass', f: rand(1200, 2400), q: 0.8, g: 0.014, a: 0.15, d: 0.35, to: g }), () => rand(5000, 9000));
        const sew = every(() => { const t = c.currentTime + 0.1; for (let i = 0; i < 12; i++) { tone(t + i * 0.075, { type: 'triangle', f: 210, g: 0.012, a: 0.002, d: 0.04, to: g }); noise(t + i * 0.075, { type: 'highpass', f: 2500, q: 1, g: 0.008, a: 0.001, d: 0.02, to: g }); } }, () => rand(18000, 30000));
        return { nodes: [], timers: [sched, rustle, sew] };
      },
      commission(c, g) { // 委託櫃台：翻紙、蓋章，偶爾壹聲櫃台鈴
        const room = bed(c, g, 'lowpass', 220, 0.5, 0.03);
        const paper = every(() => noise(c.currentTime + 0.05, { type: 'bandpass', f: rand(1800, 3200), f2: rand(900, 1500), glide: 0.2, q: 1, g: 0.022, a: 0.04, d: 0.22, to: g }), () => rand(2500, 6000));
        const stampT = every(() => { const t = c.currentTime + 0.05; tone(t, { f: 110, f2: 55, glide: 0.1, g: 0.05, a: 0.002, d: 0.12, to: g }); noise(t, { type: 'lowpass', f: 900, q: 0.7, g: 0.03, a: 0.002, d: 0.05, to: g }); }, () => rand(9000, 18000));
        const ding = every(() => { if (Math.random() < 0.6) return; const t = c.currentTime + 0.05; tone(t, { f: 2093, g: 0.014, a: 0.002, d: 0.9, to: g }); tone(t, { f: 4186, g: 0.004, a: 0.002, d: 0.4, to: g }); }, () => rand(20000, 35000));
        // 11-15 翊文：委託櫃台放大提琴；原本的翻紙、蓋章、櫃台鈴照舊。11-16：播完安靜約 20 秒再放（songCycle）
        const cello = songCycle(c, g, ['cello-commission'], 0.4, [300, 600]); // 11-16 翊文：「在廳裡等8秒左右就可以撥放了」→「改成一進去就撥放好了」
        return { nodes: [room.n], timers: [paper, stampT, ding, cello] };
      },
      codex(c, g) { // 圖鑑室：很安靜，時鐘滴答，偶爾翻頁
        const room = bed(c, g, 'lowpass', 180, 0.5, 0.03);
        let tk = 0;
        const clock = every(() => noise(c.currentTime + 0.05, { type: 'bandpass', f: tk++ % 2 ? 2600 : 3200, q: 6, g: 0.012, a: 0.001, d: 0.02, to: g }), () => 1000);
        const page = every(() => noise(c.currentTime + 0.05, { type: 'bandpass', f: 1400, f2: 4000, q: 0.8, g: 0.015, a: 0.05, d: 0.2, to: g }), () => rand(7000, 14000));
        return { nodes: [room.n], timers: [clock, page] };
      },
      // 圖書館：古老、神秘、慢慢的（Claude 自己寫的，不是任何現成的歌）。
      // 11-08 翊文：「這裡怎麼沒有圖書館？還有他的音樂呢」→ 原本只有老時鐘、木頭嘎吱、翻頁，加上音樂，這些留著當點綴。
      // D 小調（多利安），Dm → C → B♭ → A，風琴般的和弦墊底，豎琴般的旋律有長長的回音；老時鐘跟著拍子走（每拍滴、答）
      origin(c, g, own) {
        const Q = 0.8; // 四分音符
        const PAD = [[146.83, 220, 293.66, 349.23], [130.81, 196, 261.63, 329.63], [116.54, 174.61, 233.08, 293.66], [110, 164.81, 220, 277.18]];
        const MEL = [
          [587.33, 0, 698.46, 659.25], [523.25, 0, 0, 0], [466.16, 523.25, 587.33, 0], [554.37, 0, 0, 0],
          [880, 0, 783.99, 698.46], [659.25, 0, 523.25, 0], [587.33, 0, 466.16, 523.25], [440, 0, 0, 0],
        ];
        // 11-16：合成的風琴＋旋律接在 syn 上（鋼琴放的時候淡出），syn 再接 calmG（打開禁書頁籤時連鋼琴壹起淡出，只留 Suspense）
        const calmG = c.createGain(); calmG.connect(g);
        const syn = c.createGain(); syn.connect(calmG);
        const send = echoSend(c, syn, 0.6, 0.35);
        let next = c.currentTime + 0.1, bar = 0, tk = 0;
        const play = (t0, b) => {
          PAD[b % 4].forEach((f) => { tone(t0, { f, g: 0.013, a: 1.2, d: Q * 4 + 0.8, to: syn }); tone(t0, { f: f * 3, g: 0.0025, a: 1.4, d: Q * 4, to: syn }); }); // 風琴
          MEL[b].forEach((f, i) => {
            if (!f) return;
            const t = t0 + i * Q;
            tone(t, { f, g: 0.05, a: 0.004, d: 2, to: send });
            tone(t, { f: f * 2, g: 0.008, a: 0.003, d: 0.6, to: send });
          });
          for (let i = 0; i < 4; i++) { const t = t0 + i * Q; tone(t, { type: 'triangle', f: tk++ % 2 ? 900 : 1100, g: 0.008, a: 0.001, d: 0.05, to: g }); noise(t, { type: 'bandpass', f: 1800, q: 4, g: 0.006, a: 0.001, d: 0.02, to: g }); } // 滴、答
        };
        const sched = every(() => { while (next < c.currentTime + 3) { play(next, bar); bar = (bar + 1) % MEL.length; next += Q * 4; } }, () => 1000);
        const creak = every(() => tonef(c.currentTime + 0.05, { type: 'sawtooth', f: rand(110, 160), f2: rand(80, 120), glide: 0.6, g: 0.01, a: 0.1, d: 0.6, lp: 700, q: 6, to: g }), () => rand(14000, 24000));
        const page = every(() => noise(c.currentTime + 0.05, { type: 'bandpass', f: 1400, f2: 4000, q: 0.8, g: 0.012, a: 0.05, d: 0.2, to: g }), () => rand(12000, 20000));
        // 11-15 翊文給的音樂：圖書館「某些時候」放（原本的音樂照舊保留）。鋼琴 每 1～2 分鐘輕輕放壹次（兩首輪流），升高音 1～2 分鐘壹次、很小聲；進房間第壹次不響
        let pu = 0;
        const piano = songCycle(c, calmG, ['lib-piano-a', 'lib-piano-b'], 0.4, null, syn); // 11-16：兩首輪流，播完安靜約 20 秒再放；放的時候合成旋律淡出
        const pulse = every(() => { if (!pu++) return; fileOnce(c, g, 'pulse-rise', 0.22, own); }, () => rand(60000, 120000));
        const fb = fileLoop(c, g, 'suspense-forbidden', 0); // 禁書頁籤（11-16 翊文，Pixabay「Suspense Tension」）：mix({ forbidden })
        return { nodes: [fb.n], timers: [sched, creak, page, piano, pulse], mix(m) { if (m && 'forbidden' in m) { fb.v.gain.setTargetAtTime(m.forbidden ? 0.32 : 0, c.currentTime, 1.5); calmG.gain.setTargetAtTime(m.forbidden ? 0 : 1, c.currentTime, 1.5); } } };
      },
      hall(c, g, own) { // 我的展廳：明亮壹點的弦樂和聲，遠處有人聲
        const room = bed(c, g, 'lowpass', 200, 0.5, 0.025);
        const CH = [[293.66, 369.99, 440], [329.63, 415.3, 493.88], [261.63, 329.63, 392], [293.66, 349.23, 440]];
        let k = 0;
        const pad = every(() => { const t = c.currentTime + 0.05, ch = CH[k++ % CH.length]; ch.forEach((f) => { tone(t, { f, g: 0.011, a: 2, d: 4.4, to: g }); tone(t, { f: f * 2, g: 0.003, a: 2.2, d: 3.6, to: g }); }); }, () => 5000);
        // 11-15 翊文：「這個不知道適不適合放博物館大廳或展廳」：加博物館大廳的人聲錄音（Pixabay「museum hall big echo group」）墊在弦樂底下
        const ck = creepyHook(c, g, own);
        return { nodes: [room.n, ...murmur(c, g, 0.005), fileLoop(c, g, 'museum-hall', 0.3).n], timers: [pad, ck.timer], mix: ck.mix };
      },
      library(c, g) { // 圖庫：音樂盒，五聲音階隨意彈，有回音
        const send = echoSend(c, g, 0.36, 0.35);
        const NOTES = [1046.5, 1174.66, 1318.51, 1567.98, 1760, 2093];
        // 11-16 翊文：理智很低時，音樂盒換成走音的那首（Pixabay「creepy music box」）：mix({ dread: "low"|"edge"|null })，low 以下就換
        const st = { creepy: false };
        const cb = fileLoop(c, g, 'creepy-box', 0);
        const box = every(() => { if (st.creepy) return; const t = c.currentTime + 0.05, f = NOTES[(Math.random() * NOTES.length) | 0]; tone(t, { f, g: 0.02, a: 0.002, d: 1.1, to: send }); tone(t, { f: f * 3, g: 0.003, a: 0.002, d: 0.4, to: send }); }, () => rand(900, 2600));
        return { nodes: [cb.n], timers: [box], mix(m) { if (!m || !('dread' in m)) return; st.creepy = !!m.dread; cb.v.gain.setTargetAtTime(st.creepy ? (m.dread === 'edge' ? 0.45 : 0.32) : 0, c.currentTime, 1.5); } };
      },
      office(c, g) { // 館長室：落地鐘、羽毛筆、壁爐
        const fire = bed(c, g, 'lowpass', 300, 0.7, 0.03);
        let tk = 0;
        const clock = every(() => { const t = c.currentTime + 0.05; tone(t, { type: 'triangle', f: tk++ % 2 ? 420 : 520, g: 0.016, a: 0.001, d: 0.12, to: g }); noise(t, { type: 'bandpass', f: 1200, q: 5, g: 0.01, a: 0.001, d: 0.03, to: g }); }, () => 1000);
        const quill = every(() => { const t = c.currentTime + 0.1; for (let i = 0; i < 3; i++) noise(t + i * 0.18, { type: 'bandpass', f: rand(3000, 4500), q: 4, g: 0.012, a: 0.01, d: 0.12, to: g }); }, () => rand(6000, 12000));
        const crackle = every(() => noise(c.currentTime + 0.02, { type: 'highpass', f: rand(1500, 3500), q: 1, g: rand(0.006, 0.02), a: 0.001, d: rand(0.008, 0.02), to: g }), () => rand(200, 900));
        const cello = songCycle(c, g, ['cello-commission'], 0.4, [300, 600]); // 11-16 翊文：「館長室也先播一樣的大提琴」：跟委託櫃台同壹首，壹進去就放，播完安靜約 20 秒再放
        return { nodes: [fire.n], timers: [clock, quill, crackle, cello] };
      },
      title(c, g) { // 開場：音樂盒的旋律（Claude 自己寫的，不是任何現成的歌）
        const send = echoSend(c, g, 0.42, 0.32);
        const MEL = [659.25, 783.99, 880, 783.99, 659.25, 587.33, 523.25, 587.33, 659.25, 523.25, 440, 523.25, 587.33, 0, 0, 0];
        const beat = 0.42;
        let next = c.currentTime + 0.05;
        const bar = (t0) => MEL.forEach((f, i) => {
          if (!f) return;
          const t = t0 + i * beat;
          tone(t, { f, g: 0.05, a: 0.002, d: 1.1, to: send });
          tone(t, { f: f * 2.01, g: 0.009, a: 0.002, d: 0.5, to: send });
          if (i % 4 === 0) tone(t, { f: f / 2, g: 0.022, a: 0.01, d: 1.3, to: send });
        });
        // 底下柔和的和弦：前半 Am、後半 F → G（翊文 11-08：原本太小聲，聽不太到）
        const pad = (t0) => [[0, [220, 261.63, 329.63]], [3.36, [174.61, 220, 261.63]], [5.04, [196, 246.94, 293.66]]].forEach(([dt, ch]) =>
          ch.forEach((f) => tone(t0 + dt, { f, g: 0.014, a: 0.8, d: dt ? 1.9 : 2.8, to: send })));
        const sched = every(() => { while (next < c.currentTime + 3) { bar(next); pad(next); next += beat * MEL.length; } }, () => 1000);
        return { nodes: [], timers: [sched] };
      },
      room(c, g) { // 一般房間：很輕的空間底噪
        const b = bed(c, g, 'lowpass', 240, 0.5, 0.05);
        return { nodes: [b.n, lfo(c, 0.05, 60, b.fl.frequency)], timers: [] };
      },
      gallery(c, g) { // 畫廊：很輕的弦樂和聲慢慢起落，偶爾遠處的腳步回音
        const room = bed(c, g, 'lowpass', 160, 0.5, 0.03);
        const dl = c.createDelay(1), fb = c.createGain(), send = c.createGain();
        dl.delayTime.value = 0.31; fb.gain.value = 0.38;
        const syn = c.createGain(); syn.connect(g); // 11-16：合成弦樂（和腳步回音）接在 syn 上，鋼琴放的時候淡出
        send.connect(syn); send.connect(dl); dl.connect(fb); fb.connect(dl); fb.connect(syn);
        const CH = [[261.63, 329.63, 392], [220, 261.63, 329.63], [174.61, 220, 261.63], [196, 246.94, 293.66]]; // C、Am、F、G
        let k = 0;
        const pad = every(() => {
          const t = c.currentTime + 0.05, ch = CH[k++ % CH.length];
          ch.forEach((f) => { tone(t, { f, g: 0.012, a: 2.2, d: 4.6, to: send }); tone(t, { f: f * 1.003, g: 0.007, a: 2.4, d: 4.4, to: send }); });
        }, () => 5200);
        const steps = every(() => {
          if (Math.random() < 0.35) return;
          const t = c.currentTime + 0.1, n = 2 + ((Math.random() * 3) | 0), gap = rand(0.42, 0.55), gg = rand(0.012, 0.022);
          for (let i = 0; i < n; i++) {
            noise(t + i * gap, { type: 'bandpass', f: rand(500, 800), q: 1.2, g: gg, a: 0.003, d: 0.06, to: send });
            tone(t + i * gap, { f: 120, f2: 80, glide: 0.05, g: gg * 0.6, a: 0.002, d: 0.06, to: send });
          }
        }, () => rand(6500, 13000));
        // 11-16 翊文：畫廊放 nostalgic／Welte 鋼琴，兩首輪流，播完安靜約 20 秒再放（songCycle）
        const nost = songCycle(c, g, ['gallery-nostalgic', 'gallery-welte'], 0.4, null, syn);
        return { nodes: [room.n], timers: [pad, steps, nost] };
      },
      cellar(c, g, own) { // 地下收藏庫：照「第幾層」和「在做什麼」換聲音（11-15 翊文：「看看每層地下室適合那些聲音，以及打鬥或房間探索」→「照這個做」）
        // 錄音都是 Pixabay（來源在 shared/game/sfx_files.js）。ui_core.js 的 audioState 用 ambMix({ floor, mode }) 告訴這裡現在在哪；沒告訴（選樓層的地方）用 base。
        //   mode：map 看地圖、選路／explore 房間探索／fight 遇到怪物／gate 守門／rest 休息點
        //   每層：bed＝三條底音的音量（wind 風、basement 地下室錄音、sewer 下水道管線）；odd＝偶爾冒出來的聲音；gap＝幾秒冒壹次；drip 合成的滴水；coming＝會不會很久壹次「有人來了」
        const FLOOR = {
          base: { bed: { wind: 0.22, basement: 0.4, sewer: 0, cave: 0.35 }, odd: ['echo-dungeon', 'echo-far', 'basement-noise', 'basement-noise'], gap: [35, 80], drip: 0, coming: true }, // 選樓層的大廳：滴水用洞穴錄音（cave），不放各層的 drips
          1: { bed: { wind: 0.1, basement: 0, sewer: 0.35 }, odd: ['cave-drops', 'basement-noise', 'basement-knock'], gap: [35, 80], drip: 1 }, // 積灰的儲藏室：滴水的水管
          2: { bed: { wind: 0.3, basement: 0.3, sewer: 0 }, odd: ['echo-far', 'basement-noise', 'basement-knock', 'creepy-box-short'], gap: [40, 90], drip: 0.5 }, // 雕像廳：很冷
          3: { bed: { wind: 0.08, basement: 0.4, sewer: 0 }, odd: ['echo-dungeon', 'echo-dungeon', 'basement-noise', 'basement-knock'], gap: [35, 80], drip: 0.3, coming: true }, // 空畫框的走廊：長走廊的回音
          4: { bed: { wind: 0.05, basement: 0, sewer: 0.5, waves: 0.25 }, odd: ['cave-drops', 'cave-drops', 'echo-far', 'bubbles'], gap: [20, 50], drip: 1.6 }, // 淹水的檔案室
          5: { bed: { wind: 0.05, basement: 0, sewer: 0, void: 0.3 }, odd: ['echo-far'], gap: [90, 180], drip: 0 }, // 很大的白色房間：故意很空，只有很低的「虛空回響」（Pixabay「Echo of the Void」）
        };
        // 在做什麼：bed 底音乘幾倍、gapK 冒聲音的間隔乘幾倍（0＝不冒）、dripK 滴水
        const MODE = { map: { bed: 1, gapK: 1, dripK: 1 }, explore: { bed: 0.7, gapK: 0.6, dripK: 1 }, fight: { bed: 0.35, gapK: 0, dripK: 0.3 }, gate: { bed: 0.2, gapK: 0, dripK: 0 }, gate2: { bed: 0.15, gapK: 0, dripK: 0 }, rest: { bed: 0, gapK: 0, dripK: 0, wind: 0.08 }, board: { bed: 0.6, gapK: 0.8, dripK: 1 }, boardHot: { bed: 0.25, gapK: 0, dripK: 0.3 } }; // board：地下重造的小地圖（決定 0207），音樂分四段照局勢換（fx_stages.js）
        const b = bed(c, g, 'bandpass', 420, 1.1, 0.035); // 合成的風，墊底
        const L = { wind: fileLoop(c, g, 'wind', 0), basement: fileLoop(c, g, 'basement-ambience', 0), sewer: fileLoop(c, g, 'sewer-pipe', 0), void: fileLoop(c, g, 'void-echo', 0), drips: fileLoop(c, g, 'water-drips', 0), cave: fileLoop(c, g, 'cave-drips', 0), waves: fileLoop(c, g, 'waves', 0) }; // cave：選樓層大廳的洞穴滴水；waves：B4 的水波（11-16 翊文） // drips：11-16 翊文「這可以改成地下室廳的水聲特效」，取代合成的滴水，音量照每層的 drip
        const nodes = [b.n, lfo(c, 0.11, 260, b.fl.frequency), lfo(c, 0.17, 0.015, b.v.gain), L.wind.n, L.basement.n, L.sewer.n, L.void.n, L.drips.n, L.cave.n, L.waves.n];
        // 11-15 翊文給的音樂（Pixabay，shared/game/sfx_files.js）：用到才下載（lazy）。戰鬥＝ready-fight、守門＝stairs-boss、B2～B5 平常＝緊張的 suspense-*（B1 不放）
        const LZ = {};
        let song = null; // 分段的配樂：第壹次用到才建
        const songTo = (n) => { if (!song) { if (!n) return; song = makeStages(c, g, (id) => fileBuf(c, id)); nodes.push({ stop() { song.stop(); } }); } song.set(n); };
        const music = (id, v, fade) => { // v＝這個狀態要多大聲；0 而且還沒建過就不建（不下載）
          if (!LZ[id]) { if (v <= 0) return; LZ[id] = fileLoop(c, g, id, 0); nodes.push(LZ[id].n); }
          LZ[id].v.gain.setTargetAtTime(v, c.currentTime, fade);
        };
        const SUSP = { 1: 'suspense-e', 2: 'suspense-d', 3: 'suspense-a', 4: 'suspense-b', 5: 'suspense-c' };
        const cur = { f: FLOOR.base, m: MODE.map, mode: 'map' };
        const apply = (fade) => {
          const t = c.currentTime;
          Object.keys(L).forEach((k) => {
            const v = k === 'drips' ? 0.28 * Math.min(1.6, cur.f.drip || 0) * (cur.m.dripK || 0) : cur.mode === 'rest' ? (k === 'wind' ? cur.m.wind : 0) : (cur.f.bed[k] || 0) * cur.m.bed;
            L[k].v.gain.setTargetAtTime(v, t, fade);
          });
        };
        const applyMusic = (fade) => {
          const md = cur.mode, fl = cur.floorNo;
          songTo(md === 'board' ? cur.stage || 1 : 0);
          music('ready-fight', md === 'fight' && !cur.trial && (cur.rank || 0) < 3 ? 0.45 : 0, fade);
          music('fight-gladiator', md === 'fight' && !cur.trial && (cur.rank || 0) >= 3 ? 0.45 : 0, fade); // 11-16 翊文：等級 3 的強怪換成 Dark Gladiator（Pixabay）
          music('gate-viking', md === 'gate' ? 0.5 : md === 'gate2' ? 0.18 : 0, fade); // 11-16 翊文：守門第壹階段換成 Viking Battle（Pixabay），原本的 stairs-boss 不用了
          music('war-drums', md === 'fight' && cur.trial ? 0.45 : 0, fade); // 合作試煉的打鬥：戰鼓（11-16）
          music('horror-gate', md === 'gate2' && !(fl >= 3) ? 0.5 : 0, fade); // 守門第二階段：B1、B2 更陰森
          music('gate2-deep', md === 'gate2' && fl >= 3 ? 0.5 : 0, fade); // 11-16 翊文「某些怪物第二階段」：B3～B5 的守門換成 Suspense Music Cinematic（Pixabay） // 守門第二階段：更陰森
          Object.keys(SUSP).forEach((k) => music(SUSP[k], fl === +k && (md === 'map' || md === 'explore') ? (+k === 1 ? 0.2 : 0.3) : 0, fade));
        };
        apply(0.01);
        let oddN = 0, comeN = 0, lastOdd = 0; // every 會先跑壹次：第壹次跳過，進來不會馬上冒怪聲
        const odd = every(() => {
          if (!oddN++ || !cur.m.gapK) return;
          const now2 = Date.now(), gap = cur.f.gap[0] * cur.m.gapK * 1000;
          if (now2 - lastOdd < gap) return; lastOdd = now2;
          fileOnce(c, g, pick(cur.f.odd), rand(0.12, 0.2), own);
        }, () => rand(cur.f.gap[0], cur.f.gap[1]) * 1000 * (cur.m.gapK || 1));
        const coming = every(() => { if (comeN++ && cur.f.coming && cur.m.gapK) fileOnce(c, g, 'someone-coming', 0.16, own); }, () => rand(150000, 300000));
        const drip = () => {}; // 11-16：合成的滴水換成錄音（L.drips，音量在 apply 照 drip 算），這裡留壹個空的讓 timers 照舊
        return {
          nodes, timers: [drip, odd, coming],
          mix(m) { // { floor: 1～5 或 null, mode }：換層、換狀態時慢慢淡過去；剛遇到怪物（進 fight／gate）播壹次「有人來了」
            if (!m || m.mode == null) return;
            const f = FLOOR[m.floor] || FLOOR.base, md = MODE[m.mode] || MODE.map;
            const FG = (x) => x === 'fight' || x === 'gate' || x === 'gate2';
            const hot = (x, n) => x === 'board' && (n || 1) > 1, into = (FG(m.mode) && !FG(cur.mode)) || (hot(m.mode, m.stage) && !hot(cur.mode, cur.stage)), // 新的地下（board）：從逛變成輪流動，也算遇到怪物
              to2 = m.mode === 'gate2' && cur.mode === 'gate';
            if (f === cur.f && m.mode === cur.mode && (m.rank || 0) === (cur.rank || 0) && !!m.trial === !!cur.trial && (m.stage || 0) === (cur.stage || 0)) return;
            cur.f = f; cur.m = m.mode === 'board' && (m.stage || 1) > 1 ? MODE.boardHot : md; cur.mode = m.mode; cur.stage = m.stage || 0; cur.floorNo = m.floor || null; cur.rank = m.rank || 0; cur.trial = !!m.trial;
            apply(1.5); applyMusic(1.5);
            if (to2) { fileOnce(c, g, 'impact-boom', 0.6, own); setTimeout(() => fileOnce(c, g, 'pulse-rise', 0.5, own), 450); } // 11-16 翊文：進第二階段先「轟」壹聲（Pixabay「Cinematic Impact Boom 05」） // 守門進第二階段：再劍戰壹下
            if (into) { fileOnce(c, g, 'someone-coming', m.mode === 'gate' ? 0.3 : 0.24, own); fileOnce(c, g, m.mode === 'gate' ? 'boss-intro' : 'basement-noise', m.mode === 'gate' ? 0.65 : 0.5, own); } // 遇到怪物：地下的怪聲（11-16 翊文：「打鬥時的刀劍音效跟我們實際做的事情不太配合」——推、安撫、擋都不是拿劍，原本的 sword-fight 拿掉）；守門：Boss 登場
          },
        };
      },
      fusion(c, g) { // 融合室：神秘的低鳴（會慢慢「呼吸」），偶爾冒出帶回音的玻璃音
        const lp = c.createBiquadFilter(), dg = c.createGain();
        lp.type = 'lowpass'; lp.frequency.value = 320; lp.Q.value = 3; dg.gain.value = 0.011;
        lp.connect(dg); dg.connect(g);
        const o1 = c.createOscillator(), o2 = c.createOscillator(), o3 = c.createOscillator();
        o1.type = 'sawtooth'; o1.frequency.value = 55; o2.type = 'sawtooth'; o2.frequency.value = 55.4; o3.type = 'triangle'; o3.frequency.value = 82.4;
        [o1, o2, o3].forEach((o) => { o.connect(lp); o.start(); });
        const breath = bed(c, g, 'bandpass', 900, 4, 0.008);
        const dl = c.createDelay(1), fb = c.createGain(), send = c.createGain();
        dl.delayTime.value = 0.43; fb.gain.value = 0.45;
        send.connect(g); send.connect(dl); dl.connect(fb); fb.connect(dl); fb.connect(g);
        const NOTES = [880, 932.33, 1108.73, 1318.51, 1396.91, 1760];
        const glass = every(() => {
          const t = c.currentTime + 0.05, f = NOTES[(Math.random() * NOTES.length) | 0];
          tone(t, { f, g: 0.022, a: 0.01, d: 2.4, to: send });
          tone(t, { f: f * 2.76, g: 0.006, a: 0.01, d: 1.2, to: send });
        }, () => rand(2600, 6500));
        return { nodes: [o1, o2, o3, lfo(c, 0.06, 180, lp.frequency), breath.n, lfo(c, 0.09, 500, breath.fl.frequency)], timers: [glass] };
      },
      // 賭場：爵士感的走路低音＋刷子鼓＋電鋼琴的零星和弦（Claude 自己寫的，不是任何現成的歌）。
      // 翊文 11-15：賭場、銀行要有背景樂和環境音。D 小調 ii–V–I：Dm7 → G7 → Cmaj7 → A7 ｜ Dm7 → G7 → Cmaj7 → Cmaj7，96 拍、搖擺感，壹圈 8 小節約 20 秒。
      // 人聲底噪（濾波雜訊）的音量、籌碼碰撞的頻率，跟「熱鬧」連動：ui_core 的 audioState 把 shared/social/room_mood.js 的 ambMix(heat) 傳進來（ambMix(m)），這裡不寫門檻
      casino(c, g) {
        const B = 0.625, SW = B * 0.62; // 壹拍；搖擺：後半拍晚壹點
        const BASS = [[73.42, 87.31, 110, 92.5], [98, 123.47, 146.83, 69.3], [65.41, 82.41, 98, 103.83], [110, 138.59, 82.41, 69.3],
          [73.42, 87.31, 110, 92.5], [98, 123.47, 146.83, 69.3], [65.41, 82.41, 98, 103.83], [65.41, 82.41, 98, 82.41]];
        const KEYS = [[174.61, 220, 261.63, 329.63], [174.61, 246.94, 293.66, 392], [164.81, 196, 246.94, 329.63], [196, 220, 277.18, 329.63],
          [174.61, 220, 261.63, 329.63], [174.61, 246.94, 293.66, 392], [164.81, 196, 246.94, 329.63], [164.81, 196, 246.94, 329.63]];
        const cur = { crowd: 0.008, chipMin: 7000, chipMax: 13000, chipN: 2 }; // 還沒收到 ambMix 之前的備用值（=平常）；真正的數字在 shared/social/room_mood.js
        const crowdG = c.createGain(); crowdG.gain.value = cur.crowd; crowdG.connect(g);
        // 11-15：人聲改用真的賭場錄音（Pixabay「Casino Ambiance」），合成的 murmur 降低留著墊底（檔案還沒下載完時也有聲音）；兩個都跟熱鬧連動（crowdG）
        const nodes = murmur(c, crowdG, 1.5);
        nodes.push(fileLoop(c, crowdG, 'casino-ambiance', 30).n);
        // 11-15 翊文：「拿掉沙沙聲」：原本這裡有壹條 1500 Hz 的帶通雜訊（比較散的人聲），聽起來像白噪音，拿掉了；只留 murmur 的低沉人聲
        // 11-16 翊文：「賭場裡超過35人就改播這個」（Pixabay「Copper Nights」）：合成的爵士接在 mus 上，人多時 mus 淡出、換那首（用到才下載）；人聲、籌碼照舊
        const mus = c.createGain(); mus.gain.value = 1; mus.connect(g);
        const jz = { song: null }, jzStop = { stop() { if (jz.song) jz.song.n.stop(); } }; nodes.push(jzStop);
        const send = echoSend(c, mus, B * 1.5, 0.22);
        let next = c.currentTime + 0.1, bar = 0;
        const play = (t0, b) => {
          BASS[b].forEach((f, i) => { // 走路低音：三角波加壹點高八度，筆電喇叭才聽得到
            const t = t0 + i * B;
            tone(t, { type: 'triangle', f, g: 0.075, a: 0.012, d: 0.5, to: mus });
            tone(t, { f: f * 2, g: 0.04, a: 0.01, d: 0.25, to: mus });
          });
          for (let i = 0; i < 4; i++) { // 刷子：每拍輕輕的 ride、2 和 4 拍重壹點
            const t = t0 + i * B;
            noise(t, { type: 'highpass', f: 5500, q: 0.7, g: i % 2 ? 0.014 : 0.006, a: 0.002, d: i % 2 ? 0.1 : 0.05, to: mus });
            if (i !== 1 && i !== 3) noise(t + SW, { type: 'highpass', f: 7000, q: 0.7, g: 0.005, a: 0.002, d: 0.04, to: mus });
          }
          const stabs = b % 2 ? [1.5, 3.5] : [1.5]; // 電鋼琴的零星和弦：落在反拍
          stabs.forEach((bt) => KEYS[b].forEach((f, k) => {
            const t = t0 + (bt - 1) * B + SW + k * 0.012;
            tone(t, { f, g: 0.02, a: 0.004, d: 0.7, to: send });
            tone(t, { f: f * 2, g: 0.003, a: 0.002, d: 0.2, to: send });
          }));
        };
        const sched = every(() => { while (next < c.currentTime + 3) { play(next, bar); bar = (bar + 1) % BASS.length; next += B * 4; } }, () => 1000);
        const chips = every(() => { // 籌碼碰撞：幾下很短的瓷器「喀喀」
          const n = 1 + ((Math.random() * cur.chipN) | 0), t = c.currentTime + 0.05;
          for (let i = 0; i < n; i++) {
            const tt = t + i * rand(0.04, 0.08), f = rand(2400, 4200);
            noise(tt, { type: 'bandpass', f, q: 6, g: 0.03, a: 0.001, d: 0.035, to: g });
            tone(tt, { f: f * 0.8, g: 0.012, a: 0.001, d: 0.05, to: g });
          }
        }, () => rand(cur.chipMin, cur.chipMax));
        return {
          nodes, timers: [sched, chips],
          mix(m) { // 熱絡 → 人聲大聲、籌碼聲變多（地下的 { floor, mode } 不理）；busy（超過 35 人）→ 換 Copper Nights
            if (m && 'busy' in m) {
              const on = !!m.busy, t = c.currentTime;
              if (on && !jz.song) jz.song = fileLoop(c, g, 'casino-jazz', 0, true);
              mus.gain.setTargetAtTime(on ? 0 : 1, t, 1.2);
              if (jz.song) jz.song.v.gain.setTargetAtTime(on ? 0.5 : 0, t, 1.2);
            }
            if (!m || m.crowd == null) return;
            cur.crowd = m.crowd; cur.chipMin = m.chipMin; cur.chipMax = m.chipMax; cur.chipN = m.chipN;
            crowdG.gain.setTargetAtTime(Math.max(0.0001, m.crowd), c.currentTime, 1.2);
          },
        };
      },
      // 銀行：沉穩的電鋼琴和弦、偶爾的硬幣聲、很淡的大廳空氣（Claude 自己寫的，不是任何現成的歌）。
      // C 大調 Cmaj7 → Am7 → Fmaj7 → G6，每個和弦壹小節（3.6 秒），壹圈約 14 秒；慢、低、沒有鼓，有長長的迴響
      bank(c, g, own) {
        const BAR = 3.6;
        const ROOT = [130.81, 110, 87.31, 98];
        const CH = [[261.63, 329.63, 392, 493.88], [220, 261.63, 329.63, 392], [220, 261.63, 349.23, 440], [246.94, 293.66, 392, 493.88]];
        const BELL = [659.25, 783.99, 880, 1046.5, 987.77];
        const send = echoSend(c, g, 0.55, 0.32);
        const nodes = [];
        const air = bed(c, g, 'lowpass', 520, 0.4, 0.012); nodes.push(air.n, lfo(c, 0.06, 0.006, air.v.gain), lfo(c, 0.04, 140, air.fl.frequency)); // 大廳的空氣
        const hum = bed(c, g, 'bandpass', 900, 2, 0.004); nodes.push(hum.n); // 遠處櫃台的人聲，很淡
        let next = c.currentTime + 0.1, bar = 0;
        const play = (t0, b) => {
          CH[b].forEach((f, i) => { // 慢慢攤開的和弦
            tone(t0 + i * 0.09, { f, g: 0.05, a: 0.012, d: 2.8, to: send });
            tone(t0 + i * 0.09, { type: 'triangle', f, g: 0.02, a: 0.01, d: 1.4, to: send });
          });
          tone(t0, { f: ROOT[b], g: 0.09, a: 0.03, d: 3.4, to: g }); tone(t0, { f: ROOT[b] * 2, g: 0.014, a: 0.03, d: 2, to: g }); // 低音壹下
          if (Math.random() < 0.55) { // 偶爾壹顆高音，像櫃台的叮
            const f = BELL[(Math.random() * BELL.length) | 0];
            tone(t0 + rand(1.2, 2.8), { f, g: 0.025, a: 0.004, d: 1.6, to: send });
          }
        };
        // 11-20 翊文：「銀行的背景音樂可以換這個嗎（其他背景音效還是要留下），然後原本的合成器也留著備用」：
        //   背景音樂改放翊文給的曲子 bank-music（壹進去就放，跟委託櫃台的大提琴同壹套 songCycle，離開淡出停掉）；
        //   上面的合成和弦、低音整段留著，BANK_SYNTH 改成 true 就換回來（大廳的空氣、遠處人聲、硬幣、點硬幣、打字機照舊）
        const BANK_SYNTH = false;
        const sched = BANK_SYNTH ? every(() => { while (next < c.currentTime + 3) { play(next, bar); bar = (bar + 1) % CH.length; next += BAR; } }, () => 1000) : songCycle(c, g, ['bank-music'], 0.4, [300, 600]);
        // 11-16 翊文：「銀行有時候也可以有這個聲音（打字機），但不要跟其他音效疊加」：銀行的環境小聲音（硬幣、點硬幣、打字機）共用壹個空檔，
        //   壹個在響的時候別的不響；館友按鈕的音效（sfx 音軌，lastSfxAt）剛響過 4 秒內也不響
        let quietUntil = 0;
        const slot = (sec) => { const t0 = c.currentTime; if (t0 < quietUntil || now() - lastSfxAt() < 4000) return false; quietUntil = t0 + sec; return true; };
        const coins = every(() => { // 硬幣：兩三下金屬的「叮鈴」
          if (!slot(1.5)) return;
          const t = c.currentTime + 0.05, n = 2 + ((Math.random() * 2) | 0);
          for (let i = 0; i < n; i++) {
            const tt = t + i * rand(0.05, 0.1), f = rand(2800, 3600);
            tone(tt, { f, g: 0.016, a: 0.001, d: 0.28, to: send });
            tone(tt, { f: f * 1.51, g: 0.007, a: 0.001, d: 0.14, to: send });
            noise(tt, { type: 'highpass', f: 6500, q: 1, g: 0.008, a: 0.001, d: 0.02, to: g });
          }
        }, () => rand(9000, 19000));
        const counting = every(() => { if (slot(10.5)) fileOnce(c, g, 'coins-counting', 0.12, own); }, () => rand(25000, 50000));
        let twN = 0; const typing = every(() => { if (twN++ && slot(6.5)) fileOnce(c, g, pick(['typewriter', 'keyboard']), 0.16, own); }, () => rand(60000, 120000)); // 遠處的打字機（Pixabay「Type Writer」），第壹次不響 // 11-15：遠處櫃台點硬幣（Pixabay「Coins Counting」）
        return { nodes, timers: [sched, coins, counting, typing] };
      },
      zero(c, g) { // 理智歸零：遠處傳來的低音鼓（節奏自己寫的）
        const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420; lp.Q.value = 0.7;
        const dl = c.createDelay(0.5), fb = c.createGain(); dl.delayTime.value = 0.13; fb.gain.value = 0.28;
        lp.connect(g); lp.connect(dl); dl.connect(fb); fb.connect(dl); fb.connect(g);
        const beat = 0.4, notes = [55, 55, 65.41, 55, 49, 49, 58.27, 49];
        let next = c.currentTime + 0.1;
        const bar = (t0) => notes.forEach((f, i) => {
          const t = t0 + i * beat;
          tone(t, { f: 150, f2: 45, glide: 0.12, g: 0.13, a: 0.003, d: 0.22, to: lp });
          tone(t + beat / 2, { type: 'sawtooth', f, g: 0.05, a: 0.005, d: 0.15, to: lp });
        });
        const sched = every(() => { while (next < c.currentTime + 3.6) { bar(next); next += beat * notes.length; } }, () => 1000);
        return { nodes: [], timers: [sched], extra: [lp, dl, fb] };
      },
    };
    return AMB;
}
