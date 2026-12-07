// ================================================================
//  投資人風險屬性問卷：計分和存檔的純函式（題目在 risk_text.js；規劃 docs/規劃/經濟/基金周邊規劃.md 第三節）
//  存在錢包 w.risk ＝ { t: 結果 id, s: 總分, at: 做的時間（毫秒） }。只是好玩：不擋申購、不改任何數值、不給獎勵。
//  伺服器 functions/casino/core.js 的 act "risk" 收的是「每題選了第幾個」（0、1、2），自己重算分數，不信畫面傳的分數。
// ================================================================
import { RISK_QUIZ, RISK_TYPES } from "./risk_text.js";

// answers：每題選了第幾個選項（整數 0～2）的陣列，長度要等於題數。回傳總分，不合格回 null
export function casRiskScore(answers) {
  if (!Array.isArray(answers) || answers.length !== RISK_QUIZ.length) return null;
  let sum = 0;
  for (let i = 0; i < RISK_QUIZ.length; i++) {
    const a = answers[i], o = Number.isInteger(a) ? RISK_QUIZ[i].opts[a] : null;
    if (!o) return null;
    sum += o.s;
  }
  return sum;
}
// 總分對到結果：from 最大、又不超過總分的那一個
export function casRiskType(score) {
  const s = Number.isFinite(+score) ? +score : 0;
  let hit = RISK_TYPES[0];
  for (const t of RISK_TYPES) if (s >= t.from) hit = t;
  return hit;
}
// 做完問卷：存進錢包。可以重做，新的蓋掉舊的
export function casRiskSet(w, answers, t) {
  const s = casRiskScore(answers);
  if (s == null) return { ok: false, reason: "答案不完整" };
  w.risk = { t: casRiskType(s).id, s, at: Math.floor(+t) || 0 };
  return { ok: true, risk: casRiskView(w) };
}
// 給畫面和館友證看的：還沒做、或存檔壞了就是 null
export function casRiskView(w) {
  const r = w && w.risk;
  if (!r || typeof r !== "object") return null;
  const ty = RISK_TYPES.find(x => x.id === r.t);
  if (!ty) return null;
  return { id: ty.id, name: ty.name, tag: ty.tag, desc: ty.desc, planner: ty.planner, score: Math.max(0, Math.floor(+r.s) || 0), at: Math.max(0, Math.floor(+r.at) || 0) };
}
