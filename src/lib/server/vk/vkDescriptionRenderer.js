const { truncate } = require("./vkApiClient");
const { buildVisibleProductCharacteristics, MAX_DESCRIPTION_LENGTH } = require("./vkProductDescription");
const {
  parsePogonazhIdList,
  formatRubPrice,
  isInteriorDoorProduct,
} = require("./vkInteriorDoorDescription");
const {
  INTERIOR_DOORS_CATEGORY_SLUG,
  computeInteriorKitPrice,
  loadInteriorKitParts,
  buildPogonazhAccessoriesOrderSql,
  KIT_PART_TRUTHY,
} = require("../domain/interiorKitPrice");
const { query } = require("../db/postgres");

const normalizeList = (value) =>
  (Array.isArray(value) ? value : [])
    .map((item) => String(item || "").trim())
    .filter(Boolean);

const matchSpecificityScore = (match) => {
  const rules = match || {};
  let score = 0;
  for (const key of ["rootCategorySlugs", "categories", "subcategories", "manufacturers"]) {
    const size = normalizeList(rules[key]).length;
    if (size > 0) score += 10 + size;
  }
  return score;
};

const productMatchesRules = (product, match) => {
  const rules = match || {};
  const roots = normalizeList(rules.rootCategorySlugs).map((s) => s.toLowerCase());
  if (roots.length) {
    const root = String(product.rootCategorySlug || "").trim().toLowerCase();
    if (!roots.includes(root)) return false;
  }
  const categories = normalizeList(rules.categories);
  if (categories.length) {
    const cat = String(product.category || "").trim();
    if (!categories.includes(cat)) return false;
  }
  const subcategories = normalizeList(rules.subcategories);
  if (subcategories.length) {
    const sub = String(product.subcategory || "").trim();
    if (!subcategories.includes(sub)) return false;
  }
  const manufacturers = normalizeList(rules.manufacturers);
  if (manufacturers.length) {
    const mfr = String(product.attributes?.manufacturer || "").trim();
    if (!manufacturers.includes(mfr)) return false;
  }
  return true;
};

const resolveTemplateForProduct = (product, templates) => {
  const list = Array.isArray(templates) ? templates.filter((row) => row.isActive !== false) : [];
  const matched = list
    .filter((row) => !row.isDefault && productMatchesRules(product, row.match))
    .sort((a, b) => {
      const scoreDiff = matchSpecificityScore(b.match) - matchSpecificityScore(a.match);
      if (scoreDiff !== 0) return scoreDiff;
      return (a.sortOrder || 0) - (b.sortOrder || 0);
    });
  if (matched[0]) return matched[0];
  return list.find((row) => row.isDefault) || matched[0] || null;
};

const applyPlaceholders = (text, ctx) => {
  const map = {
    "{kit_price}": ctx.kitPriceFormatted || "",
    "{product_name}": ctx.productName || "",
    "{sku}": ctx.sku || "",
    "{price}": ctx.priceFormatted || "",
    "{manufacturer}": ctx.manufacturer || "",
    "{category}": ctx.category || "",
    "{subcategory}": ctx.subcategory || "",
  };
  let out = String(text || "");
  for (const [key, value] of Object.entries(map)) {
    out = out.split(key).join(value);
  }
  return out;
};

const parseLeafSizeValue = (raw) => {
  const text = String(raw || "").trim();
  const match = text.match(/^(\d+(?:[.,]\d+)?)\s*[x×*]\s*(\d+(?:[.,]\d+)?)$/i);
  if (!match) return null;
  return { height: match[1].replace(",", "."), width: match[2].replace(",", ".") };
};

const resolveExportLeafHeightCm = (product) => {
  const attrs = product.attributes || {};
  const fromProduct = parseLeafSizeValue(attrs.size);
  if (fromProduct?.height) return Number(fromProduct.height);

  const variants = Array.isArray(product.variants) ? product.variants : [];
  for (const variant of variants) {
    const variantAttrs = variant.attrs || variant.attributes || {};
    const fromVariant = parseLeafSizeValue(variantAttrs.size);
    if (fromVariant?.height) return Number(fromVariant.height);
  }
  return 200;
};

const loadPogonazhAccessories = async ({ productId, pogonazhIds, rootCategoryId }) => {
  if (!pogonazhIds.length) return [];
  const res = await query(
    `
    SELECT p.name, p.price
    FROM products p
    JOIN categories c ON c.id = p.category_id
    LEFT JOIN categories parent ON parent.id = c.parent_id
    WHERE p.is_active = TRUE
      AND p.id <> $1
      AND EXISTS (
        SELECT 1
        FROM regexp_split_to_table(
          COALESCE(NULLIF(TRIM(p.attrs->>'pogonazh_id'), ''), ''),
          E'[\\\\s,;]+'
        ) AS token(value)
        WHERE token.value <> '' AND token.value = ANY($2::text[])
      )
      AND ($3::bigint IS NULL OR COALESCE(parent.id, c.id) <> $3::bigint)
    ORDER BY ${buildPogonazhAccessoriesOrderSql(4)}
    LIMIT 50
    `,
    [productId, pogonazhIds, rootCategoryId, Array.from(KIT_PART_TRUTHY)],
  );
  return res.rows.map((row) => ({
    name: String(row.name || "").trim(),
    price: Number(row.price),
  }));
};

const buildInteriorPricingContext = async (product) => {
  const pogonazhIds = parsePogonazhIdList(product.attributes?.pogonazh_id);
  const rootCategoryId = Number(product.rootCategoryId) || null;
  const leafHeightCm = resolveExportLeafHeightCm(product);
  let kitPrice = null;
  if (pogonazhIds.length > 0) {
    const kitPricing = await loadInteriorKitParts({
      pogonazhIds,
      excludeRootCategoryId: rootCategoryId,
      leafHeightCm,
    });
    kitPrice = computeInteriorKitPrice(Number(product.price), kitPricing);
  }
  const accessories = await loadPogonazhAccessories({
    productId: product.id,
    pogonazhIds,
    rootCategoryId,
  });
  return { kitPrice, accessories };
};

const renderBlock = async (block, ctx) => {
  if (!block || block.enabled === false) return [];
  const type = String(block.type || "").trim();
  const lines = [];

  if (type === "kit_price") {
    if (!isInteriorDoorProduct(productFromCtx(ctx))) return [];
    const body =
      ctx.kitPrice !== null
        ? applyPlaceholders(block.body || "Стоимость комплекта составляет {kit_price}.", ctx)
        : String(block.fallbackBody || "Стоимость комплекта уточняйте у менеджера.");
    if (body.trim()) lines.push(body.trim());
    return lines;
  }

  if (type === "kit_includes") {
    if (!isInteriorDoorProduct(productFromCtx(ctx))) return [];
    const body = String(block.body || "").trim();
    if (body) lines.push(body);
    return lines;
  }

  if (type === "characteristics") {
    const characteristics = buildVisibleProductCharacteristics(ctx.product.attributes, ctx.attrDefs);
    if (characteristics.length === 0) return [];
    const heading = String(block.heading || "").trim();
    if (heading) lines.push(heading);
    lines.push(...characteristics);
    return lines;
  }

  if (type === "pogonazh_list") {
    if (!isInteriorDoorProduct(productFromCtx(ctx))) return [];
    const accessories = ctx.accessories || [];
    if (accessories.length === 0) return [];
    const heading = String(block.heading || "Погонаж:").trim();
    if (heading) lines.push(heading);
    for (const item of accessories) {
      if (!item.name) continue;
      lines.push(`${item.name} — ${formatRubPrice(item.price)}`);
    }
    return lines;
  }

  if (type === "store_info") {
    const body = String(block.body || "");
    const split = body.split("\n").map((line) => line.trimEnd());
    return split;
  }

  if (type === "text") {
    const body = applyPlaceholders(block.body || "", ctx).trim();
    if (!body) return [];
    return body.split("\n").map((line) => line.trimEnd());
  }

  return lines;
};

const productFromCtx = (ctx) => ctx.product;

const buildDescriptionFromTemplate = async (product, attrDefs, template) => {
  if (!template) {
    const characteristics = buildVisibleProductCharacteristics(product.attributes, attrDefs);
    return truncate(characteristics.join("\n"), MAX_DESCRIPTION_LENGTH);
  }

  const ctx = {
    product,
    attrDefs,
    productName: String(product.name || "").trim(),
    sku: String(product.sku || "").trim(),
    manufacturer: String(product.attributes?.manufacturer || "").trim(),
    category: String(product.category || "").trim(),
    subcategory: String(product.subcategory || "").trim(),
    priceFormatted: formatRubPrice(product.price),
    kitPrice: null,
    kitPriceFormatted: "",
    accessories: [],
  };

  const blockTypes = (template.blocks || []).map((b) => b.type);
  const needsInterior =
    isInteriorDoorProduct(product) &&
    blockTypes.some((type) => type === "kit_price" || type === "pogonazh_list");
  if (needsInterior) {
    const pricing = await buildInteriorPricingContext(product);
    ctx.kitPrice = pricing.kitPrice;
    ctx.kitPriceFormatted = pricing.kitPrice !== null ? formatRubPrice(pricing.kitPrice) : "";
    ctx.accessories = pricing.accessories;
  }

  const lines = [];
  for (const block of template.blocks || []) {
    const rendered = await renderBlock(block, ctx);
    if (rendered.length === 0) continue;
    if (lines.length > 0) lines.push("");
    lines.push(...rendered);
  }

  while (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
  return truncate(lines.join("\n"), MAX_DESCRIPTION_LENGTH);
};

const buildVkDescriptionForProduct = async (product, attrDefs, templates) => {
  const template = resolveTemplateForProduct(product, templates);
  return buildDescriptionFromTemplate(product, attrDefs, template);
};

module.exports = {
  normalizeList,
  matchSpecificityScore,
  productMatchesRules,
  resolveTemplateForProduct,
  buildDescriptionFromTemplate,
  buildVkDescriptionForProduct,
  INTERIOR_DOORS_CATEGORY_SLUG,
};