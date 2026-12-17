const test = require("node:test");
const assert = require("node:assert/strict");
const {
  resolveTemplateForProduct,
  productMatchesRules,
} = require("../src/lib/server/vk/vkDescriptionRenderer");

test("productMatchesRules respects root category and manufacturer", () => {
  const product = {
    rootCategorySlug: "interior-doors",
    category: "Двери",
    subcategory: "Классика",
    attributes: { manufacturer: "Арма" },
  };
  assert.equal(
    productMatchesRules(product, {
      rootCategorySlugs: ["interior-doors"],
      manufacturers: ["Арма"],
    }),
    true,
  );
  assert.equal(
    productMatchesRules(product, { rootCategorySlugs: ["entry-doors"] }),
    false,
  );
});

test("resolveTemplateForProduct picks most specific active template", () => {
  const product = {
    rootCategorySlug: "interior-doors",
    category: "Двери",
    attributes: { manufacturer: "Арма" },
  };
  const templates = [
    {
      id: 1,
      name: "Все двери",
      isActive: true,
      isDefault: false,
      sortOrder: 0,
      match: { rootCategorySlugs: ["interior-doors"] },
      blocks: [],
    },
    {
      id: 2,
      name: "Арма",
      isActive: true,
      isDefault: false,
      sortOrder: 10,
      match: { rootCategorySlugs: ["interior-doors"], manufacturers: ["Арма"] },
      blocks: [],
    },
    {
      id: 3,
      name: "Fallback",
      isActive: true,
      isDefault: true,
      sortOrder: 99,
      match: {},
      blocks: [],
    },
  ];
  const picked = resolveTemplateForProduct(product, templates);
  assert.equal(picked.id, 2);
});

test("resolveTemplateForProduct uses default when nothing matches", () => {
  const product = { rootCategorySlug: "fittings", category: "Ручки", attributes: {} };
  const templates = [
    {
      id: 1,
      name: "Межкомнатные",
      isActive: true,
      isDefault: false,
      sortOrder: 0,
      match: { rootCategorySlugs: ["interior-doors"] },
      blocks: [],
    },
    {
      id: 2,
      name: "Fallback",
      isActive: true,
      isDefault: true,
      sortOrder: 99,
      match: {},
      blocks: [],
    },
  ];
  assert.equal(resolveTemplateForProduct(product, templates).id, 2);
});