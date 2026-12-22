// 找現成的素材（翊文 12-22：「素材索引都有做好嗎」「讓以後可以快速查找」）。
// 用法：npm run asset -- 傘              搜看得到的東西（好幾個詞＝都要有：npm run asset -- 金 四角）
//       npm run asset -- --page          做一頁看得到圖的圖庫：.claude/素材圖庫.html（打字就篩、點圖複製網址；不進 git）
// 關鍵字在 docs/素材/素材關鍵字.json；說明、用途在 素材標註.json。兩份都由 gen_index.cjs --check 檢查有沒有漏（npm test 會擋）。
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..");
const { list } = require("./gen_index.cjs");
const short = r => r.rel.replace(/^web\/public\//, "");

// 關鍵字對到的排前面，只有說明或用途對到的排後面；每個詞都要有
function search(rows, words) {
  const ws = words.map(w => w.toLowerCase()).filter(Boolean);
  return rows.map(r => {
    const a = `${r.kw} ${short(r)}`.toLowerCase(), b = `${a} ${r.cat} ${r.what} ${r.use}`.toLowerCase();
    if (!ws.length || !ws.every(w => b.includes(w))) return null;
    return { r, s: ws.filter(w => r.kw.toLowerCase().split(/[\s：]+/).includes(w)).length * 3 + ws.filter(w => a.includes(w)).length };
  }).filter(Boolean).sort((x, y) => y.s - x.s).map(x => x.r);
}
function page(rows) {
  const data = rows.map(r => ({ p: short(r), d: r.dim, c: r.cat, k: r.kw, w: r.what, u: r.use, s: r.used }));
  return `<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>素材圖庫</title><style>
*{box-sizing:border-box}body{margin:0;background:#241c1b;color:#f3e6c8;font:15px/1.5 "Microsoft JhengHei",sans-serif}header{position:sticky;top:0;z-index:2;background:#1a1416;padding:12px 16px;border-bottom:1px solid #6b5230;display:flex;flex-wrap:wrap;gap:8px;align-items:center}
input{flex:1 1 260px;min-height:44px;font-size:17px;padding:0 14px;border-radius:8px;border:1px solid #b8944f;background:#fff8e6;color:#2a1a0c}select,button{min-height:44px;padding:0 12px;border-radius:8px;border:1px solid #6b5230;background:#33281f;color:inherit;font:inherit;cursor:pointer}
main{display:grid;grid-template-columns:repeat(auto-fill,minmax(168px,1fr));gap:10px;padding:14px 16px}.a{display:flex;flex-direction:column;gap:4px;padding:8px;text-align:left;min-height:0}.a:hover{border-color:#ffd98a}.a span{height:110px;display:grid;place-items:center;border-radius:6px;background:var(--bg,#4a4a55)}.a img{max-width:100%;max-height:104px}
.a b{font-size:13px;color:#ffe1a0;word-break:break-all}.a small{font-size:12px;color:#d8c59a}.a.ok{border-color:#9fd8a8}</style></head><body>
<header><input id="q" autofocus placeholder="找什麼？例如：傘、木框 四角、燈"><select id="c"><option value="">全部分類</option></select><button id="bg">換底色</button><span id="n"></span></header><main id="m"></main><script>
const D=${JSON.stringify(data).split("<").join("\\u003c")},$=i=>document.getElementById(i),B=["#4a4a55","#f4ead2","#120d0c"];let bi=0;
[...new Set(D.map(x=>x.c))].forEach(c=>$("c").add(new Option(c,c)));
const el=(t,p,...k)=>{const e=Object.assign(document.createElement(t),p);e.append(...k);return e};
function draw(){const w=$("q").value.toLowerCase().split(/\\s+/).filter(Boolean),c=$("c").value,L=D.filter(x=>(!c||x.c===c)&&w.every(q=>(x.p+" "+x.k+" "+x.c+" "+x.w+" "+x.u).toLowerCase().includes(q)));$("n").textContent=L.length+" 張";
$("m").replaceChildren(...L.map(x=>{const b=el("button",{className:"a",title:x.w+"\\n可以用在："+x.u+"\\n現在用在："+(x.s||"還沒接")},el("span",{},el("img",{src:"../web/public/"+x.p,loading:"lazy",alt:""})),el("b",{textContent:x.p}),el("small",{textContent:x.d+"・"+x.k}));
b.onclick=()=>{const t=document.createElement("textarea");t.value="/"+x.p;document.body.append(t);t.select();document.execCommand("copy");t.remove();b.classList.add("ok");$("n").textContent="複製了 /"+x.p};return b}))}
$("q").oninput=draw;$("c").onchange=draw;$("bg").onclick=()=>document.body.style.setProperty("--bg",B[bi=(bi+1)%3]);draw()</script></body></html>`;
}
module.exports = { search, page };
if (require.main === module) {
  const args = process.argv.slice(2), rows = list();
  if (args.includes("--page")) {
    const out = path.join(ROOT, ".claude", "素材圖庫.html"); fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, page(rows));
    console.log(`做好了：${out}（${rows.length} 張）`);
  } else if (!args.length) console.log("用法：npm run asset -- 傘　或　npm run asset -- --page（看得到圖的圖庫）");
  else {
    const hit = search(rows, args);
    hit.slice(0, 25).forEach(r => console.log(`/${short(r)}　${r.dim}　${r.kw}\n    ${r.what}${r.used ? `　現在用在：${r.used}` : "　還沒接"}`));
    console.log(hit.length ? `共 ${hit.length} 張${hit.length > 25 ? "（只列前 25，多打一個詞）" : ""}` : "找不到。換個說法，或開圖庫看：npm run asset -- --page");
  }
}
