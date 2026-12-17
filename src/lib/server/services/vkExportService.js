const { randomUUID } = require("node:crypto");
const productRepository = require("../repositories/productRepository");
const vkSyncRepository = require("../repositories/vkSyncRepository");
const attributeRepository = require("../repositories/attributeRepository");
const { parseExportQuery } = require("../services/csvExportService");
const { isVkConfigured, assertVkConfigured } = require("../vk/vkConfig");
const { ensureFreshVkAccessToken } = require("../vk/vkTokenService");
const { getVkTokenDiagnostics } = require("../vk/vkTokenDiagnostics");
const vkApiClient = require("../vk/vkApiClient");
const { productHasExportableImage } = require("../vk/vkProductMedia");
const { buildVkProductDescription } = require("../vk/vkProductDescription");
const {
  buildMarketPayload,
  buildPayloadFingerprint,
} = require("../vk/vkPayloadBuilder");
const {
  createVkAlbumCoverCollector,
  flushVkAlbumCovers,
} = require("../vk/vkAlbumCoverService");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const pickExportableProducts = (products, siteUrl) =>
  products.filter((product) => {
    if (product.isActive === false) return false;
    return productHasExportableImage(product, siteUrl);
  });

const buildResultSnapshot = (base) => ({
  total: base.total,
  exportable: base.exportable,
  processed: base.processed || 0,
  created: base.created || 0,
  updated: base.updated || 0,
  skippedUnchanged: base.skippedUnchanged || 0,
  skippedInactive: base.skippedInactive || 0,
  skippedNoImage: base.skippedNoImage || 0,
  failed: base.failed || 0,
  errors: base.errors || [],
});

const prepareVkExport = async (body = {}) => {
  if (!isVkConfigured()) {
    return {
      ok: false,
      status: 503,
      message:
        "VK не настроен: задайте VK_GROUP_ID и VK_ACCESS_TOKEN или VK_REFRESH_TOKEN + VK_CLIENT_ID + VK_CLIENT_SECRET",
    };
  }

  await ensureFreshVkAccessToken();
  const tokenCheck = await getVkTokenDiagnostics();
  if (!tokenCheck.ok) {
    return {
      ok: false,
      status: 503,
      message: tokenCheck.message,
      hint: tokenCheck.hint,
      tokenCheck,
    };
  }

  const config = assertVkConfigured();
  const attrDefs = await attributeRepository.listAttributes();
  const scope =
    body.scope === "selected" ? "selected" : body.scope === "failed" ? "failed" : "filtered";
  const dryRun = body.dryRun === true;
  const operationId = randomUUID();

  let failedProductIds = null;
  if (scope === "failed") {
    const failedRows = await vkSyncRepository.listFailedProductSyncs({ limit: 500 });
    failedProductIds = failedRows.map((row) => row.productId).filter((id) => id > 0);
    if (failedProductIds.length === 0) {
      return {
        ok: false,
        status: 400,
        message: "Нет товаров с ошибкой синхронизации для повторной выгрузки",
      };
    }
  }

  const filters = parseExportQuery({
    ids:
      scope === "selected" && Array.isArray(body.selectedIds)
        ? body.selectedIds.join(",")
        : scope === "failed"
          ? failedProductIds.join(",")
          : undefined,
    search: body.search,
    categoryId: body.categoryId,
    subcategoryId: body.subcategoryId,
    manufacturer: body.manufacturer,
    hit: body.hit === true ? "1" : body.hit === false ? "0" : undefined,
    onSale: body.onSale === true ? "1" : body.onSale === false ? "0" : undefined,
    ...Object.fromEntries(
      Object.entries(body.attributeFilters || {}).map(([code, value]) => [`attr_${code}`, value]),
    ),
  });

  if (scope === "selected" && (!filters.ids || filters.ids.length === 0)) {
    return { ok: false, status: 400, message: "Для scope=selected нужен непустой selectedIds" };
  }

  const filtersSnapshot = {
    scope,
    search: filters.search || "",
    categoryId: filters.categoryId || null,
    subcategoryId: filters.subcategoryId || null,
    manufacturer: filters.manufacturer || null,
    ids: filters.ids || null,
  };

  const products = await productRepository.listProductsForExport(filters);
  const exportable = pickExportableProducts(products, config.siteUrl);

  return {
    ok: true,
    operationId,
    dryRun,
    scope,
    filtersSnapshot,
    config,
    attrDefs,
    products,
    exportable,
  };
};

const executeVkExportLoop = async (operationId, ctx) => {
  const { config, attrDefs, exportable, products } = ctx;
  const albumCache = new Map();
  const coverCollector = createVkAlbumCoverCollector(config.siteUrl);
  const result = {
    ok: true,
    operationId,
    dryRun: false,
    total: products.length,
    exportable: exportable.length,
    processed: 0,
    created: 0,
    updated: 0,
    skippedUnchanged: 0,
    skippedInactive: products.filter((p) => p.isActive === false).length,
    skippedNoImage:
      products.length -
      exportable.length -
      products.filter((p) => p.isActive === false).length,
    failed: 0,
    errors: [],
  };

  for (const product of exportable) {
    try {
      const existingSync = await vkSyncRepository.getProductSync(product.id);
      const description = await buildVkProductDescription(product, attrDefs);
      const draft = buildMarketPayload({
        product,
        siteUrl: config.siteUrl,
        photoId: existingSync?.vkPhotoId || 0,
        attrDefs,
        description,
      });
      const fingerprint = buildPayloadFingerprint({
        product,
        imageUrl: draft.imageUrl,
        photoFingerprint: draft.photoPlan.fingerprint,
        productUrl: draft.payload.url || "",
        description: draft.description,
        marketCategoryId: draft.categoryId,
        payload: draft.payload,
      });
      const payloadHash = vkSyncRepository.hashPayload(fingerprint);

      if (existingSync?.payloadHash === payloadHash && existingSync?.vkItemId) {
        result.skippedUnchanged += 1;
      } else {
        const photoIds = await vkApiClient.uploadMarketPhotosForExport(draft.photoPlan);
        const payload = { ...draft.payload };
        payload.main_photo_id = photoIds[0];
        const extraPhotoIds = photoIds.slice(1);
        if (extraPhotoIds.length > 0) {
          payload.photo_ids = extraPhotoIds.join(",");
        } else {
          delete payload.photo_ids;
        }

        const vkAlbumIds = await vkSyncRepository.ensureAlbumsForProduct(
        product,
        albumCache,
        coverCollector,
        config.siteUrl,
      );
        const vkAlbumId = vkAlbumIds[0] || null;

        let vkItemId = existingSync?.vkItemId ? Number(existingSync.vkItemId) : null;
        const isUpdate = Boolean(vkItemId);

        if (vkItemId) {
          await vkApiClient.editMarketItem(vkItemId, payload);
        } else {
          const createdId = await vkApiClient.addMarketItem(payload);
          vkItemId = Number(createdId);
        }

        if (!Number.isInteger(vkItemId) || vkItemId <= 0) {
          throw new Error("VK не вернул id товара");
        }

        await vkApiClient.addItemToAlbum(vkItemId, vkAlbumIds);

        await vkSyncRepository.upsertProductSync({
          productId: product.id,
          vkItemId,
          vkAlbumId,
          vkPhotoId: photoIds[0],
          payloadHash,
          status: "synced",
          lastError: null,
        });

        if (isUpdate) result.updated += 1;
        else result.created += 1;
      }
    } catch (error) {
      result.failed += 1;
      const reason = error instanceof Error ? error.message : "Неизвестная ошибка";
      result.errors.push({
        productId: product.id,
        sku: product.sku,
        reason,
      });
      await vkSyncRepository.upsertProductSync({
        productId: product.id,
        status: "failed",
        lastError: reason,
      });
    }

    result.processed += 1;
    await vkSyncRepository.updateSyncRunProgress(
      operationId,
      buildResultSnapshot(result),
    );

    if (config.batchDelayMs > 0) {
      await sleep(config.batchDelayMs);
    }
  }

  try {
    await flushVkAlbumCovers({
      albumCache,
      collector: coverCollector,
      siteUrl: config.siteUrl,
    });
  } catch (error) {
    result.errors.push({
      productId: 0,
      sku: "",
      reason: error instanceof Error ? error.message : "Не удалось обновить обложки подборок VK",
    });
  }

  await vkSyncRepository.finishSyncRun(operationId, result);
  return result;
};

const runVkExportInBackground = (operationId, ctx) => {
  setImmediate(() => {
    executeVkExportLoop(operationId, ctx).catch(async (error) => {
      const reason = error instanceof Error ? error.message : "Сбой выгрузки в VK";
      await vkSyncRepository.failSyncRun(operationId, reason);
    });
  });
};

const exportProductsToVk = async (body = {}) => {
  const prepared = await prepareVkExport(body);
  if (!prepared.ok) return prepared;

  const {
    operationId,
    dryRun,
    scope,
    filtersSnapshot,
    exportable,
    products,
  } = prepared;

  if (dryRun) {
    const dryRunResult = {
      ok: true,
      operationId,
      dryRun: true,
      total: products.length,
      exportable: exportable.length,
      processed: exportable.length,
      skippedInactive: products.filter((p) => p.isActive === false).length,
      skippedNoImage:
        products.length - exportable.length - products.filter((p) => p.isActive === false).length,
      created: 0,
      updated: 0,
      skippedUnchanged: 0,
      failed: 0,
      errors: [],
      status: "completed",
    };
    await vkSyncRepository.createSyncRun({
      operationId,
      scope,
      dryRun: true,
      filters: filtersSnapshot,
    });
    await vkSyncRepository.finishSyncRun(operationId, dryRunResult);
    return dryRunResult;
  }

  const runSync = body.async === false;

  await vkSyncRepository.createSyncRun({
    operationId,
    scope,
    dryRun: false,
    filters: filtersSnapshot,
  });
  await vkSyncRepository.updateSyncRunProgress(operationId, {
    total: products.length,
    exportable: exportable.length,
    processed: 0,
    created: 0,
    updated: 0,
    skippedUnchanged: 0,
    skippedInactive: products.filter((p) => p.isActive === false).length,
    skippedNoImage:
      products.length - exportable.length - products.filter((p) => p.isActive === false).length,
    failed: 0,
    errors: [],
  });

  if (runSync) {
    return executeVkExportLoop(operationId, prepared);
  }

  runVkExportInBackground(operationId, prepared);

  return {
    ok: true,
    operationId,
    async: true,
    status: "running",
    dryRun: false,
    total: products.length,
    exportable: exportable.length,
    processed: 0,
    created: 0,
    updated: 0,
    skippedUnchanged: 0,
    skippedInactive: products.filter((p) => p.isActive === false).length,
    skippedNoImage:
      products.length - exportable.length - products.filter((p) => p.isActive === false).length,
    failed: 0,
    errors: [],
  };
};

const computeEtaSeconds = (run) => {
  if (run.status !== "running" || !run.startedAt) return null;
  const exportable = Number(run.exportable) || 0;
  const processed = Number(run.processed) || 0;
  const remaining = Math.max(0, exportable - processed);
  if (processed <= 0 || remaining <= 0) return remaining === 0 ? 0 : null;
  const started = new Date(run.startedAt).getTime();
  if (!Number.isFinite(started)) return null;
  const elapsedSec = (Date.now() - started) / 1000;
  if (elapsedSec <= 0) return null;
  return (elapsedSec / processed) * remaining;
};

const getVkExportProgress = async (operationId) => {
  const id = String(operationId || "").trim();
  if (!id) {
    return { ok: false, status: 400, message: "operationId обязателен" };
  }
  const run = await vkSyncRepository.getSyncRunByOperationId(id);
  if (!run) {
    return { ok: false, status: 404, message: "Выгрузка не найдена" };
  }
  const processed = Number(run.processed) || 0;
  const exportable = Number(run.exportable) || 0;
  const remaining = Math.max(0, exportable - processed);
  const etaSeconds = computeEtaSeconds(run);

  return {
    ok: true,
    operationId: run.operationId,
    status: run.status,
    dryRun: run.dryRun,
    total: run.total,
    exportable,
    processed,
    remaining,
    created: run.created,
    updated: run.updated,
    skippedUnchanged: run.skippedUnchanged,
    skippedInactive: run.skippedInactive,
    skippedNoImage: run.skippedNoImage,
    failed: run.failed,
    errors: run.errors,
    startedAt: run.startedAt,
    finishedAt: run.finishedAt,
    etaSeconds,
  };
};

module.exports = {
  pickExportableProducts,
  prepareVkExport,
  executeVkExportLoop,
  exportProductsToVk,
  getVkExportProgress,
};