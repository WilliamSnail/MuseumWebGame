// tools/content/pack/map_pack.cjs 產生的，不要改（改 content/map/館外.json，再跑 node tools/content/pack/map_pack.cjs）。
// 館外地圖的點（揭露當天才寫進去）：規則在 shared/world/map.js，畫面在 web/src/rooms/ui_map.js。
export const MAP_SPOTS = [{"id":"m-alley","name":"巷口","layer":"L1","from":"2026-11-18","x":30,"y":78,"icon":"lamp","line":"路燈下有人把街數了又數。","npc":["c-umbrella","c-late","c-eighth","c-cat"],"need":"c-stair-map"},
{"id":"m-bridgehead","name":"橋頭","layer":"L1","from":"2026-11-18","x":42,"y":58,"icon":"bridge","line":"橋頭畫了壹個小正字，才兩畫。","npc":["c-tourist"],"need":"c-stair-map-pic"},
{"id":"m-hall","name":"館","layer":"L1","from":"2026-11-18","x":50,"y":94,"icon":"gate","line":"地下的牆，數的人站哪，字就多高。","npc":[]},
{"id":"m-mailbox","name":"信箱","layer":"L1","from":"2026-11-18","x":50,"y":87,"icon":"mailbox","line":"信封每天少壹封，沒人問去了哪。","npc":["c-postman"]},
{"id":"m-nightmarket","name":"夜市","layer":"L1","from":"2026-11-18","x":68,"y":70,"icon":"market","line":"燈串下的椅子，總是空著壹張。","npc":["c-nightmarket"],"need":"c-stair-map"},
{"id":"m-ring-trade","name":"往來（空心章）","layer":"L3","from":"2026-11-29","x":50,"y":36,"icon":"pin","line":"往來單的對方欄，蓋著同壹枚空心的章。","npc":[],"need":"c-hollow-stamp"},
{"id":"m-seals","name":"別的館的章（霧）","layer":"L2","from":"2026-12-06","x":50,"y":10,"icon":"pin","line":"霧裡浮著壹枚章，形狀跟往來欄那枚空心的壹樣。","npc":[],"need":"c-borrowed-stamp"},
{"id":"m-bell","name":"小鈴（巷口路燈）","layer":"L1","from":"2026-12-11","x":22,"y":74,"icon":"pin","line":"小鈴自己響了八聲，第九聲沒等到。","npc":["v-bell"]},
{"id":"m-page","name":"壹頁（頁眉分冊號）","layer":"L4","from":"2026-12-11","x":50,"y":3,"icon":"pin","line":"撿到壹頁，頁眉的冊號大得像寫錯。","npc":[]},
{"id":"m-sluice","name":"水閘","layer":"L2","from":"2026-12-11","x":78,"y":50,"icon":"pin","line":"水閘開到第八格就停，停壹下才肯走。","npc":["v-ferry"]},
{"id":"m-cafe","name":"咖啡店","layer":"L1","from":"2026-12-14","x":18,"y":66,"icon":"pin","line":"咖啡店的吊燈，跟館裡壹起晃了八下。","npc":["c-cafe","v-poet","v-student"]},
{"id":"m-carver","name":"阿鑿的店","layer":"L1","from":"2026-12-14","x":36,"y":60,"icon":"pin","line":"阿鑿刻名牌，刻到名字那格，刀就下不去。","npc":["v-carver"]},
{"id":"m-blank","name":"沒有名字的方格","layer":"L3","from":"2026-12-21","x":50,"y":24,"icon":"pin","line":"帽簷外面多了壹格，沒有名字。格子裡放著壹個抱枕。","npc":[]}];
