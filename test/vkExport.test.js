const test = require("node:test");
const assert = require("node:assert/strict");
const {
  resolveAbsoluteUrl,
  buildDescription,
  buildMarketPayload,
  buildPayloadFingerprint,
  buildVkMarketName,
} = require("../src/lib/server/vk/vkPayloadBuilder");
const {
  buildScopeKey,
  buildAlbumTitle,
  buildManufacturerScopeKey,
  buildManufacturerAlbumTitle,
  hashPayload,
} = require("../src/lib/server/repositories/vkSyncRepository");
const { pickExportableProducts } = require("../src/lib/server/services/vkExportService");
const { readVkEntityId } = require("../src/lib/server/vk/vkApiClient");

test("readVkEntityId accepts legacy numbers and current VK objects", () => {
  assert.equal(readVkEntityId(15, ["market_album_id"]), 15);
  assert.equal(readVkEntityId({ market_album_id: 42 }, ["market_album_id", "id"]), 42);
  assert.equal(readVkEntityId({ market_item_id: 7 }, ["market_item_id", "id"]), 7);
  assert.equal(readVkEntityId({}, ["market_album_id"]), null);
});

test("resolveAbsoluteUrl prepends site origin for relative paths", () => {
  assert.equal(resolveAbsoluteUrl("/uploads/a.jpg", "https://doorpoint29.ru"), "https://doorpoint29.ru/uploads/a.jpg");
  assert.equal(resolveAbsoluteUrl("https://cdn.example/x.png", "https://doorpoint29.ru"), "https://cdn.example/x.png");
  assert.equal(resolveAbsoluteUrl("X", "https://doorpoint29.ru"), "");
});

test("buildScopeKey uses category and subcategory names", () => {
  assert.equal(
    buildScopeKey({ category: "Межкомнатные двери", subcategory: "Экошпон" }),
    "sub:Межкомнатные двери>>>Экошпон",
  );
  assert.equal(buildScopeKey({ category: "Фурнитура", subcategory: "" }), "cat:Фурнитура");
});

test("buildAlbumTitle prefers category/subcategory pair", () => {
  assert.equal(
    buildAlbumTitle({ category: "Межкомнатные двери", subcategory: "Экошпон" }),
    "Межкомнатные двери / Экошпон",
  );
});

test("buildManufacturerScopeKey skips fittings and requires manufacturer", () => {
  assert.equal(
    buildManufacturerScopeKey({
      category: "Входные двери",
      attributes: { manufacturer: "Арма" },
    }),
    "mfr:Входные двери>>>Арма",
  );
  assert.equal(
    buildManufacturerScopeKey({ category: "Фурнитура", attributes: { manufacturer: "Archie" } }),
    null,
  );
});

test("buildManufacturerAlbumTitle shortens root category", () => {
  assert.equal(
    buildManufacturerAlbumTitle({ category: "Входные двери", attributes: { manufacturer: "Арма" } }),
    "Входные · Арма",
  );
});

test("buildVkMarketName pads short catalog names for VK minimum length", () => {
  assert.equal(buildVkMarketName({ name: "М7", sku: "4953" }), "Дверь М7");
  assert.equal(buildVkMarketName({ name: "М5", sku: "4951" }), "Дверь М5");
  assert.equal(buildVkMarketName({ name: "Дверь тест достаточно длинная" }), "Дверь тест достаточно длинная");
});

test("buildMarketPayload includes sku and product url", () => {
  const attrDefs = [
    { code: "manufacturer", name: "Производитель", scope: "product", isVisibleOnProduct: true },
  ];
  const { payload, categoryId } = buildMarketPayload({
    product: {
      id: 1,
      sku: "SKU-1",
      name: "Дверь тест",
      slug: "dver-test",
      price: 15000,
      category: "Межкомнатные двери",
      subcategory: "Экошпон",
      rootCategorySlug: "interior-doors",
      attributes: { manufacturer: "Volhovec" },
      imageUrls: ["/uploads/door.jpg"],
    },
    siteUrl: "https://doorpoint29.ru",
    photoId: 42,
    attrDefs,
  });

  assert.equal(payload.sku, "SKU-1");
  assert.equal(payload.main_photo_id, 42);
  assert.equal(payload.url, "https://doorpoint29.ru/product/dver-test");
  assert.equal(payload.price, "15000");
  assert.equal(categoryId, 30781);
  assert.match(payload.description, /Производитель: Volhovec/);
  assert.doesNotMatch(payload.description, /Артикул/);
  assert.match(
    buildDescription({ attributes: { manufacturer: "Volhovec" } }, "", attrDefs),
    /Volhovec/,
  );
});

test("buildMarketPayload uses padded name when site title is too short for VK", () => {
  const { payload } = buildMarketPayload({
    product: {
      id: 99,
      sku: "4953",
      name: "М7",
      slug: "m7",
      price: 10000,
      category: "Межкомнатные двери",
      imageUrls: ["/uploads/door.jpg"],
    },
    siteUrl: "https://doorpoint29.ru",
    photoId: 1,
    attrDefs: [],
  });
  assert.equal(payload.name, "Дверь М7");
  assert.ok(payload.name.length >= 4);
});

test("hashPayload is stable for same fingerprint", () => {
  const fingerprint = buildPayloadFingerprint({
    product: { sku: "A", name: "B", price: 1, isActive: true },
    imageUrl: "https://example.com/a.jpg",
    productUrl: "https://doorpoint29.ru/product/a",
    description: "desc",
    marketCategoryId: 30781,
    photoFingerprint: ["https://example.com/a.jpg"],
    payload: { price: "1", old_price: undefined },
  });
  assert.equal(hashPayload(fingerprint), hashPayload(fingerprint));
});

test("pickExportableProducts skips inactive and imageless products", () => {
  const items = pickExportableProducts(
    [
      { id: 1, isActive: true, imageUrls: ["/uploads/a.jpg"] },
      { id: 2, isActive: false, imageUrls: ["/uploads/b.jpg"] },
      { id: 3, isActive: true, imageUrls: [] },
      { id: 4, isActive: true, imageUrls: ["https://example.com/c.jpg"] },
    ],
    "https://doorpoint29.ru",
  );
  assert.deepEqual(items.map((item) => item.id), [1, 4]);
});

test("pickExportableProducts accepts merged image without gallery", () => {
  const items = pickExportableProducts(
    [{ id: 5, isActive: true, mergedImageUrl: "/uploads/merged/x.jpg", imageUrls: [] }],
    "https://doorpoint29.ru",
  );
  assert.deepEqual(items.map((item) => item.id), [5]);
});
