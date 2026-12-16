import { createRequire } from "node:module";
import { unstable_cache } from "next/cache";

const require = createRequire(import.meta.url);

const catalogService = require("@/lib/server/services/catalogService") as {
  listCatalogPages: () => Promise<unknown[]>;
  getFilterMeta: (query: { catalogPage: string }) => Promise<unknown>;
  getProducts: (query: Record<string, string>) => Promise<unknown>;
};

const homePageService = require("@/lib/server/services/homePageService") as {
  getHomePageData: () => Promise<unknown>;
};

const promotionService = require("@/lib/server/services/promotionService") as {
  listActivePromotions: () => Promise<unknown[]>;
};

const portfolioService = require("@/lib/server/services/portfolioService") as {
  listPublicPortfolio: () => Promise<unknown[]>;
};

const armaPhotosService = require("@/lib/server/services/armaPhotosService") as {
  listPublicArmaGallery: () => Promise<{
    items: unknown[];
    categories: unknown[];
  }>;
};

export const STOREFRONT_API_CACHE_CONTROL =
  "public, s-maxage=60, stale-while-revalidate=120";

/** Stable cache key for product list queries. */
export function normalizeProductsQueryKey(query: Record<string, string>): string {
  const params = new URLSearchParams();
  Object.entries(query)
    .filter(([, value]) => value !== undefined && value !== "")
    .sort(([a], [b]) => a.localeCompare(b))
    .forEach(([key, value]) => {
      params.set(key, String(value));
    });
  return params.toString();
}

const isFilteredProductsQuery = (queryKey: string): boolean => {
  const params = new URLSearchParams(queryKey);
  if (params.get("search")?.trim()) return true;
  if (params.get("categories")?.trim()) return true;
  if (params.get("subcategories")?.trim()) return true;
  if (params.get("minPrice")?.trim()) return true;
  if (params.get("maxPrice")?.trim()) return true;
  if (params.get("onSale") === "1") return true;
  for (const key of params.keys()) {
    if (key.startsWith("attr_")) return true;
  }
  const page = Number(params.get("page") || "1");
  return page > 1;
};

const fetchCatalogPages = async () => catalogService.listCatalogPages();

const fetchFilterMeta = async (catalogPage: string) =>
  catalogService.getFilterMeta({ catalogPage });

const fetchProducts = async (queryKey: string) => {
  const query = Object.fromEntries(new URLSearchParams(queryKey)) as Record<string, string>;
  return catalogService.getProducts(query);
};

const fetchHomePageData = async () => homePageService.getHomePageData();

const fetchActivePromotions = async () => promotionService.listActivePromotions();

const fetchPublicPortfolio = async () => portfolioService.listPublicPortfolio();

const fetchPublicArmaGallery = async () => armaPhotosService.listPublicArmaGallery();

const getCachedCatalogPagesInner = unstable_cache(
  fetchCatalogPages,
  ["storefront", "catalog-pages"],
  { tags: ["catalog-pages"], revalidate: 300 },
);

const getCachedFilterMetaInner = unstable_cache(
  fetchFilterMeta,
  ["storefront", "catalog-meta"],
  { tags: ["catalog-meta"], revalidate: 180 },
);

const getCachedHomePageDataInner = unstable_cache(
  fetchHomePageData,
  ["storefront", "home-hits"],
  {
    tags: [
      "home-hits",
      "home-sections",
      "door-of-week",
      "home-in-stock",
      "catalog-products",
      "portfolio",
      "factories",
      "testimonials",
    ],
    revalidate: 120,
  },
);

const getCachedActivePromotionsInner = unstable_cache(
  fetchActivePromotions,
  ["storefront", "promotions"],
  { tags: ["promotions"], revalidate: 180 },
);

const getCachedPortfolioInner = unstable_cache(
  fetchPublicPortfolio,
  ["storefront", "portfolio"],
  { tags: ["portfolio"], revalidate: 120 },
);

const getCachedArmaPhotosInner = unstable_cache(
  fetchPublicArmaGallery,
  ["storefront", "arma-photos"],
  { tags: ["arma-photos"], revalidate: 120 },
);

export async function getCachedCatalogPages() {
  return getCachedCatalogPagesInner();
}

export async function getCachedFilterMeta(catalogPage: string) {
  return getCachedFilterMetaInner(catalogPage);
}

export async function getCachedProducts(query: Record<string, string>) {
  const queryKey = normalizeProductsQueryKey(query);
  const revalidate = isFilteredProductsQuery(queryKey) ? 60 : 120;
  const cached = unstable_cache(
    () => fetchProducts(queryKey),
    ["storefront", "catalog-products", queryKey],
    { tags: ["catalog-products"], revalidate },
  );
  return cached() as Promise<{ items?: unknown[]; total?: number }>;
}

export async function getCachedHomePageData() {
  return getCachedHomePageDataInner();
}

export async function getCachedActivePromotions() {
  return getCachedActivePromotionsInner();
}

export async function getCachedPortfolio() {
  return getCachedPortfolioInner() as Promise<
    Array<{
      id: number;
      title: string;
      description: string;
      sortOrder?: number;
      coverImage: string;
      images: string[];
    }>
  >;
}

export async function getCachedArmaPhotos() {
  return getCachedArmaPhotosInner() as Promise<{
    items: Array<{
      id: string;
      name: string;
      previewUrl: string;
      imageUrl: string;
      modifiedAt: string | null;
      tagIds: number[];
    }>;
    categories: Array<{
      id: number;
      name: string;
      sortOrder: number;
      tags: Array<{
        id: number;
        categoryId: number;
        name: string;
        sortOrder: number;
      }>;
    }>;
  }>;
}
