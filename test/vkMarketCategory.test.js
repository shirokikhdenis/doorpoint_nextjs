const test = require("node:test");
const assert = require("node:assert/strict");
const {
  resolveVkMarketCategoryId,
  DEFAULT_DOORS_CATEGORY_ID,
  DEFAULT_FITTINGS_CATEGORY_ID,
} = require("../src/lib/server/vk/vkMarketCategory");

test("resolveVkMarketCategoryId maps site roots to VK categories", () => {
  assert.equal(resolveVkMarketCategoryId({ rootCategorySlug: "entry-doors" }), DEFAULT_DOORS_CATEGORY_ID);
  assert.equal(
    resolveVkMarketCategoryId({ rootCategorySlug: "interior-doors" }),
    DEFAULT_DOORS_CATEGORY_ID,
  );
  assert.equal(
    resolveVkMarketCategoryId({ rootCategorySlug: "fittings" }),
    DEFAULT_FITTINGS_CATEGORY_ID,
  );
});