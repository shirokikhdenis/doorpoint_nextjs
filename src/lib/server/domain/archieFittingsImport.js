/**
 * Archie price list → CSV import row builders (pure functions).
 */

const MANUFACTURER = "Archie";
const MAGNETIC_LATCH_LOCK_TYPE = "Сантехническая магнитная";
const MECHANICAL_LATCH_LOCK_TYPE = "Механическая врезная";
const FLUSH_HINGE_TYPE = "Врезная универсальная";
const BUTTERFLY_HINGE_TYPE = "Бабочка";
const HIDDEN_HINGE_TYPE = "Скрытого монтажа";

const SECTION_RULES = [
  { min: 1, max: 3, kind: "handle", rosette: "Квадрат" },
  { min: 4, max: 4, kind: "handle", rosette: "Квадрат" },
  { min: 5, max: 5, kind: "handle", rosette: "Круг" },
  { min: 6, max: 7, kind: "handle", rosette: "Круг" },
  { min: 8, max: 8, kind: "handle", rosette: "Овал" },
  { min: 9, max: 11, kind: "handle", rosette: "Квадрат" },
  { min: 12, max: 12, kind: "hinge", hingeType: FLUSH_HINGE_TYPE },
  { min: 13, max: 13, kind: "hinge", hingeType: BUTTERFLY_HINGE_TYPE },
  { min: 14, max: 16, kind: "hinge", hingeType: HIDDEN_HINGE_TYPE },
  { min: 17, max: 19, kind: "limiter" },
  { min: 20, max: 20, kind: "latch", lockType: MECHANICAL_LATCH_LOCK_TYPE },
  { min: 21, max: 21, kind: "latch", lockType: MAGNETIC_LATCH_LOCK_TYPE },
  { min: 24, max: 24, kind: "fixator" },
];

const SUBCATEGORY_BY_KIND = {
  handle: "Ручки",
  hinge: "Петли",
  limiter: "Ограничители",
  latch: "Защелки",
  fixator: "Фиксаторы",
};

const NAME_PREFIX_BY_KIND = {
  handle: (sectionNum) => {
    if (sectionNum === 2 || sectionNum === 6) return "Завертка сантехническая Archie";
    if (sectionNum === 3 || sectionNum === 7) return "Накладка Archie";
    if (sectionNum >= 9 && sectionNum <= 11) return "Ручка Archie";
    return "Дверные ручки Archie";
  },
  hinge: () => "Петля Archie",
  limiter: () => "Ограничитель Archie",
  latch: (sectionNum) =>
    sectionNum === 21 ? "Защёлка магнитная Archie" : "Защёлка Archie",
  fixator: () => "Фиксатор Archie",
};

const normalizeShade = (raw) => {
  const value = String(raw || "").trim().replace(/\s+/g, " ");
  if (!value) return "";
  const map = {
    "матовый черный": "Матовый черный",
    "матовый хром": "Матовый хром",
    "императорское золото": "Императорское золото",
    "хром": "Хром",
    "латунь": "Латунь",
    "прозрачный": "Прозрачный",
  };
  const key = value.toLowerCase();
  return map[key] || value;
};

const parseSectionNumber = (headerText) => {
  const match = String(headerText || "").match(/^(\d+)\./);
  return match ? Number(match[1]) : null;
};

const isSectionHeaderRow = (article, description) => {
  const art = String(article || "").trim();
  const desc = String(description || "").trim();
  if (parseSectionNumber(art)) return true;
  if (parseSectionNumber(desc)) return true;
  if (art && !desc && !/^\d+$/.test(art)) return true;
  return false;
};

const parseRetailPrice = (raw) => {
  const cleaned = String(raw || "")
    .replace(/\s/g, "")
    .replace(/р\.?/gi, "")
    .replace(",", ".");
  if (!cleaned || cleaned === "-" || cleaned === "-10") return null;
  const num = Number.parseFloat(cleaned);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.round(num);
};

const slugifyModelKey = (value) =>
  String(value || "")
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[^a-z0-9а-я]+/gi, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

const splitArticleModelColor = (article) => {
  const art = String(article || "").trim();
  if (!art) return { model: "", colorCode: art, displayArticle: art };
  const parts = art.split(/\s+/);
  if (parts.length === 1) return { model: parts[0], colorCode: parts[0], displayArticle: art };
  const last = parts[parts.length - 1];
  const model = parts.slice(0, -1).join(" ");
  return { model, colorCode: last, displayArticle: art };
};

const resolveSectionRule = (sectionNum) => {
  if (!Number.isInteger(sectionNum)) return null;
  return (
    SECTION_RULES.find((rule) => sectionNum >= rule.min && sectionNum <= rule.max) || null
  );
};

const shouldImportSection = (sectionNum) => {
  const rule = resolveSectionRule(sectionNum);
  return Boolean(rule);
};

const buildProductName = ({ kind, sectionNum, model, shade, article }) => {
  const prefix = NAME_PREFIX_BY_KIND[kind](sectionNum);
  const modelPart = model || article;
  const shadePart = shade ? ` ${shade}` : "";
  return `${prefix} ${modelPart}${shadePart}`.replace(/\s+/g, " ").trim();
};

const buildModelKey = ({ kind, model, article }) => {
  const base = model || article;
  if (!base) return "";
  if (kind === "handle") return `archie-${slugifyModelKey(base)}`;
  return `archie-${kind}-${slugifyModelKey(base)}`;
};

const buildSku = (supplierCode, article) => {
  const code = String(supplierCode || "").trim();
  if (code) return `ARCHIE-${code}`;
  const art = String(article || "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^0-9A-Za-zА-Яа-я._/-]+/g, "");
  return `ARCHIE-${art || "UNKNOWN"}`;
};

/**
 * @param {object} row
 * @param {string} row.supplierCode
 * @param {string} row.article
 * @param {string} row.description
 * @param {number|null} row.price
 * @param {string} row.imageUrl
 * @param {number|null} row.sectionNum
 * @returns {null | Record<string, string>}
 */
const buildCsvRowFromPriceRow = (row) => {
  const sectionNum = row.sectionNum;
  if (!shouldImportSection(sectionNum)) return null;

  const price = row.price;
  if (!price) return null;

  const rule = resolveSectionRule(sectionNum);
  const kind = rule.kind;
  const subcategory = SUBCATEGORY_BY_KIND[kind];
  const { model, colorCode, displayArticle } = splitArticleModelColor(row.article);
  const shade = normalizeShade(row.description);
  const name = buildProductName({
    kind,
    sectionNum,
    model,
    shade,
    article: row.article,
  });
  const modelKey = buildModelKey({ kind, model, article: row.article });
  const sku = buildSku(row.supplierCode, row.article);

  const out = {
    sku,
    name,
    category: `Фурнитура>>>${subcategory}`,
    price: String(price),
    model_key: modelKey,
    "attr:manufacturer": MANUFACTURER,
    "attr:manufacturer_id": String(row.supplierCode || "").trim(),
    "attr:color": shade,
    "attr:ottenok": shade,
    "attr:color_article": colorCode || displayArticle,
    "attr:handle_color_code": colorCode,
  };

  if (kind === "handle" && rule.rosette) {
    out["attr:rosette"] = rule.rosette;
  }
  if (kind === "fixator") {
    out["attr:rosette"] = "Квадрат";
  }
  if (kind === "latch" && rule.lockType) {
    out["attr:LOCK_TYPE"] = rule.lockType;
  }
  if (kind === "hinge" && rule.hingeType) {
    out["attr:HINGE_TYPE"] = rule.hingeType;
  }
  if (row.imageUrl) {
    out.imageUrl = row.imageUrl;
  }

  return out;
};

/**
 * Walk raw price rows (already parsed from XLS) and assign section numbers.
 * @param {Array<{supplierCode:string,article:string,description:string,priceRaw:string,imageUrl:string}>} rawRows
 */
const assignSectionsAndBuildCsvRows = (rawRows) => {
  let currentSection = null;
  const csvRows = [];
  const skipped = [];

  for (const raw of rawRows) {
    if (isSectionHeaderRow(raw.article, raw.description)) {
      const fromArt = parseSectionNumber(raw.article);
      const fromDesc = parseSectionNumber(raw.description);
      currentSection = fromArt || fromDesc || currentSection;
      continue;
    }

    const supplierCode = String(raw.supplierCode || "").trim();
    if (!/^\d+$/.test(supplierCode)) {
      skipped.push({ reason: "no_supplier_code", raw });
      continue;
    }

    const price = parseRetailPrice(raw.priceRaw);
    const built = buildCsvRowFromPriceRow({
      supplierCode,
      article: raw.article,
      description: raw.description,
      price,
      imageUrl: raw.imageUrl,
      sectionNum: currentSection,
    });
    if (!built) {
      skipped.push({ reason: "section_or_price", section: currentSection, supplierCode });
      continue;
    }
    csvRows.push(built);
  }

  return { csvRows, skipped };
};

module.exports = {
  MANUFACTURER,
  MAGNETIC_LATCH_LOCK_TYPE,
  FLUSH_HINGE_TYPE,
  BUTTERFLY_HINGE_TYPE,
  parseSectionNumber,
  isSectionHeaderRow,
  parseRetailPrice,
  normalizeShade,
  splitArticleModelColor,
  resolveSectionRule,
  shouldImportSection,
  buildCsvRowFromPriceRow,
  assignSectionsAndBuildCsvRows,
};