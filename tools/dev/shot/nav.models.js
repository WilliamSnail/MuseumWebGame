// 上面那排房間圖示的立體小物件（17 個，翊文 12-25 看過說可以用）。改了造型：props_bake.cjs --page nav.models.js 算圖，再跑 tools/assets/nav_icons.py 放進遊戲。
//   每樣佔滿格子、外形各自不同（縮到 40 像素要認得出）；光和鏡頭同壹套。
async (T, { mat, add, push, rect, box }) => {
  const { Group, Mesh, Shape, Path, CylinderGeometry, SphereGeometry, TorusGeometry, CircleGeometry, PlaneGeometry, MeshStandardMaterial, MeshBasicMaterial, ShadowMaterial, CanvasTexture } = T;
  const H = Math.PI / 2;
  const tex = (w, h, draw) => { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d")); const t = new CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };
  const paint = (color, o = {}) => new MeshStandardMaterial({ color, roughness: 0.6, ...o });
  // 照相：稍微從右上往下看。see＝畫面寬幾單位，y＝看的高度
  const shot = (g, { see = 2.3, y = 0, up = 0.32, side = 0.22, floor = null, rim = 1.6 } = {}) => {
    if (floor != null) add(g, new CircleGeometry(1.2, 48), new ShadowMaterial({ opacity: 0.4 }), 0, floor, 0, -H);
    const d = 9;
    return { obj: g, layers: { "": g }, w: 384, h: 384, rim, cam: { at: [0, y, 0], from: [d * Math.sin(side) * Math.cos(up), y + d * Math.sin(up), d * Math.cos(side) * Math.cos(up)], see } };
  };
  const arch = (w, h) => { const s = new Shape(), a = w / 2; s.moveTo(-a, 0); s.lineTo(a, 0); s.lineTo(a, h - a); s.absarc(0, h - a, a, 0, Math.PI, false); s.lineTo(-a, 0); return s; };

  // ---------- 大廳：石頭拱門，兩扇木門開壹條縫、裡面透出燈光 ----------
  function lobby() {
    const g = new Group(), stone = mat("clay", { color: "#cdbf9f", repeat: [3, 3] }), stone2 = mat("clay", { color: "#a8987a", repeat: [2, 2] }), brass = mat("brass");
    const frame = arch(1.66, 1.86), hole = new Path(); hole.moveTo(-0.57, 0); hole.lineTo(-0.57, 1.03); hole.absarc(0, 1.03, 0.57, Math.PI, 0, true); hole.lineTo(0.57, 0); hole.lineTo(-0.57, 0); frame.holes.push(hole);
    add(g, push(frame, 0.44, 0.05), stone, 0, -0.9, 0);
    for (let i = 0; i <= 6; i++) { const a = Math.PI * i / 6; add(g, box(0.035, 0.27, 0.06, 0.01), stone2, Math.cos(a) * 0.7, 0.13 + Math.sin(a) * 0.7, 0.22, 0, 0, a - H); }
    add(g, box(0.22, 0.34, 0.12, 0.04), stone2, 0, 0.86, 0.22);
    add(g, push(arch(1.14, 1.6), 0.04, 0), new MeshBasicMaterial({ color: "#ffd27a" }), 0, -0.9, -0.2);
    for (const k of [-1, 1]) {
      const door = new Group(), wood = mat("wood", { color: "#5aa57e", repeat: [1, 2] }), s = new Shape();
      s.moveTo(0, 0); s.lineTo(0.56, 0); s.lineTo(0.56, 1.59); s.quadraticCurveTo(0.02, 1.56, 0, 1.03); s.lineTo(0, 0);
      add(door, push(s, 0.09, 0.02), wood);
      for (const y of [0.34, 0.86]) { add(door, box(0.36, 0.38, 0.05, 0.02), wood, 0.3, y, 0.05); add(door, box(0.56, 0.05, 0.03, 0.01), brass, 0.28, y + 0.28, 0.06); }
      add(door, new SphereGeometry(0.062, 24, 16), brass, 0.47, 0.62, 0.11);
      door.position.set(k * 0.57, -0.9, 0); door.scale.x = -k; door.rotation.y = k * 0.3; g.add(door);
    }
    add(g, box(1.86, 0.13, 0.66, 0.03), stone, 0, -0.96, 0.08);
    return shot(g, { see: 2.36, y: -0.05, floor: -1.03 });
  }

  // ---------- 任務：木頭寫字板，壹疊紙、黃銅夾子、壹個大大的綠勾 ----------
  function today() {
    const g = new Group(), wood = mat("wood", { color: "#a9672f", repeat: [1, 1] }), brass = mat("brass"), paper = mat("linen", { color: "#fff6df" });
    add(g, box(1.5, 1.86, 0.14, 0.05), wood, 0, -0.04, 0);
    for (let i = 0; i < 4; i++) add(g, box(1.24, 1.54, 0.028, 0.006), paper, (i - 3) * -0.012, -0.12 + (3 - i) * 0.014, 0.09 + i * 0.03, 0, 0, (i - 3) * 0.012);
    const sheet = tex(256, 320, c => { c.strokeStyle = "#8a7458"; c.lineWidth = 15; c.lineCap = "round"; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(34, 62 + i * 46); c.lineTo(i === 2 ? 150 : 220, 62 + i * 46); c.stroke(); } });
    add(g, new PlaneGeometry(1.2, 1.5), paint("#fff", { map: sheet, transparent: true }), 0, -0.12, 0.2);
    const tick = new Shape(); [[-0.46, 0.02], [-0.28, 0.2], [-0.1, 0.02], [0.38, 0.52], [0.56, 0.34], [-0.1, -0.34]].forEach(([x, y], i) => tick[i ? "lineTo" : "moveTo"](x, y));
    add(g, push(tick, 0.16, 0.035), mat("enamel", { color: "#2f9a57" }), 0.06, -0.48, 0.3);
    add(g, box(0.72, 0.24, 0.16, 0.05), brass, 0, 0.8, 0.2); add(g, new TorusGeometry(0.15, 0.045, 14, 40, Math.PI), brass, 0, 0.92, 0.18);
    for (const x of [-0.24, 0.24]) add(g, new SphereGeometry(0.045, 16, 12), mat("brass", { color: "#8a6420" }), x, 0.8, 0.29);
    g.rotation.z = -0.05;
    return shot(g, { see: 2.32, up: 0.2 });
  }

  // ---------- 手作坊：鐵砧放在樹樁上，壹支鎚子舉在上面 ----------
  function workshop() {
    const g = new Group(), iron = mat("brass", { color: "#e6edf8", rough: 0.4 }), wood = mat("wood", { color: "#8a5a32", repeat: [3, 1] }), top = mat("wood", { color: "#d2a066", repeat: [0.3, 0.3] });
    add(g, new CylinderGeometry(0.5, 0.58, 0.46, 40), wood, 0.05, -0.74, 0); add(g, new CylinderGeometry(0.47, 0.47, 0.02, 40), top, 0.05, -0.5, 0);
    for (const r of [0.14, 0.27, 0.39]) add(g, new TorusGeometry(r, 0.008, 6, 48), wood, 0.05, -0.488, 0, H);
    add(g, new TorusGeometry(0.555, 0.028, 8, 48), mat("brass", { color: "#5d626d", rough: 0.5 }), 0.05, -0.82, 0, H);
    const s = new Shape(); s.moveTo(-0.34, -0.48); s.lineTo(0.46, -0.48); s.lineTo(0.4, -0.34); s.quadraticCurveTo(0.2, -0.28, 0.2, -0.12); s.quadraticCurveTo(0.22, 0.02, 0.44, 0.04); s.lineTo(0.78, 0.06); s.lineTo(0.78, 0.3); s.lineTo(-0.42, 0.3); s.quadraticCurveTo(-0.78, 0.3, -1.04, 0.22); s.quadraticCurveTo(-0.74, 0.02, -0.36, 0.04); s.quadraticCurveTo(-0.12, 0.02, -0.12, -0.14); s.quadraticCurveTo(-0.12, -0.3, -0.3, -0.34); s.lineTo(-0.34, -0.48);
    add(g, push(s, 0.44, 0.04), iron, 0.06, 0, 0); add(g, box(1.16, 0.11, 0.48, 0.025), mat("brass", { color: "#ffffff", rough: 0.16 }), 0.22, 0.34, 0);
    const hammer = new Group();
    add(hammer, new CylinderGeometry(0.065, 0.085, 1.02, 20), mat("wood", { color: "#d0995a", repeat: [1, 2] }), 0, -0.34, 0);
    add(hammer, box(0.6, 0.3, 0.3, 0.05), mat("brass", { color: "#6c7483", rough: 0.34 }), 0, 0.24, 0);
    for (const x of [-0.3, 0.3]) add(hammer, box(0.06, 0.33, 0.33, 0.02), iron, x, 0.24, 0);
    add(hammer, new CylinderGeometry(0.09, 0.09, 0.14, 20), mat("leather", { color: "#7a2c20" }), 0, -0.8, 0);
    hammer.scale.setScalar(1.34); hammer.position.set(0.3, 1.14, 0.14); hammer.rotation.z = 0.42; g.add(hammer);
    return shot(g, { see: 2.85, y: 0.3, floor: -0.97, up: 0.26, side: 0.16, rim: 3.2 });
  }

  // ---------- 地下：地板上的木頭活板門掀開，下面透出黃光 ----------
  function cellar() {
    const g = new Group(), stone = mat("clay", { color: "#6f7782", repeat: [2, 2] }), wood = mat("wood", { color: "#9a6234", repeat: [1, 2] }), iron = mat("brass", { color: "#4a4e57", rough: 0.45 }), brass = mat("brass");
    for (const [w, d, x, z] of [[1.9, 0.28, 0, -0.62], [1.9, 0.28, 0, 0.62], [0.28, 0.96, -0.81, 0], [0.28, 0.96, 0.81, 0]]) add(g, box(w, 0.3, d, 0.05), stone, x, -0.62, z);
    add(g, new PlaneGeometry(1.34, 0.96), new MeshBasicMaterial({ map: tex(128, 96, c => { const v = c.createLinearGradient(0, 0, 0, 96); v.addColorStop(0, "#c2641a"); v.addColorStop(0.5, "#ffc53a"); v.addColorStop(1, "#fff6c4"); c.fillStyle = v; c.fillRect(0, 0, 128, 96); }) }), 0, -0.62, 0, -H);
    for (let i = 0; i < 2; i++) add(g, box(1.0, 0.1, 0.3, 0.02), mat("clay", { color: ["#8a5a28", "#4a2e16"][i] }), 0, -0.52 - i * 0.05, 0.24 - i * 0.4);
    const lid = new Group();
    for (let i = 0; i < 4; i++) add(lid, box(0.33, 1.14, 0.13, 0.025), wood, -0.51 + i * 0.34, 0.57, 0);
    for (const y of [0.24, 0.9]) { add(lid, box(1.4, 0.13, 0.05, 0.015), iron, 0, y, 0.09); for (const x of [-0.6, -0.2, 0.2, 0.6]) add(lid, new SphereGeometry(0.04, 14, 10), brass, x, y, 0.125); }
    add(lid, new TorusGeometry(0.17, 0.045, 14, 36), brass, 0, 0.56, 0.16); add(lid, new SphereGeometry(0.07, 16, 12), brass, 0, 0.73, 0.1);
    lid.position.set(0, -0.44, -0.5); lid.rotation.x = -0.32; g.add(lid);
    return shot(g, { see: 2.42, y: -0.06, floor: -0.78, up: 0.5, side: 0.3 });
  }

  // ---------- 銅牌：黃銅外圈、琺瑯面，圖案是既有的標誌（翊文選過的，不另外畫圖案）。賭場、銀行這種有標誌的用 ----------
  function medal(face, color) {
    const g = new Group(), brass = mat("brass"), back = mat("brass", { color: "#a87d2a", rough: 0.4 });
    add(g, new CylinderGeometry(0.98, 0.98, 0.22, 96), back, 0, 0, 0, H);
    add(g, new CylinderGeometry(0.86, 0.86, 0.02, 96), mat("enamel", { color }), 0, 0, 0.115, H);
    add(g, new TorusGeometry(0.9, 0.085, 20, 96), brass, 0, 0, 0.11); add(g, new TorusGeometry(0.79, 0.018, 8, 96), brass, 0, 0, 0.135);
    for (let i = 0; i < 48; i++) { const a = i * Math.PI / 24; add(g, box(0.05, 0.06, 0.2, 0.01), brass, Math.cos(a) * 0.985, Math.sin(a) * 0.985, 0, 0, 0, a); }
    add(g, new CircleGeometry(0.77, 64), new MeshStandardMaterial({ map: face, transparent: true, metalness: 0.55, roughness: 0.32, envMap: null }), 0, 0, 0.14);
    return shot(g, { see: 2.3, up: 0.14, side: 0.2 });
  }

  // ---------- 賭場：Hamachi Casino 的圓章（翊文 12-25：「用 Hamachi Casino 的 logo 就好」），直接用遊戲那壹份畫法，只取中間的圓章 ----------
  const { drawMark } = await import("/src/rooms/casino/casino_mark.js");
  function casino() {
    const all = document.createElement("canvas"), k = 4; all.width = 1024 * k; all.height = 232 * k; const a = all.getContext("2d"); a.scale(k, k); drawMark(a, "serif", false, undefined, true);
    return medal(tex(1024, 1024, c => c.drawImage(all, (512 - 114) * k, (116 - 114) * k, 228 * k, 228 * k, 12, 12, 1000, 1000)), "#17603f");
  }

  // ---------- 館友證：掛繩一整圈、卡片橫的，左邊人頭右邊兩條 ----------
  function pass() {
    const g = new Group(), brass = mat("brass"), strap = mat("velvet", { color: "#b8393c", repeat: [6, 1] }), gold = mat("brass", { color: "#d9ae52", rough: 0.36 });
    add(g, new TorusGeometry(0.42, 0.075, 14, 72), strap, 0, 0.66, -0.06).scale.set(1.15, 0.86, 1);
    add(g, box(0.26, 0.3, 0.16, 0.04), mat("brass", { color: "#b9c2cf" }), 0, 0.3, 0.02);
    add(g, push(rect(1.82, 1.14, 0.12), 0.12, 0.035), gold, 0, -0.38, 0);
    add(g, box(0.62, 0.74, 0.04, 0.012), mat("linen", { color: "#fff3d8" }), -0.46, -0.4, 0.08);
    const who = mat("leather", { color: "#8a5a34" }); add(g, new SphereGeometry(0.15, 32, 20), who, -0.46, -0.26, 0.13);
    add(g, new SphereGeometry(0.25, 32, 16, 0, Math.PI * 2, 0, H), who, -0.46, -0.72, 0.1).scale.set(1, 1, 0.45);
    for (const [y, w] of [[-0.18, 0.72], [-0.44, 0.72], [-0.7, 0.5]]) add(g, box(w, 0.11, 0.05, 0.02), mat("dark"), -0.02 + w / 2, y, 0.08);
    return shot(g, { see: 2.25, y: -0.02, up: 0.2 });
  }

  // ---------- 兌換所：小攤子，紅白布棚 ----------
  function shop() {
    const g = new Group(), wood = mat("wood", { color: "#a9672f", repeat: [2, 1] }), dark = mat("wood", { color: "#6e4522", repeat: [1, 2] });
    for (const x of [-0.76, 0.76]) add(g, new CylinderGeometry(0.06, 0.06, 1.5, 16), dark, x, -0.14, -0.1);
    add(g, box(1.7, 0.62, 0.5, 0.04), wood, 0, -0.66, 0); add(g, box(1.92, 0.14, 0.68, 0.04), mat("wood", { color: "#cf9a5c", repeat: [2, 0.4] }), 0, -0.3, 0.02);
    for (const x of [-0.42, 0.42]) add(g, box(0.66, 0.4, 0.04, 0.02), dark, x, -0.66, 0.26);
    for (let i = 0; i < 6; i++) {
      const m = mat("velvet", { color: i % 2 ? "#fff1d2" : "#c23a3a" }), x = -0.85 + i * 0.34;
      add(g, box(0.34, 0.1, 0.78, 0.02), m, x, 0.66, 0.06, 0.42); add(g, new CylinderGeometry(0.17, 0.17, 0.07, 24, 1, false, -H, Math.PI), m, x, 0.47, 0.43, H);
    }
    add(g, box(2.06, 0.09, 0.16, 0.02), mat("brass"), 0, 0.84, -0.28);
    for (const [x, c] of [[-0.45, "#d9a036"], [0, "#2f7a5a"], [0.45, "#b8393c"]]) add(g, new SphereGeometry(0.14, 24, 16), mat("enamel", { color: c }), x, -0.11, 0.1);
    return shot(g, { see: 2.3, floor: -0.98, up: 0.26 });
  }

  // ---------- 公佈欄：木框軟木板、釘三張紙 ----------
  function board() {
    const g = new Group(), frame = mat("wood", { color: "#8a5326", repeat: [2, 2] }), cork = mat("clay", { color: "#c99a5e", repeat: [5, 4] }), pin = mat("enamel", { color: "#c8313a" });
    add(g, box(1.9, 1.52, 0.1, 0.02), cork, 0, 0, -0.06);
    for (const [w, h, x, y] of [[2.06, 0.18, 0, 0.78], [2.06, 0.18, 0, -0.78], [0.18, 1.74, -0.94, 0], [0.18, 1.74, 0.94, 0]]) add(g, box(w, h, 0.24, 0.05), frame, x, y, 0);
    for (const [w, h, x, y, rz, c] of [[0.72, 0.92, -0.4, 0.06, 0.08, "#fff6df"], [0.66, 0.5, 0.42, 0.3, -0.1, "#ffe08a"], [0.62, 0.6, 0.4, -0.34, 0.06, "#cfe6ff"]]) {
      add(g, box(w, h, 0.025, 0.005), mat("linen", { color: c }), x, y, 0.02, 0, 0, rz);
      for (let i = 0; i < (h > 0.7 ? 4 : 2); i++) add(g, box(w * 0.66, 0.05, 0.012, 0.004), mat("dark", { color: "#8a7458" }), x, y + h * 0.16 - i * 0.14, 0.04, 0, 0, rz);
      add(g, new SphereGeometry(0.085, 24, 16), pin, x, y + h / 2 - 0.08, 0.1);
    }
    return shot(g, { see: 2.3, up: 0.18 });
  }

  // ---------- 畫廊：金色畫框裡一幅山 ----------
  function gallery() {
    const g = new Group(), gold = mat("brass", { color: "#e2b24a", rough: 0.3 }), deep = mat("brass", { color: "#a57a26", rough: 0.42 });
    const art = tex(512, 400, c => { const sky = c.createLinearGradient(0, 0, 0, 400); sky.addColorStop(0, "#4f8fd0"); sky.addColorStop(1, "#cfe8ff"); c.fillStyle = sky; c.fillRect(0, 0, 512, 400); c.fillStyle = "#ffd75a"; c.beginPath(); c.arc(380, 100, 52, 0, 7); c.fill(); const hill = (color, pts) => { c.fillStyle = color; c.beginPath(); c.moveTo(0, 400); pts.forEach(([x, y]) => c.lineTo(x, y)); c.lineTo(512, 400); c.fill(); }; hill("#5b8a6a", [[0, 290], [150, 130], [290, 300], [370, 220], [512, 330]]); hill("#2f6a45", [[0, 340], [130, 290], [300, 350], [440, 300], [512, 320]]); });
    add(g, new PlaneGeometry(1.5, 1.16), new MeshStandardMaterial({ map: art, roughness: 0.55 }), 0, 0, 0.02);
    const ring = (w, h, t, d, m, z) => { for (const [bw, bh, x, y] of [[w, t, 0, (h - t) / 2], [w, t, 0, -(h - t) / 2], [t, h - t * 2, -(w - t) / 2, 0], [t, h - t * 2, (w - t) / 2, 0]]) add(g, box(bw, bh, d, 0.04), m, x, y, z); };
    ring(2.0, 1.66, 0.22, 0.24, gold, 0); ring(1.62, 1.28, 0.09, 0.14, deep, 0.06);
    for (const x of [-0.89, 0.89]) for (const y of [-0.72, 0.72]) add(g, new SphereGeometry(0.11, 24, 16), gold, x, y, 0.14);
    return shot(g, { see: 2.3, up: 0.16 });
  }

  // ---------- 圖書館：兩本立著、一本斜靠 ----------
  function origin() {
    const g = new Group(), brass = mat("brass"), page = mat("linen", { color: "#f6ead0" });
    const book = (color, w, h, x, rz = 0) => {
      const b = new Group(), cover = mat("leather", { color, repeat: [2, 3] });
      add(b, box(w, h, 0.12, 0.03), cover, 0, h / 2, 0.42); add(b, box(w, h, 0.12, 0.03), cover, 0, h / 2, -0.42);
      add(b, box(w - 0.08, h - 0.1, 0.74, 0.01), page, 0, h / 2, -0.02); add(b, box(w, h, 0.12, 0.04), cover, 0, h / 2, 0.45);
      for (const y of [0.16, 0.26, h - 0.2]) add(b, box(w + 0.02, 0.05, 0.03, 0.01), brass, 0, y, 0.52);
      add(b, box(w * 0.6, 0.3, 0.02, 0.008), page, 0, h * 0.6, 0.52);
      b.position.set(x, -0.9, 0); b.rotation.z = rz; g.add(b);
    };
    book("#a5343a", 0.46, 1.78, -0.68); book("#2f6a55", 0.42, 1.54, -0.18); book("#34518c", 0.4, 1.6, 0.74, 0.3);
    return shot(g, { see: 2.3, floor: -0.9, up: 0.2, side: 0.3 });
  }

  // ---------- 融合：三顆彩色玻璃珠，中間一顆金星 ----------
  function fusion() {
    const g = new Group(), orb = (color, x, y, z) => add(g, new SphereGeometry(0.56, 64, 40), mat("enamel", { color, rough: 0.12 }), x, y, z);
    orb("#c8414a", 0, 0.38, -0.1); orb("#3b6fc4", -0.44, -0.36, 0.1); orb("#d9a62e", 0.44, -0.36, 0.1);
    const s = new Shape(); for (let i = 0; i < 10; i++) { const a = H + i * Math.PI / 5, r = i % 2 ? 0.17 : 0.42; s[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r); }
    add(g, push(s, 0.18, 0.05), mat("brass", { color: "#ffe680", rough: 0.3, emissive: "#b88400" }), 0, -0.1, 0.72);
    return shot(g, { see: 2.3, floor: -0.93, up: 0.16 });
  }

  // ---------- 抱枕：鼓起來的絨布方枕，四角有穗子 ----------
  function pillow() {
    const g = new Group(), cloth = mat("velvet", { color: "#a83a5c", repeat: [3, 3] }), gold = mat("brass", { color: "#e3b04b", rough: 0.36 });
    const half = sign => {
      const p = new PlaneGeometry(2, 2, 48, 48), a = p.attributes.position;
      for (let i = 0; i < a.count; i++) { const u = a.getX(i), v = a.getY(i), pinch = x => 1 - 0.14 * (1 - x * x); a.setXYZ(i, u * 0.82 * pinch(v), v * 0.74 * pinch(u), sign * 0.42 * Math.sqrt(Math.max(0, (1 - u * u) * (1 - v * v)))); }
      if (sign < 0) p.index.array.reverse(); p.computeVertexNormals(); add(g, p, cloth);
    };
    half(1); half(-1);
    const d = new Shape(); d.moveTo(0, 0.3); d.lineTo(0.26, 0); d.lineTo(0, -0.3); d.lineTo(-0.26, 0); d.lineTo(0, 0.3);
    add(g, push(d, 0.08, 0.025), gold, 0, 0, 0.43);
    for (const x of [-1, 1]) for (const y of [-1, 1]) { add(g, new SphereGeometry(0.11, 24, 16), gold, x * 0.83, y * 0.75, 0); add(g, new CylinderGeometry(0.04, 0.11, 0.26, 16), gold, x * 0.93, y * 0.86, 0, 0, 0, -x * y * 0.8 + (y > 0 ? Math.PI : 0)); }
    g.rotation.z = 0.06;
    return shot(g, { see: 2.34, up: 0.18 });
  }

  // ---------- 展廳：玻璃罩裡一顆寶石，木頭底座 ----------
  function hall() {
    const g = new Group(), wood = mat("wood", { color: "#7a4a26", repeat: [3, 1] }), brass = mat("brass");
    add(g, new CylinderGeometry(0.7, 0.8, 0.3, 64), wood, 0, -0.76, 0); add(g, new TorusGeometry(0.71, 0.04, 10, 72), brass, 0, -0.6, 0, H);
    add(g, new CylinderGeometry(0.16, 0.24, 0.26, 32), brass, 0, -0.46, 0);
    const gem = add(g, new SphereGeometry(0.36, 6, 2), mat("brass", { color: "#ffe27a", rough: 0.12, flatShading: true, emissive: "#8a5c00" }), 0, -0.02, 0); gem.scale.set(1, 1.4, 1);
    const glass = new MeshStandardMaterial({ color: "#eef9ff", emissive: "#6f93a8", metalness: 0.3, roughness: 0.04, transparent: true, opacity: 0.34, depthWrite: false });
    add(g, new CylinderGeometry(0.62, 0.62, 0.92, 64, 1, true), glass, 0, -0.14, 0); add(g, new SphereGeometry(0.62, 64, 32, 0, Math.PI * 2, 0, H), glass, 0, 0.32, 0);
    const edge = new MeshStandardMaterial({ color: "#ffffff", emissive: "#b8d4e4", roughness: 0.15 });
    add(g, new TorusGeometry(0.62, 0.04, 10, 96, Math.PI), edge, 0, 0.32, 0); for (const x of [-0.62, 0.62]) add(g, new CylinderGeometry(0.04, 0.04, 0.92, 10), edge, x, -0.14, 0);
    add(g, new CylinderGeometry(0.02, 0.02, 0.56, 8), new MeshBasicMaterial({ color: "#ffffff" }), -0.42, 0.06, 0.45);
    add(g, new SphereGeometry(0.1, 24, 16), brass, 0, 1.0, 0);
    return shot(g, { see: 2.3, y: 0.04, floor: -0.91, up: 0.22 });
  }

  // ---------- 圖鑑：攤開的書加放大鏡 ----------
  function codex() {
    const g = new Group(), cover = mat("leather", { color: "#3f6b4a", repeat: [3, 2] }), brass = mat("brass");
    for (const k of [-1, 1]) {
      const half = new Group();
      add(half, box(0.98, 1.34, 0.1, 0.03), cover, k * 0.49, 0, -0.08); add(half, box(0.86, 1.2, 0.14, 0.02), mat("linen", { color: "#fbf0d4" }), k * 0.45, 0, 0.03);
      for (let i = 0; i < 4; i++) add(half, box(i === 0 ? 0.34 : 0.62, 0.06, 0.02, 0.006), mat("dark", { color: "#8a7458" }), k * 0.45, 0.36 - i * 0.2, 0.11);
      half.rotation.y = -k * 0.2; g.add(half);
    }
    add(g, box(0.07, 1.3, 0.16, 0.02), cover, 0, 0, -0.06);
    add(g, new TorusGeometry(0.38, 0.075, 20, 64), brass, 0.42, -0.22, 0.42); add(g, new CircleGeometry(0.34, 48), new MeshStandardMaterial({ color: "#bfe4ff", metalness: 0.3, roughness: 0.05, transparent: true, opacity: 0.55 }), 0.42, -0.22, 0.42);
    add(g, new CylinderGeometry(0.085, 0.085, 0.56, 24), mat("dark"), 0.84, -0.66, 0.42, 0, 0, 0.76);
    return shot(g, { see: 2.3, y: -0.06, up: 0.2, side: 0.08 });
  }

  // ---------- 館長室：書桌、墨水瓶、一支大羽毛筆 ----------
  function office() {
    const g = new Group(), wood = mat("wood", { color: "#8a5a30", repeat: [2, 1] }), top = mat("wood", { color: "#b5804a", repeat: [2, 0.6] }), brass = mat("brass");
    add(g, box(2.02, 0.18, 0.8, 0.04), top, 0, -0.2, 0);
    for (const x of [-0.66, 0.66]) { add(g, box(0.54, 0.68, 0.66, 0.03), wood, x, -0.63, 0); for (const y of [-0.45, -0.75]) { add(g, box(0.42, 0.24, 0.03, 0.01), top, x, y, 0.34); add(g, new SphereGeometry(0.045, 16, 12), brass, x, y, 0.38); } }
    add(g, new CylinderGeometry(0.17, 0.2, 0.28, 32), mat("enamel", { color: "#27406a" }), -0.16, 0.04, 0.1); add(g, new CylinderGeometry(0.1, 0.1, 0.07, 24), brass, -0.16, 0.21, 0.1);
    const f = new Shape(); f.moveTo(0, 0); f.quadraticCurveTo(-0.36, 0.5, -0.1, 1.0); f.lineTo(0.02, 0.9); f.quadraticCurveTo(0.1, 1.16, 0.42, 1.2); f.quadraticCurveTo(0.5, 0.82, 0.34, 0.62); f.lineTo(0.2, 0.64); f.quadraticCurveTo(0.34, 0.34, 0.05, 0.02); f.lineTo(0, 0);
    add(g, push(f, 0.05, 0.015), mat("linen", { color: "#fffaf0" }), -0.14, 0.14, 0.12, 0, 0, -0.3);
    add(g, new CylinderGeometry(0.016, 0.022, 1.0, 10), mat("brass", { color: "#a57a26" }), 0.02, 0.62, 0.17, 0, 0, -0.56);
    add(g, box(0.5, 0.05, 0.4, 0.01), mat("linen", { color: "#fff3d8" }), 0.5, -0.09, 0.14, 0, -0.25);
    return shot(g, { see: 2.5, y: 0.1, floor: -0.97, up: 0.28, side: 0.24 });
  }

  // ---------- 銀行：翊文選過的那個標誌（bank_y.js），同材質的銅牌 ----------
  const { yLines, Y_R } = await import("/src/rooms/bank/bank_y.js");
  function bank() {
    const face = tex(1024, 1024, c => { const { w, arm, vee } = yLines(true), k = 500 / Y_R; c.translate(512, 512); c.scale(k, k); c.beginPath(); c.arc(0, 0, Y_R, 0, 7); c.clip(); c.strokeStyle = "#f6efdc"; c.lineWidth = w; arm.concat(vee).forEach(l => c.stroke(new Path2D(l.d))); });
    return medal(face, "#2f4a68");
  }

  // ---------- 選單：三條黃銅桿 ----------
  function menu() {
    const g = new Group(), brass = mat("brass", { color: "#e3b04b", rough: 0.3 }), dot = mat("brass", { color: "#8a6420" });
    for (const y of [0.56, 0, -0.56]) { add(g, box(1.42, 0.34, 0.3, 0.12), brass, -0.22, y, 0); for (const x of [-0.72, 0.28]) add(g, new SphereGeometry(0.06, 16, 12), dot, x, y, 0.16); }
    return shot(g, { see: 2.3, up: 0.24 });
  }

  // ---------- 信箱：米色信封，紅蠟印 ----------
  function mail() {
    const g = new Group(), paper = paint("#f0dfb8"), fold = paint("#e2cb9a"), wax = paint("#c02f28", { roughness: 0.3 }), brass = mat("brass");
    add(g, box(1.78, 1.2, 0.18, 0.05), paper, 0, 0, 0);
    const flap = new Shape(); flap.moveTo(-0.87, 0); flap.lineTo(0.87, 0); flap.lineTo(0.06, -0.66); flap.quadraticCurveTo(0, -0.71, -0.06, -0.66); flap.lineTo(-0.87, 0);
    add(g, push(flap, 0.04, 0.015), fold, 0, 0.58, 0.1);
    for (const k of [-1, 1]) add(g, box(1.02, 0.03, 0.02, 0.008), fold, k * 0.45, -0.25, 0.1, 0, 0, k * 0.62);
    add(g, new CylinderGeometry(0.25, 0.27, 0.1, 40), wax, 0, -0.04, 0.17, H); add(g, new TorusGeometry(0.15, 0.025, 10, 40), wax, 0, -0.04, 0.23);
    add(g, new SphereGeometry(0.06, 20, 14), brass, 0, -0.04, 0.23);
    g.rotation.z = 0.07;
    return shot(g, { see: 2.2, floor: -0.72, up: 0.24 });
  }
  // ---------- 背包：棕色皮背包，上面壹個提把、兩條扣帶 ----------
  function bag() {
    const g = new Group(), leather = mat("leather", { color: "#a9642f", repeat: [2, 2] }), dark = mat("leather", { color: "#6e3d1c" }), brass = mat("brass");
    add(g, box(1.46, 1.5, 0.66, 0.3), leather, 0, -0.14, 0);
    add(g, box(1.52, 0.72, 0.72, 0.24), dark, 0, 0.3, 0.02);
    add(g, new TorusGeometry(0.3, 0.085, 14, 48, Math.PI), dark, 0, 0.66, 0);
    add(g, box(1.02, 0.56, 0.2, 0.12), leather, 0, -0.5, 0.34);
    for (const x of [-0.4, 0.4]) { add(g, box(0.16, 0.66, 0.08, 0.03), leather, x, 0.08, 0.4); add(g, box(0.26, 0.2, 0.1, 0.04), brass, x, -0.14, 0.44); }
    return shot(g, { see: 2.34, floor: -0.92 });
  }
  // ---------- 簽到日曆：桌曆，紅色上緣、兩個銅環、格子裡壹個大勾 ----------
  function calendar() {
    const g = new Group(), paper = paint("#f6ead0"), red = paint("#b9322c", { roughness: 0.45 }), ink = paint("#8a7152"), green = paint("#2f9a52"), brass = mat("brass");
    add(g, box(1.62, 1.56, 0.18, 0.05), paper, 0, -0.12, 0);
    add(g, box(1.7, 0.44, 0.24, 0.07), red, 0, 0.66, 0);
    for (const x of [-0.46, 0.46]) add(g, new TorusGeometry(0.15, 0.05, 12, 36), brass, x, 0.88, 0.06, 0, H);
    for (const y of [0.14, -0.26, -0.66]) for (const x of [-0.5, 0, 0.5]) add(g, box(0.3, 0.24, 0.02, 0.01), ink, x, y, 0.09);
    add(g, box(0.34, 0.17, 0.1, 0.05), green, -0.06, -0.48, 0.2, 0, 0, -0.75); add(g, box(0.78, 0.17, 0.1, 0.05), green, 0.3, -0.29, 0.2, 0, 0, 0.82);
    return shot(g, { see: 2.34, floor: -0.93, up: 0.22 });
  }
  // ---------- 每週劇情：攤開壹半的捲軸，下面綁紅帶和蠟印 ----------
  function story() {
    const g = new Group(), paper = paint("#efdcb0"), edge = paint("#d9bd84"), ink = paint("#6b4f32"), red = paint("#b9322c", { roughness: 0.4 }), brass = mat("brass");
    add(g, box(1.28, 1.34, 0.08, 0.02), paper, 0, 0, 0);
    for (const y of [0.74, -0.74]) { add(g, new CylinderGeometry(0.19, 0.19, 1.46, 32), edge, 0, y, 0.04, 0, 0, H); for (const x of [-0.82, 0.82]) add(g, new SphereGeometry(0.14, 24, 16), brass, x, y, 0.04); }
    for (const [y, w] of [[0.36, 0.92], [0.12, 0.92], [-0.12, 0.66]]) add(g, box(w, 0.07, 0.02, 0.01), ink, (w - 0.92) / 2, y, 0.06);
    for (const k of [-1, 1]) add(g, box(0.15, 0.5, 0.04, 0.02), red, 0.34 + k * 0.11, -0.58, 0.24, 0, 0, k * 0.28);
    add(g, new CylinderGeometry(0.19, 0.2, 0.1, 36), red, 0.34, -0.36, 0.24, H);
    g.rotation.z = -0.08;
    return shot(g, { see: 2.36, up: 0.2 });
  }
  // ---------- 本週榜單：金盃，杯身壹顆紅星 ----------
  function rank() {
    const g = new Group(), brass = mat("brass", { color: "#ffe27a", rough: 0.34, emissive: "#8a5a00" }), wood = mat("wood", { color: "#7a4a28" }), red = paint("#c02f28", { roughness: 0.35 });
    const cup = [[0, 0], [0.2, 0.02], [0.44, 0.24], [0.55, 0.6], [0.6, 0.98], [0.52, 0.98], [0.46, 0.92]].map(([x, y]) => new T.Vector2(x, y));
    add(g, new T.LatheGeometry(cup, 48), brass, 0, -0.12, 0);
    for (const k of [-1, 1]) add(g, new TorusGeometry(0.26, 0.065, 12, 40, Math.PI), brass, k * 0.55, 0.48, 0, 0, 0, -k * H);
    add(g, new CylinderGeometry(0.11, 0.16, 0.36, 24), brass, 0, -0.28, 0);
    add(g, new CylinderGeometry(0.34, 0.38, 0.14, 40), brass, 0, -0.52, 0); add(g, box(0.92, 0.32, 0.62, 0.05), wood, 0, -0.74, 0);
    const star = new Shape(); for (let i = 0; i < 10; i++) { const a = H + i * Math.PI / 5, r = i % 2 ? 0.11 : 0.25; star[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r); }
    add(g, push(star, 0.06, 0.02), red, 0, 0.44, 0.56);
    return shot(g, { see: 2.34, floor: -0.91 });
  }
  return { "nav/lobby": lobby, "nav/today": today, "nav/workshop": workshop, "nav/cellar": cellar, "nav/casino": casino, "nav/pass": pass, "nav/shop": shop, "nav/board": board, "nav/gallery": gallery, "nav/origin": origin, "nav/fusion": fusion, "nav/pillow": pillow, "nav/hall": hall, "nav/codex": codex, "nav/office": office, "nav/bank": bank, "nav/menu": menu, "nav/mail": mail, "nav/bag": bag, "nav/calendar": calendar, "nav/story": story, "nav/rank": rank };
}
