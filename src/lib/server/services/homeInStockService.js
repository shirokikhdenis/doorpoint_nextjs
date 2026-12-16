const homeInStockRepository = require("../repositories/homeInStockRepository");
const productRepository = require("../repositories/productRepository");
const storefrontSettingsRepository = require("../repositories/storefrontSettingsRepository");
const {
  HOME_IN_STOCK_SECTIONS,
  getHomeInStockSectionMeta,
  normalizeHomeInStockSection,
  clampProductLimit,
} = require("../domain/homeInStock");

const invalidateCache = () => {
  /* storefront cache invalidated by admin route via invalidateStorefrontCache */
};

const buildAdminBlock = async (settings) => {
  const meta = getHomeInStockSectionMeta(settings.sectionCode);
  const [products, rootCategoryId] = await Promise.all([
    homeInStockRepository.listProducts(settings.sectionCode),
    homeInStockRepository.findRootCategoryIdBySlug(meta?.rootCategorySlug),
  ]);
  return {
    sectionCode: settings.sectionCode,
    settings: {
      isEnabled: settings.isEnabled,
      productLimit: settings.productLimit,
      title: settings.title,
    },
    catalogPage: settings.catalogPage,
    rootCategorySlug: settings.rootCategorySlug,
    rootCategoryId,
    products,
  };
};

const getAdminPayload = async () => {
  const settingsList = await homeInStockRepository.listSettings();
  const blocks = await Promise.all(settingsList.map((settings) => buildAdminBlock(settings)));
  return { blocks };
};

const updateSettings = async (sectionCode, patch) => {
  const code = normalizeHomeInStockSection(sectionCode);
  if (!code) {
    return { ok: false, status: 400, message: "Некорректная секция" };
  }
  const updated = await homeInStockRepository.updateSettings(code, {
    isEnabled: patch.isEnabled,
    productLimit:
      patch.productLimit !== undefined ? clampProductLimit(patch.productLimit) : undefined,
    title: patch.title !== undefined ? String(patch.title || "").trim() : undefined,
  });
  invalidateCache();
  if (!updated) return { ok: false, status: 400, message: "Не удалось сохранить настройки" };
  return { ok: true, settings: updated };
};

const addProduct = async (sectionCode, productId) => {
  const code = normalizeHomeInStockSection(sectionCode);
  if (!code) {
    return { ok: false, status: 400, message: "Некорректная секция" };
  }
  const row = await homeInStockRepository.addProduct(code, productId);
  invalidateCache();
  if (!row) {
    return {
      ok: false,
      status: 400,
      message: "Товар не найден, уже добавлен или не относится к этой витрине",
    };
  }
  return { ok: true, item: row };
};

const removeProduct = async (sectionCode, productId) => {
  const code = normalizeHomeInStockSection(sectionCode);
  if (!code) {
    return { ok: false, status: 400, message: "Некорректная секция" };
  }
  const deleted = await homeInStockRepository.removeProduct(code, productId);
  invalidateCache();
  if (!deleted) return { ok: false, status: 404, message: "Товар не найден в списке" };
  return { ok: true };
};

const moveProduct = async (sectionCode, productId, direction) => {
  const code = normalizeHomeInStockSection(sectionCode);
  if (!code) {
    return { ok: false, status: 400, message: "Некорректная секция" };
  }
  if (direction !== "up" && direction !== "down") {
    return { ok: false, status: 400, message: "Некорректное направление" };
  }
  const pool = await homeInStockRepository.moveProduct(code, productId, direction);
  invalidateCache();
  if (!pool) return { ok: false, status: 404, message: "Товар не найден в списке" };
  return { ok: true, products: pool };
};

const loadSectionCards = async (sectionCode) => {
  const settings = await homeInStockRepository.getSettings(sectionCode);
  if (!settings?.isEnabled) return null;

  const productIds = await homeInStockRepository.listProductIds(sectionCode, {
    limit: settings.productLimit,
  });
  if (productIds.length === 0) return null;

  const storefrontSettings = await storefrontSettingsRepository.getStorefrontSettings();
  const { items } = await productRepository.listProducts({
    productIds,
    limit: productIds.length,
    offset: 0,
    sort: "popularity",
    attributeFilters: {},
    includeKitPrice: storefrontSettings.showCatalogKitPrice,
  });

  const byId = new Map(items.map((item) => [Number(item.id), item]));
  const products = productIds.map((id) => byId.get(id)).filter(Boolean);
  if (products.length === 0) return null;

  return {
    enabled: true,
    title: settings.title,
    catalogPage: settings.catalogPage,
    products,
  };
};

const getPublicHomeInStockBlocks = async () => {
  const [entryInStock, interiorInStock] = await Promise.all(
    HOME_IN_STOCK_SECTIONS.map((code) => loadSectionCards(code)),
  );
  return { entryInStock, interiorInStock };
};

module.exports = {
  getAdminPayload,
  updateSettings,
  addProduct,
  removeProduct,
  moveProduct,
  getPublicHomeInStockBlocks,
  invalidateCache,
};
