// 跑道上的抱枕花色是丟的人存檔裡的字串。認得的才拿去畫；認不得的把 key 拿掉，跑道就畫素的抱枕（字不會進到畫面的 HTML）。
import { PEPE_PARTS, PILLOW_PARTS } from "../../../../shared/core/config.js";
import { parsePillowKey } from "../../../../shared/core/logic_base.js";

const known = (parts, pick) => parts.every(part => part.options.some(o => o.name === pick[part.name]));
export function pillowKeyKnown(key) {
  const k = parsePillowKey(key);
  return known(PILLOW_PARTS, k.pick) && (!k.ref || (!!k.print && /^[pf]:/.test(k.ref) && known(PEPE_PARTS, k.print.pick)));
}
export const safeThings = things => (things || []).map(t => (t.key && !pillowKeyKnown(t.key) ? Object.assign({}, t, { key: undefined }) : t));
