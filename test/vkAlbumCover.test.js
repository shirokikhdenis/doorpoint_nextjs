const test = require("node:test");
const assert = require("node:assert/strict");
const {
  parseAlbumScopeKey,
  extractManufacturerFromTitle,
} = require("../src/lib/server/vk/vkAlbumCoverService");

test("parseAlbumScopeKey reads manufacturer and subcategory scopes", () => {
  assert.deepEqual(parseAlbumScopeKey("mfr:Входные двери>>>Убертюре"), {
    type: "manufacturer",
    rootCategory: "Входные двери",
    manufacturer: "Убертюре",
  });
  assert.deepEqual(parseAlbumScopeKey("sub:Межкомнатные двери>>>Экошпон"), {
    type: "subcategory",
    category: "Межкомнатные двери",
    subcategory: "Экошпон",
  });
});

test("extractManufacturerFromTitle parses VK album titles", () => {
  assert.equal(extractManufacturerFromTitle("Межкомнатные · Убертюре"), "Убертюре");
  assert.equal(extractManufacturerFromTitle("Входные · Двери Регионов"), "Двери Регионов");
  assert.equal(extractManufacturerFromTitle("Межкомнатные двери / Экошпон"), null);
});