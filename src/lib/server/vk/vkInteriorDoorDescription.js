const { query } = require("../db/postgres");
const { truncate } = require("./vkApiClient");
const {
  INTERIOR_DOORS_CATEGORY_SLUG,
  computeInteriorKitPrice,
  loadInteriorKitParts,
  buildPogonazhAccessoriesOrderSql,
  KIT_PART_TRUTHY,
} = require("../domain/interiorKitPrice");
const {
  buildVisibleProductCharacteristics,
  MAX_DESCRIPTION_LENGTH,
} = require("./vkProductDescription");

const VK_STORE_LINES = [
  "Архангельск, ТЦ Новосел",
  "Пр. Московский, д. 25 к. 4, стр. 1",
  "",
  "Бесплатный выезд мастера на замеры",
  "Доставка по Архангельску, Новодвинску, Северодвинску до квартиры и дома",
  "Профессиональный монтаж с гарантией",
];

const KIT_INCLUDES =
  "В комплект входит дверное полотно, коробочный брус — 2,5 шт., наличник — 5 шт.";

const parsePogonazhIdList = (raw) => {
  if (raw === undefined || raw === null) return [];
  const tokens = [];
  const visit = (value) => {
    if (value === undefined || value === null) return;
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    String(value)
      .split(/[\s,;]+/)
      .forEach((piece) => {
        const trimmed = piece.trim();
        if (trimmed) tokens.push(trimmed);
      });
  };
  visit(raw);
  return Array.from(new Set(tokens));
};

const formatRubPrice = (price) => `${Math.round(Number(price) || 0).toLocaleString("ru-RU")} ₽`;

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

const isInteriorDoorProduct = (product) =>
  String(product.rootCategorySlug || "").trim().toLowerCase() === INTERIOR_DOORS_CATEGORY_SLUG;

const buildInteriorDoorVkDescription = async (product, attrDefs) => {
  const lines = [];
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

  if (kitPrice !== null) {
    lines.push(`Стоимость комплекта составляет ${formatRubPrice(kitPrice)}.`);
  } else {
    lines.push("Стоимость комплекта уточняйте у менеджера.");
  }
  lines.push(KIT_INCLUDES);
  lines.push("");

  const characteristics = buildVisibleProductCharacteristics(product.attributes, attrDefs);
  if (characteristics.length > 0) {
    lines.push("Характеристики:");
    lines.push(...characteristics);
    lines.push("");
  }

  const accessories = await loadPogonazhAccessories({
    productId: product.id,
    pogonazhIds,
    rootCategoryId,
  });
  if (accessories.length > 0) {
    lines.push("Погонаж:");
    for (const item of accessories) {
      if (!item.name) continue;
      lines.push(`${item.name} — ${formatRubPrice(item.price)}`);
    }
    lines.push("");
  }

  lines.push(...VK_STORE_LINES);

  return truncate(lines.join("\n"), MAX_DESCRIPTION_LENGTH);
};

module.exports = {
  VK_STORE_LINES,
  KIT_INCLUDES,
  isInteriorDoorProduct,
  buildInteriorDoorVkDescription,
  parsePogonazhIdList,
  formatRubPrice,
};