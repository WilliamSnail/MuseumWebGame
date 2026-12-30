// fx 的聲音：全部即時合成（Web Audio）的 sound（R 效果音、AMB 環境音、心跳耳鳴…）。
// 11-20 從 fx.js 拆出來：內容照原樣搬（縮排也沒動，所以 tools/check/fx_report.cjs、test 掃字串的規則照舊）。
import { api, now, pick, rand } from "./fx_core.js";
import { makeAmb } from "./fx_amb.js";

  /* =============================================================== SOUND */
  // 全部即時合成（Web Audio），沒有音效檔。三條音軌：sfx 效果音、amb 環境音、heart 心跳與耳鳴（翊文 11-08：三組都做）
  export const sound = (() => {
    let ac = null, out = null, bus = null, nbuf = null, dead = false, unlocked = false;
    let whisperN = 2; // 低語要疊幾個聲音（畫面那邊照理智設定，setWhisperLayers）
    const last = Object.create(null);
    const vol = { sfx: 1, amb: 1, heart: 1 };
    const MASTER = 0.55;

    function chain(c) {
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -22; comp.knee.value = 16; comp.ratio.value = 3;
      comp.attack.value = 0.003; comp.release.value = 0.25;
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 9000; lp.Q.value = 0.5;
      const o = c.createGain(); o.gain.value = MASTER;
      o.connect(lp); lp.connect(comp); comp.connect(c.destination);
      const b = {};
      b.ambDuck = c.createGain(); b.ambDuck.connect(o); // 背景讓路的鈕：amb 先過它（11-22 翊文：「圖書館讀到主線劇情揭露時音樂好像會跟背景音樂重疊」），file(id, g, { duck: true }) 放的時候壓低
      ['sfx', 'amb', 'heart'].forEach((k) => { b[k] = c.createGain(); b[k].gain.value = vol[k]; b[k].connect(k === 'amb' ? b.ambDuck : o); });
      return { o, b };
    }
    function ctx() {
      if (dead) return null;
      if (!ac) {
        const AC = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;
        if (!AC) { dead = true; return null; }
        try { ac = new AC(); const ch = chain(ac); out = ch.o; bus = ch.b; } catch (e) { dead = true; ac = null; return null; }
      }
      if (ac.state === 'suspended' && ac.resume) {
        try { const p = ac.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* ignore */ }
      }
      return ac;
    }
    function noiseBuf() {
      if (nbuf) return nbuf;
      const len = Math.floor(ac.sampleRate * 1.5);
      nbuf = ac.createBuffer(1, len, ac.sampleRate);
      const d = nbuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      return nbuf;
    }
    function env(p, t, a, peak, d) {
      p.setValueAtTime(0.0001, t);
      p.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + a);
      p.exponentialRampToValueAtTime(0.0001, t + a + d);
    }
    // o: { type, f, f2, glide, g (peak gain), a (attack), d (decay), to (output node) }
    function tone(t, o) {
      const osc = ac.createOscillator();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(o.f, t);
      if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + (o.glide || o.d));
      const g = ac.createGain(), a = o.a || 0.004;
      env(g.gain, t, a, o.g, o.d);
      osc.connect(g); g.connect(o.to || bus.sfx);
      osc.start(t); osc.stop(t + a + o.d + 0.05);
    }
    // oscillator through a lowpass that opens up (brass-like). o: tone options + { lp, lp2, lpGlide, q }
    function tonef(t, o) {
      const osc = ac.createOscillator();
      osc.type = o.type || 'sawtooth';
      osc.frequency.setValueAtTime(o.f, t);
      if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + (o.glide || o.d));
      const f = ac.createBiquadFilter();
      f.type = 'lowpass'; f.Q.value = o.q || 0.8;
      f.frequency.setValueAtTime(o.lp || 1200, t);
      if (o.lp2) f.frequency.exponentialRampToValueAtTime(o.lp2, t + (o.lpGlide || 0.1));
      const g = ac.createGain(), a = o.a || 0.004;
      env(g.gain, t, a, o.g, o.d);
      osc.connect(f); f.connect(g); g.connect(o.to || bus.sfx);
      osc.start(t); osc.stop(t + a + o.d + 0.05);
    }
    // a wobbling pitch (for mutations). o: { f, depth, rate, g, d }
    function warble(t, o) {
      const osc = ac.createOscillator();
      osc.type = 'triangle';
      const n = 96, curve = new Float32Array(n);
      for (let i = 0; i < n; i++) curve[i] = o.f * (1 + o.depth * Math.sin((i / (n - 1)) * o.d * o.rate * Math.PI * 2));
      osc.frequency.setValueCurveAtTime(curve, t, o.d);
      const g = ac.createGain();
      env(g.gain, t, 0.02, o.g, o.d);
      osc.connect(g); g.connect(o.to || bus.sfx);
      osc.start(t); osc.stop(t + o.d + 0.1);
    }
    // filtered noise burst. o: { type, f, f2, glide, q, g, a, d, to }
    function noise(t, o) {
      const src = ac.createBufferSource();
      src.buffer = noiseBuf(); src.loop = true;
      const f = ac.createBiquadFilter();
      f.type = o.type || 'bandpass';
      f.frequency.setValueAtTime(o.f, t);
      if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t + (o.glide || o.d));
      f.Q.value = o.q != null ? o.q : 1;
      const g = ac.createGain(), a = o.a || 0.003;
      env(g.gain, t, a, o.g, o.d);
      src.connect(f); f.connect(g); g.connect(o.to || bus.sfx);
      src.start(t, Math.random()); src.stop(t + a + o.d + 0.05);
    }

    const R = {
      // 敲玻璃（夢裡鉛筆敲壹下，12-18）：很短的清脆壹下，尾巴帶壹點空的回音。AI 聽不到，還沒人聽過
      knock(t) {
        tone(t, { type: 'sine', f: 1560, f2: 1320, glide: 0.08, g: 0.1, a: 0.001, d: 0.22 });
        tone(t, { type: 'sine', f: 2340, g: 0.03, a: 0.001, d: 0.12 });
        noise(t, { type: 'bandpass', f: 4200, q: 3, g: 0.1, a: 0.001, d: 0.018 });
        noise(t + 0.05, { type: 'bandpass', f: 1800, q: 5, g: 0.02, a: 0.01, d: 0.3 });
      },
      click(t) {
        noise(t, { type: 'bandpass', f: 3600, q: 2.5, g: 0.16, a: 0.001, d: 0.022 });
        tone(t, { type: 'triangle', f: 2100, g: 0.035, a: 0.001, d: 0.025 });
      },
      flip(t) {
        noise(t, { type: 'bandpass', f: 1400, f2: 4200, q: 0.8, g: 0.12, a: 0.05, d: 0.2 });
        noise(t + 0.14, { type: 'highpass', f: 2600, q: 0.7, g: 0.05, a: 0.01, d: 0.09 });
      },
      unlock(t) {
        tone(t, { f: 659.25, g: 0.09, a: 0.012, d: 0.24 });
        tone(t, { f: 1318.5, g: 0.015, a: 0.012, d: 0.16 });
        tone(t + 0.11, { f: 987.77, g: 0.09, a: 0.012, d: 0.42 });
        tone(t + 0.11, { f: 1975.5, g: 0.014, a: 0.012, d: 0.25 });
      },
      submit(t) {
        tone(t, { f: 150, f2: 62, glide: 0.14, g: 0.28, a: 0.004, d: 0.2 });
        noise(t, { type: 'lowpass', f: 900, f2: 300, q: 0.6, g: 0.14, a: 0.002, d: 0.08 });
      },
      stamp(t) {
        noise(t, { type: 'highpass', f: 2400, q: 0.7, g: 0.05, a: 0.001, d: 0.012 });
        noise(t + 0.004, { type: 'lowpass', f: 1500, f2: 260, q: 0.8, g: 0.22, a: 0.002, d: 0.11 });
        tone(t + 0.004, { f: 118, f2: 46, glide: 0.16, g: 0.32, a: 0.003, d: 0.22 });
      },
      bell(t) {
        const f0 = 392; // G4 - partials of a struck bell, upper ones die first
        [[0.5, 0.03, 2.6], [1, 0.11, 2.3], [1.0035, 0.045, 2.0], [2, 0.04, 1.5], [2.76, 0.03, 1.05],
          [3.02, 0.018, 0.9], [5.4, 0.011, 0.55], [8.93, 0.005, 0.32]]
          .forEach(([r, g, d]) => tone(t, { f: f0 * r, g, d, a: 0.004 }));
        noise(t, { type: 'bandpass', f: 3200, q: 1.2, g: 0.025, a: 0.001, d: 0.03 });
      },
      dice(t) {
        let tt = t;
        const n = 7 + ((Math.random() * 3) | 0);
        for (let i = 0; i < n; i++) {
          const k = 1 - i / (n + 2);
          noise(tt, { type: 'bandpass', f: rand(1700, 4200), q: rand(3.5, 7), g: 0.2 * k, a: 0.001, d: rand(0.016, 0.032) });
          tone(tt, { type: 'triangle', f: rand(650, 1300), g: 0.022 * k, a: 0.001, d: 0.022 });
          tt += rand(0.026, 0.06) * (1 + i * 0.14);
        }
      },
      hug(t) {
        noise(t, { type: 'lowpass', f: 900, f2: 240, q: 0.6, g: 0.22, a: 0.035, d: 0.32 });
        tone(t, { f: 190, f2: 120, g: 0.04, a: 0.03, d: 0.2 });
      },
      error(t) {
        tone(t, { f: 233, f2: 196, glide: 0.16, g: 0.11, a: 0.012, d: 0.2 });
        tone(t, { f: 466, f2: 392, glide: 0.16, g: 0.015, a: 0.012, d: 0.14 });
      },
      whoosh(t) {
        noise(t, { type: 'bandpass', f: 320, f2: 1700, glide: 0.24, q: 0.9, g: 0.13, a: 0.13, d: 0.3 });
      },
      coin(t) {
        tone(t, { f: 1567.98, g: 0.05, a: 0.003, d: 0.28 });
        tone(t + 0.075, { f: 2093, g: 0.045, a: 0.003, d: 0.5 });
        tone(t + 0.075, { f: 4186, g: 0.006, a: 0.003, d: 0.2 });
      },
      // k: loudness (1 = the old single heartbeat), to: output (the heart track for the loop)
      heartbeat(t, k, to) {
        const s = k || 1;
        const beat = (tt, g) => {
          tone(tt, { f: 68, f2: 42, glide: 0.14, g, a: 0.008, d: 0.17, to });
          tone(tt, { f: 136, f2: 84, glide: 0.1, g: g * 0.18, a: 0.008, d: 0.09, to });
          noise(tt, { type: 'lowpass', f: 220, q: 0.7, g: g * 0.3, a: 0.006, d: 0.07, to });
        };
        beat(t, 0.42 * s); beat(t + 0.27, 0.3 * s);
      },

      // ---------- 理智 ----------
      sanPre(t) { // 擲理智檢定前：一聲低音「咚」
        tone(t, { f: 96, f2: 48, glide: 0.3, g: 0.34, a: 0.006, d: 0.42 });
        noise(t, { type: 'lowpass', f: 260, q: 0.7, g: 0.12, a: 0.004, d: 0.12 });
      },
      sanOk(t) { // 成功：放鬆的吐氣
        noise(t, { type: 'bandpass', f: 1300, f2: 380, glide: 0.6, q: 0.7, g: 0.11, a: 0.12, d: 0.6 });
        tone(t + 0.05, { f: 392, g: 0.03, a: 0.08, d: 0.6 });
        tone(t + 0.05, { f: 493.88, g: 0.025, a: 0.08, d: 0.6 });
      },
      sanBad(t) { // 失敗：兩個不和諧的音
        tone(t, { type: 'triangle', f: 311.13, f2: 293.66, glide: 0.7, g: 0.09, a: 0.01, d: 0.7 });
        tone(t, { type: 'triangle', f: 329.63, f2: 311.13, glide: 0.7, g: 0.08, a: 0.01, d: 0.7 });
        tone(t, { f: 155.56, g: 0.06, a: 0.01, d: 0.5 });
      },
      sanDrop(t, n) { // 扣理智：往下滑的低沉嗡鳴；掉越多越長，5 點以上加不和諧的泛音和低頻轟鳴
        n = Math.max(1, Math.min(+n || 1, 12));
        const big = n >= 5, len = 0.38 + Math.min(n, 10) * 0.09, f0 = big ? 180 : 230;
        tone(t, { type: 'triangle', f: f0, f2: f0 * 0.38, glide: len, g: 0.16, a: 0.02, d: len });
        tone(t, { f: f0 / 2, f2: f0 * 0.19, glide: len, g: 0.2, a: 0.02, d: len });
        if (big) {
          tone(t, { type: 'sawtooth', f: f0 * 1.414, f2: f0 * 0.5, glide: len, g: 0.035, a: 0.03, d: len });
          noise(t, { type: 'lowpass', f: 420, f2: 90, glide: len, q: 1.5, g: 0.16, a: 0.05, d: len });
        }
      },
      sanUp(t) { // 理智回升：溫暖的上行音
        [[392, 0], [493.88, 0.08], [587.33, 0.16]].forEach(([f, dt]) => {
          tone(t + dt, { f, g: 0.06, a: 0.03, d: 0.55 });
          tone(t + dt, { f: f * 2, g: 0.008, a: 0.03, d: 0.3 });
        });
      },
      moodUp(t) {
        tone(t, { type: 'triangle', f: 783.99, g: 0.05, a: 0.005, d: 0.12 });
        tone(t + 0.07, { type: 'triangle', f: 1046.5, g: 0.05, a: 0.005, d: 0.2 });
      },
      moodDown(t) {
        tone(t, { type: 'triangle', f: 659.25, g: 0.045, a: 0.005, d: 0.12 });
        tone(t + 0.08, { type: 'triangle', f: 493.88, g: 0.045, a: 0.005, d: 0.24 });
      },
      lightsOut(t) { // 理智歸零：燈熄的「啪」，電的嗡嗡聲慢慢沒了
        noise(t, { type: 'highpass', f: 2500, q: 0.8, g: 0.3, a: 0.001, d: 0.02 });
        noise(t + 0.006, { type: 'bandpass', f: 900, q: 1.2, g: 0.2, a: 0.001, d: 0.05 });
        tone(t + 0.01, { f: 70, f2: 35, glide: 0.4, g: 0.3, a: 0.004, d: 0.45 });
        [60, 120, 180].forEach((f, i) => tone(t, { type: 'sawtooth', f, f2: f * 0.7, glide: 1.4, g: 0.02 / (i + 1), a: 0.002, d: 1.4 }));
      },

      // ---------- 稀有度揭曉 ----------
      revCommon(t) {
        tone(t, { f: 1046.5, g: 0.07, a: 0.003, d: 0.5 });
        tone(t, { f: 2093, g: 0.01, a: 0.003, d: 0.25 });
      },
      revRare(t) {
        [[1046.5, 0], [1318.5, 0.11]].forEach(([f, dt]) => {
          tone(t + dt, { f, g: 0.07, a: 0.003, d: 0.6 });
          tone(t + dt, { f: f * 2, g: 0.01, a: 0.003, d: 0.3 });
        });
      },
      revSuper(t) {
        [[1046.5, 0], [1318.5, 0.09], [1567.98, 0.18], [2093, 0.27]].forEach(([f, dt]) => tone(t + dt, { f, g: 0.065, a: 0.003, d: 0.7 }));
        noise(t + 0.27, { type: 'highpass', f: 6000, q: 0.5, g: 0.03, a: 0.2, d: 0.6 });
      },
      revLegend(t) { // 一小段號角＋鐘聲＋閃亮
        const brass = (tt, f, d, g) => {
          tonef(tt, { type: 'sawtooth', f, g, a: 0.04, d, lp: 900, lp2: 2600, lpGlide: 0.12 });
          tonef(tt, { type: 'sawtooth', f: f * 1.005, g: g * 0.6, a: 0.04, d, lp: 900, lp2: 2400, lpGlide: 0.12 });
        };
        brass(t, 392, 0.18, 0.06); brass(t + 0.17, 523.25, 0.18, 0.06);
        brass(t + 0.34, 659.25, 0.9, 0.07); brass(t + 0.34, 783.99, 0.9, 0.05);
        R.bell(t + 0.34);
        noise(t + 0.34, { type: 'highpass', f: 7000, q: 0.5, g: 0.035, a: 0.3, d: 1.0 });
      },
      revFailed(t) { // 失敗作：洩氣的「噗」
        noise(t, { type: 'lowpass', f: 500, f2: 120, glide: 0.25, q: 2, g: 0.25, a: 0.01, d: 0.3 });
        tone(t, { type: 'triangle', f: 196, f2: 92, glide: 0.3, g: 0.08, a: 0.01, d: 0.35 });
      },
      crit01(t) { // 擲出 01：一串往上的亮音＋鐘聲
        [2093, 2637, 3136, 4186, 5274].forEach((f, i) => tone(t + i * 0.045, { f, g: 0.04, a: 0.002, d: 0.4 }));
        R.bell(t + 0.2);
      },
      fumble100(t) { // 擲出 100：往下滑的「哇、哇、哇——」
        [[233.08, 0], [220, 0.32], [207.65, 0.64]].forEach(([f, dt]) => tonef(t + dt, { type: 'sawtooth', f, f2: f * 0.97, g: 0.06, a: 0.03, d: 0.26, lp: 700, lp2: 1500, lpGlide: 0.1 }));
        tonef(t + 0.96, { type: 'sawtooth', f: 196, f2: 185, glide: 0.8, g: 0.06, a: 0.03, d: 0.9, lp: 650, lp2: 1300, lpGlide: 0.4 });
      },

      // ---------- 地下收藏庫 ----------
      drum(t) { // 強度檢定：三下越來越重的鼓
        [[0, 98, 0.5], [0.16, 110, 0.55], [0.32, 131, 0.7]].forEach(([dt, f, k]) => {
          tone(t + dt, { f: f * 1.6, f2: f, glide: 0.08, g: 0.3 * k, a: 0.003, d: 0.22 });
          noise(t + dt, { type: 'bandpass', f: 600, q: 0.9, g: 0.12 * k, a: 0.002, d: 0.06 });
        });
      },
      hurt(t) { // 受傷：悶悶的「咚」
        tone(t, { f: 92, f2: 38, glide: 0.25, g: 0.38, a: 0.003, d: 0.3 });
        noise(t, { type: 'lowpass', f: 300, q: 0.8, g: 0.2, a: 0.002, d: 0.14 });
      },
      block(t) { // 擋下來：清脆的金屬聲
        [1780, 2650, 3910].forEach((f, i) => tone(t, { f, g: 0.05 / (i + 1), a: 0.001, d: 0.35 - i * 0.08 }));
        noise(t, { type: 'highpass', f: 3500, q: 0.7, g: 0.12, a: 0.001, d: 0.03 });
      },
      defeat(t) { // 合作走不下去：低沉的收尾（庫裡沒有，自己合成）：往下走的小調四個音，最後壹個長長的低音
        [146.83, 130.81, 110, 87.31].forEach((f, i) => tone(t + 0.5 + i * 0.55, { type: 'triangle', f, g: 0.07, a: 0.03, d: 1.7 }));
        tone(t + 0.5, { f: 55, g: 0.09, a: 0.08, d: 3.2 });
        noise(t + 0.5, { type: 'lowpass', f: 260, q: 0.7, g: 0.05, a: 0.4, d: 2.4 });
      },
      fanfare(t) { // 整層走完：短號角
        const b = (tt, f, d) => tonef(tt, { type: 'sawtooth', f, g: 0.05, a: 0.03, d, lp: 1000, lp2: 2400, lpGlide: 0.1 });
        b(t, 523.25, 0.13); b(t + 0.13, 523.25, 0.13); b(t + 0.26, 659.25, 0.13);
        b(t + 0.39, 783.99, 0.7); b(t + 0.39, 1046.5, 0.7);
      },

      // ---------- 融合 ----------
      fuse(t) { // 融合：低低地湧起，一串往上的全音階亮音，最後一聲帶點不安的玻璃鐘
        tone(t, { f: 55, f2: 110, glide: 1.2, g: 0.12, a: 0.5, d: 1.0 });
        tone(t, { type: 'triangle', f: 82.4, f2: 164.8, glide: 1.2, g: 0.05, a: 0.5, d: 1.0 });
        [523.25, 587.33, 659.25, 739.99, 830.61, 932.33].forEach((f, i) => tone(t + 0.25 + i * 0.1, { f, g: 0.03, a: 0.01, d: 0.9 }));
        noise(t, { type: 'bandpass', f: 400, f2: 3000, glide: 1.1, q: 3, g: 0.05, a: 0.6, d: 0.6 });
        [[440, 0.06, 2.0], [622.25, 0.035, 1.8], [1214, 0.012, 1.0], [1717, 0.008, 0.7]].forEach(([f, g, d]) => tone(t + 1.0, { f, g, a: 0.005, d }));
      },
      mutate(t) { // 突變：怪怪的、抖動的音
        warble(t, { f: 620, depth: 0.18, rate: 9, g: 0.06, d: 0.6 });
        warble(t + 0.05, { f: 930, depth: 0.22, rate: 13, g: 0.03, d: 0.5 });
      },
      // ---------- 看到奇怪的東西：神秘的聲音（5 種，k 不給就隨機） ----------
      eerie(t, k) {
        const v = k == null ? (Math.random() * 5) | 0 : k % 5;
        if (v === 0) { // 倒著響的鐘：慢慢湧起，突然停住
          [[392, 0.05], [1082, 0.02], [2117, 0.01], [196, 0.04]].forEach(([f, g]) => tone(t, { f, g, a: 1.0, d: 0.08 }));
          noise(t + 0.3, { type: 'highpass', f: 4000, q: 0.6, g: 0.02, a: 0.7, d: 0.1 });
        } else if (v === 1) { // 玻璃顫音：兩個很接近的高音互相拍打
          tone(t, { f: 1661, g: 0.025, a: 0.3, d: 1.8 });
          tone(t, { f: 1700, g: 0.022, a: 0.35, d: 1.7 });
          warble(t + 0.2, { f: 2489, depth: 0.01, rate: 6, g: 0.01, d: 1.4 });
        } else if (v === 2) { // 低語＋低鳴
          R.whisper(t);
          tone(t, { f: 73.4, f2: 69.3, glide: 1.6, g: 0.07, a: 0.6, d: 1.2 });
        } else if (v === 3) { // 遠處的門：嘎——一聲，再悶悶地關上
          tonef(t, { type: 'sawtooth', f: 92, f2: 71, glide: 1.0, g: 0.04, a: 0.08, d: 1.0, lp: 500, q: 6 });
          warble(t, { f: 300, depth: 0.08, rate: 18, g: 0.012, d: 0.9 });
          tone(t + 1.05, { f: 70, f2: 40, glide: 0.2, g: 0.16, a: 0.004, d: 0.3 });
          noise(t + 1.05, { type: 'lowpass', f: 400, q: 0.8, g: 0.08, a: 0.002, d: 0.12 });
        } else { // 不和諧的和弦：三全音慢慢冒出來
          tone(t, { f: 220, g: 0.04, a: 0.4, d: 1.5 });
          tone(t, { f: 311.13, g: 0.035, a: 0.5, d: 1.4 });
          tone(t + 0.15, { f: 466.16, g: 0.015, a: 0.5, d: 1.2 });
          noise(t, { type: 'bandpass', f: 300, f2: 1200, glide: 1.4, q: 5, g: 0.025, a: 0.6, d: 0.9 });
        }
      },
      // ---------- 互動珍品（點佩佩、帽子、背景、手上的東西） ----------
      // 有人在背後低語（翊文 11-08：太小聲 → 不像人 → 要神秘 → 要像在背後 → 「還是高音的音效，不像人聲的低語」）
      // - 照人說話的方式做：聲源是「氣聲＋壹點點低沉人聲（約 100 Hz，句尾往下掉）」，經過三個嘴型共鳴，母音之間滑過去
      //   人聲比例只能壹點點（0.035）：給到 0.16 時翊文說「變得有點像吼叫」
      // - 共鳴要寬（Q 4–9）：太窄會變成高高的口哨音（舊版的問題）；整體低通 3.6 kHz，嘶、噓改小、改低
      // - 在背後：HRTF 立體聲方位放在左後方或右後方，說話時慢慢繞到正後方（戴耳機最明顯）
      // - 細節：開口前吸壹口氣、講完吐壹口氣；另壹側後方有壹個更低沉、慢半拍的聲音跟著說；底下壹層極輕的低音
      whisper(t, layers) {
        const N = Math.max(2, Math.min(8, Math.round(layers || whisperN))); // 幾個聲音疊在壹起（理智越低越多）
        // 女聲（翊文 11-08：「低語能不能改成像是女生音頻的低語」）：嘴型共鳴比男聲高約兩成
        const VOW = [[850, 1220, 2810], [310, 2790, 3310], [370, 950, 2670], [560, 2320, 2950], [540, 920, 2680], [690, 1600, 2800]]; // 啊 咿 嗚 欸 喔 唉
        const CONS = ['s', 'sh', 't', 'h', 'k', '', 'h', 'm'];
        const side = Math.random() < 0.5 ? -1 : 1;
        const place = (x, z, x2, z2, dur) => { // listener 面向 -z，所以 z > 0 是背後
          if (!ac.createPanner) { const sp = ac.createStereoPanner ? ac.createStereoPanner() : null; if (sp) { sp.pan.value = x; sp.connect(bus.sfx); return sp; } return bus.sfx; }
          const pn = ac.createPanner();
          pn.panningModel = 'HRTF'; pn.distanceModel = 'inverse'; pn.refDistance = 1; pn.rolloffFactor = 1;
          if (pn.positionX) { pn.positionX.setValueAtTime(x, t); pn.positionZ.setValueAtTime(z, t); pn.positionY.setValueAtTime(0.05, t); pn.positionX.linearRampToValueAtTime(x2, t + dur); pn.positionZ.linearRampToValueAtTime(z2, t + dur); }
          else pn.setPosition(x, 0.05, z);
          pn.connect(bus.sfx);
          return pn;
        };
        // 壹個人要說的話：兩句，第二句短壹點；每句的音高往下掉。rate ＞ 1 說得慢、＜ 1 說得快
        // 每個音節的氣音 0.26–0.42 秒（翊文 11-08：「每壹段的氣音還是太短了」；原本 0.11–0.2 秒）
        const makePlan = (start, rate, nA, nB) => {
          const syl = [];
          let at = start;
          const phrase = (n, base) => {
            for (let i = 0; i < n; i++) {
              const c = CONS[(Math.random() * CONS.length) | 0], cd = c ? (c === 't' || c === 'k' ? 0.04 : 0.09) : 0, d = rand(0.26, 0.42) * rate * (i === n - 1 ? 1.6 : 1);
              syl.push({ at, cd, v: VOW[(Math.random() * VOW.length) | 0], c, d, k: base * rand(0.75, 1.05) * (i % 3 === 0 ? 1.15 : 1), p: 1.08 - 0.2 * i / Math.max(1, n - 1) });
              at += cd + d + rand(0.03, 0.08) * rate;
            }
          };
          phrase(nA, 1); if (nB) { at += rand(0.35, 0.55) * rate; phrase(nB, 0.85); }
          return { syl, at };
        };
        const main = makePlan(0.45, 1, 4 + ((Math.random() * 3) | 0), 2 + ((Math.random() * 3) | 0)); // 0.45 秒：先吸壹口氣
        const dur = main.at + 0.5;
        const near = place(0.55 * side, 0.45, 0.12 * side, 0.6, dur);   // 左後方（或右後方）慢慢繞到正後方
        const far = place(-0.6 * side, 0.7, -0.3 * side, 0.8, dur);    // 另壹側後方
        // 壹個說話的人：氣聲＋壹點點人聲 → 三個嘴型共鳴 → 音量包絡 → 低通 → 方位。bright：氣聲有多亮（Hz）
        // mel：每個音節的音高照這串倍數走（像哼著調子），沒有就是壹般說話（句尾往下掉）
        const speak = (t0, fs, pitch, voiced, gk, to, pl, bright = 4500, mel = null) => {
          const c = ac, end = t0 + pl.at + 0.4;
          const src = c.createBufferSource(); src.buffer = noiseBuf(); src.loop = true;
          const blp = c.createBiquadFilter(); blp.type = 'lowpass'; blp.frequency.value = bright;
          const mix = c.createGain();
          src.connect(blp); blp.connect(mix);
          const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(pitch, t0);
          const olp = c.createBiquadFilter(); olp.type = 'lowpass'; olp.frequency.value = 1800;
          const og = c.createGain(); og.gain.value = voiced;
          o.connect(olp); olp.connect(og); og.connect(mix);
          const env = c.createGain(); env.gain.setValueAtTime(0, t0);
          const F = [0, 1, 2].map((n) => { const b = c.createBiquadFilter(); b.type = 'bandpass'; b.Q.value = [4, 7, 9][n]; b.frequency.setValueAtTime(pl.syl[0].v[n] * fs, t0); const g = c.createGain(); g.gain.value = [1, 0.6, 0.28][n]; mix.connect(b); b.connect(g); g.connect(env); return b; });
          const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.min(4200, bright);
          env.connect(lp); lp.connect(to);
          pl.syl.forEach((x, si) => {
            const tt = t0 + x.at, v0 = tt + x.cd, k = x.k * gk;
            x.v.forEach((f, n) => F[n].frequency.setTargetAtTime(f * fs, tt, 0.035));        // 嘴型慢慢變過去
            o.frequency.setTargetAtTime(mel ? pitch * mel[si % mel.length] : pitch * x.p * rand(0.97, 1.03), tt, mel ? 0.09 : 0.05); // 音高（句尾往下掉；mel 就照調子滑過去）
            if (x.c === 'm') env.gain.setTargetAtTime(0.35 * k, tt, 0.02);                    // 「嗯」：嘴巴閉著先出聲
            env.gain.setTargetAtTime(k, v0, 0.07);                                         // 慢慢出氣，不要衝出來
            env.gain.setTargetAtTime(0.15 * k, v0 + x.d * 0.75, 0.07);                       // 音節之間留壹點氣
            if (x.c === 's') noise(tt, { type: 'bandpass', f: 4300 * fs, q: 2, g: 0.022 * k, a: 0.012, d: 0.06, to });
            else if (x.c === 'sh') noise(tt, { type: 'bandpass', f: 2300 * fs, q: 1.8, g: 0.03 * k, a: 0.014, d: 0.07, to });
            else if (x.c === 't' || x.c === 'k') noise(tt, { type: 'bandpass', f: (x.c === 't' ? 3000 : 1500) * fs, q: 1.2, g: 0.05 * k, a: 0.002, d: 0.018, to });
          });
          env.gain.setTargetAtTime(0, t0 + pl.at - 0.05, 0.06);
          src.start(t0, Math.random()); o.start(t0); src.stop(end); o.stop(end);
        };
        // 哼歌（翊文 11-08：「另壹個女聲聽不出來」「邊說邊哼……還是聽不太到」）：閉著嘴的「嗯——」，有壹點顫音，
        // 慢慢唱壹段小調的搖籃曲（Claude 自己寫的）；每個音之間滑過去，音和音之間輕輕弱下來
        const hum = (t0, to, len) => {
          const c = ac, base = 262 * rand(0.97, 1.03), step = 0.55;
          const TUNE = [1, 1.189, 1.335, 1.189, 1, 0.891, 1, 0.749, 0.891, 1]; // C、降E、F、降E、C、降B、C、G、降B、C
          const o = c.createOscillator(), o2 = c.createOscillator(); o.type = 'triangle'; o2.type = 'sine';
          const g2 = c.createGain(); g2.gain.value = 0.35;
          const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1200; lp.Q.value = 0.7;
          const g = c.createGain(); g.gain.setValueAtTime(0, t0);
          const vib = c.createOscillator(), vg = c.createGain(); vib.frequency.value = 5.2; vg.gain.value = 3.5;
          vib.connect(vg); vg.connect(o.frequency); vg.connect(o2.detune);
          o.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(g); g.connect(to);
          const n = Math.max(3, Math.floor(len / step));
          for (let i = 0; i < n; i++) {
            const tt = t0 + i * step, f = base * TUNE[i % TUNE.length];
            o.frequency.setTargetAtTime(f, tt, 0.06); o2.frequency.setTargetAtTime(f * 2, tt, 0.06);
            g.gain.setTargetAtTime(0.021, tt, 0.08); g.gain.setTargetAtTime(0.013, tt + step * 0.7, 0.06); // 0.05 時整個低語大了壹倍、蓋過大家，降到跟主聲音差不多
          }
          g.gain.setTargetAtTime(0, t0 + n * step, 0.25);
          const end = t0 + n * step + 1.2;
          [o, o2, vib].forEach((x) => { x.start(t0); x.stop(end); });
          return n * step;
        };
        noise(t, { type: 'bandpass', f: 600, f2: 1100, glide: 0.38, q: 0.8, g: 0.12, a: 0.34, d: 0.06, to: near }); // 吸氣
        speak(t, 1, 210, 0.035, N > 4 ? 0.42 : 0.5, near, main); // 背後那個；人聲只留壹點點，太多會像吼叫（翊文 11-08）
        speak(t + 0.14, 0.9, 180, 0.05, 0.16, far, main);          // 另壹側更遠、更低沉的那個，跟著說同樣的話（像回聲）
        // 理智越低，越多「別人」加進來（翊文 11-08：疊加要聽得出是不同的聲音）：
        // 每個人說自己的話、自己的快慢，壹個接壹個進來，進來前先吸壹口氣
        const MORE = [ // [嘴型比例, 音高 Hz, 人聲比例, 音量, x, z（> 0 是背後）, 幾秒後進來, 說話快慢, 氣聲亮度, 音高照調子走, 哼歌]
          [1.12, 262, 0.04, 0.3, -0.2, 0.3, 0.4, 1.3, 5000, [1, 1.19, 1.33, 1.12, 0.89, 1], true], // 另壹個女聲：邊說邊哼搖籃曲，很近，就在腦後；第壹個加進來（理智 50 以下）
          [0.76, 115, 0.07, 0.32, -1.0, 0.15, 0.35, 1.2, 3000],  // 沙啞低沉的男聲，貼在左耳
          [1.25, 285, 0.02, 0.27, 1.0, 0.2, 0.7, 0.75, 5600],    // 細細的高音，貼在右耳，說得快
          [0.7, 88, 0.09, 0.3, 0.1, 1.4, 1.0, 1.4, 2600],        // 很低的喃喃，遠遠的正後方，說得慢
          [0.95, 160, 0.05, 0.28, 0.75, 0.85, 1.3, 0.7, 4000],   // 中性的聲音，右後方，說得很急
          [1.32, 320, 0.02, 0.25, -0.35, 0.5, 0.85, 0.85, 6000], // 像小孩，左後方，輕輕的
        ];
        let tail = dur;
        MORE.slice(0, N - 2).forEach(([fs, pch, v, g, x, z, dl, rate, bright, mel, hums]) => {
          const d0 = dl + rand(-0.08, 0.08), pl = makePlan(0.05, rate, 2 + ((Math.random() * 4) | 0), (Math.random() * 3) | 0);
          const to = place(x * side, z, x * side * 0.8, z + 0.2, pl.at + 0.6);
          noise(t + d0 - 0.2, { type: 'bandpass', f: 500 * fs, f2: 1000 * fs, glide: 0.2, q: 0.8, g: 0.05, a: 0.18, d: 0.05, to }); // 這個人也先吸壹口氣
          speak(t + d0, fs, pch * rand(0.97, 1.03), v, g, to, pl, bright, mel);
          const hl = hums ? hum(t + d0 + 0.1, to, Math.max(pl.at, dur - d0)) : 0; // 從開口哼到大家都說完
          tail = Math.max(tail, d0 + pl.at + 0.5, d0 + hl + 0.6);
        });
        noise(t + main.at, { type: 'bandpass', f: 1100, f2: 500, glide: 0.45, q: 0.7, g: 0.14, a: 0.04, d: 0.45, to: near }); // 吐氣
        tone(t + 0.3, { f: 73.42, g: 0.014, a: 0.6, d: tail });
        tone(t + 0.4, { f: 103.83, g: 0.009, a: 0.6, d: tail - 0.2 });
      },
      eyeOpen(t) { // 一隻眼睛睜開：濕濕的小「啵」
        tone(t, { f: 900, f2: 1500, glide: 0.05, g: 0.045, a: 0.002, d: 0.08 });
        noise(t, { type: 'highpass', f: 3000, q: 0.7, g: 0.025, a: 0.001, d: 0.02 });
      },
      squelch(t) { // 觸手縮起來
        noise(t, { type: 'lowpass', f: 650, f2: 180, glide: 0.22, q: 8, g: 0.16, a: 0.01, d: 0.26 });
        warble(t, { f: 140, depth: 0.3, rate: 12, g: 0.05, d: 0.3 });
      },
      hic(t) { // 微醺：打嗝
        tone(t, { type: 'triangle', f: 600, f2: 1250, glide: 0.05, g: 0.07, a: 0.002, d: 0.08 });
        noise(t, { type: 'bandpass', f: 1800, q: 3, g: 0.05, a: 0.001, d: 0.04 });
      },
      choir(t) { // 虔誠：輕輕的「啊——」
        [[220, 0.04], [277.18, 0.032], [329.63, 0.03], [440, 0.018]].forEach(([f, g]) => { tone(t, { f, g, a: 0.4, d: 1.4 }); tone(t, { f: f * 1.004, g: g * 0.6, a: 0.45, d: 1.3 }); });
        noise(t, { type: 'highpass', f: 5000, q: 0.5, g: 0.012, a: 0.4, d: 1.0 });
      },
      shimmer(t) { // 虹彩：一串細碎的亮音
        for (let i = 0; i < 6; i++) tone(t + i * 0.03, { f: rand(2500, 5000), g: 0.015, a: 0.002, d: 0.3 });
      },
      sparkle(t) { // 閃一下
        [2637, 3136, 4186].forEach((f, i) => tone(t + i * 0.05, { f, g: 0.035, a: 0.002, d: 0.35 }));
      },
      raceHop(t, i, w = 0) { // 賽馬：腳步，四下壹組，第壹下重。w：1 上坡（重、低）～-1 下坡（輕、高）
        const up = Number(w), k = 1 + 0.35 * up, low = 1 - 0.2 * up;
        noise(t, { type: 'lowpass', f: 700 * low, f2: 240 * low, q: 0.7, g: (Number(i) ? 0.045 : 0.08) * k, a: 0.002, d: 0.06 });
        tone(t, { type: 'triangle', f: (Number(i) ? 210 : 165) * low, f2: 110 * low, glide: 0.05, g: 0.04, a: 0.002, d: 0.07 });
      },
      cardSwish(t, lv) { // 餐車黑金卡：劃過空氣，轉兩圈兩聲；拋起來的（lv 2）壹聲長的往上、落下來再壹聲
        const cuts = Number(lv) > 1 ? [[0.36, 500, 1900, 0.5], [1.32, 1700, 600, 0.3]] : [[0.16, 700, 2100, 0.2], [0.5, 700, 1900, 0.24]];
        cuts.forEach(([at, f, f2, d]) => noise(t + at, { type: 'bandpass', f, f2, q: 1.4, g: 0.075, a: 0.05, d }));
      },
      cardBell(t) { // 餐車最貴的：付好了，壹聲低的鐘，慢慢散掉
        [[130.81, 0.13, 2.2], [261.63, 0.05, 1.7], [311.13, 0.022, 1.2], [523.25, 0.014, 0.8]].forEach(([f, g, d]) => tone(t, { f, g, a: 0.004, d }));
      },
      raceGate(t) { // 佩佩賽跑：閘門彈開，鈴響
        noise(t, { type: 'bandpass', f: 1300, f2: 500, q: 1.2, g: 0.16, a: 0.002, d: 0.1 });
        for (let i = 0; i < 6; i++) tone(t + 0.04 + i * 0.07, { type: 'square', f: 1318.5, g: 0.016, a: 0.002, d: 0.06 });
      },
      raceTrip(t) { // 佩佩賽跑：絆了壹下
        tone(t, { type: 'triangle', f: 420, f2: 190, glide: 0.12, g: 0.05, a: 0.003, d: 0.14 });
        noise(t + 0.1, { type: 'lowpass', f: 500, f2: 150, q: 0.8, g: 0.09, a: 0.002, d: 0.1 });
      },
      raceDash(t) { // 佩佩賽跑：有人喊到牠衝了一下，咻一聲往上
        noise(t, { type: 'bandpass', f: 420, f2: 2200, q: 1, g: 0.11, a: 0.05, d: 0.34 });
        [523.25, 783.99].forEach((f, i) => tone(t + 0.04 + i * 0.09, { type: 'triangle', f, f2: f * 1.12, glide: 0.1, g: 0.06, a: 0.003, d: 0.16 }));
      },
      raceSoft(t) { // 佩佩賽跑：踩到抱枕，壓下去再彈起來
        noise(t, { type: 'lowpass', f: 500, f2: 160, q: 0.6, g: 0.14, a: 0.01, d: 0.16 });
        tone(t + 0.16, { f: 180, f2: 620, glide: 0.22, g: 0.09, a: 0.01, d: 0.3 });
      },
      raceSlip(t) { // 佩佩賽跑：踩到香蕉皮，滑出去，咚一聲
        tone(t, { type: 'triangle', f: 1150, f2: 300, glide: 0.42, g: 0.06, a: 0.01, d: 0.44 });
        noise(t, { type: 'bandpass', f: 2400, f2: 700, q: 1.6, g: 0.06, a: 0.01, d: 0.4 });
        tone(t + 0.5, { f: 130, f2: 70, glide: 0.1, g: 0.14, a: 0.003, d: 0.16 });
      },
      raceThrow(t) { // 佩佩賽跑：東西丟過去
        noise(t, { type: 'bandpass', f: 500, f2: 1500, q: 1.1, g: 0.08, a: 0.12, d: 0.4 });
        noise(t + 0.62, { type: 'lowpass', f: 500, f2: 200, q: 0.7, g: 0.1, a: 0.002, d: 0.09 });
      },
      raceTape(t) { // 佩佩賽跑：彩帶斷掉，三個往上的音
        noise(t, { type: 'highpass', f: 2500, q: 0.6, g: 0.07, a: 0.002, d: 0.12 });
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => { tone(t + 0.1 + i * 0.1, { type: 'triangle', f, g: 0.06, a: 0.004, d: i === 3 ? 0.6 : 0.16 }); tone(t + 0.1 + i * 0.1, { f: f * 2, g: 0.015, a: 0.004, d: 0.2 }); });
      },
      raceTick(t, left) { // 佩佩賽跑：最後三秒，最後一聲高一點
        tone(t, { type: 'triangle', f: Number(left) === 1 ? 880 : 587.33, g: 0.05, a: 0.002, d: 0.1 });
      },
      puff(t) { // 毛帽的毛球彈一下
        noise(t, { type: 'lowpass', f: 700, f2: 200, q: 0.8, g: 0.1, a: 0.01, d: 0.12 });
        tone(t, { f: 300, f2: 180, glide: 0.1, g: 0.03, a: 0.005, d: 0.1 });
      },
      tip(t) { // 紳士帽：脫帽致意的「叮咚」
        tone(t, { f: 783.99, g: 0.05, a: 0.005, d: 0.3 });
        tone(t + 0.16, { f: 659.25, g: 0.05, a: 0.005, d: 0.45 });
      },
      hey(t) { // 斯拉夫蹲：嘿！
        tonef(t, { type: 'sawtooth', f: 180, f2: 235, glide: 0.08, g: 0.06, a: 0.01, d: 0.16, lp: 1400 });
        noise(t, { type: 'bandpass', f: 1200, q: 2, g: 0.05, a: 0.005, d: 0.1 });
      },
      whoop(t) { // 倒立的翻回來：往上滑的「咻——」
        tone(t, { f: 300, f2: 900, glide: 0.3, g: 0.06, a: 0.02, d: 0.35 });
      },
      twinkle(t) { // 星星、流星
        tone(t, { f: 3136, g: 0.03, a: 0.002, d: 0.3 });
        tone(t + 0.08, { f: 4186, g: 0.025, a: 0.002, d: 0.4 });
      },
      snow(t) { // 下雪：很輕的沙沙聲
        noise(t, { type: 'highpass', f: 5000, q: 0.5, g: 0.03, a: 0.2, d: 0.8 });
        tone(t + 0.1, { f: 2093, g: 0.01, a: 0.01, d: 0.5 }); tone(t + 0.3, { f: 2637, g: 0.008, a: 0.01, d: 0.5 });
      },
      crack(t) { // 嗑瓜子：喀
        noise(t, { type: 'highpass', f: 2000, q: 2, g: 0.2, a: 0.001, d: 0.02 });
        noise(t + 0.03, { type: 'bandpass', f: 3500, q: 4, g: 0.1, a: 0.001, d: 0.015 });
      },
      gopnik(t) { // 俄國8+9：一小節低音鼓（節奏自己寫的，不是任何現成的歌）
        const beat = 0.4, notes = [55, 55, 65.41, 55, 49, 49, 58.27, 49];
        notes.forEach((f, i) => {
          const tt = t + i * beat;
          tone(tt, { f: 150, f2: 45, glide: 0.12, g: 0.2, a: 0.003, d: 0.22 });
          tonef(tt + beat / 2, { type: 'sawtooth', f: f * 2, g: 0.05, a: 0.005, d: 0.15, lp: 900 });
          noise(tt + beat / 2, { type: 'highpass', f: 7000, q: 0.7, g: 0.03, a: 0.001, d: 0.03 });
        });
      },
      steps(t) { // 換房間：木地板上兩步
        [0, 0.3].forEach((dt, i) => {
          noise(t + dt, { type: 'lowpass', f: 650, q: 0.8, g: 0.09 - i * 0.02, a: 0.003, d: 0.07 });
          tone(t + dt, { f: 150, f2: 95, glide: 0.06, g: 0.06 - i * 0.015, a: 0.002, d: 0.08 });
        });
      },
    };

    // ---------- 會一直響的：環境音、心跳、耳鳴、不安的低鳴 ----------
    const want = { amb: null, heart: null, tinnitus: false, unease: 0, mix: null, dread: null, night: null };
    let ambNow = null, heartStop = null, tinNow = null, droneNow = null;
    // 房間的整首曲子（songCycle 的鋼琴、大提琴）每個房間壹個小音量鈕：理智低的恐怖音樂放的時候壓低到 SONG_DREAD_DUCK
    // （11-17 翊文：「理智低的恐怖音樂放的時候 讓房間的鋼琴降低」）。恐怖音樂停了慢慢回到 1
    const SONG_GAINS = new Set(), SONG_DREAD_DUCK = 0.3;
    let songDread = false;
    const songLevel = () => (songDread ? SONG_DREAD_DUCK : 1);
    const isOn = (k) => unlocked && !dead && !(api.settings && api.settings.muted) && vol[k] > 0;
    function every(fn, delay) { // 先跑一次，之後照 delay() 的毫秒數一直跑
      let alive = true, id = null;
      const tick = () => { if (!alive) return; try { fn(); } catch (e) { /* ignore */ } id = setTimeout(tick, delay()); };
      tick();
      return () => { alive = false; clearTimeout(id); };
    }
    function loopNoise(c) { const s = c.createBufferSource(); s.buffer = noiseBuf(); s.loop = true; return s; }
    function lfo(c, rate, depth, param) {
      const o = c.createOscillator(); o.frequency.value = rate;
      const g = c.createGain(); g.gain.value = depth;
      o.connect(g); g.connect(param); o.start();
      return o;
    }
    function bed(c, to, type, f, q, gain) { // looping filtered noise
      const n = loopNoise(c), fl = c.createBiquadFilter(), v = c.createGain();
      fl.type = type; fl.frequency.value = f; fl.Q.value = q; v.gain.value = gain;
      n.connect(fl); fl.connect(v); v.connect(to); n.start(0, Math.random());
      return { n, fl, v };
    }
    // 音效檔（11-15，翊文給的 Pixabay 素材；清單、來源、授權在 shared/game/sfx_files.js 和 web/public/sfx/來源.md）。
    //   用到才下載（/sfx/<id>.mp3），同壹個檔只抓壹次；抓不到、解不開就安靜，不出錯。
    const FILES = {};
    let lastSfxAt = 0; // 館友按鈕的音效最後壹次響的時間（銀行的環境小聲音避開它，11-16）
    function fileBuf(c, id) {
      if (!FILES[id]) {
        FILES[id] = (typeof fetch === 'function' ? fetch('/sfx/' + id + '.mp3') : Promise.reject())
          .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject()))
          .then((b) => new Promise((ok, no) => c.decodeAudioData(b, ok, no)))
          .catch(() => null);
      }
      return FILES[id];
    }
    // 壹直循環的檔案（環境音）：像 bed 壹樣回傳 { n, v }，n.stop() 停掉。檔案到了才接上；從隨機位置開始，每次進來聽起來不壹樣
    //   mp3 頭尾有幾十毫秒的空白，循環時各跳過 0.05 秒（檔案本身已經做成頭尾接得起來）
    function fileLoop(c, to, id, gain, fromStart) { // fromStart：整首歌從頭放（環境錄音才從隨機位置開始）
      const v = c.createGain(); v.gain.value = gain; v.connect(to);
      const hh = { v, src: null, dead: false };
      hh.n = { stop() { hh.dead = true; if (hh.src) { try { hh.src.stop(); } catch (e) { /* ignore */ } } } };
      fileBuf(c, id).then((buf) => {
        if (!buf || hh.dead) return;
        const s = c.createBufferSource(); s.buffer = buf; s.loop = true;
        s.loopStart = 0.05; s.loopEnd = Math.max(0.1, buf.duration - 0.05);
        s.connect(v); const o0 = fromStart ? 0.05 : 0.05 + Math.random() * Math.max(0, buf.duration - 0.2); s.start(0, o0); hh.src = s; hh.t0 = c.currentTime; hh.o = o0; hh.d = buf.duration; // t0、o、d：歌詞對時用（nightPos）
      });
      return hh;
    }
    // 誰放的、誰收（11-18 翊文：「圖書館裡待一下子會播放的那個音樂，退出到大廳後還會繼續播放」）：
    //   房間（startAmb）和 songCycle 各有壹個 owner；它放的檔案記在 srcs，換房間時 stop() 把正在放的淡出再真的停掉，
    //   alive 變 false 以後才下載好的檔案也不放（不然等待中離開，到了大廳才突然響）。原本只靠把房間的音量鈕拔掉，曲子其實還在跑
    function owner() {
      const srcs = new Set();
      return {
        alive: true, srcs,
        add(s, v) { const hh = { s, v }; srcs.add(hh); s.onended = () => srcs.delete(hh); },
        stop(c, fade = 0.3) {
          this.alive = false;
          const t = c.currentTime;
          srcs.forEach(({ s, v }) => { try { v.gain.cancelScheduledValues(t); v.gain.setTargetAtTime(0.0001, t, fade); s.stop(t + fade * 4); } catch (e) { /* 已經停了 */ } });
          srcs.clear();
        },
      };
    }
    // 環境音裡偶爾播壹次的檔案（接到 to，不走 sfx 音軌）。own：房間或 songCycle 的 owner（房間裡壹定要給，換房間才停得掉）
    function fileOnce(c, to, id, gain, own) { // 回傳 Promise：這個檔有幾秒（讀不到、已經離開是 null）
      return fileBuf(c, id).then((buf) => {
        if (!buf || (own && !own.alive)) return null;
        const s = c.createBufferSource(), v = c.createGain();
        s.buffer = buf; v.gain.value = gain; s.connect(v); v.connect(to); s.start();
        if (own) own.add(s, v);
        return buf.duration;
      }, () => null);
    }
    // opt.solo：同壹時間只放壹首（出場曲）。"wait" 有在放就不放；"swap" 停掉上壹首換這首。最長 opt.max 秒（呼叫的人給）
    let solo = null;
    // 房間偶爾放的整首曲子（11-16 翊文：「播完後安靜20秒左右再撥」）：壹首播完才開始算，安靜 15～25 秒再放下壹首（ids 輪流）；進房間也先安靜 15～25 秒。回傳停止函式（跟 every 壹樣放進 timers）
    //   duck：房間原本的合成旋律接在這個 GainNode 上；曲子放的時候它淡出、播完前 2 秒淡回來，兩首不會疊在壹起（11-16 翊文：「圖書館兩個音樂好像會重疊」）
    function songCycle(c, g0, ids, gain, first, duck) { // first：進房間先安靜幾毫秒 [最少, 最多]，沒給是 15～25 秒
      const own = owner(); // 停的時候：計時器取消、正在放的曲子淡出停掉、還在下載的不放
      let id = null, k = (Math.random() * ids.length) | 0;
      const g = c.createGain(); g.gain.value = songLevel(); g.connect(g0); SONG_GAINS.add(g); // 曲子先過這個鈕（恐怖音樂時壓低），再進房間
      const wait = (ms) => { id = setTimeout(play, ms); };
      const ducked = (d) => {
        if (!duck || !d) return;
        const t = c.currentTime, p = duck.gain;
        p.cancelScheduledValues(t); p.setTargetAtTime(0, t, 0.6); p.setTargetAtTime(1, t + Math.max(1, d - 2), 1.2);
      };
      const play = () => { if (!own.alive) return; fileOnce(c, g, ids[k++ % ids.length], gain, own).then((d) => { if (!own.alive) return; ducked(d); wait((d || 60) * 1000 + rand(15000, 25000)); }); };
      wait(first ? rand(first[0], first[1]) : rand(15000, 25000));
      return () => { clearTimeout(id); own.stop(c, 0.4); SONG_GAINS.delete(g); };
    }
    // 「失敗作之夜」那週（每週特展 failedOnly）：大廳、展廳很久才冒壹小段走音的音樂盒（11-16 翊文，Pixabay「creepy music box」）。mix({ creepy }) 開關，第壹次不響
    function creepyHook(c, g, own) {
      const st = { on: false, n: 0 };
      const timer = every(() => { if (st.n++ && st.on) fileOnce(c, g, 'creepy-box-short', 0.3, own); }, () => rand(150000, 300000));
      return { timer, mix(m) { if (m && m.creepy != null) st.on = !!m.creepy; } };
    }
    // 環境音的小零件：遠處的人聲、遠處的腳步
    function murmur(c, to, level) {
      const nodes = [];
      [[320, 0.13], [540, 0.21], [820, 0.17]].forEach(([f, r], i) => {
        const b = bed(c, to, 'bandpass', f, 5, level * (i === 1 ? 1 : 0.7));
        nodes.push(b.n, lfo(c, r, level * 0.6, b.v.gain), lfo(c, r * 0.7, f * 0.15, b.fl.frequency));
      });
      return nodes;
    }
    function farSteps(c, to, gg) {
      const t = c.currentTime + 0.1, n = 2 + ((Math.random() * 3) | 0), gap = rand(0.42, 0.55);
      for (let i = 0; i < n; i++) {
        noise(t + i * gap, { type: 'bandpass', f: rand(500, 800), q: 1.2, g: gg, a: 0.003, d: 0.06, to });
        tone(t + i * gap, { f: 120, f2: 80, glide: 0.05, g: gg * 0.6, a: 0.002, d: 0.06, to });
      }
    }
    function echoSend(c, g, time, fbk) {
      const dl = c.createDelay(1), fb = c.createGain(), send = c.createGain();
      dl.delayTime.value = time; fb.gain.value = fbk;
      send.connect(g); send.connect(dl); dl.connect(fb); fb.connect(dl); fb.connect(g);
      return send;
    }
    const AMB = makeAmb({ tone, tonef, noise, want, every, lfo, bed, fileLoop, fileOnce, fileBuf, songCycle, creepyHook, murmur, farSteps, echoSend, play, lastSfxAt: () => lastSfxAt }); // 環境音表在 fx_amb.js（12-05 拆出去）
    function startAmb(type) {
      const c = ac;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, c.currentTime); g.gain.exponentialRampToValueAtTime(1, c.currentTime + (type === 'title' ? 0.3 : 1.5)); // 開場音樂要馬上聽得到
      g.connect(bus.amb);
      const own = owner(); // 這個房間放的單次檔案（fileOnce），換房間時淡出停掉
      const hnd = AMB[type](c, g, own);
      if (hnd.mix && want.mix) hnd.mix(want.mix);
      return {
        type,
        timers: hnd.timers,
        mix: hnd.mix ? (m) => hnd.mix(m) : null,
        stop() {
          const t = c.currentTime;
          (hnd.timers || []).forEach((s) => s());
          own.stop(c);
          try { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(Math.max(g.gain.value, 0.0001), t); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2); } catch (e) { /* ignore */ }
          setTimeout(() => { (hnd.nodes || []).forEach((n) => { try { n.stop(); } catch (e) { /* ignore */ } }); try { g.disconnect(); } catch (e) { /* ignore */ } }, 1400);
        },
      };
    }
    // 理智越低越明顯的不安低鳴：兩個很接近的音互相「打架」（每秒拍打 3 次）。
    // 11-08 改：原本只有 55 Hz 的正弦波，筆電喇叭放不出來；現在用鋸齒波，讓 110–450 Hz 的泛音透出來
    function startDrone() {
      const c = ac, g = c.createGain();
      g.gain.value = 0.0001; g.connect(bus.amb);
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420; lp.Q.value = 4; lp.connect(g);
      const o1 = c.createOscillator(), o2 = c.createOscillator(), o3 = c.createOscillator();
      o1.type = 'sawtooth'; o1.frequency.value = 73.42; o2.type = 'sawtooth'; o2.frequency.value = 76.4; o3.type = 'triangle'; o3.frequency.value = 103.83; // D2、比 D2 高壹點、三全音
      const g3 = c.createGain(); g3.gain.value = 0.5;
      o1.connect(lp); o2.connect(lp); o3.connect(g3); g3.connect(lp);
      [o1, o2, o3].forEach((o) => o.start());
      const l1 = lfo(c, 0.09, 140, lp.frequency);
      return {
        set(x) { g.gain.setTargetAtTime(0.032 * Math.sqrt(x), c.currentTime, 0.8); }, // 開根號：理智剛掉到 40 以下就聽得出來
        stop() { g.gain.setTargetAtTime(0.0001, c.currentTime, 0.4); setTimeout(() => { [o1, o2, o3, l1].forEach((n) => { try { n.stop(); } catch (e) { /* ignore */ } }); try { g.disconnect(); } catch (e) { /* ignore */ } }, 1800); },
      };
    }
    // 瘋狂發作：深沉、神秘的低鳴（11-08 翊文：原本的高頻耳鳴改成低鳴；之後又說聽不太到）
    // 底音 D2 和五度 A2，兩個鋸齒波互相拍打；共鳴在 250–950 Hz 之間慢慢張合，像「嗡——喔——」；底下壹層氣息
    function startTinnitus() {
      const c = ac, g = c.createGain();
      g.gain.setValueAtTime(0.0001, c.currentTime); g.gain.exponentialRampToValueAtTime(0.042, c.currentTime + 2);
      g.connect(bus.heart);
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600; lp.Q.value = 7; lp.connect(g);
      const o1 = c.createOscillator(), o2 = c.createOscillator(), o3 = c.createOscillator();
      o1.type = 'sawtooth'; o1.frequency.value = 73.42; o2.type = 'sawtooth'; o2.frequency.value = 73.9; o3.type = 'sawtooth'; o3.frequency.value = 110;
      const g3 = c.createGain(); g3.gain.value = 0.55;
      o1.connect(lp); o2.connect(lp); o3.connect(g3); g3.connect(lp);
      [o1, o2, o3].forEach((o) => o.start());
      const l1 = lfo(c, 0.12, 350, lp.frequency), l2 = lfo(c, 0.5, 0.014, g.gain);
      const b = bed(c, g, 'bandpass', 520, 2.5, 0.25);
      const l3 = lfo(c, 0.17, 160, b.fl.frequency);
      const parts = [o1, o2, o3, l1, l2, l3, b.n];
      return { stop() { const t = c.currentTime; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0.0001, t, 0.5); setTimeout(() => { parts.forEach((n) => { try { n.stop(); } catch (e) { /* ignore */ } }); try { g.disconnect(); } catch (e) { /* ignore */ } }, 2600); } };
    }
    // 心跳：理智 30 以下開始一直跳，越低越快、越大聲
    const heartGap = () => { const s = want.heart; return s > 20 ? 1050 : s > 10 ? 780 : 560; };
    const heartK = () => 0.45 + (30 - Math.max(1, want.heart)) / 29 * 0.55;
    const dreadLz = {};
    function dreadMusic(c, id, v) {
      if (!dreadLz[id]) { if (v <= 0) return; dreadLz[id] = fileLoop(c, bus.heart, id, 0); }
      dreadLz[id].v.gain.setTargetAtTime(v, c.currentTime, 1.4);
    }
    function sync() {
      if (!unlocked || dead) return;
      const c = ctx();
      if (!c) return;
      ['sfx', 'amb', 'heart'].forEach((k) => bus[k].gain.setTargetAtTime(vol[k], c.currentTime, 0.05));
      const amb = isOn('amb') ? want.amb : null;
      if (amb !== (ambNow && ambNow.type)) {
        if (ambNow) ambNow.stop();
        ambNow = amb && AMB[amb] ? startAmb(amb) : null;
      }
      const u = isOn('amb') ? want.unease : 0;
      if (u > 0 && !droneNow) droneNow = startDrone();
      if (droneNow) { if (u > 0) droneNow.set(u); else { droneNow.stop(); droneNow = null; } }
      const hs = isOn('heart') ? want.heart : null;
      if (hs != null && !heartStop) heartStop = every(() => { const c2 = ctx(); if (c2 && want.heart != null) R.heartbeat(c2.currentTime + 0.03, heartK(), bus.heart); }, heartGap);
      if (hs == null && heartStop) { heartStop(); heartStop = null; }
      const tn = isOn('heart') && want.tinnitus;
      if (tn && !tinNow) tinNow = startTinnitus();
      if (!tn && tinNow) { tinNow.stop(); tinNow = null; }
      // 理智低的恐怖音樂（11-15）：理智 < 45 low、<= 15 edge、發作時再疊壹首；用到才下載，慢慢淡進淡出（跟心跳、不安低鳴是不同層）
      const dr = isOn('heart') ? want.dread : null;
      const sd = dr === 'low' || dr === 'edge' || !!tn; // 恐怖音樂有在放：房間的曲子壓低，停了再回來
      if (sd !== songDread) { songDread = sd; SONG_GAINS.forEach((sg) => { try { sg.gain.setTargetAtTime(songLevel(), c.currentTime, 1.5); } catch (e) { /* ignore */ } }); }
      dreadMusic(c, 'horror-low', dr === 'low' ? 0.42 : 0); dreadMusic(c, 'horror-edge', dr === 'edge' ? 0.5 : 0); dreadMusic(c, 'horror-bout', tn ? 0.38 : 0);
    }
    // 瀏覽器要等玩家先點壹下才准出聲：點之前只記下「想要的狀態」。
    // 11-08 改：手機上觸控的「按下去」不算使用者動作（放開、點擊才算），而且聲音可能被瀏覽器暫停 →
    // 很多種動作都試著開；每壹次都檢查，沒在播就 resume；切分頁回來也補開
    if (typeof document !== 'undefined') {
      const wake = () => {
        unlocked = true;
        const c = ctx();
        if (c && c.state !== 'running' && c.resume) { try { const p = c.resume(); if (p && p.then) p.then(() => sync()).catch(() => {}); } catch (e) { /* ignore */ } }
        sync();
      };
      ['pointerdown', 'mousedown', 'touchend', 'click', 'keydown'].forEach((ev) => document.addEventListener(ev, wake, { capture: true, passive: true }));
      document.addEventListener('visibilitychange', () => { if (!document.hidden && ac && ac.state !== 'running' && unlocked) { try { ac.resume(); } catch (e) { /* ignore */ } } });
    }

    // 開檔時試著自動播放（翊文 11-08：音樂壹開始要自動播放）。瀏覽器放行才會成功；不放行就等玩家點第壹下。
    // 不放行時，Chrome 的 resume() 會壹直等到玩家點畫面，所以最多等 0.45 秒就回報。
    function tryAutoplay() {
      return new Promise((res) => {
        let done = false;
        const fin = (ok) => { if (done) return; done = true; if (ok) { unlocked = true; sync(); } res(ok); };
        try {
          if (typeof navigator !== 'undefined' && navigator.getAutoplayPolicy && navigator.getAutoplayPolicy('audiocontext') === 'disallowed') return fin(false);
        } catch (e) { /* 有的瀏覽器沒有這個 */ }
        const c = ctx();
        if (!c) return fin(false);
        if (c.state === 'running') return fin(true);
        try { const p = c.resume(); if (p && p.then) p.then(() => fin(c.state === 'running')).catch(() => fin(false)); } catch (e) { return fin(false); }
        setTimeout(() => fin(c.state === 'running'), 450);
      });
    }

    function play(name, arg) {
      try {
        if (api.settings && api.settings.muted) return;
        const fn = R[name];
        if (!fn) return;
        const c = ctx();
        if (!c) return;
        const tn = now();
        if (last[name] && tn - last[name] < 35) return; // de-dupe accidental double calls
        last[name] = tn;
        lastSfxAt = tn; fn(c.currentTime + 0.01, arg);
      } catch (e) { /* never throw */ }
    }

    // 測試用：在離線的 AudioContext 裡把一個聲音畫出來，量最大值和平均大小（Claude 聽不到，用這個量）
    async function analyze(name, arg, dur, isLoop) {
      const OAC = typeof window !== 'undefined' ? (window.OfflineAudioContext || window.webkitOfflineAudioContext) : null;
      if (!OAC) return null;
      const sr = 44100, oc = new OAC(1, Math.ceil(sr * (dur || 3)), sr);
      const save = { ac, out, bus, nbuf };
      ac = oc; nbuf = null;
      const ch = chain(oc); out = ch.o; bus = ch.b;
      try {
        if (isLoop) { const hnd = startAmb(name); (hnd.timers || []).forEach((s) => s()); }
        else if (name === 'tinnitus') startTinnitus();
        else if (name === 'drone') startDrone().set(arg == null ? 1 : arg);
        else R[name](0.05, arg, name === 'heartbeat' ? bus.heart : undefined);
      } finally { ac = save.ac; out = save.out; bus = save.bus; nbuf = save.nbuf; }
      const buf = await oc.startRendering();
      const d = buf.getChannelData(0);
      let peak = 0, sum = 0, sumHi = 0, yHi = 0, xPrev = 0;
      const k = 1 / (1 + 2 * Math.PI * 150 / sr); // 150 Hz 的高通（大約是筆電喇叭放得出來的部分）
      for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); if (v > peak) peak = v; sum += d[i] * d[i]; yHi = k * (yHi + d[i] - xPrev); xPrev = d[i]; sumHi += yHi * yHi; }
      // 平均頻率（越高聽起來越尖）和各頻段的能量比例：每 0.05 秒取壹段 1024 點做 DFT
      const N = 1024, half = N / 2, cs = new Float32Array(N * half), sn = new Float32Array(N * half), win = new Float32Array(N);
      for (let n = 0; n < N; n++) win[n] = 0.5 - 0.5 * Math.cos(2 * Math.PI * n / N);
      for (let b = 0; b < half; b++) for (let n = 0; n < N; n++) { const ang = 2 * Math.PI * b * n / N; cs[b * N + n] = Math.cos(ang); sn[b * N + n] = Math.sin(ang); }
      const band = [0, 0, 0, 0], edges = [500, 2000, 5000]; let cw = 0, ce = 0;
      for (let s0 = 0; s0 + N < d.length; s0 += Math.floor(sr * 0.05)) {
        for (let b = 1; b < half; b++) {
          let re = 0, im = 0;
          for (let n = 0; n < N; n++) { const v = d[s0 + n] * win[n]; re += v * cs[b * N + n]; im -= v * sn[b * N + n]; }
          const e = re * re + im * im, f = b * sr / N;
          cw += e * f; ce += e; band[f < edges[0] ? 0 : f < edges[1] ? 1 : f < edges[2] ? 2 : 3] += e;
        }
      }
      const tot = band.reduce((x, y) => x + y, 0) || 1;
      return { peak, rms: Math.sqrt(sum / d.length), rmsHi: Math.sqrt(sumHi / d.length), centroid: ce ? Math.round(cw / ce) : 0, bands: { '<500': +(band[0] / tot).toFixed(2), '500-2k': +(band[1] / tot).toFixed(2), '2k-5k': +(band[2] / tot).toFixed(2), '>5k': +(band[3] / tot).toFixed(2) } };
    }

    return {
      play,
      names: Object.keys(R),
      ambient(type) { want.amb = type || null; sync(); },
      nightPos() { const hh = want.night, c = ctx(); if (!hh || !hh.src || !c || !isOn('amb')) return null; const L = hh.d - 0.1; return 0.05 + ((hh.o - 0.05 + c.currentTime - hh.t0) % L + L) % L; }, /* nightPos：深夜曲現在放到第幾秒（歌詞字幕用）；沒在放、靜音、還沒載好就是 null */ ambMix(m) { want.mix = m || null; if (ambNow && ambNow.mix && want.mix) ambNow.mix(want.mix); }, // 熱鬧程度（賭場的人聲和籌碼聲）；別的房間不理它
      heart(san) { want.heart = san != null && san > 0 && san <= 30 ? san : null; sync(); },
      tinnitus(on) { want.tinnitus = !!on; sync(); },
      dread(level) { const v = level === 'low' || level === 'edge' ? level : null; if (v === want.dread) return; const toEdge = v === 'edge' && want.dread !== 'edge'; want.dread = v; sync(); if (toEdge && unlocked && !(api.settings && api.settings.muted)) { const c = ctx(); if (c) fileOnce(c, bus.heart, 'pulse-rise', 0.5); } }, // 剛掉到 15 以下：升高音壹次
      unease(x) { const v = Math.max(0, Math.min(1, +x || 0)); if (Math.abs(v - want.unease) < 0.02 && (v > 0) === (want.unease > 0)) return; want.unease = v; sync(); },
      // 先把幾個檔下載、解開；全部到手回 true。要照時間排的聲音（整點鐘聲）先叫這個，不然載得慢的時候幾下會一起響
      load(ids) { try { const c = isOn('sfx') && ctx(); return c ? Promise.all(ids.map((id) => fileBuf(c, id))).then((l) => l.every(Boolean)) : Promise.resolve(false); } catch (e) { return Promise.resolve(false); } },
      file(id, g, opt) { // 播壹次音效檔（id 見 shared/game/sfx_files.js）；g 音量 0～1，預設 0.5，走 sfx 音軌。opt.duck：放的時候背景音樂（房間旋律、鋼琴、恐怖音樂）先讓開
        try {
          if (!isOn('sfx')) return;
          const c = ctx(); if (!c) return;
          let mine = null;
          if (opt && opt.solo) {
            if (!id) { if (solo && solo.s) { try { solo.s.stop(); } catch (e) { /* 已經停了 */ } } solo = null; return; } // 空的曲名：停掉現在這首（出場曲選「不放」）
            if (opt.solo === 'wait' && solo && now() < solo.until) return;
            if (solo && solo.s) { try { solo.s.stop(); } catch (e) { /* 已經停了 */ } }
            mine = solo = { s: null, until: now() + (opt.max + 1) * 1000 }; // 抓檔的時候就佔住，晚到的不疊上來
          }
          fileBuf(c, id).then((buf) => {
            if (mine && mine !== solo) return;
            if (!buf || !isOn('sfx')) { if (mine) solo = null; return; }
            const s = c.createBufferSource(), v = c.createGain();
            s.buffer = buf; v.gain.value = g == null ? 0.5 : Math.max(0, Math.min(1, +g));
            s.connect(v); v.connect(bus.sfx); s.start(c.currentTime + ((opt && opt.delay) || 0)); if (mine) { mine.s = s; s.stop(c.currentTime + opt.max); s.onended = () => { if (solo === mine) solo = null; }; } /* delay：幾秒後才響，用音訊時鐘排，分頁被放慢也不會擠在一起 */ lastSfxAt = now(); if (opt && opt.duck && bus.ambDuck) { const t = c.currentTime, p = bus.ambDuck.gain; p.cancelScheduledValues(t); p.setTargetAtTime(0.08, t, 0.4); p.setTargetAtTime(1, t + Math.max(1, buf.duration - 2), 1.2); }
          });
        } catch (e) { /* never throw */ }
      },
      setVolume(k, v) { if (!(k in vol)) return; vol[k] = Math.max(0, Math.min(1, +v)); sync(); },
      volume: (k) => vol[k],
      sync,
      analyze,
      // 設定頁的試聽：一次性的聲音直接播；心跳播 4 下；會一直響的播幾秒就停
      demo(name, arg) {
        if (api.settings && api.settings.muted) return false;
        const c = ctx();
        if (!c) return false;
        unlocked = true;
        if (name === 'heart') {
          const save = want.heart; want.heart = arg || 25;
          const gap = heartGap(), k = heartK(); want.heart = save;
          let n = 0;
          const tick = () => { const c2 = ctx(); if (c2) R.heartbeat(c2.currentTime + 0.03, k, bus.heart); if (++n < 4) setTimeout(tick, gap); };
          tick(); return true;
        }
        if (name === 'tinnitus') { const hh = startTinnitus(); setTimeout(() => hh.stop(), 3500); return true; }
        if (name === 'drone') { const hh = startDrone(); hh.set(arg == null ? 1 : arg); setTimeout(() => hh.stop(), 4000); return true; }
        if (AMB[name]) { const hh = startAmb(name); setTimeout(() => hh.stop(), 6000); return true; }
        play(name, arg); return true;
      },
      tryAutoplay,
      setWhisperLayers(n) { whisperN = Math.max(2, Math.min(8, n | 0)); },
      state: () => ({ unlocked, whisper: whisperN, running: !!ac && ac.state === 'running', amb: ambNow && ambNow.type, heart: !!heartStop, tinnitus: !!tinNow, drone: !!droneNow, want: Object.assign({}, want) }),
    };
  })();
