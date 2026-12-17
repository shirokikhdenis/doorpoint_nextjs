const { truncate } = require("./vkApiClient");

const MAX_DESCRIPTION_LENGTH = 5000;
const HIDDEN_PRODUCT_ATTR_CODES = new Set(["pogonazh_id", "manufacturer_id"]);

const buildVisibleProductCharacteristics = (productAttrs, attrDefs) => {
  const attrs = productAttrs && typeof productAttrs === "object" ? productAttrs : {};
  return attrDefs
    .filter(
      (def) =>
        def.scope === "product" &&
        def.isVisibleOnProduct !== false &&
        !HIDDEN_PRODUCT_ATTR_CODES.has(def.code),
    )
    .map((def) => {
      const raw = attrs[def.code];
      if (raw === undefined || raw === null || String(raw).trim() === "") return null;
      const display =
        def.unit && String(raw).trim() !== "" ? `${raw} ${def.unit}` : String(raw).trim();
      return `${def.name}: ${display}`;
    })
    .filter(Boolean);
};

const buildProductCardDescription = (product, attrDefs) => {
  const lines = buildVisibleProductCharacteristics(product.attributes, attrDefs);
  return truncate(lines.join("\n"), MAX_DESCRIPTION_LENGTH);
};

const buildVkProductDescription = async (product, attrDefs) => {
  const vkDescriptionTemplateRepository = require("../repositories/vkDescriptionTemplateRepository");
  const { buildVkDescriptionForProduct } = require("./vkDescriptionRenderer");
  const templates = await vkDescriptionTemplateRepository.seedDefaultsIfEmpty();
  return buildVkDescriptionForProduct(product, attrDefs, templates);
};

module.exports = {
  buildVisibleProductCharacteristics,
  buildProductCardDescription,
  buildVkProductDescription,
  MAX_DESCRIPTION_LENGTH,
};