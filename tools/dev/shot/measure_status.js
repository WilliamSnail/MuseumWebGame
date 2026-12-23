// 底部狀態列放不放得下（12-23）：高度、有沒有疊到、有沒有小於 12px 的字、短邊不到 40px 的鈕。換大小就會變成兩排，看平常的假資料看不出來。
// 給 npm run shot 的 --measure 用：npm run shot -- "http://localhost:5173/?x=big+full#bank:首頁" --sizes d1920,d1707,d1440,d1366,d1280,d1091 --measure tools/dev/shot/measure_status.js
// 網址裡有 big：籌碼、可能性換成很大的數字；有 full：加上劇情追蹤和兩個怪癖
(async () => { const Q = location.search, st = document.querySelector("#status"), row = st.querySelector(".st-row"), $ = s => document.querySelector(s);
 if (/big/.test(Q)) { const c = $("#st-chips"); c.hidden = false; const n = c.querySelector(".st-num"); if (n) n.textContent = "99.9 億"; const p = $("#st-poss .st-num"); if (p) p.textContent = "999,999"; const s = $("#st-stamps .st-num"); if (s) s.textContent = "128"; const i = $("#st-insp .st-num"); if (i) i.textContent = "1,234"; }
 if (/full/.test(Q)) { const f = $("#st-follow"); f.hidden = false; f.innerHTML = '<span class="st-follow-t">追蹤：去地下找夜班管理員說話，再回大廳交差</span>'; const x = $("#st-extra"); ["怕黑", "收藏癖"].forEach(t => x.insertAdjacentHTML("beforeend", '<button type="button" class="chip warn qk-chip"><i class="ic" style="width:14px;height:14px"></i><span class="qk-chip-n">' + t + '</span><small class="qk-chip-sub">讀壹本書・0／3・還剩 12 分</small></button>')); }
 await new Promise(r => setTimeout(r, 400)); // 放不下時 ui_core.js 會換排法（.st-tight），等它換好
 const it = [...row.querySelectorAll(".st-item, .chip, .bout-chip")].filter(e => e.offsetWidth).map(e => [e.id || e.className.split(" ").pop(), e.getBoundingClientRect(), e]);
 const ov = []; for (let i = 1; i < it.length; i++) if (it[i][1].left < it[i-1][1].right - 1) ov.push(it[i-1][0] + "/" + it[i][0]);
 const tiny = [...new Set([...st.querySelectorAll("*")].filter(e => e.offsetWidth && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).map(e => (e.className || e.tagName) + parseFloat(getComputedStyle(e).fontSize)))];
 const low = it.filter(x => x[2].tagName === "BUTTON" && Math.min(x[1].width, x[1].height) < 40).map(x => x[0] + Math.round(x[1].width) + "×" + Math.round(x[1].height));
 return (st.classList.contains("st-tight") ? "省位置的排法 " : "平常的排法 ") + "高 " + st.offsetHeight + " 最右 " + Math.round(Math.max(...it.map(x => x[1].right))) + "/" + document.documentElement.clientWidth + " 疊 " + (ov.join() || "無") + " 字<12 " + (tiny.join() || "無") + " 鈕<40 " + (low.join() || "無"); })()
