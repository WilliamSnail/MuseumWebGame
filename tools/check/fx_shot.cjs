// 立體動畫的照片：每一種照幾個時間點，看有沒有演、演完有沒有收乾淨、有沒有出錯（12-24）。three.js 的演出（web/src/fx/*_3d.js）改了就跑。
// 用法：npm run cloud -- ui --screens 立體動畫 --photos 照片資料夾（在 GitHub 上跑，不佔這台）；只跑幾種：--screens 立體動畫:展廳亮燈
//       本機：node tools/check/fx_shot.cjs [--only 展廳亮燈] [--url http://localhost:5173] [--out 照片資料夾]
// 沒有顯示卡的機器遊戲會自動不演：這裡假裝有，再讓時間一格一格走，慢的機器照到的時間點也一樣。所以速度不能用這支量，要在有顯示卡的電腦上量
// 全部照會排隊（heavy.cjs）
// 加一種：CASES 加一行
const fs = require("fs"), path = require("path"), ROOT = path.join(__dirname, "..", "..");
const PC = ["電腦", 1366, 650, 0], BIG = ["大電腦", 1707, 850, 0], PH = ["手機", 375, 740, 1], SMALL = ["小手機", 360, 640, 1];
const SHARED = `/@fs/${path.join(__dirname, "..", "..").replace(/\\/g, "/")}/shared/`; // 不從瀏覽器的載入紀錄找：只記前 250 個檔，有時候找不到（12-24）
const SEAL = "import('/src/panels/sign_seal.js').then(m=>m.sealSoon()).then(x=>!!x)"; // 印章要先載好才會演
const LOOKED = `(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms)),C=await import('/src/core/ui_core.js'),b=()=>[...document.querySelectorAll('button')].find(x=>x.textContent.includes('常設展')&&!x.closest('.exhibit'));b().click();await W(900);document.querySelectorAll('.exhibit:not(.locked)[data-pic^="ex:"]').forEach(e=>{C.P.seen[e.dataset.pic.slice(3)]=1});C.go('lobby',{},{action:false});await W(700);C.go('gallery',{},{action:false});await W(900);b().click();await W(1200);return document.querySelectorAll('.exhibit:not(.locked) .frame:not(.covered) svg').length})()`; // 畫要看過才沒有布蓋著：常設展的當作都看過
// 下注框：打 1.48 億（有逗號）、全下 1000 萬，整個數字都要看得到
const BET = "document.querySelector('#casBet')", WHOLE = `(${BET}.value.length>7&&${BET}.scrollWidth<=${BET}.clientWidth)`;
const BIGBET = `(${BET}.value='148000000',${BET}.dispatchEvent(new Event('input',{bubbles:true})),${BET}.dispatchEvent(new Event('blur')),(()=>{if(${BET}.value!=='148,000,000')throw new Error('離開下注框沒有加逗號：'+${BET}.value);if(!${WHOLE})throw new Error('下注框放不下 1.48 億')})(),1)`;
// 怪畫的規矩：剛好 40 只有眼睛、不演；39 會自己演（裝置設了減少動態也一樣）；演到一半離開再回來是乾淨的。把間隔縮短，讓排程真的自己跑
const ODD_RULE = `(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms)),C=await import('/src/core/ui_core.js'),N=(await import('${SHARED}core/config.js')).NUM,gap=N.sanFx.gap.map(g=>[...g]);let odd=0,eyes=0;
const mo=new MutationObserver(l=>l.forEach(m=>m.addedNodes.forEach(n=>{if(n.classList){odd+=n.classList.contains('sf-odd');eyes+=n.classList.contains('sf-eyes')}})));mo.observe(document.body,{childList:true,subtree:true});N.sanFx.gap.forEach(g=>g.fill(0.3));
C.ADDONS.sanFx(64,false);C.ADDONS.sanFx(40,false);await W(7000);const calm=odd===0&&eyes>=5,n=eyes;C.ADDONS.sanFx(39,false);for(let i=0;i<200&&!document.querySelector('.sf-odd canvas');i++)await W(50);const came=odd>0;
C.go('lobby',{},{action:false});C.ADDONS.sanFx(64,false);await W(900);const left=!document.querySelector('.sf-odd,.gl-over');C.go('gallery',{},{action:false});await W(1500);const back=!document.querySelector('.sf-odd,.gl-over');
mo.disconnect();N.sanFx.gap.forEach((g,i)=>g.splice(0,2,...gap[i]));const ok=calm&&came&&left&&back;if(!ok)throw new Error('怪畫的規矩：'+JSON.stringify({calm,眼睛:n,came,left,back}));return true})()`;
const MAKEUP = SEAL + ".then(async()=>{const S=await import('" + SHARED + "story/state.js'),C=await import('/src/core/ui_core.js');S.storyState(C.P).stamps=9;document.querySelector('.sg-dmk').closest('.sg-day').click();return 1})"; // 放幾枚週章，點壹天沒簽到的
// 換帽子：在圖鑑的視窗真的挑壹頂、按「換上去」。先等立體的檔載好
const HATS = "import('/src/panels/hatswap_3d.js').then(()=>1)", WEAR = n => `(()=>{const t=[...document.querySelectorAll('.hatswap-t')].find(b=>b.textContent.includes('${n}'));if(!t)throw new Error('手上沒有 ${n}：'+[...document.querySelectorAll('.hatswap-t')].map(b=>b.textContent).join('、'));t.click();document.querySelector('.hatswap-go').click();return 1})()`, WORE = "!document.querySelector('.hatswap,.got-fly')";
// { 名字: { url 網址後段, sizes, at 照哪幾個毫秒, ready 等到這個才開始, begin 按下去（沒寫就是自己會演）, on 看到哪個畫布就開始照（牌桌是一直在的 .gl-table，沒寫是 .gl-over）, after 演完要對的 } }
const CASES = {
  展廳亮燈: { url: "mock&notice#hall:light", sizes: [PC, PH, SMALL, BIG], at: [250, 750, 1250, 1750, 2100], after: "!!document.querySelector('.xh-flag.on')" },
  // 賽馬有人喊到衝一下：#race3d:dash（一隻）、:dash2（兩隻一起）後面加秒數就停在那一秒
  ...Object.fromEntries([["賽馬衝起步", "dash:4.65"], ["賽馬衝快完", "dash:5.2"], ["賽馬兩隻衝", "dash2:6.4"]].map(([k, at]) => [k, { url: "mock#race3d:" + at, sizes: [PC, SMALL], ready: "!!window.__race&&window.__race.peek().t!=null", begin: "1", still: true }])),
  // 立體佩佩：五隻站著、抱枕、跟紙板比；跑和六個動作；手機的賽道上往上跑、往下跑各十張
  立體佩佩: { url: "mock&act=stand&t=0.3&high=22#pepe3d:five", sizes: [PC], ready: "!!window.__pepe", begin: "1", still: true,
    more: [["站側", "mock&act=stand&t=0.3&high=22&yaw=60#pepe3d:five"], ["抱枕", "mock&act=hug&t=0.3&high=30&yaw=25#pepe3d:five"], ["紙板", "mock&act=stand&t=0.3&high=22&paper#pepe3d:five"]] },
  立體佩佩動作: { url: "mock&act=run&t=0&high=38&yaw=35#pepe3d:five", sizes: [PC], ready: "!!window.__pepe", begin: "1", still: true,
    more: [0.1, 0.2, 0.3].map(t => ["跑" + t, `mock&act=run&t=${t}&high=38&yaw=35#pepe3d:five`]).concat([0.1, 0.4, 0.7].flatMap(t => [["動作" + t, `mock&t=${t}#pepe3d:acts`], ["另六個" + t, `mock&t=${t}#pepe3d:acts2`]])) },
  ...Object.fromEntries([["立體佩佩往上", 91.6], ["立體佩佩往下", 22], ["立體佩佩彎", 42.2]].map(([k, from]) => [k, { url: `mock&sky=day&seed=7&len=105#race3d:at:${from}`, sizes: [SMALL], ready: "!!window.__race", begin: "1", still: true, more: Array.from({ length: 9 }, (_, i) => [String(i + 1), `mock&sky=day&seed=7&len=105#race3d:at:${(from + (i + 1) * 0.4).toFixed(1)}`]) }])),
  立體佩佩頒獎: { url: "mock&sky=day#race3d:pay:9", sizes: [PC, SMALL], ready: "!!window.__race", begin: "1", still: true },
  // 賽馬展廳，白天、晚上：三條賽道的過橋、橋下、上坡、往上跑、衝線，加看馬和頒獎台
  ...Object.fromEntries([["賽馬展廳白天", "day"], ["賽馬展廳晚上", "night"]].map(([k, sky]) => [k, { url: `mock&sky=${sky}#race3d:cheer`, sizes: [PC, SMALL], ready: "!!window.__race", begin: "1", still: true,
    more: [[4, 71, "0,14,30,46,53"], [7, 105, "25,33,50,103"], [11, 58, "9,22,28,34"]].flatMap(([seed, len, at]) => at.split(",").map(n => [`${seed}號_${n}`, `mock&sky=${sky}&seed=${seed}&len=${len}#race3d:at:${n}`])).concat([["頒獎", `mock&sky=${sky}#race3d:pay:9`]]) }])),
  // 隨機賽道的上坡、轉彎、橋下，配最長的那行字：看有沒有蓋到佩佩
  ...Object.fromEntries([["賽馬字上坡", 20], ["賽馬字轉彎", 25], ["賽馬字橋下", 74]].map(([k, at]) => [k, { url: "mock&dash#race3d:at:" + at, sizes: [PC, BIG, SMALL], ready: "!!window.__race&&window.__race.peek().t!=null", begin: "1", still: true }])),
  換上帽子: { url: "mock&notice#codex:hats:open", sizes: [PC, PH, SMALL], at: [120, 260, 400, 520, 620, 700, 860, 1150, 1290, 1350], ready: "!!document.querySelector('.hatswap-t')", load: HATS, begin: WEAR("巫師帽"), after: WORE },
  拿下帽子: { url: "mock&notice#codex:hats:open", sizes: [PC, PH], at: [200, 320, 420, 600], ready: "!!document.querySelector('.hatswap-t')", load: HATS, begin: WEAR("不戴帽子"), after: WORE },
  圖書館翻頁: { url: "mock#book", sizes: [PC, PH], at: [150, 300, 450], ready: "!!document.querySelector('.book .book-arrow.next')", begin: "document.querySelector('.book-arrow.next').click()", after: "/^2/.test(document.querySelector('.page-n').textContent)" },
  簽到蓋章: { url: "mock#signin", sizes: [PC, PH, SMALL], at: [120, 220, 300, 420, 600, 800], ready: "!!document.querySelector('.sg-sign')", load: SEAL, begin: "document.querySelector('.sg-sign').click()", after: "!!document.querySelector('.sg-stamp')&&document.querySelector('.sg-stamp').style.visibility!=='hidden'" },
  補簽蓋章: { url: "mock#calendar", sizes: [PC, PH], at: [220, 300, 600], ready: "!!document.querySelector('.sg-dmk')", load: MAKEUP, begin: "[...document.querySelectorAll('.sg-makeup button')][0].click()", after: "!!document.querySelector('.sg-day.sel .sg-dm')&&document.querySelector('.sg-day.sel .sg-dm').style.visibility!=='hidden'" },
  下注籌碼: { url: "mock#casino", sizes: [PC, PH], at: [120, 260, 380, 460, 560, 900], on: ".gl-table", ready: "!!document.querySelector('.gl .blackjack-chip.c1:not([disabled])')", begin: "document.querySelector('.blackjack-chip.c1').click()", after: "!!document.querySelector('.blackjack-disc')" },
  德州下注: { url: "mock&holdem=play#casino:德州", sizes: [PC, PH], at: [160, 320, 460, 640, 1000], on: ".gl-table", ready: "!!document.querySelector('.gl.seats')&&[...document.querySelectorAll('.seats-rail button')].some(b=>/^加注/.test(b.textContent)&&!b.disabled)", begin: "[...document.querySelectorAll('.seats-rail button')].find(b=>/^加注/.test(b.textContent)).click()", after: "!!document.querySelector('.me .blackjack-disc')" },
  全下籌碼: { url: "mock#casino", sizes: [PC, PH, SMALL], load: BIGBET, at: [160, 320, 460, 640, 1200], on: ".gl-table", ready: "!!document.querySelector('.gl .blackjack-chip.c1:not([disabled])')", begin: "[...document.querySelectorAll('.blackjack-chip')].find(b=>b.textContent==='全下').click()", after: "document.querySelectorAll('.blackjack-disc').length>1&&" + WHOLE },
  全下信封: { url: "mock&holdem=play&god&foe=allin#casino:德州", sizes: [PC, SMALL], at: [1500, 1900, 2300, 2700, 3100, 3500, 3900, 4300], ready: "!!document.querySelector('.hdi-item.choco')", load: "import('/src/rooms/casino/holdem_act_3d.js').then(async m=>{await m.ready('choco');await m.ready('letter');document.querySelector('.hdi-item.choco').click()}).then(()=>new Promise(r=>setTimeout(r,600))).then(()=>1)", begin: "document.querySelector('.hdi-go .btn.primary').click()" }, // 我先吃巧克力，接著老K 全下
  // 道具小卡（靜態）：手機要整張看得到
  ...Object.fromEntries([["德州小卡等人", "wait"], ["德州小卡別人回合", "other"], ["德州小卡輪到我", "play"], ["德州小卡結果", "over"]].map(([k, m]) => [k, { url: "mock&god&holdem=" + m + "#casino:德州", sizes: [PH, SMALL, ["長手機", 412, 915, 1], PC, BIG], ready: "!!document.querySelector('.hdi-item.west')", load: "(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms));document.querySelector('.hdi-item.west').click();await W(900);return 1})()", begin: "1", still: true, always: true }])),
  看手錶: { url: "mock&holdem=play&god&wear=gear#casino:德州", sizes: [PC, SMALL], at: [250, 500, 900, 1300, 1600, 2000], ready: "!!document.querySelector('.hdi-item.ring')", load: "import('/src/rooms/casino/holdem_act_3d.js').then(async m=>{await m.ready('ring-gear');document.querySelector('.hdi-item.ring').click()}).then(()=>new Promise(r=>setTimeout(r,600))).then(()=>1)", begin: "document.querySelector('.hdi-go .btn.primary').click()", always: true },
  轉款式戒指: { url: "mock&holdem=play&god&wear=black#casino:德州", sizes: [PC, SMALL], at: [250, 500, 900, 1300, 1600, 2000], ready: "!!document.querySelector('.hdi-item.ring')", load: "import('/src/rooms/casino/holdem_act_3d.js').then(async m=>{await m.ready('ring-black');document.querySelector('.hdi-item.ring').click()}).then(()=>new Promise(r=>setTimeout(r,600))).then(()=>1)", begin: "document.querySelector('.hdi-go .btn.primary').click()", always: true },
  // 名牌上的戒指、手錶（靜態）
  ...Object.fromEntries([["德州名牌戴錶打牌", "play"], ["德州名牌戴錶結果", "over"]].map(([k, m]) => [k, { url: "mock&god&worn&holdem=" + m + "#casino:德州", sizes: [SMALL, ["筆電", 1366, 650, 1], PC], ready: "!!document.querySelector('.hd-worn img')", load: "new Promise(r=>setTimeout(r,1500))", begin: "1", still: true, always: true }])),
  // 開桌畫面（靜態）
  ...Object.fromEntries([["德州開桌沒人", "none"], ["德州開桌三桌", "three"]].map(([k, t]) => [k, { url: "mock&holdem=open&tables=" + t + "#casino:德州", sizes: [PH, SMALL, ["長手機", 412, 915, 1], PC], ready: "!!document.querySelector('.hdi-ed')", load: "new Promise(r=>setTimeout(r,800))", begin: "1", still: true, always: true }])),
  ...Object.fromEntries([["收音機自己", ".at-me", true], ["收音機別人", "[data-uid=\"u-kk\"]", false]].map(([n, who, mine]) => [n, { url: "mock&holdem=play&god#casino:德州", sizes: [PC, SMALL], at: [300, 600, 900, 1200, 1800], ready: "!!document.querySelector('.hdi-item.ring')", load: "import('/src/rooms/casino/holdem_act_3d.js').then(async m=>{await m.ready('radio');window.__act=m;return 1})", begin: `(()=>{const s=document.querySelector('.nb-surface');window.__act.playItem(s,{k:'radio',from:s.querySelector('.seats-seat${who}'),mine:${mine}});return 1})()`, always: true }])),
  德州名牌徽章22: { url: "mock&god&worn&holdem=over#casino:德州", sizes: [SMALL], ready: "!!document.querySelector('.hd-worn img')", load: "(()=>{const s=document.createElement('style');s.textContent='.hd-worn.hd-worn{--w:22px}';document.head.append(s)})(),new Promise(r=>setTimeout(r,1500))", begin: "1", still: true, always: true },
  // 道具擺在桌上（靜態）：先看放不放得下
  ...Object.fromEntries((() => {
    const PH360 = SMALL, LAP = ["筆電", 1366, 650, 1], Q = s => "document.querySelector('" + s + "')";
    // 收音機還沒開（分支另外做）：拿巧克力那格複製壹個，只看放不放得下
    const radio = "{const c=" + Q(".hdi-item.choco") + ",r=c.cloneNode(true);r.className='hdi-item radio';r.querySelector('img').src=r.querySelector('img').src.replace('desk-choco','desk-radio');r.querySelector('b').textContent=innerWidth<=1500?'音樂':'收音機';r.querySelector('em')?.remove();c.before(r);}";
    const out = "{const w=" + Q(".hdi-item.west") + ";w.classList.add('off','out');w.querySelector('em').textContent='用完';}";
    return [["德州桌上道具", "play&watch=gear&worn", ""], ["德州桌上道具看錶", "play&watch=gear&worn", Q(".hdi-watch") + ".click();"], ["德州桌上道具八樣", "play", radio], ["德州桌上道具六樣", "play", Q(".hdi-item.ink") + ".remove();" + Q(".hdi-item.swap") + ".remove();"], ["德州桌上道具用完", "play", out], ["德州桌上道具等別人", "other", ""], ["德州桌上道具結果", "over&watch=gear&worn", ""], ["德州桌上道具拿起來", "play", Q(".hdi-item.ring") + ".click();"]]
      .map(([k, m, tap]) => [k, { url: "mock&holdem=" + m.replace(/^(\w+)/, "$1&god&ink&edit") + "#casino:德州", sizes: [LAP, PH360, ["長手機", 412, 915, 1], PC], ready: "!!" + Q(".hdi-item img"), load: "(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms));await W(600);" + tap + "await W(900);return 1})()", begin: "1", still: true, always: true }]);
  })()),
  打牌拿到傳統版: { url: "mock&holdem=over&got=choco,west#casino:德州", sizes: [SMALL], at: [300, 700, 1200], on: ".hdi-got", always: true },
  ...Object.fromEntries([["德州小卡等人", "wait"], ["德州小卡別人回合", "other"], ["德州小卡輪到我", "play"], ["德州小卡結果", "over"]].map(([k, m]) => [k, { url: "mock&god&holdem=" + m + "#casino:德州", sizes: [PH, SMALL, ["長手機", 412, 915, 1], PC, BIG], ready: "!!document.querySelector('.hdi-item.west')", load: "(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms));document.querySelector('.hdi-item.west').click();await W(900);return 1})()", begin: "1", still: true }])),
  看手錶: { url: "mock&holdem=play&god&wear=gear#casino:德州", sizes: [PC, SMALL], at: [250, 500, 900, 1300, 1600, 2000], ready: "!!document.querySelector('.hdi-item.ring')", load: "import('/src/rooms/casino/holdem_act_3d.js').then(async m=>{await m.ready('ring-gear');document.querySelector('.hdi-item.ring').click()}).then(()=>new Promise(r=>setTimeout(r,600))).then(()=>1)", begin: "document.querySelector('.hdi-go .btn.primary').click()" },
  轉款式戒指: { url: "mock&holdem=play&god&wear=black#casino:德州", sizes: [PC, SMALL], at: [250, 500, 900, 1300, 1600, 2000], ready: "!!document.querySelector('.hdi-item.ring')", load: "import('/src/rooms/casino/holdem_act_3d.js').then(async m=>{await m.ready('ring-black');document.querySelector('.hdi-item.ring').click()}).then(()=>new Promise(r=>setTimeout(r,600))).then(()=>1)", begin: "document.querySelector('.hdi-go .btn.primary').click()" },
  // 開桌畫面（靜態）
  ...Object.fromEntries([["德州開桌沒人", "none"], ["德州開桌三桌", "three"]].map(([k, t]) => [k, { url: "mock&holdem=open&tables=" + t + "#casino:德州", sizes: [PH, SMALL, ["長手機", 412, 915, 1], PC], ready: "!!document.querySelector('.hdi-ed')", load: "new Promise(r=>setTimeout(r,800))", begin: "1", still: true }])),
  ...Object.fromEntries([["收音機自己", ".at-me", true], ["收音機別人", "[data-uid=\"u-kk\"]", false]].map(([n, who, mine]) => [n, { url: "mock&holdem=play&god#casino:德州", sizes: [PC, SMALL], at: [300, 600, 900, 1200, 1800], ready: "!!document.querySelector('.hdi-item.ring')", load: "import('/src/rooms/casino/holdem_act_3d.js').then(async m=>{await m.ready('radio');window.__act=m;return 1})", begin: `(()=>{const s=document.querySelector('.nb-surface');window.__act.playItem(s,{k:'radio',from:s.querySelector('.seats-seat${who}'),mine:${mine}});return 1})()` }])),
  打牌拿到傳統版: { url: "mock&holdem=over&got=choco,west#casino:德州", sizes: [SMALL], at: [300, 700, 1200], on: ".hdi-got" },
  怪畫水波: { url: "mock#gallery", sizes: [PC, PH], at: [500, 1000, 1700, 2600, 3800], ready: "!!document.querySelector('.exhibit')", load: LOOKED, begin: "import('/src/fx/ui_sanfx.js').then(x=>x.sanFxNow('water')),1", after: ODD_RULE },
  怪畫溶解: { url: "mock#gallery", sizes: [PC, PH], at: [900, 1600, 2400, 3300, 4400], ready: "!!document.querySelector('.exhibit')", load: LOOKED, begin: "import('/src/fx/ui_sanfx.js').then(x=>x.sanFxNow('melt')),1", after: "!document.querySelector('.sf-odd')" },
};
module.exports = { CASES };
if (require.main !== module) return;

const U = require("./ui_check.cjs"), sleep = ms => new Promise(r => setTimeout(r, ms)), arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; }, out = arg("--out", path.join(ROOT, ".claude/立體動畫")), only = arg("--only", ""); fs.mkdirSync(out, { recursive: true });
if (!only) { const h = require("../dev/heavy.cjs"); h.low(); h.waitTurn("立體動畫照相"); }
let bad = 0; const say = (ok, t) => { if (!ok) bad++; console.log((ok ? "✓ " : "✗ ") + t); };
const HOOK = `(()=>{window.__errs=[];addEventListener('error',e=>{if(!/^ResizeObserver loop/.test(e.message))__errs.push(e.message)});addEventListener('unhandledrejection',e=>__errs.push('沒接住 '+(e.reason&&e.reason.message||e.reason)));
const P=WebGL2RenderingContext.prototype,g=P.getParameter;P.getParameter=function(k){return k===37446||k===7937?'測試用的顯示卡':g.call(this,k)};
const now=performance.now.bind(performance),raf=requestAnimationFrame.bind(window),st=setTimeout.bind(window);let hold=0,q=[],late=[],off=0,arm='',id=0;const v=()=>hold||now()+off;window.__st=st;
performance.now=v;window.requestAnimationFrame=f=>{const n=++id+1e6;q.push([n,f]);if(!hold)raf(flush);return n};const cancel=cancelAnimationFrame.bind(window);window.cancelAnimationFrame=n=>{q=q.filter(x=>x[0]!==n);cancel(n)};
function flush(){if(arm&&document.querySelector(arm)){arm='';hold=v();return}if(!hold)run()}function run(){const l=q;q=[];const t=v();for(const[,f]of l)try{f(t)}catch(e){__errs.push(String(e.message||e))}}
window.setTimeout=(f,ms=0,...a)=>{const at=v()+ms;return st(()=>{if(hold&&hold<at)late.push([at,()=>f(...a)]);else typeof f==='function'&&f(...a)},ms)};
window.__fx={arm(on='.gl-over'){arm=on},held:()=>!!hold,step(ms){const end=hold+ms;while(hold<end-0.5){hold=Math.min(end,hold+40);const l=late.filter(x=>x[0]<=hold);late=late.filter(x=>x[0]>hold);l.forEach(x=>x[1]());run()}},go(){off=hold-now();hold=0;late.forEach(x=>st(x[1],Math.max(0,x[0]-v())));late=[];raf(flush)}};})()`;
(async () => {
  const want = only ? only.split(",") : Object.keys(CASES), no = want.filter(k => !CASES[k]); if (no.length) throw new Error(`沒有這一種：${no.join("、")}（有：${Object.keys(CASES).join("、")}）`);
  const srv = arg("--url") ? { url: arg("--url") } : await U.startServer(await U.freePort()), B = await U.openBrowser(false, ["--enable-unsafe-swiftshader"]), E = c => B.evaluate(c);
  try {
    await B.send("Page.addScriptToEvaluateOnNewDocument", { source: HOOK });
    const motion = x => B.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: x }] }), until = async (js, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (await E(js).catch(() => false)) return true; await sleep(60); } return false; };
    const pic = async n => { const r = await B.send("Page.captureScreenshot", { format: "jpeg", quality: 88 }); fs.writeFileSync(path.join(out, n + ".jpg"), Buffer.from((r.result || r).data, "base64")); };
    const open = async c => { const at = "f=" + Date.now(); await B.send("Page.navigate", { url: "about:blank" }); await sleep(80); await B.send("Page.navigate", { url: `${srv.url}/?${at}&${c.url}` }); await until(`location.search.includes("${at}")&&!!window.__fx&&!!document.body`, 20000); await E("document.body.classList.add('orient-skip');1"); };
    for (const k of want) {
      const c = CASES[k]; await motion("reduce"); // 裝置設了「減少動態」也要照演、演得完（12-27）
      for (const [n, w, h, ph] of c.sizes) {
        await B.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: ph ? 2 : 1, mobile: !!ph }); const t0 = Date.now(), tag = `${k}_${n}`;
        await open(c); if (!c.begin) await E(`__fx.arm(${c.on ? `'${c.on}'` : ""});1`);
        if (c.begin) { if (!(await until(c.ready, 30000))) { say(false, tag + "：畫面沒有出來"); await pic(tag + "_沒出來"); continue; } await sleep(3500); if (c.load) await E(c.load); await pic(tag + "_0之前"); await E(`__fx.arm(${c.on ? `'${c.on}'` : ""});${c.begin};1`); }
        if (c.still) { await pic(tag); for (const [name, url] of c.more || []) { await open({ url }); say(await until(c.ready, 30000), `${tag}_${name}：有畫出來`); await sleep(3500); await pic(`${tag}_${name}`); } const e = await E("__errs.join('｜')"); say(!e, `${tag}：沒有出錯 ${e}`); continue; } // 本來就停著的，照一張就好
        if (!(await until("__fx.held()", 40000))) { say(false, `${tag}：沒有演 ${await E("__errs.join('｜')")}`); await pic(tag + "_沒演"); continue; }
        let at = 0; for (const ms of c.at) { await E(`__fx.step(${ms - at});1`); at = ms; await sleep(60); await pic(`${tag}_${ms}`); }
        for (let i = 0; i < 25 && await E("!!document.querySelector('.gl-over')"); i++) await E("__fx.step(200);1");
        await E("__fx.go();1"); await sleep(900); await pic(tag + "_完"); const errs = await E("__errs.join('｜')");
        say(!(await E("!!document.querySelector('.gl-over,.got-fly')")), tag + "：演完收乾淨"); if (c.after) say(await E(c.after), tag + "：演完的樣子對"); say(!errs, `${tag}：沒有出錯 ${errs}`); console.log(`  ${Math.round((Date.now() - t0) / 1000)} 秒`);
      }
    }
  } finally { B.close(); if (srv.proc) srv.proc.kill(); }
  console.log(bad ? `有 ${bad} 件不對` : "都對"); process.exit(bad ? 1 : 0);
})().catch(e => { console.error("✗ " + e.stack); process.exit(1); });
