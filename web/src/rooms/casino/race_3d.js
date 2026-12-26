// ================================================================
//  佩佩賽跑的立體跑道（three.js，12-26，翊文：「立體風格」「能更像賽馬壹樣嗎」「改成同時跑」，決定 0265）：博物館的走廊，五條紅地毯跑道，五隻同時跑。
//    await makeRace({ host 放畫布的框, caps 五隻戴的帽子, now 現在幾毫秒（伺服器的時間） })   沒有顯示卡、載不好回 null，畫面檔就用平面的
//      .set(view, mine)   直接擺好：看馬、押的時候在閘門後面；結算（step 是 pay）站上頒獎台、撒彩帶，彩帶落完就停
//      .play(view, mine)  照 view.run 演完才 resolve：倒數、開閘、跑、衝線、（很近就）放慢重看、第壹名高興。中途叫就從現在那壹秒開始
//                         跑的時候資料是分段來的：每多壹段、有人丟東西就再叫壹次，會從現在那壹秒接著演。再叫的時候前壹次馬上 resolve；最後那次等名次出來、整場演完才 resolve
//      .spot(第幾隻)      那隻頭上在框裡的 [x, y]，泡泡要靠過去用的
//      .standing()        畫面上現在的名次 { at: 五隻各在第幾格, pos: 沒去掉小數的（小圖的點用）, under: 有沒有佩佩跑到小圖下面, home: 五隻衝線了沒, order: 第壹名到第五名是第幾隻 }；放慢重看的時候不倒退，還沒跑是起點
//      .free()            離開：把畫布還回去
//  上面要讓給頭像和泡泡（寬 540、高 85；手機整排、高 90），結算電腦左右各讓 380、手機讓上面三分之壹（HUD、PAY）
//  mine 可以不給；有給的話，押的那幾隻頭上有金色的箭頭
//  誰在第幾秒跑到哪在 race_time.js；賽道在 race_course.js；白天、晚上的顏色和燈在 race_hall.js；彩帶、抱枕在 race_props.js；五隻長什麼樣在 race_who.js；牆上掛哪幾幅在 shared/story/shown.js。
//  佩佩和帽子用地下那壹套（rooms/cellar/board_caps.js、board_hats.js、gl_kit.js）。畫布跟 21 點、餐車輪流用（glTable）。只能用 import() 載入。
// ================================================================
import { AdditiveBlending, BackSide, Box3, ConeGeometry, DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial, MeshLambertMaterial, PerspectiveCamera, PlaneGeometry, Scene, SphereGeometry, Vector3 } from "three";
import { allOpts } from "../../../../shared/core/logic.js";
import { itemHTML } from "../../core/ui_core.js";
import { h, snd, stillMotion } from "../../core/ui_dom.js";
import { matsReady, roomLight } from "../../fx/gl_mats.js";
import { canvasOf, freeAll, glTable, gpuOk, hop, linear, loadImg } from "../../fx/gl_stage.js";
import { capName, capSpot, capTex, makeCap } from "../cellar/board_caps.js";
import { alive, dropHat, hatName, puffHat } from "../cellar/board_hats.js";
import { paperCanvas, standee, texOf } from "../cellar/gl_kit.js";
import { FONT, GAP, makeBanana, makeConfetti, makeCushion, makeDust, makePodium, makeRain, makeTape } from "./race_props.js";
import { skyOf } from "./race_hall.js";
import { makeCourse } from "./race_course.js";
import { makeCheers, surgeLine } from "./race_live.js";
import { SLOW_SEC, raceJoin, raceTime } from "./race_time.js";
import { RACE_WHO } from "./race_who.js";

const K = 1.24, FOV = 22, SKIN = ["#e2604c", "#f2c53a", "#5aa84c", "#6f6f6f", "#d6e6ea"]; // 佩佩的紙板多大（身體大約七成）；鏡頭多窄；揉眼睛的手什麼顏色
const HUD = [540, 85, 90], PAY = 390, SAY = 34, RAIN = 5, FLY = 1, DASH = 1.3; // 要讓出來的：電腦左上角的寬和高、手機上面的高；結算電腦兩邊；手機中間那行字的高；彩帶撒幾秒；丟的東西飛幾秒；「衝！」留幾秒
const c01 = v => Math.max(0, Math.min(1, v)), mix = (a, b, t) => a + (b - a) * t, sm = t => t * t * (3 - 2 * t), span = (t, a, b) => c01((t - a) / (b - a));

async function makeActor([color, mood, own], hat, i) {
  const it = { kind: "pepe", key: "", pick: { 稀有度: "普通", 心情: mood, 顏色: color, 帽子: hat || own, 姿勢: "站著" } }, cap = capName(it), name = cap || hatName(it);
  const [full, img, hatOf] = await Promise.all([loadImg(itemHTML(it, { noBg: true })), loadImg(itemHTML(it, { noBg: true, noHat: !!name })), name ? (cap ? capTex(name).then(tex => ({ tex })) : puffHat(name)) : null]);
  const face = h("canvas", { width: 56, height: 56, role: "img", "aria-label": color }); if (full) face.getContext("2d").drawImage(full, 0, 0, 56, 56); // 邊緣的小頭像：先畫好壹張小的
  const g = new Group(), lean = new Group(), body = new Group(), tex = texOf(paperCanvas(img, { size: 256, edge: 2 })), pic = standee(tex, K, { glow: 0.42 }); pic.position.y = K / 2; body.add(pic); lean.add(body); g.add(lean);
  let c = null; if (hatOf) { const o = makeCap({ tex: hatOf.tex, geo: hatOf.body && hatOf, up: (hatOf.up === undefined ? 18 : hatOf.up) * 0.4, turn: hatOf.turn, alive: alive(name), spot: capSpot(it), k: K, pic }); body.add(o); c = o.userData.cap; } // 鏡頭比地下低，帽子要壓低，不然浮起來
  const paws = [-1, 1].map(s => { const m = new Mesh(new SphereGeometry(0.075, 12, 10), new MeshLambertMaterial({ color: SKIN[i] })); m.visible = false; m.userData.s = s; body.add(m); return m; });
  const mark = new Group(), top = Math.min(i ? 9 : 1.2, new Box3().setFromObject(body).max.y); [[0.17, 0.27, "#ffc928"], [0.235, 0.39, "#3a1408", BackSide]].forEach(([w, high, color, side]) => { const m = new Mesh(new ConeGeometry(w, high, 4), new MeshBasicMaterial({ color, ...(side ? { side } : {}) })); m.rotation.x = Math.PI; mark.add(m); }); mark.position.y = top + 0.22; mark.visible = false; body.add(mark); // 金色加深色的邊，在牆和白畫框前面才看得見
  return { g, lean, body, pic, size: 1, cap: c, face, paws, mark, name: color, free() { freeAll(g); tex.dispose(); if (hatOf) dropHat(hatOf); } };
}

// 牆上的畫：這週到今天為止展出過的（shared/story/shown.js）。拿不到就掛空的框
const wallArts = async () => { try { const [U, S] = await Promise.all([import("../../panels/ui_story.js"), import("../../../../shared/story/shown.js")]); return S.shownWorks(U.allWeeks(), 8).map(w => ({ svg: U.workArt(w), frame: w.frame })); } catch (e) { return []; } };

export async function makeRace({ host, caps = [], now = () => Date.now(), hold = null }) { // hold：照相用，停在第幾秒
  if (!gpuOk()) return null;
  let actors, arts; try { [actors, arts] = await Promise.all([Promise.all(RACE_WHO.map((w, i) => makeActor(w, allOpts("帽子").includes(caps[i]) ? caps[i] : null, i))), wallArts(), matsReady()]); } catch (e) { return null; }
  const st = glTable(), scene = new Scene(), cam = new PerspectiveCamera(FOV, 1, 0.5, 160), sun = new DirectionalLight("#ffe9c8", 2.2), air = new HemisphereLight("#fff1dc", "#5a3a2a", 1.5), small = host.clientWidth < 520;
  scene.environment = roomLight(); scene.environmentIntensity = 0.5; scene.add(air, sun, sun.target);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 11, bottom: -11, near: 0.5, far: 40 }); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.02;
  // 字和頭像壹開始就放好，之後只改字和位置：放進、拿掉元件的話，整頁的樣式會重算，手機每次卡 60～100 毫秒（12-26 量的）
  const say = document.createTextNode(""), sayEl = h("div", { class: "r3-say", "aria-hidden": "true" }, say), out = h("div", { class: "r3-out" }, sayEl), golds = actors.map(() => { const el = h("span", { class: "r3-mark" }); out.append(el); return el; }), names = Array.from({ length: 10 }, () => { const n = document.createTextNode(""), el = h("span", { class: "r3-name" }, n); out.append(el); return { el, n }; }), tags = actors.map(a => { const n = document.createTextNode(""), el = h("span", { class: "r3-far" }, a.face, n); out.append(el); return { el, n, told: "" }; });
  // 想睡的 Z、四格衝刺時後面的風、絆倒的星星：各準備好，用到才看得見
  const zTex = texOf(canvasOf(64, 64, g => { g.font = "900 52px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.lineWidth = 8; g.strokeStyle = "#3b4a78"; g.fillStyle = "#e8f0ff"; g.strokeText("Z", 32, 34); g.fillText("Z", 32, 34); })), windTex = texOf(canvasOf(128, 64, g => { [[10, 0.9], [30, 1], [50, 0.7]].forEach(([y, w]) => { const l = g.createLinearGradient(0, 0, 128, 0); l.addColorStop(1 - w, "#ffffff00"); l.addColorStop(1, "#ffffffd0"); g.fillStyle = l; g.fillRect(0, y - 3, 128, 6); }); }));
  const zMat = new MeshBasicMaterial({ map: zTex, transparent: true, depthWrite: false }), windMat = new MeshBasicMaterial({ map: windTex, transparent: true, depthWrite: false, blending: AdditiveBlending });
  actors.forEach(a => { a.zs = [0, 1].map(() => { const m = new Mesh(new PlaneGeometry(0.24, 0.24), zMat); m.visible = false; a.g.add(m); return m; }); a.wind = new Mesh(new PlaneGeometry(0.75, 0.5), windMat); a.wind.position.set(-0.68, 0.42, -0.03); a.wind.visible = false; a.g.add(a.wind); scene.add(a.g); });
  // 頭上的名次：方向壹直變，光看位置看不出誰在前面
  const rankMats = [["#ffd34d", "#2a1e16"], ["#d5dae0", "#2a1e16"], ["#c98a54", "#2a1e16"], ["#57625c", "#ffffff"], ["#57625c", "#ffffff"]].map(([bg, fg], i) => new MeshBasicMaterial({ transparent: true, depthTest: false, map: texOf(canvasOf(64, 64, g => { g.fillStyle = "#2a1408"; g.beginPath(); g.arc(32, 32, 31, 0, 7); g.fill(); g.fillStyle = bg; g.beginPath(); g.arc(32, 32, 26, 0, 7); g.fill(); g.fillStyle = fg; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `900 40px ${FONT}`; g.fillText(String(i + 1), 32, 35); })) }));
  actors.forEach(a => { a.rank = new Mesh(new PlaneGeometry(0.46, 0.46), rankMats[0]); a.rank.visible = false; a.rank.renderOrder = 5; a.rank.position.set(-0.42, K * 0.86, 0.12); a.g.add(a.rank); });
  // 有人喊到牠衝壹下：前面的「衝！」（不放頭上：會擋到裡面那條的臉），腳後面的灰塵（決定 0271）
  const dashMat = new MeshBasicMaterial({ transparent: true, depthTest: false, map: texOf(canvasOf(192, 160, g => { g.translate(96, 80); g.beginPath(); for (let i = 0; i < 24; i++) { const r = i % 2 ? 0.76 : 1, a = i / 24 * Math.PI * 2; g.lineTo(Math.cos(a) * 90 * r, Math.sin(a) * 74 * r); } g.closePath(); g.lineJoin = "round"; g.lineWidth = 10; g.strokeStyle = "#5a1408"; g.stroke(); g.fillStyle = "#ffd34d"; g.fill(); g.font = `900 76px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle"; g.strokeStyle = "#fff6dc"; g.lineWidth = 9; g.strokeText("衝！", 14, 4); g.fillStyle = "#b3261e"; g.fillText("衝！", 14, 4); })) });
  actors.forEach(a => { a.dash = new Mesh(new PlaneGeometry(0.9, 0.75), dashMat); a.dash.visible = false; a.dash.renderOrder = 6; a.g.add(a.dash); }); const dust = makeDust(40); scene.add(dust.mesh);
  let L = 0, live = null, liveOf = "", made = "", hall = null, U = null, CELL = 1.6, tape = null, paid = null, race = null, v = null, time = null, turn = 0, gone = false, heard = -9; const things = new Map(), bits = makeConfetti(80), podium = makePodium(), rain = makeRain(110), at = [0, 0, 0, 0, 0]; podium.visible = false; scene.add(bits.mesh, podium, rain.mesh);
  // 試作：網址加 &solid 換成完全立體的佩佩（fx/pepe_body.js）。紙板照樣算站哪、多大，只是不畫
  let troop = null; if (import.meta.env && import.meta.env.DEV && /[?&]solid\b/.test(location.search)) { const [{ makeTroop }, M] = await Promise.all([import("../../fx/pepe_body.js"), import("../../core/mock/pepe3d_mock.js")]); troop = makeTroop(RACE_WHO, await M.troopHats(RACE_WHO)); scene.add(troop.group); troop.hold.forEach(o => { const c = makeCushion("", "", () => {}); c.scale.setScalar(92); o.add(c); o.visible = false; }); }
  const clip = (x, m) => Math.max(-m, Math.min(m, x)), swing = x => Math.atan2(Math.sin(x), Math.cos(x));
  // 往上跑（背對鏡頭）的時候臉轉哪邊：只看賽道算，選了壹邊就不換；過彎真的要換，前後 1.2 格慢慢轉過去
  let sides = null, sidesOf = null; const heading = (d, p) => { const q = U.at(d + 0.35, p), b = U.at(Math.max(0, d - 0.35), p); return [Math.atan2(q.x - b.x, q.z - b.z), Math.atan2(q.y - b.y, Math.hypot(q.x - b.x, q.z - b.z) || 1)]; };
  function sideAt(d, p) {
    if (sidesOf !== U) { sidesOf = U; sides = actors.map((_, i) => { let s = 0; return Array.from({ length: Math.ceil((L + 8) * 4) }, (_, k) => { const [g] = heading(k / 4, i); s = s && Math.abs(g) > 2.4 ? s : g < 0 ? -1 : 1; return { s, back: Math.abs(g) > 1.2 }; }); }); }
    const list = sides[p], k = Math.min(list.length - 1, Math.round(d * 4)); if (!list[k].back) return list[k].s;
    let sum = list[k].s, n = 1; for (const w of [-1, 1]) for (let i = 1; i <= 5; i++) { const o = list[k + w * i]; if (!o || !o.back) break; const f = 1 - Math.max(0, Math.abs(k + w * i - d * 4) - 4); if (f <= 0) break; sum += o.s * Math.min(1, f); n += Math.min(1, f); } return sum / n;
  }
  function solid() {
    actors.forEach((a, p) => {
      a.body.children.forEach(o => { if (o !== a.mark) o.visible = false; }); a.wind.visible = false; const { x, y, z } = a.g.position, m = a.g.visible ? a.mv : null; troop.hold[p].visible = !!(m && m.hug && m.slip == null);
      if (!a.g.visible) { troop.put(p, 0, -50, 0); troop.act(p, "stand", 0); return; }
      if (!m) { const jump = a.body.position.y > 0.02 && (v.step === "pay" || done), t = performance.now() / 1000; troop.put(p, x, y, z, v.step === "pay" || !U ? 0 : 0.5, a.size); troop.act(p, jump ? "jump" : "stand", jump ? t + p * 0.2 : t + p); return; }
      const d = Math.max(0, m.x), [go, up] = heading(d, p), side = sideAt(d, p), far = Math.min(Math.abs(go), 2.2), yaw = Math.abs(go) < 1.2 ? go : Math.PI - side * (Math.PI - far), turn = clip(-swing(U.at(d + 0.9, p).a - U.at(Math.max(0, d - 0.9), p).a) * 1.1, 1);
      troop.put(p, x, y + (m.air || 0), z, yaw, a.size); const more = { fast: clip(m.sp / 3.2, 1.3), up, turn: -turn, step: m.x * CELL * 0.72, look: Math.abs(go) < 1.2 ? -go * 0.68 : -side * Math.min(far * 0.68, 1.5), trip: m.trip || 0 };
      if (m.slip != null) troop.act(p, "slip", m.slip); else troop.act(p, m.sp < 0.15 ? "stand" : m.hug ? "hug" : "run", m.sp < 0.15 ? performance.now() / 1000 + p : 0, more);
    });
  }
  const view = { draw(ren) { if (troop) solid(); ren.render(scene, cam); } }, mine = () => !gone && st.view === view && !st.lost;

  // ---------- 鏡頭 ----------
  // 角度固定，只跟著平移（賽道壹直轉彎，跟著轉會頭暈，小圖的方向也會對不上）。比較往下看，上下兩層才分得清楚
  const look = { x: 1, y: 0, z: 0, far: 1, pay: 0, steep: 0, near: 0 }, cams = new Map(), YAW = 0.1, EL = 0.86, BIG = 1; let done = false; // far：1 是看馬；pay：1 是頒獎台。done：宣布第壹名以後，小頭像不用再出現
  const eyeTop = () => (small ? Math.min(HUD[2], st.h * 0.43) : Math.min(HUD[1], st.h * 0.37)); // 頭像和泡泡占到多低
  function place({ el, yaw, H, x, y, z = 0, down = 0, left = 0 }) { const asp = st.w / st.h, half = Math.min(Math.tan(FOV * Math.PI / 360), 0.3 / asp), d = H / 2 / half, c = Math.cos(el); cam.fov = Math.atan(half) * 360 / Math.PI; cam.aspect = asp; cam.near = d * 0.3; cam.far = d * 3 + 60; cam.position.set(x - Math.sin(yaw) * c * d, y + Math.sin(el) * d, z + Math.cos(yaw) * c * d); cam.lookAt(x, y, z); if (down) cam.setViewOffset(st.w, st.h, left, -down, st.w, st.h); else cam.clearViewOffset(); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); }
  function fitCam({ el, yaw, pts, l, r = l, b = 8, up = 0.3 }) {
    const o = { el, yaw, H: 6, x: 0, y: 1, z: stand().z }, at2 = () => { place(o); return pts().map(([x, y, z, top]) => [...put(x, y, z), top]); }, low = q => Math.max(...q.map(a => a[1]));
    for (let i = 0; i < 12; i++) {
      let q = at2(); { const m = low(q), k = Math.min(...q.filter(a => m - a[1] > 1).map(a => (st.h - b - a[2]) / (m - a[1])), (st.w - l - r) / (Math.max(...q.map(a => a[0])) - Math.min(...q.map(a => a[0])))); o.H /= Math.max(0.3, Math.min(3, k)); q = at2(); }
      const dy = st.h - b - low(q), free = Math.min(...q.map(a => a[1] + dy - a[2])), one = o.H / st.h; o.y += (dy - Math.max(0, free) * up) * one / Math.cos(el);
      o.x -= ((l + st.w - r) / 2 - (Math.max(...q.map(a => a[0])) + Math.min(...q.map(a => a[0]))) / 2) * one / Math.cos(yaw);
    }
    return o;
  }
  // 跑的時候：手機的佩佩跟以前壹樣大（框高 312 的時候 HIGH 點）
  // 電腦的框矮，往上、往下跑的時候再拉遠壹點，才看得到前後幾隻；佩佩至少是橫著跑的八成大
  // near：手機要把你押的那隻也放進來的時候，跟第壹名差幾格（0～4）；裝不下就拉遠壹點，最小 36 點
  const FIT = () => { const u = look.near * CELL; return Math.max(36, Math.min(57, mix((st.w - 60) * 0.9 / Math.max(0.1, u), (st.h - eyeTop() - 44) / (u * Math.sin(EL) / 0.9 + 1), look.steep))); };
  // 看馬：五條跑道（從上到下三單位）都要在頭像下面
  const HIGH = () => (small ? Math.min(FIT(), mix(57, Math.max(36, (st.h - eyeTop() - 30) / (3 * Math.sin(EL) / 0.9 + 1)), look.far * (1 - look.steep))) : mix(st.h / 4.6, st.h / 5.7, look.steep)), runLens = () => ({ el: EL, yaw: YAW, H: st.h * 0.9 * BIG / HIGH() });
  // 頒獎台：台子和第壹名的帽子（還有箭頭）都在，兩邊讓給牌子
  function payLens() {
    const { x, z, wide, high } = stand(), w = wide / 2; return fitCam({ el: 0.2, yaw: 0.05, pts: () => [[x - w, 0, z + 0.9, 0], [x + w, 0, z + 0.9, 0], [x, high, z + 0.2, small ? st.h / 3 + 6 : 20]], l: small ? 6 : Math.min(PAY, st.w * 0.31), b: 14, up: 0.25 });
  }
  const cached = (name, make) => { const id = [name, st.w, st.h, made].join(); if (!cams.has(id)) { if (cams.size > 12) cams.clear(); cams.set(id, make()); } return cams.get(id); };
  const lens = () => (look.pay > 0.5 ? cached("pay", payLens) : { ...runLens(), x: look.x, y: look.y, z: look.z, down: small ? mix(eyeTop() * 0.12, -4, look.far) : 6, left: small ? mix(12, 30, look.far) : mix(mix(95, -90, look.steep), -60, look.far) }); // 頒獎是另外壹個地方：直接換過去，不慢慢移
  function aim() {
    const o = lens(), big = look.pay > 0.5 ? 1 : BIG; place(o); sun.target.position.set(o.x, 0, o.z); sun.position.set(o.x - 9, 12, o.z + 5); actors.forEach(a => { a.g.scale.setScalar(big * a.size); a.g.rotation.y = -o.yaw * 0.8; a.lean.rotation.x = -o.el * 0.5; }); marks();
  }
  // 位置都是「第幾格」：看馬站在閘門後面，倒數的時候走進閘門（far 1 → 0）
  const line = (p, far) => (-0.1 - (small ? 0.34 : 0.5) * (4 - p) * far) / CELL, stop = p => L + (2.6 - 0.6 * (4 - p)) / CELL;
  const seat = (a, p, d) => { const q = U.at(d, p); a.d = d; a.way = Math.cos(q.a); a.g.position.set(q.x, q.y, q.z); };
  const stand = () => ({ ...U.stage, wide: small ? 3.9 : 5.7, high: small ? 3.45 : 3.2 });
  // 跟著前面那幾隻：把第壹名前後幾格的中線平均，轉彎的時候鏡頭才不會急轉。won：0～1，跑完移到大家停的地方
  // own：你押的那隻在第幾格（手機用）。跟第壹名差 4 格以內就兩隻都放進來，再多就慢慢放掉、只跟第壹名
  function follow(lead, last, won, far = 0, own = null) {
    const gap = own == null || !small ? 0 : Math.max(0, lead - own); look.near = Math.min(gap, 4) * (1 - sm(c01((gap - 4) / 1.5))) * (1 - far) * (1 - sm(won)); const near = look.near / 4;
    look.far = far; look.pay = 0;
    // steep：路有多直（往上往下跑）。只看第壹名那附近，不能用上壹格的結果算，不然轉彎時鏡頭會來回抖
    let turn = 0; for (let k = -3; k <= 3; k++) turn += Math.abs(Math.sin(U.at(Math.max(-3, mix(mix(lead - 1, -0.7, far), L + (small ? 1.6 : 0.8), sm(won)) + k * 1.2), 2).a)) / 7; look.steep = sm(c01(turn));
    const back = Math.min(small ? Math.max(2.4, look.near) : mix(9, 3.6, look.steep), Math.max(0.4, lead - last)), mid = mix(mix(lead + mix(0.8, 0, near) - back / 2, -0.7, far), L + (small ? 1.6 : 0.8), sm(won)); let x = 0, y = 0, z = 0; for (let k = -3; k <= 3; k++) { const q = U.at(Math.max(-3, mid + k * 0.45), 2); x += q.x / 7; y += q.y / 7; z += q.z / 7; }
    y += 0.4;
    // 急彎的時候路會繞回來：第壹名（那壹格的中間）不能太靠邊，上面還要讓開頭像
    // room：離邊還有幾單位，扣掉最外側那條離中間的壹條半
    const q = U.at(mix(Math.min(lead, L + 0.4), mid, Math.max(far, sm(won))), 2), H = runLens().H, W = H * st.w / st.h, k = st.h / H, dz = H / 2 / Math.sin(EL), room = (px, wide) => Math.max(0, px / k - 1.5 * Math.abs(wide)), dx = Math.min(W * (small ? mix(0.2, 0.3, near) : 0.3), room(st.w / 2 - 42, Math.sin(q.a))); x = Math.max(q.x - dx, Math.min(q.x + dx, x));
    if (small) { // 用畫面上的點算：第壹名的頭在頭像、泡泡和那行短字下面，腳在框裡
      const foot = z0 => st.h / 2 + eyeTop() * 0.12 + ((q.z - z0) * Math.sin(EL) - (q.y - y) * Math.cos(EL)) * k, top = eyeTop() + mix(mix(34, 14, near), 6 + k * Math.sin(EL) * (1.5 * Math.abs(Math.cos(q.a)) + 1.25 * Math.abs(Math.sin(q.a))), far) + HIGH(), low = Math.max(top, st.h - 34), now = foot(z), to = Math.max(top, Math.min(low, now)); z -= (to - now) / k / Math.sin(EL);
    } else { const lift = (q.y - y) * Math.cos(EL) / Math.sin(EL), up = Math.min(dz * 0.42, room((st.h / 2 - HIGH() - 26) / Math.sin(EL), Math.cos(q.a))), down = Math.min(dz * 0.3, room((st.h / 2 - 26) / Math.sin(EL), Math.cos(q.a))); z = Math.max(q.z - lift - down, Math.min(q.z - lift + up, z)); }
    look.x = x; look.y = y; look.z = z;
  }
  const eyeAt = new Vector3();
  const put = (x, y, z) => { eyeAt.set(x, y, z).project(cam); return [(eyeAt.x + 1) / 2 * st.w, (1 - eyeAt.y) / 2 * st.h]; };
  // 跑出畫面的：小頭像排在牠自己那條跑道的邊上
  // 跑出畫面的：頭像＋第幾名＋往哪邊，貼在那個方向的邊上；躲開頭像、小圖、「誰丟的」、還看得到的佩佩
  const TAG = [70, 26], hit = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
  const liveLow = () => sayEl.classList.contains("live") && globalThis.innerWidth >= 1000; // 跟 race_3d.css 的 .r3-say.live 同壹個寬度
  function marks() {
    const on = !done && v && v.run && !look.pay, spots2 = actors.map(a => put(a.g.position.x, a.g.position.y + 0.5, a.g.position.z)), top = eyeTop(), lid = x => (small || x < HUD[0] ? top : 2), out = spots2.map(([x, y]) => x < 4 || x > st.w - 4 || y < lid(x) || y > st.h + 4);
    const busy = [[0, 0, small ? st.w : HUD[0], top], ...(say.data ? [liveLow() ? [st.w - 220 - [...say.data].length * 24, st.h - 44, st.w - 190, st.h] : small ? [40, top, st.w - 40, top + 36] : [st.w * 0.64 - 130, 0, st.w * 0.64 + 130, 40]] : []), MAP(), ...(small ? [] : [[st.w - 190, st.h - 76, st.w, st.h]]), ...spots2.filter((_, p) => !out[p]).map(([x, y]) => [x - 34, y - 34, x + 26, y + 30])];
    tags.forEach((t, p) => { let where = ""; if (on && out[p]) {
      const [x, y] = spots2[p], cx = st.w / 2, cy = (top + st.h) / 2, way = Math.round(Math.atan2(y - cy, x - cx) / (Math.PI / 4)) + 4, bx = Math.max(2, Math.min(st.w - TAG[0] - 2, x - TAG[0] / 2)), by = Math.max(2, Math.min(st.h - TAG[1] - 2, y - TAG[1] / 2)), side = x < 4 || x > st.w - 4; let box = null;
      for (let k = 0; k < 24 && !box; k++) { const go = Math.ceil(k / 2) * 14 * (k % 2 ? 1 : -1), l = side ? bx : bx + go * 2.6, u = side ? by + go : by, b = [l, u, l + TAG[0], u + TAG[1]]; if (l >= 2 && u >= 2 && b[2] <= st.w - 1 && b[3] <= st.h - 1 && !busy.some(q => hit(b, q))) box = b; }
      if (box) { busy.push(box); where = [Math.round(box[0] / 3) * 3, Math.round(box[1] / 3) * 3, `${(actors[p].no || 0) + 1} ${"←↖↑↗→↘↓↙←"[way]}`].join(); }
    }
    if (t.told === where) return; t.told = where; if (!where) { t.el.style.visibility = "hidden"; return; } const [l, down, n] = where.split(","); t.n.data = n; t.el.style.left = l + "px"; t.el.style.top = down + "px"; t.el.style.visibility = "visible"; });
  }
  // 小圖（ui_casino_race.js 的 mapBox）占的地方 [左, 上, 右, 下]：手機右下、電腦右上
  const MAP = () => (small ? (v && v.run ? [st.w - 100, st.h - 80, st.w, st.h] : [st.w - 100, st.h - 76, st.w, st.h]) : [st.w - 186, 0, st.w, 138]);
  // 看馬的時候，丟進去的東西上面寫是誰丟的；開跑就收起來
  // 手機每條跑道只寫最後丟的那壹個；會跟別的名字疊在壹起的也不寫
  // 長的名字折行寫完，不能切成像別人的名字（「阿偉的阿嬤」切成「阿偉…」就變阿偉了）
  const wrap = name => ([...name].length <= 4 ? [name] : name.indexOf("的") > 0 && name.indexOf("的") < name.length - 1 ? [name.slice(0, name.indexOf("的") + 1), name.slice(name.indexOf("的") + 1)] : [...name].join("").match(/.{1,4}/gu));
  function label() {
    if (flying.length) return; // 名字正在跟著飛的東西走
    const all = v.run ? [] : [...things.values()].reverse(), lanes = new Set(), done = []; names.forEach(({ el, n }, i) => {
      const m = all[i], c = m && m.userData.c, name = c ? who(c.by) : ""; let ok = !!name && !(small && lanes.has(c.p)); if (ok) { const [x0, y] = put(m.position.x, m.position.y + (c.d > 0 ? 0.62 : 0.34), m.position.z), lines = wrap(name), w = Math.max(...lines.map(t => [...t].length)) * 12 + 8, x = Math.min(x0, st.w - w / 2 - 2); ok = x0 > 0 && x0 < st.w && !done.some(([a, b, q]) => Math.abs(a - x) < (w + q) / 2 && Math.abs(b - y) < 14 * lines.length + 2); if (ok) { lanes.add(c.p); done.push([x, y, w]); n.data = lines.join("\n"); el.style.left = Math.round(x) + "px"; el.style.top = Math.round(y) + "px"; } } el.style.visibility = ok ? "visible" : "hidden";
    });
  }
  // 「你押的」箭頭：看照片判定的時候整張畫布是黑白的，換成畫布外面的那壹個，才會壹直是金色
  function gold(photo) { actors.forEach((a, p) => { const el = golds[p]; if (!photo || !a.bet) { el.style.visibility = "hidden"; return; } a.mark.visible = false; scene.updateMatrixWorld(); const { x, y, z } = a.mark.getWorldPosition(new Vector3()), [px, py] = put(x, y, z), k = st.h / lens().H; el.style.left = Math.round(px) + "px"; el.style.top = Math.round(py) + "px"; el.style.width = Math.round(0.42 * k) + "px"; el.style.height = Math.round(0.36 * k) + "px"; el.style.visibility = "visible"; }); }
  let sayTop = ""; const tell = (s, live = false) => { if (sayEl.classList.contains("live") !== live) sayEl.classList.toggle("live", live); // 實況那行放哪看 race_3d.css
    if (!stage && !look.pay && sayEl.classList.contains("side")) sayEl.classList.remove("side"); const top = (small ? Math.round(eyeTop()) + 2 : 4) + "px"; if (sayTop !== top) sayEl.style.setProperty("--top", sayTop = top); if (say.data === s) return; say.data = s; sayEl.classList.toggle("dash", s.endsWith("衝了壹下！")); sayEl.style.visibility = s ? "visible" : "hidden"; };

  // ---------- 擺 ----------
  const who = uid => ((v.who || []).find(w => w.uid === uid) || {}).name || "";
  function lay(c, id) { const m = c.d > 0 ? makeCushion(c.key && itemHTML({ kind: "pillow", key: c.key }), who(c.by), () => st.kick()) : makeBanana(); scene.add(m); m.userData.c = c; things.set(id, m); return m; }
  function rest(m) { const c = m.userData.c, q = U.at(c.at == null ? (small ? 1.2 + (c.p % 2 * 0.5 + (c.d > 0 ? 0 : 1)) * 0.8 : 1.7 + (c.p % 2 * 2 + (c.d > 0 ? 0 : 1)) * 1.9) / CELL : c.at, c.p); m.visible = c.beat == null; if (m.userData.tag) m.userData.tag.visible = !!v.run; m.position.set(q.x, q.y, q.z - (v.run ? 0.2 : 0)); m.rotation.set(0, 0, 0); m.scale.setScalar(1); }
  function scenery(next, bet) {
    const again = race === next.race && shown != null && next.step === "run"; // 同壹場又多了壹段
    v = next; const id = [v.L, v.track, v.ver, !!v.wax, skyOf(v)].join(); if (made !== id) {
      made = id; L = v.L; cams.clear(); if (hall) freeAll(hall); hall = makeCourse(v, { arts, small, ready: () => { if (mine()) st.kick(); } }); U = hall.userData; CELL = U.cell; scene.add(hall); { const { sun: s, air: a, env } = U.sky; sun.color.set(s[0]); sun.intensity = s[1]; air.color.set(a[0]); air.groundColor.set(a[1]); air.intensity = a[2]; scene.environmentIntensity = env; } /* 白天、晚上的燈 */ if (st.ren.compileAsync) st.ren.compileAsync(hall, cam, scene).catch(() => {}); /* 整條先準備好，跑到壹半才第壹次進畫面的東西不會卡 */ if (!tape) { tape = makeTape(); scene.add(tape); } const q = U.at(L, 2); tape.position.set(q.x, q.y, q.z); tape.rotation.y = -q.a; tape.scale.z = U.laneW / GAP;
    }
    podium.visible = rain.mesh.visible = v.step === "pay";
    if (race !== v.race) { paid = null; things.forEach(m => freeAll(m)); things.clear(); race = v.race; }
    const fresh = [], ids = v.things.map(c => [c.p, c.d, c.key, c.by, c.beat].join()); [...things.keys()].filter(id => !ids.includes(id)).forEach(id => { freeAll(things.get(id)); things.delete(id); });
    v.things.forEach((c, i) => { let m = things.get(ids[i]); if (!m) { m = lay(c, ids[i]); fresh.push(m); } m.userData.c = c; rest(m); });
    if (liveOf !== made + v.race) { liveOf = made + v.race; live = makeCheers(U.track, v.race || 0); }
    const was = again && time; time = v.run ? raceTime(v) : null; if (was && time) time = raceJoin(was, time, shown); actors.forEach((a, p) => { a.bet = a.mark.visible = !!(bet && (bet.bets || []).some(b => b.p === p)) }); gold(false); return fresh;
  }
  const calm = a => { a.mv = null; a.size = 1; a.mark.scale.setScalar(1); a.g.visible = true; a.rank.visible = a.dash.visible = false; a.body.rotation.set(0, 0, 0); a.body.scale.set(1, 1, 1); a.body.position.set(0, 0, 0); a.wind.visible = false; a.zs.forEach(z => { z.visible = false; }); a.paws.forEach(m => { m.visible = false; }); if (a.cap) a.cap.rest(); };
  // 想睡的：手揉眼睛、頭上飄 Z、身體慢慢歪
  function sleepy(a, t, much = 1) { if (much <= 0) return; a.body.rotation.z += 0.07 * Math.sin(t * 1.6) * much; a.paws.forEach(m => { m.visible = much > 0.5 && (Math.floor(t / 1.4) % 2 ? 1 : -1) === m.userData.s; m.position.set(m.userData.s * (0.15 + 0.03 * Math.sin(t * 9)), K * 0.6 + 0.03 * Math.cos(t * 9), 0.1); }); a.zs.forEach((z, k) => { const u = (t * 0.45 + k * 0.5) % 1; z.visible = much > 0.5; z.position.set(0.3 + 0.22 * u, 0.95 + 0.4 * u, 0.08); z.scale.setScalar(0.6 + 0.6 * u); }); }
  // 還沒跑：站在閘門後面
  function wait(t) { shown = null; dust.rest(0); actors.forEach((a, p) => { calm(a); at[p] = 0; seat(a, p, line(p, 1)); const f = (v.pepe[p] || {}).form; if (f === 2) sleepy(a, t); else a.body.position.y = (f === 0 ? 0.09 : 0.03) * Math.abs(Math.sin(t * (f === 0 ? 5 : 3) + p)); }); hall.userData.gate(0); tape.userData.cut(0, 2); bits.set(0); }

  // ---------- 跑：第 T 秒長什麼樣 ----------
  function pose(t) { // t：閘門打開以後第幾秒
    actors.forEach((a, p) => {
      calm(a); const x = at[p] = time.x(p, t), sp = t < 0 ? 0 : Math.max(0, time.speed(p, t)), beat = time.beat(p, t), u = t / time.B % 1; const far = 1 - sm(span(t, -2.9, -1.5)); seat(a, p, t <= 0 ? line(p, far) : mix(line(p, 0), x, sm(c01(t / 0.4)))); const way = a.way; // 多壹格的那隻，閘門開了才衝出去
      a.mv = t > 0 ? { x, sp, trip: beat === 0 ? 0.7 * hop(c01(u * 1.25)) : 0 } : null; const foot = x * Math.PI * 0.75, go = c01(sp / 2); a.body.position.y = 0.13 * go * Math.abs(Math.sin(foot)); a.body.rotation.z = -0.07 * way * Math.min(1, sp / 3) + 0.05 * go * Math.sin(foot); const press = go * Math.max(0, 1 - Math.abs(Math.sin(foot)) * 3) * 0.12; a.body.scale.set(1 + press, 1 - press, 1);
      const dash = time.surges.some(s => s.p === p && t >= s.t && t < s.t + time.B);
      if (beat >= 4 || dash) { a.body.rotation.z -= (dash ? 0.26 : 0.17) * way * hop(u); if (dash) a.body.position.y += 0.16 * Math.abs(Math.sin(foot)); a.wind.visible = Math.abs(way) > 0.6; a.wind.position.x = way > 0 ? -0.68 : 0.68; a.wind.scale.set((way > 0 ? 1 : -1) * (0.5 + (dash ? 1.1 : 0.7) * hop(u)), dash ? 1.3 : 1, 1); }
      if (beat === 0 && t > 0) { const k = hop(c01(u * 1.25)); a.body.rotation.z -= 0.62 * k * (way < -0.3 ? -1 : 1); a.body.position.y -= 0.05 * k; a.body.rotation.x = 0.25 * k; }
      if (t < 0 && (v.pepe[p] || {}).form === 2) sleepy(a, t, 1 - c01(t + 1.6)); else if (t < 0) a.body.position.y += 0.05 * Math.abs(Math.sin(t * 6 + p));
      if (a.cap && beat !== 0 && go > 0.2) a.cap.hat.position.y = 2 * go * Math.abs(Math.sin(foot - 0.6));
    });
    things.forEach(m => { const c = m.userData.c; rest(m); const e = time.hits.find(q => q.p === c.p && (c.beat == null ? q.at === c.at && !q.live : q.beat === c.beat) && q.d === c.d); if (e && e.live && t > e.t - FLY) toss(m, e, t); if (!e || t < e.t) return; const a = actors[c.p], u = (t - e.t) / 0.62;
      if (c.d > 0) { m.scale.y = 1 - 0.75 * hop(c01(u * 2.2)); m.scale.x = 1 + 0.25 * hop(c01(u * 2.2)); m.position.z -= 0.12; if (u > 0.2) { const k = c01((u - 0.2) / 0.35); m.scale.setScalar(1 - k); m.visible = k < 1; } if (u < 1.6 && a.mv) { a.mv.hug = true; a.mv.air = u < 1 ? 0.45 * hop(c01(u)) : 0; } if (u < 1) { a.body.position.y += 0.75 * hop(c01(u)); a.body.rotation.z += 0.28 * hop(c01(u)); a.body.scale.set(1 - 0.12 * hop(c01(u)), 1 + 0.14 * hop(c01(u)), 1); } }
      else { const k = c01(u); const q = U.at(e.at == null ? time.x(e.p, e.t) : e.at, c.p); m.position.x += 1.2 * k * Math.cos(q.a); m.position.z += 1.2 * k * Math.sin(q.a); m.position.y = q.y + 0.75 * hop(k); m.rotation.y = 10 * k; m.visible = k < 1; if (u * 0.62 < 1.3 && a.mv) a.mv.slip = u * 0.62; if (u < 1.25) { const w = c01(u / 1.25); a.body.rotation.z += 1.15 * hop(w); a.body.position.y += 0.22 * hop(w); } } });
    puffs(t); hall.userData.gate(sm(c01(t / 0.3))); const cut = t - time.win; tape.userData.cut(cut > 0 ? c01(cut / 0.55) : 0, time.lead == null ? 2 : time.lead, cut > 1.1);
  }
  function puffs(t) {
    let n = 0; for (const s of time.surges) { const u = t - s.t, a = actors[s.p]; if (u < 0 || u > DASH) continue; const pop = c01(u / 0.16), off = c01((u - DASH + 0.2) / 0.2); a.dash.visible = true; a.dash.position.set(0.86 * (a.way < 0 ? -1 : 1), K * 0.72 + 0.08 * u, 0.14); a.dash.scale.setScalar((pop < 1 ? 1.25 * sm(pop) : 1 + 0.25 * (1 - c01((u - 0.16) / 0.12))) * (1 - off) + 0.001); a.dash.rotation.z = 0.08 + 0.05 * Math.sin(u * 22) * (1 - c01(u / 0.6));
      for (let k = 0; k < 12 && n < dust.n; k++) { const at = k * 0.07, life = (u - at) / 0.62; if (life <= 0 || life >= 1) continue; const q = U.at(time.x(s.p, s.t + at), s.p); dust.put(n++, q, life, Math.cos(q.a)); } }
    dust.rest(n);
  }
  // 跑的時候丟的：從最前面那邊、畫面外飛過來，那壹拍開始剛好碰到
  function toss(m, e, t) {
    const k = c01(1 - (e.t - t) / FLY), { x, y, z: z0 } = U.at(time.x(e.p, e.t) + 0.05, e.p), z = z0 + 0.12; m.visible = true; if (m.userData.tag) m.userData.tag.visible = false;
    m.position.set(mix(x - 1.2, x, k), y + mix(0.2, 0.3, k) + 1.7 * hop(k), mix(z + 5, z, k)); m.rotation.set(0, 0, e.d > 0 ? 0.35 * Math.sin(k * 9) * (1 - k) : (1 - k) * 6.28); if (t < e.t + 0.5) flying.push([m, e]);
  }
  // 飛過來的東西上面寫是誰丟的；沒有東西在飛就都收起來
  function tossNames() {
    if (!flying.length && !tossed) return; tossed = flying.length; names.forEach(({ el, n }, i) => { const f = flying[i], name = f ? who(f[1].by) : ""; if (!name) { el.style.visibility = "hidden"; return; } const text = wrap(name).join("\n"), { x, y, z } = f[0].position, [px, py] = put(x, y + 0.5, z); if (n.data !== text) n.data = text; el.style.left = Math.round(Math.max(28, Math.min(st.w - 28, px))) + "px"; el.style.top = Math.round(Math.max(30, Math.min(st.h - 2, py))) + "px"; el.style.visibility = "visible"; });
  }
  // 第壹名（most）、最後壹名在哪：前後幾格的平均，鏡頭才不會壹頓壹頓
  const packAt = (t, most, list = [0, 1, 2, 3, 4]) => { let n = 0; for (let k = -2; k <= 2; k++) n += Math.min(L + 1, Math.max(0, (most ? Math.max : Math.min)(...list.map(p => time.x(p, Math.max(0, t + k * 0.16)))))); return n / 5; };
  const ownAt = t => { const list = [0, 1, 2, 3, 4].filter(p => actors[p].bet); return list.length ? packAt(t, true, list) : null; }; // 押了兩隻就看跑在前面的那隻
  let asked = null, askedAt = 0; // 下面的卡片半秒問壹次名次，頭上的數字用同壹份，才不會對不上
  let tossed = 0; const flying = []; let shown = null; // 現在畫的是第幾秒，沒在跑是 null
  // 名次欄用的：放慢重看、跑完都是原本的名次。同壹格的，照編號排
  function standing() {
    const ids = [0, 1, 2, 3, 4]; if (shown == null || !time) return { at: ids.map(() => 0), pos: ids.map(() => 0), home: ids.map(() => false), order: ids };
    const t = Math.max(0, Math.min(shown, time.end)), home = ids.map(p => time.cross[p] != null && t >= time.cross[p]), far = ids.map(p => Math.min(L, time.x(p, t))), order = shown >= time.end ? time.order.slice() : ids.sort((a, b) => home[b] - home[a] || (home[a] ? time.cross[a] - time.cross[b] : far[b] - far[a]) || a - b);
    return { at: far.map(x => Math.floor(x + 0.01)), pos: far, home, order };
  }
  const ranks = () => { const o = asked && performance.now() - askedAt < 1500 ? asked : standing().order; o.forEach((p, i) => { actors[p].no = i; actors[p].rank.material = rankMats[i]; }); };
  const shout = t => { const now = time.surges.filter(q => t >= q.t && t < q.t + 1.8), n = now.length; return !n ? "" : surgeLine(n > 1 ? [] : now[0].by.map(who), now.map(q => actors[q.p].name).join("、") + (n > 1 ? "都" : ""), small ? Math.floor((st.w - 40) / 16) : 24); };
  const confetti = q => { bits.at(q.x, q.z); bits.mesh.position.y = q.y; };
  function draw(T) { shown = T;
    const { end, slow, order, win } = time, back = end + (slow ? SLOW_SEC : 0), one = time.lead; let t = T, photo = false;
    if (slow && T > end && T < back) { const k = (T - end) / SLOW_SEC; t = mix(slow[0], slow[1], Math.min(1, k * 1.25)); if (time.tie && k > 0.58) { t = Math.min(time.cross[order[0]], t); photo = true; } } else if (T >= back) t = end + (T - back);
    flying.length = 0; actors.forEach((a, p) => { a.mark.visible = a.bet && (T < back || p === one); }); pose(t); st.canvas.style.filter = photo ? "grayscale(1) contrast(1.15)" : ""; const seen = slow && T > end ? win : t; follow(packAt(seen, true), packAt(seen, false), T < back ? 0 : slow ? 1 : c01((T - back) / 0.7), 1 - sm(span(T, -2.9, -1.5)), ownAt(seen)); done = T >= back;
    if (T >= back) { const u = T - back, a = actors[one]; actors.forEach((b, p) => { seat(b, p, mix(b.d, stop(p) + (p === one ? 1.9 / CELL : 0), sm(c01((t - Math.max(end, time.cross[p])) / 0.9)))); }); /* 第四、五名還在跑，到了才停 */ a.body.position.y = 0.32 * Math.abs(Math.sin(u * 5)) * (1 - c01((u - 1.6) / 0.8) * 0.8); a.body.rotation.z = 0.1 * Math.sin(u * 10); confetti(a.g.position); bits.set(u + 0.01); prize(u); } else { const u = T - win; confetti(U.at(L, one == null ? 2 : one)); bits.set(u > 0 && T < end ? u : 0); }
    const running = T >= 0.7 && T < end && !time.waits(T); if (!stage) tell(T < -2.98 ? "" : T < 0 ? String(Math.ceil(-T)) : T < 0.7 ? "跑！" : time.waits(T) ? "等名次出來" : photo ? (T > back - 0.5 ? `${actors[one].name}贏了壹點點` : "看照片判定") : slow && T > end && T < back ? "放慢再看壹次" : T >= back ? `第壹名　${actors[one].name}` : T < end ? shout(t) || live.say(t, at) : "", running); actors.forEach(a => { a.rank.visible = !stage && t > 0.3 && T < back; }); ranks(); aim(); tossNames(); gold(photo);
  }
  // ---------- 頒獎：第 u 秒，go 是走上台走到哪（0～1） ----------
  let stage = false; // 台上的時候，跑道的字不寫
  const rainAt = u => (paid && paid.pay ? (now() - paid.pay) / 1000 : u); // 先在台上等的，彩帶從結算那壹刻開始撒
  const since = () => (hold != null ? hold : (now() - paid.at) / 1000);
  // 演完離結算還有幾秒：先走上台等，結算到了接著演（撒彩帶），不重走。wait 是還有幾秒結算，結算了是 null
  function award(u, go, wait = null) {
    dust.rest(0);
    const { order, total } = time, { x, z: Z } = stand(); podium.position.z = Z; rain.mesh.position.z = Z; stage = true; draw(paid && paid.base != null ? paid.base : total); stage = false; sayEl.classList.toggle("side", !small); tell(wait == null ? "" : wait > 0 ? `${wait} 秒後領獎` : "準備領獎"); bits.set(0); done = true; podium.position.set(x, 0, Z); podium.visible = go > 0.06; podium.userData.rise(sm(c01(go * 1.8)));
    order.forEach((p, i) => { const a = actors[p], [dx, y, z, size] = podium.userData.spots[i], k = sm(c01(go * 1.7 - 0.14 * (4 - i))), x0 = x - 6.5 - 0.9 * i, z0 = Z + 1; calm(a); a.size = mix(1, i > 2 && small ? 0.05 : size, k); a.mark.scale.setScalar(1 / a.size); a.g.visible = i < 3 || !small || k < 1; a.g.position.set(mix(x0, x + dx, k), y * sm(c01(k * 1.6)) + 0.5 * hop(k), mix(z0, Z + z, k)); a.mark.visible = a.bet;
      const t = Math.max(0, u - (paid && paid.walk ? 1.3 : 0)), calmer = wait != null ? 0.6 : c01((RAIN - rainAt(u)) / 1.2); if (i < 3 && go >= 1 && calmer > 0) { a.body.position.y = (i ? 0.06 : 0.16) * Math.abs(Math.sin(t * 5 + i)) * calmer; a.body.rotation.z = (i ? 0.03 : 0.07) * Math.sin(t * 5 + i) * calmer; } });
    prize(9); look.pay = 1; look.far = 0; rain.at(x); rain.set(wait != null ? 0 : Math.max(0, rainAt(u) - (paid && paid.walk && !paid.pay ? 0.7 : 0)), stillMotion());
  }
  // 丟抱枕給第壹名的人：牠抱著那個抱枕
  function prize(u) { const hug = [...things.values()].filter(m => m.userData.c.d > 0 && m.userData.c.p === time.order[0]).pop(); things.forEach(m => { const c = m.userData.c; if (c.d < 0 || c.p !== time.order[0]) return; if (m !== hug) { m.visible = false; return; } const a = actors[c.p], k = c01(u / 0.3); m.visible = true; m.scale.setScalar(0.72 * k * (a.size > 1 ? a.size * 0.76 : 1)); m.position.set(a.g.position.x, a.g.position.y + 0.04 + a.body.position.y, a.g.position.z + 0.24 * a.size); }); }
  // 聲音：跨過那壹刻才響；中途進來的，前面的不補
  function hear(T) {
    const was = heard; heard = T; if (T - was > 0.6 || T < was) return; const pass = t => was < t && t <= T; [3, 2, 1].forEach(n => { if (pass(-n + 0.001)) snd("raceTick", n); }); if (pass(0.001)) snd("raceGate"); if (pass(time.win)) snd("raceTape");
    if (T < time.end) { time.hits.forEach(e => { if (pass(e.t)) snd(e.d > 0 ? "raceSoft" : "raceSlip"); }); time.surges.forEach(e => { if (pass(e.t + 0.01)) snd("raceDash"); }); time.trips.forEach(e => { if (pass(e.t + 0.12) && !(time.cross[e.p] < e.t)) snd("raceTrip"); }); if (T > 0) { const n = Math.floor(T / time.B * 4); if (n !== Math.floor(was / time.B * 4)) snd("raceHop", n % 4); } }
  }

  // ---------- 演 ----------
  function set(next, bet) {
    turn++; const my = turn, from = race === next.race && shown != null && time && shown >= time.end, fresh = scenery(next, bet); heard = 99; done = false; st.canvas.style.filter = "";
    if (v.step === "pay" && time && time.order) { // 剛跑完的走過去跳上台；中途進來的直接站在上面。同壹場又叫壹次（別人的資料變了）就接著演
      podium.userData.names(time.order); if (!paid || paid.race !== v.race) paid = { race: v.race, at: now(), walk: from, base: from ? Math.min(time.total, shown) : null }; else if (paid.wait) { paid.wait = false; paid.pay = now(); }
      const me = paid, still = stillMotion() || document.hidden, go = () => { if (paid !== me || v.step !== "pay" || !mine()) return; award(since(), paid.walk ? c01(since() / 1.3) : 1); aim(); }; if (still && hold == null) paid.at = 0; go(); label(); st.kick(); const left = RAIN + 0.6 - rainAt(since()); if (still || hold != null || !mine() || left <= 0 || me.on) return; me.on = true; st.run(left, go, linear).then(() => { me.on = false; }); return;
    }
    const idle = t => { wait(t); fresh.forEach(m => { const u = c01(t / 0.55), c = m.userData.c; rest(m); m.position.y = 1.6 * (1 - u * u); m.position.z += 2.2 * (1 - u); m.rotation.z = 6.283 * (1 - u) * (c.p % 2 ? 1 : -1); }); }; follow(0, 0, 0, 1); tell(""); idle(9); aim(); label(); st.kick();
    if (fresh.length) snd("raceThrow"); if (stillMotion() || document.hidden || hold != null || !mine()) return; st.run(4, (_, t) => { if (my === turn) idle(t * 4); }, linear);
  }
  async function play(next, bet) {
    const my = ++turn, on = race === next.race && shown != null; scenery(next, bet); if (!time) return; label(); tossed = 1; const T = () => (hold != null ? hold : (now() - v.run.start) / 1000), last = time.total, still = Number.isFinite(last) ? last : v.run.beats.length * time.B; if (!on) heard = T();
    const step = () => { if (my !== turn || !mine()) return; const t = Math.max(-3.2, Math.min(last, T())); draw(t); hear(t); };
    if (hold != null) { step(); st.kick(); return new Promise(() => {}); }
    while (my === turn && !gone && T() < last) { if (stillMotion() || document.hidden || !mine()) { if (mine()) { draw(stillMotion() ? still : Math.min(last, T())); st.kick(); } if (stillMotion() || !mine()) return; await new Promise(r => setTimeout(r, 400)); } else await st.run(Math.max(0.05, Math.min(1, last - T())), step, linear); }
    if (my !== turn || !mine()) return;
    if (!time.order || stillMotion() || !(v.until > now())) { draw(last); st.kick(); return; }
    if (!paid) { podium.userData.names(time.order); paid = { race: v.race, at: Math.max(now() - 1300, v.run.start + last * 1000), walk: true, wait: true }; }
    const until = v.until + 10000, up = () => { if (my !== turn || !mine() || !paid) return; award(since(), c01(since() / 1.3), Math.max(0, Math.ceil((v.until - now()) / 1000))); aim(); }; // 伺服器晚換步就多等壹下
    while (my === turn && !gone && mine() && now() < until) { if (document.hidden) await new Promise(r => setTimeout(r, 400)); else await st.run(1, up, linear); }
  }

  // ---------- 畫布 ----------
  const fit = () => { const w = host.clientWidth, high = host.clientHeight; if (!w || !high || !mine()) return; if (st.w !== w || st.h !== high) st.size(w, high); if (v && !v.run) follow(0, 0, 0, 1); else if (v && time && time.order && v.step === "pay") award(paid ? since() : 99, 1); else if (hold != null && time) draw(hold); aim(); if (v) label(); st.kick(); }, eye = new ResizeObserver(fit);
  function free() { if (gone) return; const had = st.view === view; gone = true; turn++; eye.disconnect(); host.classList.remove("gl"); out.remove(); st.canvas.style.filter = ""; if (had) { st.stopJobs(); st.view = null; st.onLost = null; st.canvas.remove(); } actors.forEach(a => a.free()); rankMats.forEach(m => { m.map.dispose(); m.dispose(); }); things.forEach(m => freeAll(m)); dashMat.map.dispose(); dashMat.dispose(); [hall, tape, bits.mesh, dust.mesh, podium, rain.mesh].forEach(o => o && freeAll(o)); [zTex, windTex].forEach(t => t.dispose()); sun.dispose(); }
  st.stopJobs(); st.view = view; st.onLost = free; host.prepend(st.canvas, out); host.classList.add("gl"); eye.observe(host); fit(); if (st.ren.compileAsync) { st.ren.compileAsync(podium, cam, scene).catch(() => {}); [dust.mesh, actors[0].dash].forEach(o => { st.ren.compileAsync(o, cam, scene).catch(() => {}); if (o.material.map) st.ren.initTexture(o.material.map); }); } // 頒獎台先編好，跑完走上去才不會卡
  const api = { set, play, standing() { const r = standing(); asked = r.order; askedAt = performance.now(); if (shown != null && !look.pay) ranks(); const [x0, y0, , y1] = MAP(); r.under = shown != null && !look.pay && actors.some(a => { const [x, y] = put(a.g.position.x, a.g.position.y + 0.5, a.g.position.z); return x > x0 - 20 && x < st.w && y > y0 && y < y1 + 20; }); return r; }, free, canvas: st.canvas, spot: p => { const { x, y, z } = actors[p].g.position; return put(x, y + 1.1 * actors[p].size, z); }, peek: () => ({ t: shown, step: v && v.step, body: actors.flatMap(a => [a.g.position.x, a.g.position.y, a.body.position.y, a.body.rotation.z]), at: at.slice(), high: 0.9 * (look.pay ? 1 : BIG) * st.h / lens().H, things: [...things.values()].filter(m => m.visible).length, say: say.data, calls: st.ren.info.render && st.ren.info.render.calls, tris: st.ren.info.render && st.ren.info.render.triangles, gl: { ...st.ren.info.memory }, arts: arts.length }) };
  if (import.meta.env && import.meta.env.DEV) window.__race3d = api; // 量卡不卡用（tools/dev/perf_race.cjs）
  return api;
}
