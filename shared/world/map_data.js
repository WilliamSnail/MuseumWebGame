// tools/content/pack/map_pack.cjs 產生的，不要改（改 content/map/館外.json，再跑 node tools/content/pack/map_pack.cjs）。
// 館外地圖的點（揭露當天才寫進去）：規則在 shared/world/map.js，畫面在 web/src/rooms/ui_map.js。
export const MAP_SPOTS = [{"id":"m-alley","name":"巷口","layer":"L1","from":"2026-11-18","x":37,"y":75.5,"icon":"lamp","line":"路燈下有人把街數了又數。","npc":["c-umbrella","c-late","c-eighth","c-cat"],"need":"c-stair-map","short":"巷口","read":[{"kind":"room","id":"stairmap","title":"樓梯口的小地圖","date":"2026-11-18"}]},
{"id":"m-bridgehead","name":"橋頭","layer":"L1","from":"2026-11-18","x":57,"y":32.6,"icon":"bridge","line":"橋頭畫了壹個小正字，才兩畫。","npc":["c-tourist"],"need":"c-stair-map-pic","short":"橋頭","read":[{"kind":"show","id":"s3b","title":"樓梯口的手繪小地圖","date":"2026-11-18"}]},
{"id":"m-hall","name":"館","layer":"L1","from":"2026-11-18","x":50,"y":50,"icon":"gate","line":"地下的牆，數的人站哪，字就多高。","npc":[],"short":"館"},
{"id":"m-mailbox","name":"信箱","layer":"L1","from":"2026-11-18","x":51,"y":70,"icon":"mailbox","line":"信封每天少壹封，沒人問去了哪。","npc":["c-postman"],"short":"信箱"},
{"id":"m-nightmarket","name":"夜市","layer":"L1","from":"2026-11-18","x":69,"y":73,"icon":"market","line":"燈串下的椅子，總是空著壹張。","npc":["c-nightmarket"],"need":"c-stair-map","short":"夜市","read":[{"kind":"room","id":"stairmap","title":"樓梯口的小地圖","date":"2026-11-18"}]},
{"id":"m-ring-trade","name":"往來（空心章）","layer":"L3","from":"2026-11-29","x":50,"y":36,"icon":"blank","line":"往來單的對方欄，蓋著同壹枚空心的章。","npc":[],"need":"c-hollow-stamp","short":"往來","place":"clip","read":[{"kind":"book","id":"3a","title":"往來欄的圓章","date":"2026-11-25"}]},
{"id":"m-seals","name":"別的館的章（霧）","layer":"L2","from":"2026-12-06","x":50,"y":10,"icon":"blank","line":"霧裡浮著壹枚章，形狀跟往來欄那枚空心的壹樣。","npc":[],"need":"c-borrowed-stamp","short":"霧裡的章","place":"clip","read":[{"kind":"show","id":"s5a","title":"借來的畫","date":"2026-12-04"}]},
{"id":"m-bell","name":"小鈴（巷口路燈）","layer":"L1","from":"2026-12-11","x":22.5,"y":64,"icon":"signboard","line":"小鈴自己響了八聲，第九聲沒等到。","npc":["v-bell"],"short":"小鈴"},
{"id":"m-page","name":"壹頁（頁眉分冊號）","layer":"L4","from":"2026-12-11","x":50,"y":3,"icon":"blank","line":"撿到壹頁，頁眉的冊號大得像寫錯。","npc":[],"short":"壹頁","place":"clip"},
{"id":"m-sluice","name":"水閘","layer":"L2","from":"2026-12-11","x":79.5,"y":42,"icon":"gate","line":"水閘開到第八格就停，停壹下才肯走。","npc":["v-ferry"],"short":"水閘"},
{"id":"m-cafe","name":"咖啡店","layer":"L1","from":"2026-12-14","x":23,"y":46,"icon":"cup","line":"咖啡店的吊燈，跟館裡壹起晃了八下。","npc":["c-cafe","v-poet","v-student"],"short":"咖啡店"},
{"id":"m-carver","name":"阿鑿的店","layer":"L1","from":"2026-12-14","x":34,"y":31,"icon":"shop","line":"阿鑿刻名牌，刻到名字那格，刀就下不去。","npc":["v-carver"],"short":"阿鑿的店"},
{"id":"m-blank","name":"沒有名字的方格","layer":"L3","from":"2026-12-21","x":87.5,"y":87,"icon":"blank","line":"島的外面多了壹格，沒有名字。格子裡放著壹個抱枕。","npc":[],"short":"沒有名字"}];
export const MAP_BEND = [];
export const MAP_TOWN = {"0":"/map/town-0.svg?v=f9a1bcfc"};
