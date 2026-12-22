// 同一種手法一週最多一種（翊文 12-22：讀者說每週都是同一招）
// 看帳本裡每週劇本的必寫句（extend.weeks[週].script.d1～d7.must），從 FROM 那週起：四種手法出現兩種以上就擋。
//   node tools/content/story/device_check.cjs
// 只認得下面這幾種寫法；換句話說的同一招還是要靠讀者看。
"use strict";
const path = require("path");
const ROOT = path.join(__dirname, "..", "..", "..");

const FROM = "2027-W06";
const DEVICES = {
  "八下九下": /[八九]下(?!午|車|樓|山|班)/,
  "空名牌": /空(白的)?名?牌|(名牌|牌子)(上面?)?(也|還|都)?是?空(的|白|著)/,
  "認出自己的字": /(你的|你自己的)(筆跡|字跡|字(?!典))|你的名字/,
  "多出一個": /多(了|出|出了)?(一|壹)(個|隻|格|行|張|把|雙|條|頂)/,
};

const NAMES = /敲八下的那位/g; // 只是叫牠的名字，不是在敲、在數

// 回傳 [訊息]；L 是帳本
function deviceErrors(L, from = FROM) {
  const weeks = (L && L.extend && L.extend.weeks) || {};
  return Object.keys(weeks).filter(w => w >= from).sort().flatMap(w => {
    const script = (weeks[w] && weeks[w].script) || {}, hit = {};
    for (let d = 1; d <= 7; d++) for (const m of (script["d" + d] || {}).must || []) {
      const text = String((m && m.text) || "").split(NAMES).join("那位");
      for (const [name, re] of Object.entries(DEVICES)) if (!hit[name] && re.test(text)) hit[name] = `d${d}「${text.match(re)[0]}」`;
    }
    const used = Object.keys(hit);
    return used.length > 1 ? [`extend.weeks[${w}].script：一週用了 ${used.length} 種手法（${used.map(n => `${n} ${hit[n]}`).join("；")}），只留一種，其他換成別的畫面`] : [];
  });
}

if (require.main === module) {
  const errors = deviceErrors(require(path.join(ROOT, "content", "story", "帳本.json")));
  errors.forEach(e => console.log("✗ " + e));
  console.log(errors.length ? `手法檢查：${errors.length} 週要改` : `✓ 手法檢查：${FROM} 起每週最多一種`);
  if (errors.length) process.exit(1);
}

module.exports = { deviceErrors, DEVICES, FROM };
