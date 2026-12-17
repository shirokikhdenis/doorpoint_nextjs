const test = require("node:test");
const assert = require("node:assert/strict");
const { buildProductCardDescription } = require("../src/lib/server/vk/vkProductDescription");

const attrDefs = [
  { code: "manufacturer", name: "Производитель", scope: "product", isVisibleOnProduct: true },
  { code: "width", name: "Ширина", scope: "product", isVisibleOnProduct: true, unit: "мм" },
  { code: "manufacturer_id", name: "ID", scope: "product", isVisibleOnProduct: true },
];

test("buildProductCardDescription lists visible card attributes and skips sku line", () => {
  const text = buildProductCardDescription(
    {
      sku: "30242",
      attributes: { manufacturer: "Арма", width: 860, manufacturer_id: "secret" },
    },
    attrDefs,
  );
  assert.match(text, /Производитель: Арма/);
  assert.match(text, /Ширина: 860 мм/);
  assert.doesNotMatch(text, /Артикул/);
  assert.doesNotMatch(text, /secret/);
});