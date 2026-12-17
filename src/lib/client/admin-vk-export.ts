import type { ProductsExportFilters } from "@/lib/client/admin-products-export";

export type VkExportScope = "filtered" | "selected" | "failed";

export type VkExportRequest = {
  scope: VkExportScope;
  selectedIds?: number[];
  dryRun?: boolean;
  search?: string;
  categoryId?: number;
  subcategoryId?: number;
  manufacturer?: string;
  hit?: boolean;
  onSale?: boolean;
  attributeFilters?: Record<string, string>;
};

const buildVkExportBody = (
  filters: ProductsExportFilters,
  scope: VkExportScope,
  selectedIds?: number[],
): VkExportRequest => ({
  scope,
  selectedIds: scope === "selected" ? selectedIds : undefined,
  search: filters.search,
  categoryId: filters.categoryId,
  subcategoryId: filters.subcategoryId,
  manufacturer: filters.manufacturer,
  hit: filters.hit === "yes" ? true : filters.hit === "no" ? false : undefined,
  onSale: filters.sale === "yes" ? true : filters.sale === "no" ? false : undefined,
  attributeFilters:
    filters.attrCode?.trim() && filters.attrValue?.trim()
      ? { [filters.attrCode.trim()]: filters.attrValue.trim() }
      : undefined,
});

export type VkExportError = {
  productId: number;
  sku: string;
  reason: string;
};

export type VkExportResult = {
  ok?: boolean;
  operationId: string;
  async?: boolean;
  status?: string;
  dryRun: boolean;
  total: number;
  exportable: number;
  processed?: number;
  remaining?: number;
  created: number;
  updated: number;
  skippedUnchanged: number;
  skippedInactive: number;
  skippedNoImage: number;
  failed: number;
  errors: VkExportError[];
  message?: string;
  etaSeconds?: number | null;
};

export type VkExportProgress = VkExportResult & {
  startedAt?: string;
  finishedAt?: string | null;
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const POLL_MS = 1500;

const progressFromPayload = (payload: VkExportProgress): VkExportProgress => ({
  ...payload,
  remaining:
    payload.remaining ??
    Math.max(0, (payload.exportable || 0) - (payload.processed || 0)),
});

export const fetchVkExportProgress = async (operationId: string): Promise<VkExportProgress> => {
  const response = await fetch(
    `/api/admin/vk/export-progress?operationId=${encodeURIComponent(operationId)}`,
  );
  const payload = (await response.json().catch(() => ({}))) as VkExportProgress & { message?: string };
  if (!response.ok) {
    throw new Error(typeof payload.message === "string" ? payload.message : `Ошибка VK (${response.status})`);
  }
  return progressFromPayload(payload);
};

const startVkExport = async (body: VkExportRequest & { dryRun?: boolean }): Promise<VkExportResult> => {
  const response = await fetch("/api/admin/vk/export", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

  const payload = (await response.json().catch(() => ({}))) as VkExportResult & { message?: string };
  if (!response.ok) {
    throw new Error(typeof payload.message === "string" ? payload.message : `Ошибка VK (${response.status})`);
  }
  return payload;
};

export const waitForVkExport = async (
  operationId: string,
  onProgress?: (progress: VkExportProgress) => void,
): Promise<VkExportProgress> => {
  while (true) {
    const progress = await fetchVkExportProgress(operationId);
    onProgress?.(progress);
    if (progress.status !== "running") {
      return progress;
    }
    await sleep(POLL_MS);
  }
};

export const exportProductsToVk = async ({
  filters,
  scope,
  selectedIds,
  dryRun = false,
  onProgress,
}: {
  filters?: ProductsExportFilters;
  scope: VkExportScope;
  selectedIds?: number[];
  dryRun?: boolean;
  onProgress?: (progress: VkExportProgress) => void;
}): Promise<VkExportProgress> => {
  const safeFilters = filters || {};
  const body =
    scope === "failed"
      ? { scope: "failed" as const, dryRun }
      : {
          ...buildVkExportBody(safeFilters, scope, selectedIds),
          dryRun,
        };

  const started = await startVkExport(body);
  if (started.dryRun || !started.async) {
    const done: VkExportProgress = {
      ...started,
      processed: started.processed ?? started.exportable,
      remaining: 0,
      status: started.status || "completed",
    };
    onProgress?.(done);
    return done;
  }

  return waitForVkExport(started.operationId, onProgress);
};

/** Повторная выгрузка товаров со status=failed в vk_product_sync. */
export const retryFailedVkExport = async (onProgress?: (progress: VkExportProgress) => void) =>
  exportProductsToVk({ scope: "failed", onProgress });

export const formatVkExportSummary = (result: VkExportResult) => {
  const parts = [
    `к выгрузке: ${result.exportable}`,
    `создано: ${result.created}`,
    `обновлено: ${result.updated}`,
    `без изменений: ${result.skippedUnchanged}`,
    `ошибок: ${result.failed}`,
  ];
  if (result.skippedInactive > 0) parts.push(`неактивных: ${result.skippedInactive}`);
  if (result.skippedNoImage > 0) parts.push(`без фото: ${result.skippedNoImage}`);
  return parts.join(", ");
};

export type VkOrphanCleanupResult = {
  ok?: boolean;
  dryRun: boolean;
  vkTotal: number;
  knownFromSite: number;
  keptOnVk: number;
  orphanCount: number;
  deleted: number;
  failed: number;
  errors: { vkItemId: number; title: string; reason: string }[];
  preview: { vkItemId: number; title: string }[];
  message?: string;
};

export const cleanupOrphanVkProducts = async (dryRun: boolean): Promise<VkOrphanCleanupResult> => {
  const response = await fetch("/api/admin/vk/cleanup-orphans", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ dryRun }),
  });
  const payload = (await response.json().catch(() => ({}))) as VkOrphanCleanupResult & { message?: string };
  if (!response.ok) {
    throw new Error(typeof payload.message === "string" ? payload.message : `Ошибка VK (${response.status})`);
  }
  return payload;
};

export const downloadVkAlbumCoversZip = async (): Promise<{ generated: number; failed: number }> => {
  const response = await fetch("/api/admin/vk/download-album-covers");
  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as { message?: string };
    throw new Error(typeof payload.message === "string" ? payload.message : `HTTP ${response.status}`);
  }
  const generated = Number(response.headers.get("X-Vk-Album-Covers-Generated") || 0);
  const failed = Number(response.headers.get("X-Vk-Album-Covers-Failed") || 0);
  const blob = await response.blob();
  const disposition = response.headers.get("Content-Disposition") || "";
  const utfMatch = disposition.match(/filename\*=UTF-8''([^;]+)/i);
  const asciiMatch = disposition.match(/filename="([^"]+)"/i);
  const filename = utfMatch?.[1]
    ? decodeURIComponent(utfMatch[1])
    : asciiMatch?.[1] || "vk-album-covers.zip";
  const url = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
  } finally {
    URL.revokeObjectURL(url);
  }
  return { generated, failed };
};

export const formatVkOrphanCleanupSummary = (result: VkOrphanCleanupResult) => {
  if (result.dryRun) {
    return `во ВК: ${result.vkTotal}, с сайта (привязка): ${result.knownFromSite}, останется: ${result.keptOnVk}, к удалению: ${result.orphanCount}`;
  }
  return `удалено: ${result.deleted}, ошибок: ${result.failed} (лишних было: ${result.orphanCount})`;
};