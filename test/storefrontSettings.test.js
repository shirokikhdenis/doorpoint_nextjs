const test = require("node:test");
const assert = require("node:assert/strict");
const {
  DEFAULT_STOREFRONT_SETTINGS,
  normalizeStorefrontSettings,
} = require("../src/lib/server/domain/storefrontSettings");

test("normalizeStorefrontSettings defaults showCatalogKitPrice to true", () => {
  assert.deepEqual(normalizeStorefrontSettings({}), DEFAULT_STOREFRONT_SETTINGS);
  assert.equal(normalizeStorefrontSettings({ showCatalogKitPrice: true }).showCatalogKitPrice, true);
  assert.equal(normalizeStorefrontSettings({ showCatalogKitPrice: false }).showCatalogKitPrice, false);
});

test("normalizeStorefrontSettings defaults showCatalogManufacturerTree to true", () => {
  assert.equal(
    normalizeStorefrontSettings({ showCatalogManufacturerTree: true }).showCatalogManufacturerTree,
    true,
  );
  assert.equal(
    normalizeStorefrontSettings({ showCatalogManufacturerTree: false }).showCatalogManufacturerTree,
    false,
  );
});

test("normalizeStorefrontSettings defaults hardware kit and clamps hinges per door", () => {
  const defaults = normalizeStorefrontSettings({});
  assert.equal(defaults.hardwareKitEnabled, true);
  assert.equal(defaults.butterflyHingesPerDoor, 2);
  assert.equal(defaults.hiddenHingesPerDoor, 2);
  assert.equal(normalizeStorefrontSettings({ hardwareKitEnabled: false }).hardwareKitEnabled, false);
  assert.equal(normalizeStorefrontSettings({ butterflyHingesPerDoor: 0 }).butterflyHingesPerDoor, 1);
  assert.equal(normalizeStorefrontSettings({ hiddenHingesPerDoor: 9 }).hiddenHingesPerDoor, 6);
});

test("normalizeStorefrontSettings clamps factory columns to 2–3", () => {
  assert.equal(normalizeStorefrontSettings({ factoryCardsPerRow: 1 }).factoryCardsPerRow, 2);
  assert.equal(normalizeStorefrontSettings({ factoryCardsPerRow: 3 }).factoryCardsPerRow, 3);
  assert.equal(normalizeStorefrontSettings({ factoryCardsPerRow: 8 }).factoryCardsPerRow, 3);
});

test("normalizeStorefrontSettings fills three promo cards", () => {
  const cards = normalizeStorefrontSettings({
    homePromoCards: [{ title: "Своя акция", href: "/sale", variant: "offer" }],
  }).homePromoCards;
  assert.equal(cards.length, 3);
  assert.equal(cards[0].title, "Своя акция");
  assert.equal(cards[0].href, "/sale");
  assert.equal(cards[0].variant, "offer");
  assert.equal(cards[1].href, "/catalog");
});
