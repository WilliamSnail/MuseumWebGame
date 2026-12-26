// ================================================================
//  佩佩賽跑的立體跑道（three.js，12-26，翊文：「立體風格」「能更像賽馬壹樣嗎」「改成同時跑」，決定 0265）：博物館的走廊，五條紅地毯跑道，五隻同時跑。
//    await makeRace({ host 放畫布的框, caps 五隻戴的帽子, now 現在幾毫秒（伺服器的時間） })   沒有顯示卡、載不好回 null，畫面檔就用平面的
//      .set(view, mine)   直接擺好：看馬、押的時候在閘門後面；結算（step 是 pay）站上頒獎台、撒彩帶，彩帶落完就停
//      .play(view, mine)  照 view.run 演完才 resolve：倒數、開閘、跑、衝線、（很近就）放慢重看、第壹名高興。中途叫就從現在那壹秒開始
//                         跑的時候資料是分段來的：每多壹段、有人丟東西就再叫壹次，會從現在那壹秒接著演。再叫的時候前壹次馬上 resolve；最後那次等名次出來、整場演完才 resolve
//      .spot(第幾隻)      那隻頭上在框裡的 [x, y]，泡泡要靠過去用的
//      .standing()        畫面上現在的名次 { at: 五隻各在第幾格, home: 五隻衝線了沒, order: 第壹名到第五名是第幾隻 }；放慢重看的時候不倒退，還沒跑是起點
//      .free()            離開：把畫布還回去
//  上面要讓給頭像和泡泡（寬 540、高 85；手機整排、高 90），結算電腦左右各讓 380、手機讓上面三分之壹（HUD、PAY）
//  mine 可以不給；有給的話，押的那幾隻頭上有金色的箭頭
//  誰在第幾秒跑到哪在 race_time.js；走廊、彩帶、抱枕在 race_props.js；五隻長什麼樣在 race_who.js；牆上掛哪幾幅在 shared/story/shown.js。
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
import { CELL, GAP, laneZ, makeBanana, makeConfetti, makeCushion, makeHall, makePodium, makeRain, makeTape } from "./race_props.js";
import { SLOW_SEC, raceJoin, raceTime } from "./race_time.js";
import { RACE_WHO } from "./race_who.js";

const K = 1.24, FOV = 22, SKIN = ["#e2604c", "#f2c53a", "#5aa84c", "#6f6f6f", "#d6e6ea"]; // 佩佩的紙板多大（身體大約七成）；鏡頭多窄；揉眼睛的手什麼顏色
const HUD = [540, 85, 90], PAY = 390, SAY = 34, RAIN = 5, FLY = 1; // 要讓出來的：電腦左上角的寬和高、手機上面的高；結算電腦兩邊；手機中間那行字的高；彩帶撒幾秒；丟的東西飛幾秒
const c01 = v => Math.max(0, Math.min(1, v)), mix = (a, b, t) => a + (b - a) * t, sm = t => t * t * (3 - 2 * t), span = (t, a, b) => c01((t - a) / (b - a));

async function makeActor([color, mood, own], hat, i) {
  const it = { kind: "pepe", key: "", pick: { 稀有度: "普通", 心情: mood, 顏色: color, 帽子: hat || own, 姿勢: "站著" } }, cap = capName(it), name = cap || hatName(it);
  const [full, img, hatOf] = await Promise.all([loadImg(itemHTML(it, { noBg: true })), loadImg(itemHTML(it, { noBg: true, noHat: !!name })), name ? (cap ? capTex(name).then(tex => ({ tex })) : puffHat(name)) : null]);
  const face = h("canvas", { width: 56, height: 56, role: "img", "aria-label": color }); if (full) face.getContext("2d").drawImage(full, 0, 0, 56, 56); // 邊緣的小頭像：先畫好壹張小的
  const g = new Group(), lean = new Group(), body = new Group(), tex = texOf(paperCanvas(img, { size: 256, edge: 2 })), pic = standee(tex, K, { glow: 0.42 }); pic.position.y = K / 2; body.add(pic); lean.add(body); g.add(lean); g.position.z = laneZ(i);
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
  const st = glTable(), scene = new Scene(), cam = new PerspectiveCamera(FOV, 1, 0.5, 120), sun = new DirectionalLight("#ffe9c8", 2.2), small = host.clientWidth < 520;
  scene.environment = roomLight(); scene.environmentIntensity = 0.5; scene.add(new HemisphereLight("#fff1dc", "#5a3a2a", 1.5), sun, sun.target);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 6, bottom: -4, near: 0.5, far: 26 }); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.02;
  // 字和頭像壹開始就放好，之後只改字和位置：放進、拿掉元件的話，整頁的樣式會重算，手機每次卡 60～100 毫秒（12-26 量的）
  const say = document.createTextNode(""), sayEl = h("div", { class: "r3-say", "aria-hidden": "true" }, say), out = h("div", { class: "r3-out" }, sayEl), golds = actors.map(() => { const el = h("span", { class: "r3-mark" }); out.append(el); return el; }), names = Array.from({ length: 10 }, () => { const n = document.createTextNode(""), el = h("span", { class: "r3-name" }, n); out.append(el); return { el, n }; }), tags = actors.map(a => { const n = document.createTextNode(""), el = h("span", { class: "r3-far" }, a.face, n); out.append(el); return { el, n, told: "" }; });
  // 想睡的 Z、四格衝刺時後面的風、絆倒的星星：各準備好，用到才看得見
  const zTex = texOf(canvasOf(64, 64, g => { g.font = "900 52px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.lineWidth = 8; g.strokeStyle = "#3b4a78"; g.fillStyle = "#e8f0ff"; g.strokeText("Z", 32, 34); g.fillText("Z", 32, 34); })), windTex = texOf(canvasOf(128, 64, g => { [[10, 0.9], [30, 1], [50, 0.7]].forEach(([y, w]) => { const l = g.createLinearGradient(0, 0, 128, 0); l.addColorStop(1 - w, "#ffffff00"); l.addColorStop(1, "#ffffffd0"); g.fillStyle = l; g.fillRect(0, y - 3, 128, 6); }); }));
  const zMat = new MeshBasicMaterial({ map: zTex, transparent: true, depthWrite: false }), windMat = new MeshBasicMaterial({ map: windTex, transparent: true, depthWrite: false, blending: AdditiveBlending });
  actors.forEach(a => { a.zs = [0, 1].map(() => { const m = new Mesh(new PlaneGeometry(0.24, 0.24), zMat); m.visible = false; a.g.add(m); return m; }); a.wind = new Mesh(new PlaneGeometry(0.75, 0.5), windMat); a.wind.position.set(-0.68, 0.42, -0.03); a.wind.visible = false; a.g.add(a.wind); scene.add(a.g); });
  let L = 0, wax = null, hall = null, tape = null, paid = null, race = null, v = null, time = null, turn = 0, gone = false, heard = -9; const things = new Map(), bits = makeConfetti(80), podium = makePodium(), rain = makeRain(110), at = [0, 0, 0, 0, 0]; podium.visible = false; scene.add(bits.mesh, podium, rain.mesh);
  const view = { draw(ren) { ren.render(scene, cam); } }, mine = () => !gone && st.view === view && !st.lost;

  // ---------- 鏡頭 ----------
  // 鏡頭用算的：給它幾個壹定要看得到的地方，各自不能高過哪裡，算出最大能多大（fitCam）。框的大小、路長變了才重算
  const look = { x: 1, W: 6, far: 1, pay: 0, wide: 0 }, cams = new Map(); let done = false; // far：1 是看馬；pay：1 是頒獎台；wide：跑的時候要拍多寬。done：宣布第壹名以後，小頭像不用再出現
  const eyeTop = () => (small ? Math.min(HUD[2], st.h * 0.43) : Math.min(HUD[1], st.h * 0.37)); // 頭像和泡泡占到多低
  function place({ el, yaw, H, x, y }) { const asp = st.w / st.h, half = Math.min(Math.tan(FOV * Math.PI / 360), 0.3 / asp), d = H / 2 / half, c = Math.cos(el); cam.fov = Math.atan(half) * 360 / Math.PI; cam.aspect = asp; cam.near = d * 0.3; cam.far = d * 3 + 30; cam.position.set(x - Math.sin(yaw) * c * d, y + Math.sin(el) * d, Math.cos(yaw) * c * d); cam.lookAt(x, y, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); } // half：框越寬鏡頭越長，兩邊才不會歪
  // pts(W) 回 [x, y, z, 不能高過第幾點]；l、r、b 是左、右、下留幾點，l 沒給就不管左右；H 有給就不放大縮小，只對高低；up：多出來的地方，畫面往上移幾成
  function fitCam({ el, yaw, pts, l, r = l, b = 8, H = 0, up = 0.3 }) {
    const o = { el, yaw, H: H || 6, x: 0, y: 1 }, at2 = () => { place(o); return pts(o.H * st.w / st.h).map(([x, y, z, top]) => [...put(x, y, z), top]); }, low = q => Math.max(...q.map(a => a[1]));
    for (let i = 0; i < 12; i++) {
      let q = at2(); if (!H) { const m = low(q), k = Math.min(...q.filter(a => m - a[1] > 1).map(a => (st.h - b - a[2]) / (m - a[1])), l == null ? 99 : (st.w - l - r) / (Math.max(...q.map(a => a[0])) - Math.min(...q.map(a => a[0])))); o.H /= Math.max(0.3, Math.min(3, k)); q = at2(); }
      const dy = st.h - b - low(q), free = Math.min(...q.map(a => a[1] + dy - a[2])), one = o.H / st.h; o.y += (dy - Math.max(0, free) * up) * one / Math.cos(el);
      if (l != null) o.x -= ((l + st.w - r) / 2 - (Math.max(...q.map(a => a[0])) + Math.min(...q.map(a => a[0]))) / 2) * one / Math.cos(yaw);
    }
    return o;
  }
  const FRONT = laneZ(4) + 0.4;
  // 看馬、押的時候：寬的框拍整條跑道，太小就把佩佩放大壹點（到 36 點）；手機放不下，只拍起跑這邊
  function lookLens() {
    const end = L * CELL, big0 = Math.max(1, 36.5 * (end + 4.6) / (0.9 * st.w)), whole = big0 <= 1.35, big = whole ? big0 : 1, top = eyeTop(), yaw = whole ? 0.14 : 0.26;
    const pts = () => [...actors.flatMap((a, p) => [[line(p, 1) - 0.42 * big, (p < 2 && v && v.step !== "cheer" ? 1.5 : 1.12) * big, laneZ(p), top], [line(p, 1), 0, laneZ(p) + 0.1, 0]]), ...(whole ? [[end + 0.5, 0.5, laneZ(0) - 0.4, 6], [end + 0.7, 0, FRONT, 6]] : [[2.6, 0, laneZ(4), 0]])];
    let best = null; for (let el = 0.3; el < 0.8; el += 0.05) { const o = fitCam({ el, yaw, pts, l: 8, b: 6 }); if (best && o.H > best.H * 1.03) break; if (!best || o.H <= best.H * 1.03) best = { ...o, H: o.H }; } // 不會變小的話，再往下看壹點，五條跑道才分得開
    return { ...best, big, whole };
  }
  // 跑的時候：最近能多近（a）、拉遠壹半的時候高低對哪裡（b）。五條跑道從最裡面的帽子到最前面的腳都在，左邊的不能躲在頭像後面
  function runLens() {
    const asp = st.w / st.h, el = mix(0.78, 0.46, c01((asp - 0.6) / 1.6)), yaw = small ? 0.2 : 0.16, top = eyeTop() + (small ? SAY : 0), pts = W => [[-0.42 * W, 1.1, laneZ(0), top], [0.42 * W, 1.45, laneZ(0), small ? top : 42], [-0.42 * W, 0, FRONT, 0], [0.42 * W, 0, FRONT, 0]], a = fitCam({ el, yaw, pts }); return { a, b: fitCam({ el, yaw, pts, H: a.H * 1.5 }) };
  }
  // 頒獎台：台子和第壹名的帽子（還有箭頭）都在，兩邊讓給牌子
  function payLens() {
    const { x, wide, high } = stand(), w = wide / 2; return { ...fitCam({ el: 0.2, yaw: 0.05, pts: () => [[x - w, 0, 0.9, 0], [x + w, 0, 0.9, 0], [x, high, 0.2, small ? st.h / 3 + 6 : 20]], l: small ? 6 : Math.min(PAY, st.w * 0.31), b: 14, up: 0.25 }), big: 1, whole: false };
  }
  const cached = (name, make) => { const id = [name, st.w, st.h, L].join(); if (!cams.has(id)) { if (cams.size > 12) cams.clear(); cams.set(id, make()); } return cams.get(id); }, KEYS = ["el", "yaw", "H", "y", "big"];
  function lens() {
    const asp = st.w / st.h, { a, b } = cached("run", runLens), H = Math.max(a.H, Math.min(a.H * 1.5, look.wide / asp)), one = { ...a, H, y: mix(a.y, b.y, (H - a.H) / (a.H * 0.5)), big: 1, whole: false }, blend = (p, q, t) => Object.fromEntries(KEYS.map(k => [k, mix(p[k], q[k], t)]));
    let o = one; if (look.far > 0) { const q = cached(v && v.step !== "cheer" ? "bet" : "cheer", lookLens); o = { ...blend(o, q, look.far), whole: q.whole, x: q.x }; } if (look.pay > 0) { const q = cached("pay", payLens); o = { ...blend(o, q, look.pay), x: q.x }; } return { ...o, asp, W: o.H * asp };
  }
  function aim() {
    const o = lens(), x = look.x; look.W = o.W; place({ ...o, x }); sun.target.position.set(x, 0, 0); sun.position.set(x - 4, 9, 6); actors.forEach(a => { a.g.scale.setScalar(o.big * a.size); a.g.rotation.y = -o.yaw * 0.8; a.lean.rotation.x = -o.el * 0.45; }); marks();
  }
  // 看馬：五隻斜斜排開，臉才不會被前面的帽子擋到；倒數的時候走進閘門（far 1 → 0）
  const line = (p, far) => -0.08 - 0.56 * (4 - p) * far;
  // 跑完也壹樣斜斜停開；第壹名再往前站
  const stop = p => L * CELL + 2.4 - 0.55 * (4 - p);
  // 頒獎台在終點後面。手機放不下第四、第五名
  const stand = () => ({ x: L * CELL + 6, wide: small ? 3.9 : 5.7, high: small ? 3.45 : 3.2 });
  // 跟著第壹名，最後壹名也盡量留著（窄的框會拉遠壹點）。won：0～1，跑完慢慢移到大家停的地方
  function follow(lead, last, won, far = 0) { // 重看完是換壹個鏡頭，直接到位，不然手機上會追不到牠們
    const end = L * CELL; look.far = far; look.pay = 0; look.wide = mix(lead - last + 2.6, 0, sm(won)); const { W, whole, x } = lens(), run = W > end + 3 ? end / 2 + 0.2 : Math.max(W / 2 - 1.4, Math.min(end + 1.6 - W * 0.4, Math.max(lead - W / 2 + 1.2, Math.min(lead - W * 0.2, last + W / 2 - 1))));
    look.x = far > 0 ? mix(run, x, far) : run; if (won) look.x = mix(look.x, (stop(0) + Math.max(stop(4), stop(time.order[0]) + 1.9)) / 2 - Math.max(0, W - 10) * 0.16, sm(won));
  }
  const eyeAt = new Vector3();
  const put = (x, y, z) => { eyeAt.set(x, y, z).project(cam); return [(eyeAt.x + 1) / 2 * st.w, (1 - eyeAt.y) / 2 * st.h]; };
  // 跑出畫面的：小頭像排在牠自己那條跑道的邊上
  function marks() {
    tags.forEach((t, p) => { const x = put(at[p] * CELL, 0.5, laneZ(p))[0], side = done || !v || !v.run ? -1 : x < 6 ? 0 : x > st.w - 6 ? 1 : -1, y = side < 0 ? 0 : Math.round(Math.max(side ? 2 : eyeTop() + 2, Math.min(st.h - 26, put(look.x + (side - 0.5) * look.W * 0.9, 0.36, laneZ(p))[1] - 12))), where = side < 0 ? "" : [side, y, Math.max(0, Math.min(L, Math.floor(at[p] + 0.01)))].join(); if (t.told === where) return; t.told = where; if (!where) { t.el.style.visibility = "hidden"; return; } t.n.data = where.endsWith(",0") ? "起點" : where.split(",")[2] + " 格"; t.el.style.left = side ? "auto" : "2px"; t.el.style.right = side ? "2px" : "auto"; t.el.style.top = y + "px"; t.el.style.visibility = "visible"; });
  }
  // 看馬的時候，丟進去的東西上面寫是誰丟的；開跑就收起來
  // 手機每條跑道只寫最後丟的那壹個；會跟別的名字疊在壹起的也不寫
  // 長的名字折行寫完，不能切成像別人的名字（「阿偉的阿嬤」切成「阿偉…」就變阿偉了）
  const wrap = name => ([...name].length <= 4 ? [name] : name.indexOf("的") > 0 && name.indexOf("的") < name.length - 1 ? [name.slice(0, name.indexOf("的") + 1), name.slice(name.indexOf("的") + 1)] : [...name].join("").match(/.{1,4}/gu));
  function label() {
    if (flying.length) return; // 名字正在跟著飛的東西走
    const all = v.run ? [] : [...things.values()].reverse(), lanes = new Set(), done = []; names.forEach(({ el, n }, i) => {
      const m = all[i], c = m && m.userData.c, name = c ? who(c.by) : ""; let ok = !!name && !(small && lanes.has(c.p)); if (ok) { const [x0, y] = put(m.position.x, c.d > 0 ? 0.62 : 0.34, laneZ(c.p)), lines = wrap(name), w = Math.max(...lines.map(t => [...t].length)) * 12 + 8, x = Math.min(x0, st.w - w / 2 - 2); ok = x0 > 0 && x0 < st.w && !done.some(([a, b, q]) => Math.abs(a - x) < (w + q) / 2 && Math.abs(b - y) < 14 * lines.length + 2); if (ok) { lanes.add(c.p); done.push([x, y, w]); n.data = lines.join("\n"); el.style.left = Math.round(x) + "px"; el.style.top = Math.round(y) + "px"; } } el.style.visibility = ok ? "visible" : "hidden";
    });
  }
  // 「你押的」箭頭：看照片判定的時候整張畫布是黑白的，換成畫布外面的那壹個，才會壹直是金色
  function gold(photo) { actors.forEach((a, p) => { const el = golds[p]; if (!photo || !a.bet) { el.style.visibility = "hidden"; return; } a.mark.visible = false; scene.updateMatrixWorld(); const { x, y, z } = a.mark.getWorldPosition(new Vector3()), [px, py] = put(x, y, z), k = st.h / lens().H; el.style.left = Math.round(px) + "px"; el.style.top = Math.round(py) + "px"; el.style.width = Math.round(0.42 * k) + "px"; el.style.height = Math.round(0.36 * k) + "px"; el.style.visibility = "visible"; }); }
  const tell = s => { const top = (small ? Math.round(eyeTop()) + 2 : 4) + "px"; if (sayEl.style.top !== top) sayEl.style.top = top; if (say.data === s) return; say.data = s; sayEl.style.visibility = s ? "visible" : "hidden"; };

  // ---------- 擺 ----------
  const who = uid => ((v.who || []).find(w => w.uid === uid) || {}).name || "";
  function lay(c, id) { const m = c.d > 0 ? makeCushion(c.key && itemHTML({ kind: "pillow", key: c.key }), who(c.by), () => st.kick()) : makeBanana(); scene.add(m); m.userData.c = c; things.set(id, m); return m; }
  function rest(m) { const c = m.userData.c; m.visible = c.beat == null; if (m.userData.tag) m.userData.tag.visible = !!v.run; m.position.set(c.at == null ? 1.7 + (c.p % 2 * 2 + (c.d > 0 ? 0 : 1)) * (small ? 0.85 : 1.9) : c.at * CELL, 0, laneZ(c.p) - (v.run ? 0.2 : 0)); m.rotation.set(0, 0, 0); m.scale.setScalar(1); }
  function scenery(next, bet) {
    const again = race === next.race && shown != null && next.step === "run"; // 同壹場又多了壹段
    v = next; if (v.L !== L || !!v.wax !== wax) { L = v.L; wax = !!v.wax; if (hall) freeAll(hall); hall = makeHall(L, wax, arts, small, () => { if (mine()) st.kick(); }); if (!tape) { tape = makeTape(); scene.add(tape); } tape.position.x = L * CELL; scene.add(hall); }
    podium.visible = rain.mesh.visible = v.step === "pay";
    if (race !== v.race) { paid = null; things.forEach(m => freeAll(m)); things.clear(); race = v.race; }
    const fresh = [], ids = v.things.map(c => [c.p, c.d, c.key, c.by, c.beat].join()); [...things.keys()].filter(id => !ids.includes(id)).forEach(id => { freeAll(things.get(id)); things.delete(id); });
    v.things.forEach((c, i) => { let m = things.get(ids[i]); if (!m) { m = lay(c, ids[i]); fresh.push(m); } m.userData.c = c; rest(m); });
    const was = again && time; time = v.run ? raceTime(v) : null; if (was && time) time = raceJoin(was, time, shown); actors.forEach((a, p) => { a.bet = a.mark.visible = !!(bet && (bet.bets || []).some(b => b.p === p)); }); gold(false); return fresh;
  }
  const calm = a => { a.size = 1; a.mark.scale.setScalar(1); a.g.visible = true; a.g.position.z = laneZ(actors.indexOf(a)); a.body.rotation.set(0, 0, 0); a.body.scale.set(1, 1, 1); a.body.position.set(0, 0, 0); a.g.position.y = 0; a.wind.visible = false; a.zs.forEach(z => { z.visible = false; }); a.paws.forEach(m => { m.visible = false; }); if (a.cap) a.cap.rest(); };
  // 想睡的：手揉眼睛、頭上飄 Z、身體慢慢歪
  function sleepy(a, t, much = 1) { if (much <= 0) return; a.body.rotation.z += 0.07 * Math.sin(t * 1.6) * much; a.paws.forEach(m => { m.visible = much > 0.5 && (Math.floor(t / 1.4) % 2 ? 1 : -1) === m.userData.s; m.position.set(m.userData.s * (0.15 + 0.03 * Math.sin(t * 9)), K * 0.6 + 0.03 * Math.cos(t * 9), 0.1); }); a.zs.forEach((z, k) => { const u = (t * 0.45 + k * 0.5) % 1; z.visible = much > 0.5; z.position.set(0.3 + 0.22 * u, 0.95 + 0.4 * u, 0.08); z.scale.setScalar(0.6 + 0.6 * u); }); }
  // 還沒跑：站在閘門後面
  function wait(t) { shown = null; actors.forEach((a, p) => { calm(a); at[p] = 0; a.g.position.x = line(p, 1); const f = (v.pepe[p] || {}).form; if (f === 2) sleepy(a, t); else a.body.position.y = (f === 0 ? 0.09 : 0.03) * Math.abs(Math.sin(t * (f === 0 ? 5 : 3) + p)); }); hall.userData.gate(0); tape.userData.cut(0, 2); bits.set(0); }

  // ---------- 跑：第 T 秒長什麼樣 ----------
  function pose(t) { // t：閘門打開以後第幾秒
    actors.forEach((a, p) => {
      calm(a); const x = at[p] = time.x(p, t), sp = t < 0 ? 0 : Math.max(0, time.speed(p, t)), beat = time.beat(p, t), u = t / time.B % 1; const far = 1 - sm(span(t, -2.9, -1.5)); a.g.position.x = t <= 0 ? line(p, far) : mix(-0.08, x * CELL, sm(c01(t / 0.4))); // 多壹格的那隻，閘門開了才衝出去
      const foot = x * Math.PI * 0.75, go = c01(sp / 2); a.body.position.y = 0.13 * go * Math.abs(Math.sin(foot)); a.body.rotation.z = -0.07 * Math.min(1, sp / 3) + 0.05 * go * Math.sin(foot); const press = go * Math.max(0, 1 - Math.abs(Math.sin(foot)) * 3) * 0.12; a.body.scale.set(1 + press, 1 - press, 1);
      if (beat === 4) { a.body.rotation.z -= 0.17 * hop(u); a.wind.visible = true; a.wind.scale.set(0.5 + 0.7 * hop(u), 1, 1); }
      if (beat === 0 && t > 0) { const k = hop(c01(u * 1.25)); a.body.rotation.z -= 0.62 * k; a.body.position.y -= 0.05 * k; a.body.rotation.x = 0.25 * k; }
      if (t < 0 && (v.pepe[p] || {}).form === 2) sleepy(a, t, 1 - c01(t + 1.6)); else if (t < 0) a.body.position.y += 0.05 * Math.abs(Math.sin(t * 6 + p));
      if (a.cap && beat !== 0 && go > 0.2) a.cap.hat.position.y = 2 * go * Math.abs(Math.sin(foot - 0.6));
    });
    things.forEach(m => { const c = m.userData.c; rest(m); const e = time.hits.find(q => q.p === c.p && (c.beat == null ? q.at === c.at && !q.live : q.beat === c.beat) && q.d === c.d); if (e && e.live && t > e.t - FLY) toss(m, e, t); if (!e || t < e.t) return; const a = actors[c.p], u = (t - e.t) / 0.62;
      if (c.d > 0) { m.scale.y = 1 - 0.75 * hop(c01(u * 2.2)); m.scale.x = 1 + 0.25 * hop(c01(u * 2.2)); m.position.z -= 0.12; if (u > 0.2) { const k = c01((u - 0.2) / 0.35); m.scale.setScalar(1 - k); m.visible = k < 1; } if (u < 1) { a.body.position.y += 0.75 * hop(c01(u)); a.body.rotation.z += 0.28 * hop(c01(u)); a.body.scale.set(1 - 0.12 * hop(c01(u)), 1 + 0.14 * hop(c01(u)), 1); } }
      else { const k = c01(u); m.position.x += 1.5 * k; m.position.y = 0.75 * hop(k); m.rotation.y = 10 * k; m.visible = k < 1; if (u < 1.25) { const w = c01(u / 1.25); a.body.rotation.z += 1.15 * hop(w); a.body.position.y += 0.22 * hop(w); } } });
    hall.userData.gate(sm(c01(t / 0.3))); const cut = t - time.win; tape.userData.cut(cut > 0 ? c01(cut / 0.55) : 0, time.lead == null ? 2 : time.lead, cut > 1.1);
  }
  // 跑的時候丟的：從最前面那邊、畫面外飛過來，那壹拍開始剛好碰到
  function toss(m, e, t) {
    const k = c01(1 - (e.t - t) / FLY), x = time.x(e.p, e.t) * CELL + 0.1, z = laneZ(e.p) + 0.12; m.visible = true; if (m.userData.tag) m.userData.tag.visible = false;
    m.position.set(mix(x - 1.2, x, k), mix(0.2, 0.3, k) + 1.7 * hop(k), mix(FRONT + 3.2, z, k)); m.rotation.set(0, 0, e.d > 0 ? 0.35 * Math.sin(k * 9) * (1 - k) : (1 - k) * 6.28); if (t < e.t + 0.5) flying.push([m, e]);
  }
  // 飛過來的東西上面寫是誰丟的；沒有東西在飛就都收起來
  function tossNames() {
    if (!flying.length && !tossed) return; tossed = flying.length; names.forEach(({ el, n }, i) => { const f = flying[i], name = f ? who(f[1].by) : ""; if (!name) { el.style.visibility = "hidden"; return; } const text = wrap(name).join("\n"), { x, y, z } = f[0].position, [px, py] = put(x, y + 0.5, z); if (n.data !== text) n.data = text; el.style.left = Math.round(Math.max(28, Math.min(st.w - 28, px))) + "px"; el.style.top = Math.round(Math.max(30, Math.min(st.h - 2, py))) + "px"; el.style.visibility = "visible"; });
  }
  // 第壹名（most）、最後壹名在哪：前後幾格的平均，鏡頭才不會壹頓壹頓
  const packAt = (t, most) => { let n = 0; for (let k = -3; k <= 1; k++) n += Math.min(L + 1, Math.max(0, (most ? Math.max : Math.min)(...[0, 1, 2, 3, 4].map(p => time.x(p, Math.max(0, t + k * 0.16)))))); return n / 5 * CELL; };
  let tossed = 0; const flying = []; let shown = null; // 現在畫的是第幾秒，沒在跑是 null
  // 名次欄用的：放慢重看、跑完都是原本的名次。同壹格的，照編號排
  function standing() {
    const ids = [0, 1, 2, 3, 4]; if (shown == null || !time) return { at: ids.map(() => 0), home: ids.map(() => false), order: ids };
    const t = Math.max(0, Math.min(shown, time.end)), home = ids.map(p => time.cross[p] != null && t >= time.cross[p]), far = ids.map(p => Math.min(L, time.x(p, t))), order = shown >= time.end ? time.order.slice() : ids.sort((a, b) => home[b] - home[a] || (home[a] ? time.cross[a] - time.cross[b] : far[b] - far[a]) || a - b);
    return { at: far.map(x => Math.floor(x + 0.01)), home, order };
  }
  function draw(T) { shown = T;
    const { end, slow, order, win } = time, back = end + (slow ? SLOW_SEC : 0), one = time.lead; let t = T, photo = false;
    if (slow && T > end && T < back) { const k = (T - end) / SLOW_SEC; t = mix(slow[0], slow[1], Math.min(1, k * 1.25)); if (time.tie && k > 0.58) { t = Math.min(time.cross[order[0]], t); photo = true; } } else if (T >= back) t = end + (T - back);
    flying.length = 0; actors.forEach((a, p) => { a.mark.visible = a.bet && (T < back || p === one); }); pose(t); st.canvas.style.filter = photo ? "grayscale(1) contrast(1.15)" : ""; const seen = slow && T > end ? win : t; follow(packAt(seen, true), packAt(seen, false), T < back ? 0 : slow ? 1 : c01((T - back) / 0.7), 1 - sm(span(T, -2.9, -1.5))); done = T >= back;
    if (T >= back) { const u = T - back, a = actors[one]; actors.forEach((b, p) => { b.g.position.x = mix(b.g.position.x, stop(p) + (p === one ? 1.9 : 0), sm(c01((t - Math.max(end, time.cross[p])) / 0.9))); }); /* 第四、五名還在跑，到了才停 */ a.body.position.y = 0.32 * Math.abs(Math.sin(u * 5)) * (1 - c01((u - 1.6) / 0.8) * 0.8); a.body.rotation.z = 0.1 * Math.sin(u * 10); bits.at(a.g.position.x, laneZ(one)); bits.set(u + 0.01); prize(u); look.x = Math.max(look.x, a.g.position.x - lens().W / 2 + 1); /* 直的框窄：第壹名不能半隻在右邊外面 */ } else { const u = T - win; bits.at(L * CELL, laneZ(one == null ? 2 : one)); bits.set(u > 0 && T < end ? u : 0); }
    if (!stage) tell(T < -2.98 ? "" : T < 0 ? String(Math.ceil(-T)) : T < 0.7 ? "跑！" : time.waits(T) ? "等名次出來" : photo ? (T > back - 0.5 ? `${actors[one].name}贏了壹點點` : "看照片判定") : slow && T > end && T < back ? "放慢再看壹次" : T >= back ? `第壹名　${actors[one].name}` : ""); aim(); tossNames(); gold(photo);
  }
  // ---------- 頒獎：第 u 秒，go 是走上台走到哪（0～1） ----------
  let stage = false; // 台上的時候，跑道的字不寫
  const rainAt = u => (paid && paid.pay ? (now() - paid.pay) / 1000 : u); // 先在台上等的，彩帶從結算那壹刻開始撒
  const since = () => (hold != null ? hold : (now() - paid.at) / 1000);
  // 演完離結算還有幾秒：先走上台等，結算到了接著演（撒彩帶），不重走。wait 是還有幾秒結算，結算了是 null
  function award(u, go, wait = null) {
    const { order, total } = time, { x } = stand(); stage = true; draw(paid && paid.base != null ? paid.base : total); stage = false; tell(wait == null ? "" : wait > 0 ? `${wait} 秒後領獎` : "準備領獎"); bits.set(0); done = true; podium.position.set(x, 0, 0); podium.visible = go > 0.06; podium.userData.rise(sm(c01(go * 1.8)));
    order.forEach((p, i) => { const a = actors[p], [dx, y, z, size] = podium.userData.spots[i], k = sm(c01(go * 1.7 - 0.14 * (4 - i))), { x: x0, z: z0 } = a.g.position; calm(a); a.size = mix(1, i > 2 && small ? 0.05 : size, k); a.mark.scale.setScalar(1 / a.size); a.g.visible = i < 3 || !small || k < 1; a.g.position.set(mix(x0, x + dx, k), y * sm(c01(k * 1.6)) + 0.5 * hop(k), mix(z0, z, k)); a.mark.visible = a.bet;
      const t = Math.max(0, u - (paid && paid.walk ? 1.3 : 0)), calmer = wait != null ? 0.6 : c01((RAIN - rainAt(u)) / 1.2); if (i < 3 && go >= 1 && calmer > 0) { a.body.position.y = (i ? 0.06 : 0.16) * Math.abs(Math.sin(t * 5 + i)) * calmer; a.body.rotation.z = (i ? 0.03 : 0.07) * Math.sin(t * 5 + i) * calmer; } });
    prize(9); look.pay = sm(c01(go)); look.far = 0; look.x = mix(look.x, cached("pay", payLens).x, look.pay); rain.at(x); rain.set(wait != null ? 0 : Math.max(0, rainAt(u) - (paid && paid.walk && !paid.pay ? 0.7 : 0)), stillMotion());
  }
  // 丟抱枕給第壹名的人：牠抱著那個抱枕
  function prize(u) { const hug = [...things.values()].filter(m => m.userData.c.d > 0 && m.userData.c.p === time.order[0]).pop(); things.forEach(m => { const c = m.userData.c; if (c.d < 0 || c.p !== time.order[0]) return; if (m !== hug) { m.visible = false; return; } const a = actors[c.p], k = c01(u / 0.3); m.visible = true; m.scale.setScalar(0.72 * k * (a.size > 1 ? a.size * 0.76 : 1)); m.position.set(a.g.position.x, a.g.position.y + 0.04 + a.body.position.y, a.g.position.z + 0.24 * a.size); }); }
  // 聲音：跨過那壹刻才響；中途進來的，前面的不補
  function hear(T) {
    const was = heard; heard = T; if (T - was > 0.6 || T < was) return; const pass = t => was < t && t <= T; [3, 2, 1].forEach(n => { if (pass(-n + 0.001)) snd("raceTick", n); }); if (pass(0.001)) snd("raceGate"); if (pass(time.win)) snd("raceTape");
    if (T < time.end) { time.hits.forEach(e => { if (pass(e.t)) snd(e.d > 0 ? "raceSoft" : "raceSlip"); }); time.trips.forEach(e => { if (pass(e.t + 0.12) && !(time.cross[e.p] < e.t)) snd("raceTrip"); }); if (T > 0) { const n = Math.floor(T / time.B * 4); if (n !== Math.floor(was / time.B * 4)) snd("raceHop", n % 4); } }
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
  function free() { if (gone) return; const had = st.view === view; gone = true; turn++; eye.disconnect(); host.classList.remove("gl"); out.remove(); st.canvas.style.filter = ""; if (had) { st.stopJobs(); st.view = null; st.onLost = null; st.canvas.remove(); } actors.forEach(a => a.free()); things.forEach(m => freeAll(m)); [hall, tape, bits.mesh, podium, rain.mesh].forEach(o => o && freeAll(o)); [zTex, windTex].forEach(t => t.dispose()); sun.dispose(); }
  st.stopJobs(); st.view = view; st.onLost = free; host.prepend(st.canvas, out); host.classList.add("gl"); eye.observe(host); fit(); if (st.ren.compileAsync) st.ren.compileAsync(podium, cam, scene).catch(() => {}); // 頒獎台先編好，跑完走上去才不會卡
  const api = { set, play, standing, free, canvas: st.canvas, spot: p => { const { x, y, z } = actors[p].g.position; return put(x, y + 1.1 * actors[p].size, z); }, peek: () => ({ t: shown, step: v && v.step, body: actors.flatMap(a => [a.g.position.x, a.g.position.y, a.body.position.y, a.body.rotation.z]), at: at.slice(), high: 0.9 * lens().big * st.h / lens().H, ends: [put(actors[0].g.position.x - 0.4, 0, laneZ(0))[0], put(L * CELL + 0.6, 0, laneZ(4))[0]], wall: put(look.x, 0, laneZ(0) - 1.05)[1], wide: look.W, things: [...things.values()].filter(m => m.visible).length, say: say.data, calls: st.ren.info.render && st.ren.info.render.calls, arts: arts.length }) };
  if (import.meta.env && import.meta.env.DEV) window.__race3d = api; // 量卡不卡用（tools/dev/perf_race.cjs）
  return api;
}
