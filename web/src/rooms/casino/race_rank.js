// 佩佩賽跑的名次欄排序。跑道演到哪，名次就照哪（立體跑道有自己的腳步：絆倒、踩到東西）；畫面不要自己照時間另算一套。
export const trackAt = track => (!track ? null : track.at ? track.at() : track.peek ? track.peek().at : null);
export const rankOf = at => at.map((x, p) => [x, p]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).map(x => x[1]);
