const test = require("node:test");
const assert = require("node:assert/strict");
const {
  formatRubPrice,
  isInteriorDoorProduct,
  KIT_INCLUDES,
  VK_STORE_LINES,
} = require("../src/lib/server/vk/vkInteriorDoorDescription");

test("formatRubPrice uses ru-RU rubles", () => {
  assert.match(formatRubPrice(7164), /7[\s\u00a0]164\s*₽/);
});

test("isInteriorDoorProduct matches interior-doors root slug", () => {
  assert.equal(isInteriorDoorProduct({ rootCategorySlug: "interior-doors" }), true);
  assert.equal(isInteriorDoorProduct({ rootCategorySlug: "entry-doors" }), false);
});

test("kit copy and store block are defined", () => {
  assert.match(KIT_INCLUDES, /коробочный брус/);
  assert.match(VK_STORE_LINES.join("\n"), /ТЦ Новосел/);
  assert.match(VK_STORE_LINES.join("\n"), /Бесплатный выезд мастера/);
});