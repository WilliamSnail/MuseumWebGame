// 進廳出錯要說對原因、立體的開不起來以後可以再問壹次（web/src/fx/gl_ok.js）
const assert = require("assert");
(async () => {
  const { glAgain, webglOk, whyNot } = await import("../../web/src/fx/gl_ok.js");
  for (const t of ["Failed to fetch dynamically imported module: https://x/assets/crate_ui-1.js", "Importing a module script failed.", "error loading dynamically imported module: https://x/a.js", "Unable to preload CSS for /assets/a.css", "Load failed"]) assert.equal(whyNot(new TypeError(t)), "file", t);
  for (const t of ["Error creating WebGL context.", "Error creating WebGL context with your selected attributes."]) assert.equal(whyNot(new Error(t)), "gl", t);
  for (const e of [new TypeError("Cannot read properties of null (reading 'x')"), null, "壞了"]) assert.equal(whyNot(e), "other", String(e));
  // 假的瀏覽器：第壹次開得起來，後來開不起來，再後來又可以
  let can = true; const ctx = { getExtension: () => null, getParameter: () => "GPU" };
  global.location = { search: "" }; global.window = { WebGL2RenderingContext: function () {} }; global.document = { createElement: () => ({ getContext: () => (can ? ctx : null) }) };
  assert.equal(webglOk(), true); can = false; assert.equal(webglOk(), true, "問過就記著，不會每次多開壹張");
  glAgain(); assert.equal(webglOk(), false, "再試壹次：重新問"); can = true; glAgain(); assert.equal(webglOk(), true);
  glAgain(true); assert.equal(webglOk(), false, "用平面的：開得起來也不用立體");
  console.log("gl_ok ok");
})().catch(e => { console.error(e); process.exit(1); });
