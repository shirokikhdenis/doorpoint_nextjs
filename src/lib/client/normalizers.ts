import { toPublicImageSrc } from "@/lib/client/image-src";
import { parseProductBadges, type ProductBadge } from "@/lib/client/product-badges";
import { parseProductFlag } from "@/lib/client/product-flag";

export type { ProductBadge };

export type CatalogPageItem = {
  slug: string;
  name: string;
  isDefault?: boolean;
  cardsPerRow?: number;
  gridRows?: number;
  cardImageHeight?: "default" | "compact";
};
export type CatalogAttributeFilter = {
  code: string;
  name: string;
  type: "number" | "option" | "text" | "boolean";
  unit: string | null;
  values?: string[];
  min?: number;
  max?: number;
};
export type CatalogLabelFilter = { code: string; value: string };
export type CatalogLabel = {
  id: number;
  title: string;
  imageUrl: string | null;
  sortOrder: number;
  filters: CatalogLabelFilter[];
};
export type CatalogManufacturerTreeItem = {
  manufacturer: string;
  collections: string[];
};
export type CatalogMeta = {
  categories: Array<{ slug: string; name: string }>;
  subcategories: Array<{ slug: string; name: string; categorySlug: string }>;
  attributeFilters: CatalogAttributeFilter[];
  price: { min: number; max: number };
  labels: CatalogLabel[];
  /** null — встроенные правила; массив — явная настройка витрины в админке */
  collapsedFilterSections: string[] | null;
  cardsPerRow?: number;
  gridRows?: number;
  cardImageHeight?: "default" | "compact";
  /** Древовидный фильтр фабрика → коллекция (межкомнатные). */
  manufacturerCollectionTree?: CatalogManufacturerTreeItem[];
  /** Код атрибута коллекции в attrs (например productline). */
  collectionAttrCode?: string;
};
export type ProductGlassOption = { id: number; label: string };

/** Sibling color for Bravo catalog cards (pictogram + product photo). */
export type ProductColorOption = {
  id: number;
  slug?: string;
  /** Product name for this color (important for fittings). */
  name?: string;
  color: string;
  /** Product photo for this color (switches the card image). */
  image: string;
  /** Coating pictogram shown as the clickable swatch. */
  swatch: string;
  price: number;
};

/** Bravo storefront color pictogram filter facet. */
export type CatalogColorFacet = {
  color: string;
  swatch: string;
  count: number;
  /** Coating subcategory slug (пэт / экошпон / …) for this color. */
  subcategorySlug?: string;
};

export type ProductCard = {
  id: number;
  sku?: string;
  manufacturerId?: string;
  slug?: string;
  name: string;
  color?: string;
  glass?: string;
  /** Атрибут manufacturer (фабрика). */
  manufacturer?: string;
  image?: string;
  /** Второе фото (hover) из product_images; у входных со склейкой нет. */
  hoverImage?: string;
  category?: string;
  categorySlug?: string;
  price: number;
  isOnSale?: boolean;
  compareAtPrice?: number | null;
  /** Варианты стекла той же модели (тот же model_key + name, тот же color); для чипов в выдаче. */
  glassOptions?: ProductGlassOption[];
  /** Варианты цвета Браво (пиктограммы на витрине). */
  colorOptions?: ProductColorOption[];
  badges?: ProductBadge[];
  /** Произвольный флажок (текст + цвет), независим от hit/sale. */
  flagLabel?: string;
  flagColor?: string;
  /** Цена комплекта (полотно + коробка + наличники) для межкомнатных дверей. */
  kitPrice?: number | null;
};

export type PromotionBanner = {
  id: number;
  title: string;
  subtitle: string;
  backgroundImageUrl: string;
  catalogPageSlug: string;
  filterManufacturer?: string;
  filterCollection?: string;
  sortOrder: number;
  isActive: boolean;
  href: string;
};

export type VariantAttribute = {
  code: string;
  name: string;
  value: string;
  rawValue?: string;
  isVariantAxis?: boolean;
};
export type Variant = {
  sku: string;
  price: number;
  image?: string;
  manufacturerId?: string | null;
  attributes: VariantAttribute[];
};
export type ColorVariant = {
  id: number;
  slug?: string;
  color: string;
  image: string;
  isCurrent: boolean;
};
export type GlassVariant = {
  id: number;
  slug?: string;
  glass: string;
  image: string;
  isCurrent: boolean;
};
export type AccessoryItem = {
  id: number;
  sku: string;
  name: string;
  price: number;
  image: string;
  category: string;
  attributes: Array<{ code: string; name: string; value: string }>;
};
export type RelatedFittingItem = {
  id: number;
  sku: string;
  slug?: string;
  name: string;
  price: number;
  image: string;
  subcategory: string;
  group:
    | "magnetic_latch"
    | "fixator"
    | "flush_hinge"
    | "butterfly_hinge"
    | "limiter"
    | "shootbolt";
};
export type RelatedFittings = {
  items: RelatedFittingItem[];
};
export type RelatedCollectionDoors = {
  collectionName: string;
  catalogHref: string;
  items: ProductCard[];
};
export type DoorFinishItem = {
  id: number;
  name: string;
  image: string;
  priceDelta: number;
};
export type DoorFinishGroup = {
  key: string;
  title: string;
  items: DoorFinishItem[];
};
export type DoorFinishOptions = {
  manufacturerName: string;
  groups: DoorFinishGroup[];
  pickerTemplateId?: string | null;
};
export type DoorHardwareServiceItem = {
  id: number;
  code: string;
  name: string;
  price: number;
};
export type DoorHardwareServiceOptions = {
  manufacturerName: string;
  items: DoorHardwareServiceItem[];
};
export type DoorGlassUpgradeItem = {
  id: number;
  name: string;
  priceDelta: number;
};
export type DoorGlassUpgradeOptions = {
  parentSku: string;
  bySku: Record<string, DoorGlassUpgradeItem[]>;
};
export type KitPart = {
  id: number;
  sku: string;
  name: string;
  price: number;
};
export type KitPricing = {
  available: boolean;
  korobkaQty: number;
  nalichnikQty: number;
  korobka: KitPart | null;
  nalichnik: KitPart | null;
  leafHeightCm?: number | null;
};
export type KitPricingByLeafHeight = {
  200?: KitPricing | null;
  230?: KitPricing | null;
};
export type ProductData = {
  id: number;
  sku?: string;
  slug?: string;
  name: string;
  price: number;
  isOnSale?: boolean;
  compareAtPrice?: number | null;
  image?: string;
  images: string[];
  category?: string;
  categorySlug?: string;
  subcategory?: string;
  subcategorySlug?: string;
  attributes: Array<{ code: string; name: string; value: string }>;
  variants: Variant[];
  colorVariants: ColorVariant[];
  glassVariants: GlassVariant[];
  accessories: AccessoryItem[];
  relatedFittings: RelatedFittings;
  suggestedHandles?: ProductCard[];
  relatedCollectionDoors?: RelatedCollectionDoors;
  relatedSubcategoryDoors?: RelatedCollectionDoors;
  finishOptions?: DoorFinishOptions;
  hardwareServiceOptions?: DoorHardwareServiceOptions;
  glassUpgradeOptions?: DoorGlassUpgradeOptions;
  manufacturerName?: string;
  manufacturerLogo?: string;
  manufacturerId?: string | null;
  badges?: ProductBadge[];
  flagLabel?: string;
  flagColor?: string;
  kitPricing?: KitPricing | null;
  kitPricingByLeafHeight?: KitPricingByLeafHeight | null;
  kitPrice?: number | null;
  relatedFittingsCardsPerRow?: number;
  collectionDoorsCardsPerRow?: number;
  suggestedHandlesCardsPerRow?: number;
  subcategoryDoorsCardsPerRow?: number;
  hardwareKit?: {
    enabled: boolean;
    butterflyHingesPerDoor: number;
    hiddenHingesPerDoor: number;
  };
  doorOfWeek?: {
    isActive: boolean;
    discountPercent: number;
  };
};

export type AdminCatalogPage = {
  id: number;
  name: string;
  slug: string;
  sortOrder: number;
  isActive: boolean;
  isDefault: boolean;
  seoTitle?: string | null;
  seoDescription?: string | null;
  categories: Array<{ id: number; name: string; slug: string }>;
  subcategories: Array<{ id: number; name: string; slug: string; categorySlug: string | null }>;
  filterAttributes: Array<{ id: number; code: string; name: string; type: string }>;
  collapsedFilterSections: string[] | null;
  cardsPerRow: number;
  gridRows: number;
  cardImageHeight: "default" | "compact";
};

export type AdminBootstrap = {
  categories: Array<{ id: number; name: string; slug: string }>;
  subcategories: Array<{ id: number; name: string; slug?: string; categoryId: number }>;
  attributes: Array<{ id: number; name: string; code: string; isVariantAxis?: boolean }>;
  products: Array<{ id: number; sku: string; name: string }>;
  catalogPages: AdminCatalogPage[];
};

const asArray = <T>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);

const optionalPositiveInt = (value: unknown): number | undefined => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : undefined;
};

const clampHingesPerDoor = (value: unknown) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return 2;
  return Math.min(6, Math.max(1, Math.round(n)));
};

const normalizeHardwareKit = (value: unknown) => {
  if (!value || typeof value !== "object") return undefined;
  const row = value as Record<string, unknown>;
  if (row.enabled !== true) return undefined;
  return {
    enabled: true as const,
    butterflyHingesPerDoor: clampHingesPerDoor(row.butterflyHingesPerDoor),
    hiddenHingesPerDoor: clampHingesPerDoor(row.hiddenHingesPerDoor),
  };
};

export const normalizeCatalogPages = (value: unknown): CatalogPageItem[] =>
  asArray<Record<string, unknown>>(value).map((entry) => ({
    slug: String(entry.slug || ""),
    name: String(entry.name || ""),
    isDefault: Boolean(entry.isDefault),
    cardsPerRow: optionalPositiveInt(entry.cardsPerRow),
    gridRows: optionalPositiveInt(entry.gridRows),
    cardImageHeight: entry.cardImageHeight === "compact" ? "compact" : "default",
  }));

export const normalizeCatalogMeta = (value: unknown): CatalogMeta => {
  const source = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const price = (source.price && typeof source.price === "object" ? source.price : {}) as Record<
    string,
    unknown
  >;
  return {
    categories: asArray<CatalogMeta["categories"][number]>(source.categories),
    subcategories: asArray<CatalogMeta["subcategories"][number]>(source.subcategories),
    attributeFilters: asArray<Record<string, unknown>>(source.attributeFilters).map((entry) => {
      const type = String(entry.type || "text") as CatalogAttributeFilter["type"];
      return {
        code: String(entry.code || ""),
        name: String(entry.name || ""),
        type,
        unit: entry.unit ? String(entry.unit) : null,
        values: type !== "number" ? asArray<string>(entry.values).map(String) : undefined,
        min: type === "number" ? Number(entry.min) || 0 : undefined,
        max: type === "number" ? Number(entry.max) || 0 : undefined,
      };
    }),
    price: {
      min: Number(price.min) || 0,
      max: Number(price.max) || 0,
    },
    labels: asArray<Record<string, unknown>>(source.labels).map((entry) => ({
      id: Number(entry.id) || 0,
      title: String(entry.title || ""),
      imageUrl:
        entry.imageUrl != null && entry.imageUrl !== ""
          ? toPublicImageSrc(String(entry.imageUrl))
          : null,
      sortOrder: Number(entry.sortOrder) || 0,
      filters: asArray<Record<string, unknown>>(entry.filters)
        .map((f) => ({
          code: String(f.code || "").trim(),
          value: String(f.value || "").trim(),
        }))
        .filter((f) => f.code && f.value),
    })),
    collapsedFilterSections: Array.isArray(source.collapsedFilterSections)
      ? source.collapsedFilterSections.map(String).filter(Boolean)
      : null,
    cardsPerRow: optionalPositiveInt(source.cardsPerRow),
    gridRows: optionalPositiveInt(source.gridRows),
    cardImageHeight:
      source.cardImageHeight === "compact"
        ? "compact"
        : source.cardImageHeight === "default"
          ? "default"
          : undefined,
    manufacturerCollectionTree: asArray<Record<string, unknown>>(source.manufacturerCollectionTree)
      .map((entry) => {
        const manufacturer = String(entry.manufacturer || "").trim();
        const collections = asArray<string>(entry.collections).map(String).filter(Boolean);
        if (!manufacturer || collections.length === 0) return null;
        return { manufacturer, collections };
      })
      .filter((entry): entry is CatalogManufacturerTreeItem => entry !== null),
    collectionAttrCode:
      source.collectionAttrCode != null && String(source.collectionAttrCode).trim()
        ? String(source.collectionAttrCode).trim()
        : undefined,
  };
};

const parseGlassOptions = (raw: unknown): ProductGlassOption[] => {
  let arr: unknown[] = [];
  if (Array.isArray(raw)) arr = raw;
  else if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw) as unknown;
      arr = Array.isArray(parsed) ? parsed : [];
    } catch {
      arr = [];
    }
  }
  return arr
    .map((entry) => {
      const o = entry && typeof entry === "object" ? (entry as Record<string, unknown>) : {};
      const id = Number(o.id);
      const label = String(o.label || "");
      if (!Number.isInteger(id) || id <= 0 || !label.trim()) return null;
      return { id, label: label.trim() };
    })
    .filter(Boolean) as ProductGlassOption[];
};

const normalizeOptionalImage = (value: unknown) => {
  const src = toPublicImageSrc(value != null ? String(value) : "");
  return src || undefined;
};

const parseColorOptions = (raw: unknown): ProductColorOption[] => {
  let arr: unknown[] = [];
  if (Array.isArray(raw)) arr = raw;
  else if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw) as unknown;
      arr = Array.isArray(parsed) ? parsed : [];
    } catch {
      arr = [];
    }
  }
  return arr
    .map((entry) => {
      const o = entry && typeof entry === "object" ? (entry as Record<string, unknown>) : {};
      const id = Number(o.id);
      const color = String(o.color || "").trim();
      if (!Number.isInteger(id) || id <= 0 || !color) return null;
      const image = normalizeOptionalImage(o.image) || "";
      const swatch = normalizeOptionalImage(o.swatch) || image;
      return {
        id,
        slug: o.slug ? String(o.slug) : undefined,
        name: o.name ? String(o.name) : undefined,
        color,
        image,
        swatch,
        price: Number(o.price) || 0,
      };
    })
    .filter(Boolean) as ProductColorOption[];
};

export const normalizeProductsResponse = (value: unknown): ProductCard[] => {
  const source = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  return asArray<Record<string, unknown>>(source.items).map((item) => ({
    id: Number(item.id) || 0,
    sku: item.sku ? String(item.sku) : undefined,
    manufacturerId: item.manufacturerId ? String(item.manufacturerId).trim() || undefined : undefined,
    slug: item.slug ? String(item.slug) : undefined,
    name: String(item.name || ""),
    color: item.color ? String(item.color) : undefined,
    glass: item.glass ? String(item.glass) : undefined,
    manufacturer: item.manufacturer ? String(item.manufacturer).trim() || undefined : undefined,
    image: normalizeOptionalImage(item.image),
    hoverImage: normalizeOptionalImage(item.hoverImage),
    category: item.category ? String(item.category) : undefined,
    categorySlug: item.categorySlug ? String(item.categorySlug) : undefined,
    price: Number(item.price) || 0,
    isOnSale: item.isOnSale === true,
    compareAtPrice:
      item.compareAtPrice === null || item.compareAtPrice === undefined
        ? null
        : Number(item.compareAtPrice),
    glassOptions: parseGlassOptions(item.glassOptions),
    colorOptions: parseColorOptions(item.colorOptions),
    badges: parseProductBadges(item.badges),
    ...parseProductFlag(item.flagLabel, item.flagColor),
    kitPrice:
      item.kitPrice === null || item.kitPrice === undefined
        ? null
        : Number(item.kitPrice) || null,
  }));
};

export const normalizeColorFacets = (value: unknown): CatalogColorFacet[] => {
  const source =
    value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>).colorFacets
      : value;
  const facets: CatalogColorFacet[] = [];
  for (const entry of asArray<Record<string, unknown>>(source)) {
    const color = String(entry.color || "").trim();
    if (!color) continue;
    const subcategorySlug = String(entry.subcategorySlug || "").trim();
    facets.push({
      color,
      swatch: normalizeOptionalImage(entry.swatch) || "",
      count: Number(entry.count) || 0,
      ...(subcategorySlug ? { subcategorySlug } : {}),
    });
  }
  return facets;
};

const normalizeRelatedFittingItem = (
  entry: Record<string, unknown>,
  group: RelatedFittingItem["group"],
): RelatedFittingItem => ({
  id: Number(entry.id) || 0,
  sku: String(entry.sku || ""),
  name: String(entry.name || ""),
  price: Number(entry.price) || 0,
  image: toPublicImageSrc(String(entry.image || "")),
  slug: entry.slug ? String(entry.slug) : undefined,
  subcategory: String(entry.subcategory || ""),
  group,
});

const RELATED_FITTING_GROUPS = new Set<RelatedFittingItem["group"]>([
  "magnetic_latch",
  "fixator",
  "flush_hinge",
  "butterfly_hinge",
  "limiter",
  "shootbolt",
]);

const normalizeRelatedFittingGroup = (value: unknown): RelatedFittingItem["group"] => {
  const raw = String(value || "").trim();
  if (RELATED_FITTING_GROUPS.has(raw as RelatedFittingItem["group"])) {
    return raw as RelatedFittingItem["group"];
  }
  return "fixator";
};

const normalizeRelatedFittings = (value: unknown): RelatedFittings => {
  const source = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  if (Array.isArray(source.items)) {
    return {
      items: asArray<Record<string, unknown>>(source.items).map((entry) =>
        normalizeRelatedFittingItem(entry, normalizeRelatedFittingGroup(entry.group)),
      ),
    };
  }
  return { items: [] };
};

const normalizeRelatedCollectionDoors = (value: unknown): RelatedCollectionDoors | undefined => {
  if (!value || typeof value !== "object") return undefined;
  const source = value as Record<string, unknown>;
  const collectionName = String(source.collectionName || "").trim();
  if (!collectionName) return undefined;
  const items = normalizeProductsResponse({ items: source.items });
  if (items.length === 0) return undefined;
  const catalogHref = String(source.catalogHref || "").trim();
  return {
    collectionName,
    catalogHref: catalogHref || "/catalog",
    items,
  };
};

const normalizeFinishOptions = (value: unknown): DoorFinishOptions | undefined => {
  if (!value || typeof value !== "object") return undefined;
  const source = value as Record<string, unknown>;
  const manufacturerName = String(source.manufacturerName || "").trim();
  if (!manufacturerName) return undefined;

  const groups = asArray<Record<string, unknown>>(source.groups)
    .map((group) => {
      const key = String(group.key || "other").trim() || "other";
      const title = String(group.title || "").trim();
      const items = asArray<Record<string, unknown>>(group.items)
        .map((item) => ({
          id: Number(item.id) || 0,
          name: String(item.name || "").trim(),
          image: toPublicImageSrc(String(item.image || "")),
          priceDelta: Number(item.priceDelta) || 0,
        }))
        .filter((item) => item.id > 0 && item.name);
      if (items.length === 0) return null;
      return { key, title: title || key, items };
    })
    .filter((group): group is DoorFinishGroup => group !== null);

  if (groups.length === 0) return undefined;
  const pickerTemplateIdRaw = source.pickerTemplateId;
  const pickerTemplateId =
    pickerTemplateIdRaw === undefined
      ? undefined
      : pickerTemplateIdRaw === null
        ? null
        : String(pickerTemplateIdRaw).trim() || null;
  return { manufacturerName, groups, pickerTemplateId };
};

const normalizeHardwareServiceOptions = (
  value: unknown,
): DoorHardwareServiceOptions | undefined => {
  if (!value || typeof value !== "object") return undefined;
  const source = value as Record<string, unknown>;
  const manufacturerName = String(source.manufacturerName || "").trim();
  if (!manufacturerName) return undefined;
  const items = asArray<Record<string, unknown>>(source.items)
    .map((item) => ({
      id: Number(item.id) || 0,
      code: String(item.code || "").trim(),
      name: String(item.name || "").trim(),
      price: Number(item.price) || 0,
    }))
    .filter((item) => item.id > 0 && item.name);
  if (items.length === 0) return undefined;
  return { manufacturerName, items };
};

const normalizeGlassUpgradeOptions = (value: unknown): DoorGlassUpgradeOptions | undefined => {
  if (!value || typeof value !== "object") return undefined;
  const source = value as Record<string, unknown>;
  const parentSku = String(source.parentSku || "").trim();
  const bySkuRaw =
    source.bySku && typeof source.bySku === "object"
      ? (source.bySku as Record<string, unknown>)
      : {};
  const bySku: Record<string, DoorGlassUpgradeItem[]> = {};
  for (const [sku, entries] of Object.entries(bySkuRaw)) {
    const key = String(sku || "").trim();
    if (!key) continue;
    const items = asArray<Record<string, unknown>>(entries)
      .map((item) => ({
        id: Number(item.id) || 0,
        name: String(item.name || "").trim(),
        priceDelta: Number(item.priceDelta) || 0,
      }))
      .filter((item) => item.id > 0 && item.name);
    if (items.length > 0) bySku[key] = items;
  }
  if (!parentSku || Object.keys(bySku).length === 0) return undefined;
  return { parentSku, bySku };
};

const normalizeKitPart = (value: unknown): KitPart | null => {
  if (!value || typeof value !== "object") return null;
  const source = value as Record<string, unknown>;
  const id = Number(source.id);
  if (!Number.isInteger(id) || id <= 0) return null;
  return {
    id,
    sku: String(source.sku || ""),
    name: String(source.name || ""),
    price: Number(source.price) || 0,
  };
};

const normalizeKitPricing = (value: unknown): KitPricing | null => {
  if (!value || typeof value !== "object") return null;
  const source = value as Record<string, unknown>;
  const leafHeightRaw = source.leafHeightCm;
  const leafHeightCm =
    leafHeightRaw === null || leafHeightRaw === undefined
      ? null
      : Number(leafHeightRaw);
  return {
    available: source.available === true,
    korobkaQty: Number(source.korobkaQty) || 2.5,
    nalichnikQty: Number(source.nalichnikQty) || 5,
    korobka: normalizeKitPart(source.korobka),
    nalichnik: normalizeKitPart(source.nalichnik),
    leafHeightCm: Number.isFinite(leafHeightCm) ? leafHeightCm : null,
  };
};

const normalizeKitPricingByLeafHeight = (value: unknown): KitPricingByLeafHeight | null => {
  if (!value || typeof value !== "object") return null;
  const source = value as Record<string, unknown>;
  return {
    200: normalizeKitPricing(source["200"] ?? source[200 as unknown as string]),
    230: normalizeKitPricing(source["230"] ?? source[230 as unknown as string]),
  };
};

export const normalizeProductData = (value: unknown): ProductData => {
  const source = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  return {
    id: Number(source.id) || 0,
    sku: source.sku ? String(source.sku) : undefined,
    slug: source.slug ? String(source.slug) : undefined,
    name: String(source.name || ""),
    price: Number(source.price) || 0,
    isOnSale: source.isOnSale === true,
    compareAtPrice:
      source.compareAtPrice === null || source.compareAtPrice === undefined
        ? null
        : Number(source.compareAtPrice),
    image: source.image ? toPublicImageSrc(String(source.image)) : undefined,
    images: asArray<string>(source.images)
      .map((url) => toPublicImageSrc(String(url)))
      .filter(Boolean),
    category: source.category ? String(source.category) : undefined,
    categorySlug: source.categorySlug ? String(source.categorySlug) : undefined,
    subcategory: source.subcategory ? String(source.subcategory) : undefined,
    subcategorySlug: source.subcategorySlug ? String(source.subcategorySlug) : undefined,
    attributes: asArray<ProductData["attributes"][number]>(source.attributes),
    variants: asArray<Record<string, unknown>>(source.variants).map((variant) => ({
      sku: String(variant.sku || ""),
      price: Number(variant.price) || 0,
      image: variant.image ? toPublicImageSrc(String(variant.image)) : undefined,
      manufacturerId: variant.manufacturerId ? String(variant.manufacturerId).trim() || null : null,
      attributes: asArray<VariantAttribute>(variant.attributes),
    })),
    colorVariants: asArray<Record<string, unknown>>(source.colorVariants).map((entry) => ({
      id: Number(entry.id) || 0,
      slug: entry.slug ? String(entry.slug) : undefined,
      color: String(entry.color || ""),
      image: toPublicImageSrc(String(entry.image || "")),
      isCurrent: Boolean(entry.isCurrent),
    })),
    glassVariants: asArray<Record<string, unknown>>(source.glassVariants || []).map((entry) => ({
      id: Number(entry.id) || 0,
      slug: entry.slug ? String(entry.slug) : undefined,
      glass: String(entry.glass || ""),
      image: toPublicImageSrc(String(entry.image || "")),
      isCurrent: Boolean(entry.isCurrent),
    })),
    accessories: asArray<Record<string, unknown>>(source.accessories || []).map((entry) => ({
      id: Number(entry.id) || 0,
      sku: String(entry.sku || ""),
      name: String(entry.name || ""),
      price: Number(entry.price) || 0,
      image: toPublicImageSrc(String(entry.image || "")),
      category: String(entry.category || ""),
      attributes: asArray<AccessoryItem["attributes"][number]>(entry.attributes).map((a) => ({
        code: String(a.code || ""),
        name: String(a.name || ""),
        value: String(a.value || ""),
      })),
    })),
    relatedFittings: normalizeRelatedFittings(source.relatedFittings),
    suggestedHandles: normalizeProductsResponse({ items: source.suggestedHandles }),
    relatedCollectionDoors: normalizeRelatedCollectionDoors(source.relatedCollectionDoors),
    relatedSubcategoryDoors: normalizeRelatedCollectionDoors(source.relatedSubcategoryDoors),
    finishOptions: normalizeFinishOptions(source.finishOptions),
    hardwareServiceOptions: normalizeHardwareServiceOptions(source.hardwareServiceOptions),
    glassUpgradeOptions: normalizeGlassUpgradeOptions(source.glassUpgradeOptions),
    manufacturerName: source.manufacturerName ? String(source.manufacturerName) : undefined,
    manufacturerLogo: source.manufacturerLogo
      ? toPublicImageSrc(String(source.manufacturerLogo))
      : undefined,
    manufacturerId: source.manufacturerId ? String(source.manufacturerId).trim() || null : null,
    badges: parseProductBadges(source.badges),
    ...parseProductFlag(source.flagLabel, source.flagColor),
    kitPricing: normalizeKitPricing(source.kitPricing),
    kitPricingByLeafHeight: normalizeKitPricingByLeafHeight(source.kitPricingByLeafHeight),
    kitPrice:
      source.kitPrice === null || source.kitPrice === undefined
        ? null
        : Number(source.kitPrice) || null,
    relatedFittingsCardsPerRow: optionalPositiveInt(source.relatedFittingsCardsPerRow),
    collectionDoorsCardsPerRow: optionalPositiveInt(source.collectionDoorsCardsPerRow),
    suggestedHandlesCardsPerRow: optionalPositiveInt(source.suggestedHandlesCardsPerRow),
    subcategoryDoorsCardsPerRow: optionalPositiveInt(source.subcategoryDoorsCardsPerRow),
    hardwareKit: normalizeHardwareKit(source.hardwareKit),
    doorOfWeek:
      source.doorOfWeek && typeof source.doorOfWeek === "object"
        ? {
            isActive: (source.doorOfWeek as Record<string, unknown>).isActive === true,
            discountPercent:
              Number((source.doorOfWeek as Record<string, unknown>).discountPercent) || 0,
          }
        : undefined,
  };
};

export const normalizePromotionBanners = (value: unknown): PromotionBanner[] =>
  asArray<Record<string, unknown>>(value).map((entry) => ({
    id: Number(entry.id) || 0,
    title: String(entry.title || ""),
    subtitle: String(entry.subtitle || ""),
    backgroundImageUrl: toPublicImageSrc(String(entry.backgroundImageUrl || "")),
    catalogPageSlug: String(entry.catalogPageSlug || "all"),
    filterManufacturer: entry.filterManufacturer ? String(entry.filterManufacturer) : "",
    filterCollection: entry.filterCollection ? String(entry.filterCollection) : "",
    sortOrder: Number(entry.sortOrder) || 0,
    isActive: entry.isActive !== false,
    href: String(entry.href || ""),
  }));

export type HomeProductSection = {
  id: number;
  title: string;
  catalogPageSlug: string;
  catalogHref: string;
  productLimit: number;
  products: ProductCard[];
};

const normalizeHomeSectionFilters = (value: unknown) => {
  const source = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const attrSelectionsRaw =
    source.attrSelections && typeof source.attrSelections === "object"
      ? (source.attrSelections as Record<string, unknown>)
      : {};
  const attrSelections: Record<string, string[]> = {};
  for (const [code, values] of Object.entries(attrSelectionsRaw)) {
    const list = asArray<unknown>(values).map((v) => String(v).trim()).filter(Boolean);
    if (list.length) attrSelections[String(code)] = list;
  }
  return {
    categories: asArray<unknown>(source.categories).map(String).filter(Boolean),
    subcategories: asArray<unknown>(source.subcategories).map(String).filter(Boolean),
    attrSelections,
    onSale: source.onSale === true,
  };
};

export const normalizeHomeProductSections = (value: unknown): HomeProductSection[] =>
  asArray<Record<string, unknown>>(value).map((entry) => ({
    id: Number(entry.id) || 0,
    title: String(entry.title || ""),
    catalogPageSlug: String(entry.catalogPageSlug || ""),
    catalogHref: String(entry.catalogHref || ""),
    productLimit: Math.min(24, Math.max(1, Number(entry.productLimit) || 8)),
    products: normalizeProductsResponse({ items: entry.products }),
  }));

export type HomeInStockBlock = {
  enabled: boolean;
  title: string;
  catalogPage: string;
  products: ProductCard[];
};

export const normalizeHomeInStockBlock = (value: unknown): HomeInStockBlock | null => {
  if (!value || typeof value !== "object") return null;
  const source = value as Record<string, unknown>;
  const products = normalizeProductsResponse({ items: source.products });
  const enabled = source.enabled !== false && products.length > 0;
  if (!enabled) return null;
  return {
    enabled: true,
    title: String(source.title || ""),
    catalogPage: String(source.catalogPage || ""),
    products,
  };
};

export const normalizeAdminHomeProductSection = (value: unknown) => {
  const entry = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  return {
    id: Number(entry.id) || 0,
    title: String(entry.title || ""),
    catalogPageSlug: String(entry.catalogPageSlug || ""),
    sortOrder: Number(entry.sortOrder) || 0,
    isActive: entry.isActive !== false,
    productLimit: Math.min(24, Math.max(1, Number(entry.productLimit) || 8)),
    filters: normalizeHomeSectionFilters(entry.filters),
    catalogHref: String(entry.catalogHref || ""),
  };
};

export const normalizeAdminBootstrap = (value: unknown): AdminBootstrap => {
  const source = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  return {
    categories: asArray<Record<string, unknown>>(source.categories).map((cat) => ({
      id: Number(cat.id) || 0,
      name: String(cat.name || ""),
      slug: String(cat.slug || ""),
    })),
    subcategories: asArray<Record<string, unknown>>(source.subcategories).map((sub) => ({
      id: Number(sub.id) || 0,
      name: String(sub.name || ""),
      slug: String(sub.slug || ""),
      categoryId: Number(sub.categoryId) || 0,
    })),
    attributes: asArray<AdminBootstrap["attributes"][number]>(source.attributes),
    products: asArray<AdminBootstrap["products"][number]>(source.products),
    catalogPages: asArray<Record<string, unknown>>(source.catalogPages).map((entry) => ({
      id: Number(entry.id) || 0,
      name: String(entry.name || ""),
      slug: String(entry.slug || ""),
      sortOrder: Number(entry.sortOrder) || 0,
      isActive: entry.isActive !== false,
      isDefault: Boolean(entry.isDefault),
      seoTitle: entry.seoTitle ? String(entry.seoTitle) : null,
      seoDescription: entry.seoDescription ? String(entry.seoDescription) : null,
      categories: asArray<AdminCatalogPage["categories"][number]>(entry.categories),
      subcategories: asArray<Record<string, unknown>>(entry.subcategories).map((sub) => ({
        id: Number(sub.id) || 0,
        name: String(sub.name || ""),
        slug: String(sub.slug || ""),
        categorySlug: sub.categorySlug ? String(sub.categorySlug) : null,
      })),
      filterAttributes: asArray<AdminCatalogPage["filterAttributes"][number]>(entry.filterAttributes),
      collapsedFilterSections: Array.isArray(entry.collapsedFilterSections)
        ? entry.collapsedFilterSections.map(String).filter(Boolean)
        : null,
      cardsPerRow: optionalPositiveInt(entry.cardsPerRow) ?? 4,
      gridRows: optionalPositiveInt(entry.gridRows) ?? 5,
      cardImageHeight: entry.cardImageHeight === "compact" ? "compact" : "default",
    })),
  };
};
