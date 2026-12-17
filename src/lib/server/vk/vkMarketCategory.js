const { FITTINGS_ROOT_SLUG } = require("../domain/fittingsRelated");
const { ENTRY_DOORS_CATEGORY_SLUG } = require("../domain/entryDoorMerge");
const { INTERIOR_DOORS_CATEGORY_SLUG } = require("../domain/interiorKitPrice");

/** Ремонт и строительство → Двери и фурнитура */
const DEFAULT_DOORS_CATEGORY_ID = 30781;
/** Дом и дача → Мебель → Фурнитура и комплектующие */
const DEFAULT_FITTINGS_CATEGORY_ID = 31092;

const resolveVkMarketCategoryId = (product, env = process.env) => {
  const rootSlug = String(product.rootCategorySlug || product.parentCategorySlug || product.leafCategorySlug || "")
    .trim()
    .toLowerCase();

  if (rootSlug === FITTINGS_ROOT_SLUG) {
    return Number(env.VK_MARKET_CATEGORY_ID_FITTINGS) || DEFAULT_FITTINGS_CATEGORY_ID;
  }
  if (rootSlug === ENTRY_DOORS_CATEGORY_SLUG) {
    return Number(env.VK_MARKET_CATEGORY_ID_ENTRY) || DEFAULT_DOORS_CATEGORY_ID;
  }
  if (rootSlug === INTERIOR_DOORS_CATEGORY_SLUG) {
    return Number(env.VK_MARKET_CATEGORY_ID_INTERIOR) || DEFAULT_DOORS_CATEGORY_ID;
  }
  const fallback =
    Number(env.VK_MARKET_CATEGORY_ID) ||
    Number(env.VK_MARKET_CATEGORY_ID_DOORS) ||
    DEFAULT_DOORS_CATEGORY_ID;
  return fallback;
};

module.exports = {
  DEFAULT_DOORS_CATEGORY_ID,
  DEFAULT_FITTINGS_CATEGORY_ID,
  resolveVkMarketCategoryId,
};