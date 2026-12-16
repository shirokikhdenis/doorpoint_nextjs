const HOME_IN_STOCK_SECTIONS = ["entry", "interior"];

const HOME_IN_STOCK_SECTION_META = {
  entry: {
    code: "entry",
    title: "Входные двери в наличии",
    catalogPage: "vhodnye-dveri",
    rootCategorySlug: "entry-doors",
  },
  interior: {
    code: "interior",
    title: "Межкомнатные двери в наличии",
    catalogPage: "dveri-mezhkomnatnyye",
    rootCategorySlug: "interior-doors",
  },
};

const normalizeHomeInStockSection = (value) => {
  const code = String(value || "").trim();
  return HOME_IN_STOCK_SECTIONS.includes(code) ? code : null;
};

const getHomeInStockSectionMeta = (section) => {
  const code = normalizeHomeInStockSection(section);
  return code ? HOME_IN_STOCK_SECTION_META[code] : null;
};

const clampProductLimit = (value, fallback = 4) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(48, Math.max(1, Math.round(num)));
};

module.exports = {
  HOME_IN_STOCK_SECTIONS,
  HOME_IN_STOCK_SECTION_META,
  normalizeHomeInStockSection,
  getHomeInStockSectionMeta,
  clampProductLimit,
};
