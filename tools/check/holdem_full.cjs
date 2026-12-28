// 德州手機坐滿：在頁面裡量誰疊到誰（12-28）。回傳 [] ＝沒事。
// 不能被蓋：公共牌、自己的牌、底池字、街道、「再放多少才能跟」；另外看別人的牌、名牌、籌碼、狀態、泡泡、莊家 D 互不互蓋。自己位子的東西疊自己不算。
"use strict";
module.exports = `(()=>{const q=s=>[...document.querySelectorAll(s)].filter(e=>{const r=e.getBoundingClientRect();return r.width>2&&r.height>2&&getComputedStyle(e).visibility!=='hidden'});
const items=[],add=(g,n,e)=>{const r=e.getBoundingClientRect();items.push({g,n,r:[r.left,r.top,r.right,r.bottom]})};
q('.hd-board .cas-card, .hd-board .blackjack-slots > *').forEach((e,i)=>add('core','公共'+(i+1),e));q('.seats-seat.at-me .seats-cards .cas-card').forEach((e,i)=>add('core','我的牌'+(i+1),e));
q('.hd-pot > span:not(.seats-heap)').forEach(e=>add('core','底池',e));q('.hdi-hint > span').forEach((e,i)=>add('core','提示'+(i+1),e));
q('.hd-felt .seats-seat').forEach(s=>{const w=(s.className.match(/at-(\\w+)/)||[])[1];s.querySelectorAll(':scope > .seats-plate, :scope > .seats-state, :scope > .seats-bub, :scope > .blackjack-spot, :scope > .seats-btn, :scope > .seats-cards .cas-card').forEach(e=>{const c=e.classList,k=c.contains('seats-plate')?'名牌':c.contains('blackjack-spot')?'籌碼':c.contains('cas-card')?'牌':c.contains('seats-bub')?'話':c.contains('seats-btn')?'D':'狀態';
if(w==='me'&&k==='牌')return;const r=e.getBoundingClientRect();if(r.width>2&&getComputedStyle(e).visibility!=='hidden')add(w,w+k,e)})});
const bad=[];for(let i=0;i<items.length;i++)for(let j=i+1;j<items.length;j++){const a=items[i],b=items[j];if(a.g===b.g&&a.g!=='core'&&!(/話$/.test(a.n)&&/名牌$/.test(b.n))&&!(/話$/.test(b.n)&&/名牌$/.test(a.n)))continue;if(a.n.slice(0,2)===b.n.slice(0,2)&&a.g==='core')continue;
const x=Math.min(a.r[2],b.r[2])-Math.max(a.r[0],b.r[0]),y=Math.min(a.r[3],b.r[3])-Math.max(a.r[1],b.r[1]);if(x>3&&y>3)bad.push(a.n+'×'+b.n+' '+Math.round(x)+'x'+Math.round(y))}
// 攤牌翻開的牌：左上角的點數和花色（14×25）不能被名牌、牌型小牌、別的牌蓋到（自己位子的也算）
const top=[...q('.hd-felt .seats-plate, .hd-felt .seats-state, .hd-board .cas-card, .hdi-notes > *, .seats-seat.at-me .cas-card')];
q('.hd-felt .seats-seat.hd-shown:not(.at-me) .seats-cards .cas-card').forEach((e,i)=>{const r=e.getBoundingClientRect(),w=(e.closest('.seats-seat').className.match(/at-(\\w+)/)||[])[1];for(const o of top){const b=o.getBoundingClientRect(),x=Math.min(r.left+14,b.right)-Math.max(r.left,b.left),y=Math.min(r.top+25,b.bottom)-Math.max(r.top,b.top);if(x>3&&y>3)bad.push(w+'翻開的牌'+(i+1)+'角×'+o.className.split(' ')[0]+' '+Math.round(x)+'x'+Math.round(y))}});
return JSON.stringify([...new Set(bad)])})()`;
