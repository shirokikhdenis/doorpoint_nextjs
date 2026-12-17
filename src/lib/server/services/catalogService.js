const { resolveCollectionAttrCode } = require("../domain/collectionAttrCode");
const productRepository = require("../repositories/productRepository");
const catalogPageRepository = require("../repositories/catalogPageRepository");
const storefrontSettingsRepository = require("../repositories/storefrontSettingsRepository");
const catalogPageLabelRepository = require("../repositories/catalogPageLabelRepository");
const subcategoryRepository = require("../repositories/subcategoryRepository");
const { loadRelatedCollectionDoors, readProductAttrValue } = require("../domain/collectionRelatedDoors");
const { loadRelatedSubcategoryDoors } = require("../domain/subcategoryRelatedDoors");
const { loadFinishOptionsForProduct } = require("../domain/doorFinishes");
const { loadHardwareServicesForProduct } = require("../domain/doorHardwareServices");
const { loadGlassOptionsForProduct } = require("../domain/doorGlassOptions");
const { loadManufacturerModules } = require("../domain/doorManufacturerModules");
const { attachManufacturerBrand } = require("../domain/productManufacturerBrand");
const { resolveFinishPickerTemplateId } = require("../domain/doorFinishPickerSettings");
const doorFinishPickerSettingsRepository = require("../repositories/doorFinishPickerSettingsRepository");
const doorFactoryFittingBrandRepository = require("../repositories/doorFactoryFittingBrandRepository");
const { FACTORY_SECTIONS } = require("../../factory-sections-config");
const { manufacturerSlug } = require("../../factory-slug");
const factoryStorefrontService = require("./factoryStorefrontService");

const HANDLES_SUBCATEGORY_SLUGS = ["handles", "ручки"];

const shuffle = (items) => {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

const parseCsv = (value) =>
  String(value || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

/** Express может отдать catalogPage массивом при дублях в query string */
const normalizeCatalogPageFromQuery = (query = {}) => {
  const raw = query.catalogPage;
  if (raw === undefined || raw === null) return "";
  const first = Array.isArray(raw) ? raw[0] : raw;
  return String(first || "").trim();
};

const buildCatalogFilters = (query) => {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  const attributeFilters = {};
  Object.entries(query).forEach(([key, rawValue]) => {
    if (!key.startsWith("attr_")) return;
    const attrCode = key.replace(/^attr_/, "");
    if (Array.isArray(rawValue)) {
      const values = rawValue.map((item) => String(item || "").trim()).filter(Boolean);
      if (values.length > 0) {
        attributeFilters[attrCode] = values;
      }
      return;
    }
    const value = String(rawValue || "").trim();
    if (!value) return;
    attributeFilters[attrCode] = value;
  });

  let minPrice = Number.isFinite(Number(query.minPrice)) ? Number(query.minPrice) : null;
  let maxPrice = Number.isFinite(Number(query.maxPrice)) ? Number(query.maxPrice) : null;
  if (minPrice === 0 && maxPrice === 0) {
    minPrice = null;
    maxPrice = null;
  }

  return {
    search: String(query.search || "").trim(),
    sort: String(query.sort || "popularity"),
    categories: parseCsv(query.categories),
    subcategories: parseCsv(query.subcategories),
    attributeFilters,
    minPrice,
    maxPrice,
    onSale: ["1", "true", "yes"].includes(String(query.onSale || "").trim().toLowerCase()),
    limit,
    offset: (page - 1) * limit,
    page,
    catalogPage: normalizeCatalogPageFromQuery(query),
    scopeCategories: [],
    scopeSubcategories: [],
    scopeOr: false
  };
};

const getProducts = async (query) => {
  const filters = buildCatalogFilters(query);
  if (filters.catalogPage) {
    const page = await catalogPageRepository.findCatalogPageBySlug(filters.catalogPage);
    if (page) {
      const filterAttrs = page.filterAttributes || [];
      if (filterAttrs.length > 0) {
        const allowedCodes = new Set(filterAttrs.map((a) => a.code));
        // Витрина межкомнатных может держать в сайдбаре `ottenok` вместо `color`,
        // но ряд пиктограмм Браво и прямые ссылки шлют attr_color — его нельзя выкидывать.
        const passthroughAttrCodes = new Set(["color"]);
        // Числовые диапазоны приходят как `thickness_min` / `thickness_max` — нужно
        // нормализовать ключ перед проверкой, иначе фильтр тихо выкидывается.
        Object.keys(filters.attributeFilters).forEach((rawCode) => {
          const baseCode = rawCode.replace(/_(min|max)$/, "");
          if (passthroughAttrCodes.has(baseCode)) return;
          if (!allowedCodes.has(baseCode)) delete filters.attributeFilters[rawCode];
        });
      }

      const pageCats = (page.categories || []).map((c) => c.slug);
      const pageSubs = (page.subcategories || []).map((s) => s.slug);
      const pageSubRows = page.subcategories || [];
      const hasCats = pageCats.length > 0;
      const hasSubs = pageSubs.length > 0;

      if (hasCats && hasSubs) {
        filters.scopeCategories = pageCats;
        filters.scopeSubcategories = pageSubs;
        filters.scopeOr = true;
      } else if (hasCats) {
        filters.scopeCategories = pageCats;
      } else if (hasSubs) {
        filters.scopeSubcategories = pageSubs;
      }

      if (hasCats || hasSubs) {
        const userCats = filters.categories;
        const userSubs = filters.subcategories;

        if (userCats.length > 0) {
          if (hasCats) {
            filters.categories = userCats.filter((slug) => pageCats.includes(slug));
          } else {
            const parents = new Set(pageSubRows.map((s) => s.categorySlug).filter(Boolean));
            filters.categories = userCats.filter((slug) => parents.has(slug));
          }
        } else {
          filters.categories = [];
        }

        if (userSubs.length > 0) {
          if (hasSubs) {
            filters.subcategories = userSubs.filter((slug) => pageSubs.includes(slug));
          } else {
            const allowed = await subcategoryRepository.listSubcategorySlugsUnderCategorySlugs(pageCats);
            const allowedSet = new Set(allowed);
            filters.subcategories = userSubs.filter((slug) => allowedSet.has(slug));
          }
        } else {
          filters.subcategories = [];
        }
      }
    }
  }

  // Пиктограммы Браво шлют attr_color без подкатегории. Без покрытия (ПЭТ/экошпон…)
  // фильтр по цвету на «всех категориях» выглядит сломанным — выводим покрытие по цвету.
  const selectedColors = (() => {
    const raw = filters.attributeFilters?.color;
    if (Array.isArray(raw)) {
      return raw.map((item) => String(item || "").trim()).filter(Boolean);
    }
    const value = String(raw || "").trim();
    return value ? [value] : [];
  })();
  if (
    productRepository.isBravoManufacturerSelected(filters) &&
    selectedColors.length > 0 &&
    (!Array.isArray(filters.subcategories) || filters.subcategories.length === 0)
  ) {
    const attributeFiltersWithoutColor = { ...(filters.attributeFilters || {}) };
    delete attributeFiltersWithoutColor.color;
    const inferred = await productRepository.listBravoCoatingSubcategorySlugsForColors(
      { ...filters, attributeFilters: attributeFiltersWithoutColor },
      selectedColors,
    );
    if (inferred.length > 0) {
      if (filters.scopeCategories?.length) {
        const allowed = await subcategoryRepository.listSubcategorySlugsUnderCategorySlugs(
          filters.scopeCategories,
        );
        const allowedSet = new Set(allowed);
        filters.subcategories = inferred.filter((slug) => allowedSet.has(slug));
      } else {
        filters.subcategories = inferred;
      }
    }
  }

  const storefrontSettings = await storefrontSettingsRepository.getStorefrontSettings();
  const productFilters = {
    ...filters,
    includeKitPrice: storefrontSettings.showCatalogKitPrice,
  };
  const [{ total, items }, colorFacets] = await Promise.all([
    productRepository.listProducts(productFilters),
    productRepository.listBravoColorFacets(filters),
  ]);
  return {
    items,
    total,
    page: filters.page,
    limit: filters.limit,
    totalPages: Math.max(1, Math.ceil(total / filters.limit)),
    colorFacets,
  };
};

const getFilterMeta = async (query = {}) => {
  const pageSlug = normalizeCatalogPageFromQuery(query);
  const filters = {};
  let labels = [];
  let collapsedFilterSections = null;
  let page = null;
  if (pageSlug) {
    page = await catalogPageRepository.findCatalogPageBySlug(pageSlug);
    if (page) {
      collapsedFilterSections = page.collapsedFilterSections ?? null;
      const labelRows = await catalogPageLabelRepository.listByCatalogPageId(page.id);
      labels = labelRows.map((label) => ({
        id: label.id,
        title: label.title,
        imageUrl: label.imageUrl,
        sortOrder: label.sortOrder,
        filters: label.filters,
      }));

      const filterAttrs = page.filterAttributes || [];
      if (filterAttrs.length > 0) {
        filters.allowedAttributeIds = filterAttrs.map((a) => a.id);
      }

      const pageCats = (page.categories || []).map((c) => c.slug);
      const pageSubs = (page.subcategories || []).map((s) => s.slug);
      if (pageCats.length > 0 && pageSubs.length > 0) {
        filters.scopeCategories = pageCats;
        filters.scopeSubcategories = pageSubs;
        filters.scopeOr = true;
      } else if (pageCats.length > 0) {
        filters.categories = pageCats;
      } else if (pageSubs.length > 0) {
        filters.subcategorySlugs = pageSubs;
      }
    }
  }
  const [meta, storefrontSettings, collectionAttrCode] = await Promise.all([
    productRepository.listFilterMeta(filters),
    storefrontSettingsRepository.getStorefrontSettings(),
    resolveCollectionAttrCode(),
  ]);
  const interiorCatalogSlugs = new Set(["dveri-mezhkomnatnyye", "interior-doors"]);
  const manufacturerCollectionTree =
    storefrontSettings.showCatalogManufacturerTree && interiorCatalogSlugs.has(pageSlug)
      ? await productRepository.listManufacturerCollectionTree(filters, collectionAttrCode)
      : [];
  return {
    ...meta,
    labels,
    collapsedFilterSections,
    ...(page
      ? {
          cardsPerRow: page.cardsPerRow,
          gridRows: page.gridRows,
          cardImageHeight: page.cardImageHeight,
        }
      : {}),
    manufacturerCollectionTree,
    collectionAttrCode,
  };
};

const listCatalogPages = async () => catalogPageRepository.listCatalogPages();

const pickRandomHandles = async ({ count = 6, excludeIds = [], manufacturer = "" } = {}) => {
  const limit = Math.min(64, Math.max(count * 8, 24));
  const exclude = new Set(excludeIds.map((id) => Number(id)).filter((id) => id > 0));
  const fittingsManufacturer = String(manufacturer || "").trim();
  const result = await getProducts({
    categories: "fittings",
    subcategories: HANDLES_SUBCATEGORY_SLUGS.join(","),
    limit,
    page: 1,
    sort: "popularity",
    ...(fittingsManufacturer ? { attr_manufacturer: fittingsManufacturer } : {}),
  });
  const pool = result.items.filter((item) => !exclude.has(Number(item.id)));
  return shuffle(pool).slice(0, count);
};

const INTERIOR_DOORS_CATEGORY_SLUG = "interior-doors";
const ENTRY_DOORS_CATEGORY_SLUG = "entry-doors";

const attachEntryDoorExtras = async (product, settings) => {
  if (!product || product.categorySlug !== ENTRY_DOORS_CATEGORY_SLUG) {
    return product;
  }
  const relatedSubcategoryDoors = await loadRelatedSubcategoryDoors({
    product,
    getProducts,
    shuffle,
    count: settings?.subcategoryDoorsCardsPerRow || 4,
  });
  return {
    ...product,
    ...(relatedSubcategoryDoors ? { relatedSubcategoryDoors } : {}),
  };
};

const attachInteriorDoorExtras = async (product, settings) => {
  if (!product || product.categorySlug !== INTERIOR_DOORS_CATEGORY_SLUG) {
    return product;
  }
  const manufacturer = readProductAttrValue(product, "manufacturer");
  const fittingsManufacturer = manufacturer
    ? await doorFactoryFittingBrandRepository.getFittingsManufacturerForDoorFactory(manufacturer)
    : "";
  const collectionDoorsCount = settings?.collectionDoorsCardsPerRow || 4;
  const suggestedHandlesCount = settings?.suggestedHandlesCardsPerRow || 6;

  const [suggestedHandles, relatedCollectionDoors, finishOptionsRaw, pickerSettings, moduleSettings, hardwareServiceOptions, glassUpgradeOptions] =
    await Promise.all([
      pickRandomHandles({ count: suggestedHandlesCount, manufacturer: fittingsManufacturer }),
      loadRelatedCollectionDoors({ product, getProducts, count: collectionDoorsCount }),
      loadFinishOptionsForProduct(product),
      doorFinishPickerSettingsRepository.getDoorFinishPickerSettings(),
      manufacturer ? loadManufacturerModules(manufacturer) : Promise.resolve(null),
      loadHardwareServicesForProduct(product),
      loadGlassOptionsForProduct(product),
    ]);

  const finishPickerEnabled = moduleSettings?.finishPickerEnabled !== false;
  const finishOptions = finishOptionsRaw && finishPickerEnabled
    ? {
        ...finishOptionsRaw,
        pickerTemplateId: resolveFinishPickerTemplateId(pickerSettings),
      }
    : null;

  const hideGlassVariants = Boolean(glassUpgradeOptions);

  return {
    ...product,
    suggestedHandles,
    ...(settings?.hardwareKitEnabled
      ? {
          hardwareKit: {
            enabled: true,
            butterflyHingesPerDoor: settings.butterflyHingesPerDoor,
            hiddenHingesPerDoor: settings.hiddenHingesPerDoor,
          },
        }
      : {}),
    ...(relatedCollectionDoors ? { relatedCollectionDoors } : {}),
    ...(finishOptions ? { finishOptions } : {}),
    ...(hardwareServiceOptions ? { hardwareServiceOptions } : {}),
    ...(glassUpgradeOptions ? { glassUpgradeOptions } : {}),
    ...(hideGlassVariants ? { glassVariants: [] } : {}),
  };
};

const attachProductPageExtras = async (product) => {
  if (!product) return null;
  const doorOfWeekService = require("./doorOfWeekService");
  const settings = await storefrontSettingsRepository.getStorefrontSettings();
  const withBrand = await attachManufacturerBrand(product);
  const withEntryDoors = await attachEntryDoorExtras(withBrand, settings);
  const withInterior = await attachInteriorDoorExtras(withEntryDoors, settings);
  const doorOfWeek = await doorOfWeekService.getActiveContextForProduct(product.id);
  return {
    ...withInterior,
    doorOfWeek,
    relatedFittingsCardsPerRow: settings.relatedFittingsCardsPerRow,
    collectionDoorsCardsPerRow: settings.collectionDoorsCardsPerRow,
    suggestedHandlesCardsPerRow: settings.suggestedHandlesCardsPerRow,
    subcategoryDoorsCardsPerRow: settings.subcategoryDoorsCardsPerRow,
  };
};

const getProductById = async (id) => {
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    return null;
  }
  const product = await productRepository.getProductById(numericId);
  return product ? attachProductPageExtras(product) : null;
};

const getProductByRef = async (ref) => {
  const raw = String(ref || "").trim();
  if (!raw) return null;
  if (/^\d+$/.test(raw)) {
    return getProductById(raw);
  }
  const product = await productRepository.getProductBySlug(raw);
  return product ? attachProductPageExtras(product) : null;
};

const listActiveProductSlugs = async () => productRepository.listActiveProductSlugs();
const findCatalogPageBySlug = async (slug) => catalogPageRepository.findCatalogPageBySlug(slug);

const catalogPageScopeConstraints = (page) => {
  const pageCats = (page.categories || []).map((category) => category.slug);
  const pageSubs = (page.subcategories || []).map((subcategory) => subcategory.slug);
  if (pageCats.length > 0 && pageSubs.length > 0) {
    return { scopeCategories: pageCats, scopeSubcategories: pageSubs, scopeOr: true };
  }
  if (pageCats.length > 0) return { scopeCategories: pageCats };
  if (pageSubs.length > 0) return { scopeSubcategories: pageSubs };
  return {};
};

const resolveManufacturerNameForCatalogPage = async (catalogPage, manufacturerSlugValue) => {
  const wanted = String(manufacturerSlugValue || "").trim().toLowerCase();
  if (!wanted) return null;

  const fromConfig = FACTORY_SECTIONS.filter((section) => section.catalogPageSlug === catalogPage)
    .flatMap((section) => [...section.manufacturers])
    .find((name) => manufacturerSlug(name).toLowerCase() === wanted);
  if (fromConfig) return fromConfig;

  const sections = await factoryStorefrontService.listPublicFactorySections();
  const matchingSections = FACTORY_SECTIONS.filter((section) => section.catalogPageSlug === catalogPage);
  for (const sectionConfig of matchingSections) {
    const section = sections.find((item) => item.id === sectionConfig.id);
    const found = section?.factories.find(
      (factory) => manufacturerSlug(factory.name).toLowerCase() === wanted,
    );
    if (found?.name) return found.name;
  }

  const page = await catalogPageRepository.findCatalogPageBySlug(catalogPage);
  if (!page) return null;
  return productRepository.findManufacturerNameBySlugInScope(
    catalogPageScopeConstraints(page),
    wanted,
  );
};

module.exports = {
  getProducts,
  getFilterMeta,
  listCatalogPages,
  listActiveProductSlugs,
  findCatalogPageBySlug,
  resolveManufacturerNameForCatalogPage,
  getProductById,
  getProductByRef,
  buildCatalogFilters,
  pickRandomHandles,
  HANDLES_SUBCATEGORY_SLUGS,
};
