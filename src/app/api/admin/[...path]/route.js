import { NextResponse } from "next/server";
import { createRequire } from "node:module";
import { invalidateStorefrontCache } from "@/lib/server/cache/invalidate-storefront";

const require = createRequire(import.meta.url);
const adminService = require("@/lib/server/services/adminService");
const csvImportService = require("@/lib/server/services/csvImportService");
const promotionService = require("@/lib/server/services/promotionService");
const homeProductSectionService = require("@/lib/server/services/homeProductSectionService");
const doorOfWeekService = require("@/lib/server/services/doorOfWeekService");
const homeInStockService = require("@/lib/server/services/homeInStockService");
const leadService = require("@/lib/server/services/leadService");
const interiorInstallService = require("@/lib/server/services/interiorInstallService");
const factoryStorefrontService = require("@/lib/server/services/factoryStorefrontService");
const doorFinishAdminService = require("@/lib/server/services/doorFinishAdminService");
const doorHardwareAdminService = require("@/lib/server/services/doorHardwareAdminService");
const doorGlassAdminService = require("@/lib/server/services/doorGlassAdminService");
const doorManufacturerModulesAdminService = require("@/lib/server/services/doorManufacturerModulesAdminService");
const doorFactoryFittingBrandAdminService = require("@/lib/server/services/doorFactoryFittingBrandAdminService");
const vkExportService = require("@/lib/server/services/vkExportService");
const vkOrphanCleanupService = require("@/lib/server/services/vkOrphanCleanupService");
const { buildVkAlbumCoversZipArchive } = require("@/lib/server/vk/vkAlbumCoverService");
const { getVkConfig } = require("@/lib/server/vk/vkConfig");

const encodeContentDisposition = (filename) => {
  const asciiFallback = String(filename).replace(/[^\x20-\x7E]+/g, "_");
  const encoded = encodeURIComponent(filename);
  return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`;
};
const vkSyncAdminService = require("@/lib/server/services/vkSyncAdminService");
const vkDescriptionAdminService = require("@/lib/server/services/vkDescriptionAdminService");
const prometStockService = require("@/lib/server/services/prometStockService");
const dveriCatalogService = require("@/lib/server/services/dveriCatalogService");
const { withErrorHandling, json, empty, getQuery, readBody } = require("@/lib/server/http/handlers");
const { requestHasAdminSession } = require("@/lib/server/auth/adminAuth");

export const runtime = "nodejs";

const match = (path, method, expectedMethod, ...segments) =>
  method === expectedMethod && path.length === segments.length && segments.every((s, i) => path[i] === s);

const handle = async (request, context) =>
  withErrorHandling(async () => {
    if (!requestHasAdminSession(request)) {
      return json({ message: "Unauthorized" }, 401);
    }

    const params = await context.params;
    const path = Array.isArray(params.path) ? params.path : [];
    const query = getQuery(request);
    const body = await readBody(request);
    const method = request.method;

    if (match(path, method, "GET", "bootstrap")) return json(await adminService.listBootstrap());
    if (match(path, method, "GET", "attributes")) return json(await adminService.listAttributes());
    if (match(path, method, "GET", "catalog-pages")) {
      return json(await adminService.listCatalogPages());
    }
    if (match(path, method, "POST", "catalog-pages")) {
      const created = await adminService.createCatalogPage(body);
      await invalidateStorefrontCache("catalog-pages");
      return json(created, 201);
    }
    if (path[0] === "catalog-pages" && path.length === 2 && method === "PATCH") {
      const updated = await adminService.updateCatalogPageGrid(Number(path[1]), body);
      if (!updated) return json({ message: "Catalog page not found" }, 404);
      await invalidateStorefrontCache("catalog-pages");
      return json(updated);
    }
    if (path[0] === "catalog-pages" && path.length === 2 && method === "PUT") {
      const updated = await adminService.updateCatalogPage(Number(path[1]), body);
      if (!updated) return json({ message: "Catalog page not found" }, 404);
      await invalidateStorefrontCache("catalog-pages");
      return json(updated);
    }
    if (path[0] === "catalog-pages" && path.length === 2 && method === "DELETE") {
      const deleted = await adminService.deleteCatalogPage(Number(path[1]));
      if (!deleted) return json({ message: "Catalog page not found or cannot delete default page" }, 404);
      await invalidateStorefrontCache("catalog-pages");
      return empty(204);
    }

    if (match(path, method, "GET", "catalog-page-labels")) {
      if (!query.catalogPageId) return json({ message: "catalogPageId is required" }, 400);
      const result = await adminService.listCatalogPageLabels(query.catalogPageId);
      if (!result.ok) return json({ message: result.message }, result.status || 404);
      return json(result.labels);
    }
    if (match(path, method, "POST", "catalog-page-labels")) {
      const result = await adminService.createCatalogPageLabel(body);
      if (!result.ok) return json({ message: result.message }, result.status || 400);
      await invalidateStorefrontCache("catalog-pages");
      return json(result.label, 201);
    }
    if (path[0] === "catalog-page-labels" && path.length === 2 && method === "PUT") {
      const result = await adminService.updateCatalogPageLabel(Number(path[1]), body);
      if (!result.ok) return json({ message: result.message }, result.status || 404);
      await invalidateStorefrontCache("catalog-pages");
      return json(result.label);
    }
    if (path[0] === "catalog-page-labels" && path.length === 2 && method === "DELETE") {
      const result = await adminService.deleteCatalogPageLabel(Number(path[1]));
      if (!result.ok) return json({ message: result.message }, result.status || 404);
      await invalidateStorefrontCache("catalog-pages");
      return empty(204);
    }

    if (match(path, method, "POST", "categories")) {
      const created = await adminService.createCategory(body);
      await invalidateStorefrontCache("products");
      return json(created, 201);
    }
    if (path[0] === "categories" && path.length === 2 && method === "PUT") {
      const updated = await adminService.updateCategory(Number(path[1]), body);
      await invalidateStorefrontCache("products");
      return json(updated);
    }
    if (path[0] === "categories" && path.length === 2 && method === "DELETE") {
      const result = await adminService.deleteCategory(Number(path[1]));
      if (result.ok) {
        await invalidateStorefrontCache("products");
        return empty(204);
      }
      if (result.reason === "not_found") return json({ message: "Category not found" }, 404);
      if (result.reason === "category_in_use") {
        return json(
          {
            message: `В категории и её подкатегориях ещё ${result.productsCount} товаров. Перенесите или удалите их сначала.`,
            ...result,
          },
          409,
        );
      }
      return json({ message: "Не удалось удалить категорию", ...result }, 400);
    }

    if (match(path, method, "POST", "subcategories")) {
      const created = await adminService.createSubcategory(body);
      await invalidateStorefrontCache("products");
      return json(created, 201);
    }
    if (path[0] === "subcategories" && path.length === 2 && method === "PUT") {
      const updated = await adminService.updateSubcategory(Number(path[1]), body);
      await invalidateStorefrontCache("products");
      return json(updated);
    }
    if (path[0] === "subcategories" && path.length === 2 && method === "DELETE") {
      const result = await adminService.deleteSubcategory(Number(path[1]));
      if (result.ok) {
        await invalidateStorefrontCache("products");
        return empty(204);
      }
      if (result.reason === "not_found") return json({ message: "Subcategory not found" }, 404);
      if (result.reason === "subcategory_in_use") {
        return json(
          {
            message: `В подкатегории ещё ${result.productsCount} товаров. Перенесите или удалите их сначала.`,
            ...result,
          },
          409,
        );
      }
      return json({ message: "Не удалось удалить подкатегорию", ...result }, 400);
    }

    if (match(path, method, "POST", "attributes")) {
      const created = await adminService.createAttribute(body);
      await invalidateStorefrontCache("products");
      return json(created, 201);
    }
    if (path[0] === "attributes" && path.length === 2 && method === "PUT") {
      const updated = await adminService.updateAttribute(Number(path[1]), body);
      await invalidateStorefrontCache("products");
      return json(updated);
    }
    if (match(path, method, "POST", "attribute-options")) {
      const created = await adminService.createAttributeOption(body);
      await invalidateStorefrontCache("products");
      return json(created, 201);
    }

    if (match(path, method, "POST", "products")) {
      try {
        const created = await adminService.createProduct(body);
        await invalidateStorefrontCache("products");
        return json(created, 201);
      } catch (caught) {
        const status = Number(caught?.statusCode) || 500;
        if (status >= 400 && status < 500) {
          return json(
            { message: caught.message || "Не удалось создать товар", fields: caught.fields },
            status,
          );
        }
        throw caught;
      }
    }
    if (match(path, method, "DELETE", "products")) {
      const idsRaw = String(query.ids || "").trim();
      if (idsRaw) {
        const ids = idsRaw
          .split(",")
          .map((value) => Number(String(value).trim()))
          .filter((id) => Number.isInteger(id) && id > 0);
        if (ids.length === 0) {
          return json({ message: "Некорректный список ids" }, 400);
        }
        const deleted = await adminService.deleteProductsByIds(ids);
        await invalidateStorefrontCache("products");
        return json({ deleted });
      }
      if (String(query.scope || "").trim() === "filter") {
        const deleted = await adminService.deleteProductsByFilters(query);
        await invalidateStorefrontCache("products");
        return json({ deleted });
      }
      const rawSub = query.subcategoryId;
      const rawCat = query.categoryId;
      const subStr = rawSub !== undefined && rawSub !== null ? String(rawSub).trim() : "";
      const catStr = rawCat !== undefined && rawCat !== null ? String(rawCat).trim() : "";
      const hasScopeQuery = subStr !== "" || catStr !== "";
      if (hasScopeQuery) {
        const subNum = subStr !== "" ? Number(subStr) : null;
        const catNum = catStr !== "" ? Number(catStr) : null;
        const scopedOk =
          (subNum != null && Number.isFinite(subNum) && subNum > 0) ||
          (catNum != null && Number.isFinite(catNum) && catNum > 0);
        if (!scopedOk) return json({ message: "Некорректный categoryId или subcategoryId" }, 400);
        const deleted = await adminService.deleteProductsByCategoryScope(query);
        await invalidateStorefrontCache("products");
        return json({ deleted });
      }
      const deleted = await adminService.deleteAllProducts();
      await invalidateStorefrontCache("products");
      return json({ deleted });
    }
    if (path[0] === "products" && path.length === 3 && path[2] === "display-order" && method === "PATCH") {
      const updated = await adminService.patchProductDisplayOrder(Number(path[1]), body);
      if (!updated) return json({ message: "Product not found" }, 404);
      await invalidateStorefrontCache("products");
      return json(updated);
    }
    if (path[0] === "products" && path.length === 3 && path[2] === "badges" && method === "PATCH") {
      if (!Array.isArray(body.badges)) {
        return json({ message: "badges must be an array" }, 400);
      }
      const updated = await adminService.patchProductBadges(Number(path[1]), body);
      if (!updated) return json({ message: "Product not found" }, 404);
      await invalidateStorefrontCache("products");
      return json(updated);
    }
    if (path[0] === "products" && path.length === 3 && path[2] === "flag" && method === "PATCH") {
      const updated = await adminService.patchProductFlag(Number(path[1]), body);
      if (!updated) return json({ message: "Product not found" }, 404);
      await invalidateStorefrontCache("products");
      return json(updated);
    }
    if (path[0] === "products" && path.length === 3 && path[2] === "sale" && method === "PATCH") {
      const updated = await adminService.patchProductSale(Number(path[1]), body);
      if (updated?.error) return json({ message: updated.error }, 400);
      if (!updated) return json({ message: "Product not found" }, 404);
      await invalidateStorefrontCache("products");
      return json(updated);
    }
    if (path[0] === "products" && path.length === 3 && path[2] === "seo" && method === "PATCH") {
      const updated = await adminService.patchProductSeo(Number(path[1]), body);
      if (!updated) return json({ message: "Product not found" }, 404);
      await invalidateStorefrontCache("products");
      return json(updated);
    }
    if (path[0] === "products" && path.length === 3 && path[2] === "attributes" && method === "PATCH") {
      if (!Array.isArray(body.attributes)) {
        return json({ message: "attributes must be an array" }, 400);
      }
      const updated = await adminService.patchProductAttributes(Number(path[1]), body);
      if (!updated) return json({ message: "Product not found" }, 404);
      await invalidateStorefrontCache("products");
      return json(updated);
    }
    if (path[0] === "products" && path.length === 3 && path[2] === "images" && method === "PATCH") {
      if (!Array.isArray(body.images)) {
        return json({ message: "images must be an array" }, 400);
      }
      const updated = await adminService.replaceProductImages(Number(path[1]), body);
      if (!updated) return json({ message: "Product not found" }, 404);
      await invalidateStorefrontCache("products");
      return json(updated);
    }
    if (path[0] === "products" && path.length === 2 && method === "PUT") {
      const updated = await adminService.updateProduct(Number(path[1]), body);
      if (!updated) return json({ message: "Product not found" }, 404);
      await invalidateStorefrontCache("products");
      return json(updated);
    }
    if (path[0] === "products" && path.length === 2 && method === "GET") {
      const product = await adminService.getProductForEdit(Number(path[1]));
      return product ? json(product) : json({ message: "Product not found" }, 404);
    }

    if (match(path, method, "GET", "products-table")) return json(await adminService.getProductsTable(query));
    if (match(path, method, "GET", "sale-settings")) return json(await adminService.getSaleSettings());
    if (match(path, method, "PATCH", "sale-settings")) {
      const updated = await adminService.updateSaleSettings(body);
      await invalidateStorefrontCache("products");
      return json(updated);
    }
    if (match(path, method, "GET", "storefront-settings")) {
      return json(await adminService.getStorefrontSettings());
    }
    if (match(path, method, "PATCH", "storefront-settings")) {
      const updated = await adminService.updateStorefrontSettings(body);
      await invalidateStorefrontCache("products");
      await invalidateStorefrontCache("factories");
      return json(updated);
    }
    if (match(path, method, "GET", "product-attribute-values")) {
      if (!String(query.code || "").trim()) {
        return json({ message: "code is required" }, 400);
      }
      return json(await adminService.getProductAttributeDistinctValues(query));
    }
    if (match(path, method, "GET", "product-attribute-codes")) {
      if (!query.categoryId && !query.subcategoryId) {
        return json({ message: "categoryId or subcategoryId is required" }, 400);
      }
      return json({ codes: await adminService.getUsedProductAttributeCodes(query) });
    }
    if (match(path, method, "POST", "import", "csv")) {
      if (!Array.isArray(body.rows)) return json({ message: "rows must be an array" }, 400);
      const result = await csvImportService.importRows(body.rows, { mode: body.mode });
      await invalidateStorefrontCache("products");
      return json(result);
    }

    if (match(path, method, "POST", "vk", "export")) {
      const result = await vkExportService.exportProductsToVk(body);
      if (!result.ok) {
        return json(
          { message: result.message, hint: result.hint, tokenCheck: result.tokenCheck },
          result.status || 400,
        );
      }
      return json(result, result.async ? 202 : 200);
    }

    if (match(path, method, "GET", "vk", "export-progress")) {
      const operationId = String(query.operationId || "").trim();
      const result = await vkExportService.getVkExportProgress(operationId);
      if (!result.ok) return json({ message: result.message }, result.status || 400);
      return json(result);
    }

    if (match(path, method, "GET", "vk", "download-album-covers")) {
      const { siteUrl } = getVkConfig();
      if (!siteUrl) {
        return json({ message: "Не задан SITE_URL / NEXT_PUBLIC_SITE_URL" }, 503);
      }
      const archive = await buildVkAlbumCoversZipArchive(siteUrl);
      return new NextResponse(new Uint8Array(archive.buffer), {
        status: 200,
        headers: {
          "Content-Type": "application/zip",
          "Content-Disposition": encodeContentDisposition(archive.filename),
          "Cache-Control": "no-store",
          "X-Vk-Album-Covers-Generated": String(archive.generated),
          "X-Vk-Album-Covers-Failed": String(archive.failed),
        },
      });
    }

    if (match(path, method, "POST", "vk", "cleanup-orphans")) {
      const result = await vkOrphanCleanupService.deleteOrphanVkProducts(body);
      if (!result.ok) return json({ message: result.message, hint: result.hint, ...result }, result.status || 400);
      return json(result);
    }

    if (match(path, method, "GET", "vk", "status")) {
      return json(await vkSyncAdminService.getVkSyncStatus(query));
    }

    if (match(path, method, "GET", "vk", "description-templates")) {
      const templates = await vkDescriptionAdminService.listVkDescriptionTemplates();
      return json({ templates });
    }
    if (match(path, method, "PUT", "vk", "description-templates")) {
      const result = await vkDescriptionAdminService.saveVkDescriptionTemplates(body.templates);
      if (!result.ok) return json({ message: result.message }, 400);
      return json({ templates: result.templates });
    }
    if (match(path, method, "POST", "vk", "description-preview")) {
      const result = await vkDescriptionAdminService.previewVkDescription(body);
      if (!result.ok) return json({ message: result.message }, result.status || 400);
      return json(result);
    }

    if (match(path, method, "GET", "promet", "stock")) {
      const result = await prometStockService.getStock();
      if (!result.ok) {
        return json({ message: result.message, error: result.error }, result.status);
      }
      return json(result.data);
    }

    if (match(path, method, "GET", "dveri", "catalog")) {
      const refresh = query.refresh === "1";
      const result = await dveriCatalogService.getCatalog({ refresh });
      if (!result.ok) {
        return json({ message: result.message, error: result.error }, result.status);
      }
      return json(result.data);
    }

    if (match(path, method, "GET", "promotions")) {
      return json(await promotionService.listAllPromotions());
    }
    if (match(path, method, "POST", "promotions")) {
      const result = await promotionService.createPromotion(body);
      if (!result.ok) return json({ message: result.message }, 400);
      await invalidateStorefrontCache("promotions");
      return json(result.banner, 201);
    }
    if (path[0] === "promotions" && path.length === 2 && method === "PUT") {
      const result = await promotionService.updatePromotion(Number(path[1]), body);
      if (!result.ok) return json({ message: result.message }, result.status || 400);
      await invalidateStorefrontCache("promotions");
      return json(result.banner);
    }
    if (path[0] === "promotions" && path.length === 2 && method === "DELETE") {
      const result = await promotionService.deletePromotion(Number(path[1]));
      if (!result.ok) return json({ message: result.message }, result.status || 404);
      await invalidateStorefrontCache("promotions");
      return empty(204);
    }
    if (match(path, method, "PATCH", "promotions", "reorder")) {
      const orderedIds = Array.isArray(body.orderedIds) ? body.orderedIds : [];
      const result = await promotionService.reorderPromotions(orderedIds);
      await invalidateStorefrontCache("promotions");
      return json(result);
    }

    if (match(path, method, "GET", "home-sections")) {
      return json(await homeProductSectionService.listAllSections());
    }
    if (match(path, method, "POST", "home-sections")) {
      const result = await homeProductSectionService.createSection(body);
      if (!result.ok) return json({ message: result.message }, 400);
      await invalidateStorefrontCache("home-sections");
      return json(result.section, 201);
    }
    if (path[0] === "home-sections" && path.length === 2 && method === "PUT") {
      const result = await homeProductSectionService.updateSection(Number(path[1]), body);
      if (!result.ok) return json({ message: result.message }, result.status || 400);
      await invalidateStorefrontCache("home-sections");
      return json(result.section);
    }
    if (path[0] === "home-sections" && path.length === 2 && method === "DELETE") {
      const result = await homeProductSectionService.deleteSection(Number(path[1]));
      if (!result.ok) return json({ message: result.message }, result.status || 404);
      await invalidateStorefrontCache("home-sections");
      return empty(204);
    }

    if (match(path, method, "GET", "door-of-week")) {
      return json(await doorOfWeekService.getAdminPayload());
    }
    if (path[0] === "door-of-week" && path.length === 2 && method === "PATCH") {
      const result = await doorOfWeekService.updateSettings(Number(path[1]), body || {});
      if (!result.ok) return json({ message: result.message }, result.status || 400);
      await invalidateStorefrontCache("door-of-week");
      return json(await doorOfWeekService.getAdminPayload());
    }
    if (path[0] === "door-of-week" && path.length === 3 && path[2] === "products" && method === "POST") {
      const result = await doorOfWeekService.addProduct(Number(path[1]), body?.productId);
      if (!result.ok) return json({ message: result.message }, result.status || 400);
      await invalidateStorefrontCache("door-of-week");
      return json(await doorOfWeekService.getAdminPayload());
    }
    if (
      path[0] === "door-of-week" &&
      path.length === 4 &&
      path[2] === "products" &&
      method === "DELETE"
    ) {
      const result = await doorOfWeekService.removeProduct(Number(path[1]), Number(path[3]));
      if (!result.ok) return json({ message: result.message }, result.status || 400);
      await invalidateStorefrontCache("door-of-week");
      return json(await doorOfWeekService.getAdminPayload());
    }
    if (
      path[0] === "door-of-week" &&
      path.length === 5 &&
      path[2] === "products" &&
      path[4] === "move" &&
      method === "PATCH"
    ) {
      const result = await doorOfWeekService.moveProduct(Number(path[1]), Number(path[3]), body?.direction);
      if (!result.ok) return json({ message: result.message }, result.status || 400);
      await invalidateStorefrontCache("door-of-week");
      return json(await doorOfWeekService.getAdminPayload());
    }

    if (match(path, method, "GET", "home-in-stock")) {
      return json(await homeInStockService.getAdminPayload());
    }
    if (path[0] === "home-in-stock" && path.length === 2 && method === "PATCH") {
      const result = await homeInStockService.updateSettings(path[1], body || {});
      if (!result.ok) return json({ message: result.message }, result.status || 400);
      await invalidateStorefrontCache("home-in-stock");
      return json(await homeInStockService.getAdminPayload());
    }
    if (path[0] === "home-in-stock" && path.length === 3 && path[2] === "products" && method === "POST") {
      const result = await homeInStockService.addProduct(path[1], body?.productId);
      if (!result.ok) return json({ message: result.message }, result.status || 400);
      await invalidateStorefrontCache("home-in-stock");
      return json(await homeInStockService.getAdminPayload());
    }
    if (
      path[0] === "home-in-stock" &&
      path.length === 4 &&
      path[2] === "products" &&
      method === "DELETE"
    ) {
      const result = await homeInStockService.removeProduct(path[1], Number(path[3]));
      if (!result.ok) return json({ message: result.message }, result.status || 400);
      await invalidateStorefrontCache("home-in-stock");
      return json(await homeInStockService.getAdminPayload());
    }
    if (
      path[0] === "home-in-stock" &&
      path.length === 5 &&
      path[2] === "products" &&
      path[4] === "move" &&
      method === "PATCH"
    ) {
      const result = await homeInStockService.moveProduct(path[1], Number(path[3]), body?.direction);
      if (!result.ok) return json({ message: result.message }, result.status || 400);
      await invalidateStorefrontCache("home-in-stock");
      return json(await homeInStockService.getAdminPayload());
    }

    if (match(path, method, "POST", "leads", "blank")) {
      const result = await leadService.createBlankAdminOrder();
      if (!result.ok) return json({ message: result.message }, 400);
      return json(result.lead, 201);
    }
    if (match(path, method, "POST", "leads")) {
      const result = await leadService.createAdminOrder(body);
      if (!result.ok) return json({ message: result.message }, 400);
      return json(result.lead, 201);
    }
    if (match(path, method, "GET", "fin", "summary")) {
      const result = await leadService.getFinanceSummary(query);
      if (!result.ok) return json({ message: result.message }, result.status || 400);
      return json({
        year: result.year,
        months: result.months,
        totals: result.totals,
      });
    }
    if (match(path, method, "GET", "arrivals", "dates")) {
      const result = await leadService.listArrivalDates(query);
      if (!result.ok) return json({ message: result.message }, result.status || 400);
      return json({ dates: result.dates });
    }
    if (match(path, method, "GET", "arrivals", "day")) {
      const result = await leadService.getArrivalDay(query);
      if (!result.ok) return json({ message: result.message }, result.status || 400);
      return json({ date: result.date, leads: result.leads });
    }
    if (match(path, method, "GET", "fin", "leads")) {
      const result = await leadService.listFinanceLeads(query);
      if (!result.ok) return json({ message: result.message }, result.status || 400);
      return json({ items: result.items });
    }
    if (match(path, method, "GET", "leads", "arrival-dates")) {
      const result = await leadService.listLeadArrivalDates(query);
      if (!result.ok) return json({ message: result.message }, result.status || 400);
      return json({ dates: result.dates });
    }
    if (match(path, method, "GET", "leads")) {
      const result = await leadService.listLeads(query);
      if (!result.ok) return json({ message: result.message }, result.status || 400);
      return json({ items: result.items });
    }
    if (match(path, method, "GET", "leads", "next-contract-number")) {
      const result = await leadService.getNextContractNumber();
      return json({ contractNumber: result.contractNumber });
    }
    if (path[0] === "leads" && path.length === 2 && method === "GET") {
      const result = await leadService.getLeadById(Number(path[1]));
      if (!result.ok) return json({ message: result.message }, result.status || 404);
      return json(result.lead);
    }
    if (path[0] === "leads" && path.length === 2 && method === "PATCH") {
      const result = await leadService.updateLead(Number(path[1]), body);
      if (!result.ok) return json({ message: result.message }, result.status || 400);
      return json(result.lead);
    }
    if (path[0] === "leads" && path.length === 2 && method === "DELETE") {
      const result = await leadService.deleteLead(Number(path[1]));
      if (!result.ok) return json({ message: result.message }, result.status || 404);
      return empty(204);
    }

    if (match(path, method, "GET", "install-brigades")) {
      const result = await interiorInstallService.listBrigades();
      return json({ items: result.items });
    }
    if (match(path, method, "POST", "install-brigades")) {
      const result = await interiorInstallService.createBrigade(body);
      if (!result.ok) return json({ message: result.message }, result.status || 400);
      return json(result.item, 201);
    }
    if (path[0] === "install-brigades" && path.length === 2 && method === "PATCH") {
      const result = await interiorInstallService.updateBrigade(Number(path[1]), body);
      if (!result.ok) return json({ message: result.message }, result.status || 400);
      return json(result.item);
    }
    if (path[0] === "install-brigades" && path.length === 2 && method === "DELETE") {
      const result = await interiorInstallService.deleteBrigade(Number(path[1]));
      if (!result.ok) return json({ message: result.message }, result.status || 404);
      return empty(204);
    }

    if (match(path, method, "GET", "interior-installations", "for-lead")) {
      const result = await interiorInstallService.listInstallationsForLead(query.leadId);
      if (!result.ok) return json({ message: result.message }, result.status || 400);
      return json({ items: result.items });
    }
    if (match(path, method, "GET", "interior-installations", "upcoming")) {
      const result = await interiorInstallService.getUpcomingReminders();
      return json({ delivery: result.delivery, install: result.install });
    }
    if (match(path, method, "GET", "interior-installations", "prefill")) {
      const result = await interiorInstallService.getLeadPrefill(query.leadId);
      if (!result.ok) return json({ message: result.message }, result.status || 400);
      return json(result.prefill);
    }
    if (match(path, method, "GET", "interior-installations")) {
      const result = await interiorInstallService.listInstallations(query);
      if (!result.ok) return json({ message: result.message }, result.status || 400);
      return json({ items: result.items });
    }
    if (match(path, method, "POST", "interior-installations")) {
      const result = await interiorInstallService.createInstallation(body);
      if (!result.ok) return json({ message: result.message }, result.status || 400);
      return json(result.item, 201);
    }
    if (path[0] === "interior-installations" && path.length === 2 && method === "PATCH") {
      const result = await interiorInstallService.updateInstallation(Number(path[1]), body);
      if (!result.ok) return json({ message: result.message }, result.status || 400);
      return json(result.item);
    }
    if (path[0] === "interior-installations" && path.length === 2 && method === "DELETE") {
      const result = await interiorInstallService.deleteInstallation(Number(path[1]));
      if (!result.ok) return json({ message: result.message }, result.status || 404);
      return empty(204);
    }

    if (match(path, method, "GET", "factory-cards")) {
      if (!query.sectionId) return json({ message: "sectionId is required" }, 400);
      const result = await factoryStorefrontService.listAdminFactoryCards(query.sectionId);
      if (!result.ok) return json({ message: result.message }, result.status || 404);
      return json(result);
    }
    if (path[0] === "factory-cards" && path.length === 2 && method === "PUT") {
      const result = await factoryStorefrontService.updateAdminFactoryCard(Number(path[1]), body);
      if (!result.ok) return json({ message: result.message }, result.status || 404);
      await invalidateStorefrontCache("factories");
      return json(result.card);
    }

    if (match(path, method, "GET", "collection-cards")) {
      if (!query.sectionId || !query.manufacturer) {
        return json({ message: "sectionId and manufacturer are required" }, 400);
      }
      const result = await factoryStorefrontService.listAdminCollectionCards(
        query.sectionId,
        query.manufacturer,
      );
      if (!result.ok) return json({ message: result.message }, result.status || 404);
      return json(result);
    }
    if (path[0] === "collection-cards" && path.length === 2 && method === "PUT") {
      const result = await factoryStorefrontService.updateAdminCollectionCard(Number(path[1]), body);
      if (!result.ok) return json({ message: result.message }, result.status || 404);
      await invalidateStorefrontCache("factories");
      return json(result.card);
    }

    if (match(path, method, "GET", "door-finishes")) {
      const result = await doorFinishAdminService.listAdminDoorFinishes(query);
      return json(result);
    }
    if (match(path, method, "PATCH", "door-finishes", "picker-template")) {
      const result = await doorFinishAdminService.updateAdminDoorFinishPickerSettings(body);
      if (!result.ok) return json({ message: result.message }, result.status || 400);
      await invalidateStorefrontCache("products");
      return json(result);
    }
    if (match(path, method, "POST", "door-finishes", "import")) {
      const result = await doorFinishAdminService.importDoorFinishesFromRows(body?.rows, {
        defaultManufacturer: body?.defaultManufacturer || query.manufacturer || "",
      });
      if (!result.ok && result.status) {
        return json({ message: result.message }, result.status);
      }
      return json(result);
    }
    if (match(path, method, "POST", "door-finishes")) {
      const result = await doorFinishAdminService.createAdminDoorFinish(body);
      if (!result.ok) return json({ message: result.message }, result.status || 400);
      return json(result.finish, 201);
    }
    if (match(path, method, "DELETE", "door-finishes")) {
      const result = await doorFinishAdminService.deleteAdminDoorFinishesByManufacturer(query);
      if (!result.ok) return json({ message: result.message }, result.status || 400);
      return json({ deleted: result.deleted, manufacturerName: result.manufacturerName });
    }
    if (path[0] === "door-finishes" && path.length === 2 && method === "PUT") {
      const result = await doorFinishAdminService.updateAdminDoorFinish(Number(path[1]), body);
      if (!result.ok) return json({ message: result.message }, result.status || 400);
      return json(result.finish);
    }
    if (path[0] === "door-finishes" && path.length === 2 && method === "DELETE") {
      const result = await doorFinishAdminService.deleteAdminDoorFinish(Number(path[1]));
      if (!result.ok) return json({ message: result.message }, result.status || 404);
      return empty(204);
    }

    if (match(path, method, "GET", "door-hardware-services")) {
      const result = await doorHardwareAdminService.listAdminDoorHardwareServices(query);
      return json(result);
    }
    if (match(path, method, "POST", "door-hardware-services")) {
      const result = await doorHardwareAdminService.createAdminDoorHardwareService(body);
      if (!result.ok) return json({ message: result.message }, result.status || 400);
      await invalidateStorefrontCache("products");
      return json(result.service, 201);
    }
    if (path[0] === "door-hardware-services" && path.length === 2 && method === "PUT") {
      const result = await doorHardwareAdminService.updateAdminDoorHardwareService(Number(path[1]), body);
      if (!result.ok) return json({ message: result.message }, result.status || 400);
      await invalidateStorefrontCache("products");
      return json(result.service);
    }
    if (path[0] === "door-hardware-services" && path.length === 2 && method === "DELETE") {
      const result = await doorHardwareAdminService.deleteAdminDoorHardwareService(Number(path[1]));
      if (!result.ok) return json({ message: result.message }, result.status || 404);
      await invalidateStorefrontCache("products");
      return empty(204);
    }

    if (match(path, method, "GET", "door-glass-options")) {
      const result = await doorGlassAdminService.listAdminDoorGlassOptions(query);
      return json(result);
    }
    if (match(path, method, "POST", "door-glass-options", "import")) {
      const result = await doorGlassAdminService.importDoorGlassOptionsFromRows(body?.rows, {
        defaultManufacturer: body?.defaultManufacturer || query.manufacturer || "",
      });
      if (!result.ok && result.status) {
        return json({ message: result.message }, result.status);
      }
      await invalidateStorefrontCache("products");
      return json(result);
    }
    if (match(path, method, "POST", "door-glass-options")) {
      const result = await doorGlassAdminService.createAdminDoorGlassOption(body);
      if (!result.ok) return json({ message: result.message }, result.status || 400);
      await invalidateStorefrontCache("products");
      return json(result.option, 201);
    }
    if (path[0] === "door-glass-options" && path.length === 2 && method === "PUT") {
      const result = await doorGlassAdminService.updateAdminDoorGlassOption(Number(path[1]), body);
      if (!result.ok) return json({ message: result.message }, result.status || 400);
      await invalidateStorefrontCache("products");
      return json(result.option);
    }
    if (path[0] === "door-glass-options" && path.length === 2 && method === "DELETE") {
      const result = await doorGlassAdminService.deleteAdminDoorGlassOption(Number(path[1]));
      if (!result.ok) return json({ message: result.message }, result.status || 404);
      await invalidateStorefrontCache("products");
      return empty(204);
    }

    if (match(path, method, "GET", "door-manufacturer-modules")) {
      const result = await doorManufacturerModulesAdminService.listAdminDoorManufacturerModules(query);
      return json(result);
    }
    if (match(path, method, "PATCH", "door-manufacturer-modules")) {
      const result = await doorManufacturerModulesAdminService.updateAdminDoorManufacturerModules(body);
      if (!result.ok) return json({ message: result.message }, result.status || 400);
      await invalidateStorefrontCache("products");
      return json(result);
    }

    if (match(path, method, "GET", "door-factory-fitting-brands")) {
      const result = await doorFactoryFittingBrandAdminService.listAdminDoorFactoryFittingBrands();
      return json(result);
    }
    if (match(path, method, "PUT", "door-factory-fitting-brands")) {
      const result = await doorFactoryFittingBrandAdminService.saveAdminDoorFactoryFittingBrands(body);
      if (!result.ok) return json({ message: result.message }, result.status || 400);
      await invalidateStorefrontCache("products");
      return json(result);
    }

    return json({ message: "Not found" }, 404);
  });

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
