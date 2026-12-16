import { revalidatePath, revalidateTag } from "next/cache";

export type StorefrontCacheScope =
  | "products"
  | "catalog-pages"
  | "promotions"
  | "home-sections"
  | "door-of-week"
  | "home-in-stock"
  | "factories"
  | "testimonials"
  | "portfolio"
  | "arma-photos"
  | "all";

const expireTag = (tag: string) => {
  revalidateTag(tag, { expire: 0 });
};

export async function invalidateStorefrontCache(scope: StorefrontCacheScope = "all") {
  if (scope === "all" || scope === "products") {
    expireTag("catalog-products");
    expireTag("catalog-meta");
    expireTag("home-hits");
  }

  if (scope === "all" || scope === "catalog-pages") {
    expireTag("catalog-pages");
    expireTag("catalog-meta");
    expireTag("home-hits");
  }

  if (scope === "all" || scope === "promotions") {
    expireTag("promotions");
  }

  if (scope === "all" || scope === "home-sections") {
    expireTag("home-sections");
    expireTag("home-hits");
  }

  if (scope === "all" || scope === "door-of-week") {
    expireTag("door-of-week");
    expireTag("home-hits");
  }

  if (scope === "all" || scope === "home-in-stock") {
    expireTag("home-in-stock");
    expireTag("home-hits");
  }

  if (scope === "all" || scope === "factories") {
    expireTag("factories");
    expireTag("home-hits");
    revalidatePath("/fabriki", "layout");
  }

  if (scope === "all" || scope === "testimonials") {
    expireTag("testimonials");
    expireTag("home-hits");
  }

  if (scope === "all" || scope === "portfolio") {
    expireTag("portfolio");
    expireTag("home-hits");
    revalidatePath("/portfolio");
  }

  if (scope === "all" || scope === "arma-photos") {
    expireTag("arma-photos");
    expireTag("factories");
    revalidatePath("/arma-foto");
    revalidatePath("/fabriki", "layout");
  }

  if (scope === "all" || scope === "products" || scope === "promotions" || scope === "home-sections" || scope === "door-of-week" || scope === "home-in-stock" || scope === "testimonials" || scope === "portfolio" || scope === "catalog-pages" || scope === "arma-photos") {
    revalidatePath("/");
  }

  if (scope === "all" || scope === "products" || scope === "catalog-pages") {
    revalidatePath("/catalog");
  }
}
