"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { AdminCard } from "@/features/admin/ui/admin-card";
import { AdminEmptyState } from "@/features/admin/ui/admin-empty-state";
import { AdminNotice } from "@/features/admin/ui/admin-notice";
import { AdminPage } from "@/features/admin/ui/admin-page";
import {
  AdminTable,
  AdminTableBody,
  AdminTableCell,
  AdminTableHead,
  AdminTableRow,
} from "@/features/admin/ui/admin-table";
import { AdminVkExportProgress } from "@/features/admin/products/admin-vk-export-progress";
import {
  cleanupOrphanVkProducts,
  retryFailedVkExport,
  formatVkExportSummary,
  formatVkOrphanCleanupSummary,
  type VkOrphanCleanupResult,
  type VkExportProgress,
} from "@/lib/client/admin-vk-export";
import { cn } from "@/lib/utils";

type VkSyncRunError = {
  productId: number;
  sku: string;
  reason: string;
};

type VkSyncRun = {
  id: number;
  operationId: string;
  scope: string;
  dryRun: boolean;
  filters: Record<string, unknown>;
  total: number;
  exportable: number;
  created: number;
  updated: number;
  skippedUnchanged: number;
  skippedInactive: number;
  skippedNoImage: number;
  failed: number;
  status: string;
  errors: VkSyncRunError[];
  startedAt: string;
  finishedAt: string | null;
};

type FailedProductSync = {
  productId: number;
  sku: string;
  productName: string;
  vkItemId: number | null;
  status: string;
  lastError: string | null;
  syncedAt: string | null;
  updatedAt: string;
};

type VkTokenCheck = {
  ok?: boolean;
  tokenKind?: string | null;
  permissions?: string[];
  missingScopes?: string[];
  message?: string;
  hint?: string;
  marketUploadOk?: boolean;
};

type VkSyncStatusResponse = {
  configured: boolean;
  groupId: number | null;
  marketCategoryId: number;
  latestRun: VkSyncRun | null;
  runs: { items: VkSyncRun[]; total: number; limit: number; offset: number };
  failedProducts: FailedProductSync[];
  stats: { synced: number; failed: number; total: number };
  tokenHint?: string;
  refreshConfigured?: boolean;
  clientId?: string | null;
  tokenCheck?: VkTokenCheck | null;
};

const formatDateTime = (value: string | null) => {
  if (!value) return "—";
  try {
    return new Date(value).toLocaleString("ru-RU", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return value;
  }
};

const scopeLabel = (scope: string) => {
  if (scope === "selected") return "Выбранные";
  if (scope === "failed") return "Повтор ошибочных";
  return "По фильтрам";
};

const statusLabel = (status: string) => {
  if (status === "completed") return "Завершена";
  if (status === "completed_with_errors") return "Завершена с ошибками";
  if (status === "running") return "Выполняется";
  return status;
};

const statusBadgeClass = (status: string) => {
  if (status === "completed") return "bg-emerald-100 text-emerald-800";
  if (status === "completed_with_errors") return "bg-amber-100 text-amber-800";
  if (status === "running") return "bg-sky-100 text-sky-800";
  return "bg-zinc-100 text-zinc-700";
};

export default function AdminVkSyncPage() {
  const [data, setData] = useState<VkSyncStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryingFailed, setRetryingFailed] = useState(false);
  const [vkProgress, setVkProgress] = useState<VkExportProgress | null>(null);
  const [orphanBusy, setOrphanBusy] = useState(false);
  const [coversBusy, setCoversBusy] = useState(false);
  const [orphanPreview, setOrphanPreview] = useState<VkOrphanCleanupResult | null>(null);
  const [retryNotice, setRetryNotice] = useState<{ variant: "success" | "error" | "info"; text: string } | null>(
    null,
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/vk/status");
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(typeof payload.message === "string" ? payload.message : `HTTP ${response.status}`);
      }
      setData((await response.json()) as VkSyncStatusResponse);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Не удалось загрузить статус VK");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const latest = data?.latestRun || null;
  const lastRunErrors = latest?.errors || [];
  const failedCount = data?.stats.failed ?? 0;

  const runOrphanDryRun = async () => {
    setOrphanBusy(true);
    setRetryNotice(null);
    try {
      const result = await cleanupOrphanVkProducts(true);
      setOrphanPreview(result);
      setRetryNotice({
        variant: "info",
        text: `Проверка лишних товаров: ${formatVkOrphanCleanupSummary(result)}`,
      });
    } catch (caught) {
      setRetryNotice({
        variant: "error",
        text: caught instanceof Error ? caught.message : "Не удалось получить список товаров VK",
      });
    } finally {
      setOrphanBusy(false);
    }
  };

  const runOrphanDelete = async () => {
    const count = orphanPreview?.orphanCount ?? 0;
    const confirmed = window.confirm(
      count > 0
        ? `Удалить из группы VK ${count} товаров без привязки к сайту?\n\nТовары с vk_item_id в журнале синхронизации не трогаем.`
        : "Сначала нажмите «Проверить лишние», чтобы узнать число. Всё равно запустить удаление?",
    );
    if (!confirmed) return;

    setOrphanBusy(true);
    setRetryNotice(null);
    try {
      const result = await cleanupOrphanVkProducts(false);
      setOrphanPreview(result);
      const sample = result.errors[0]
        ? ` Пример: id ${result.errors[0].vkItemId} — ${result.errors[0].reason}`
        : "";
      setRetryNotice({
        variant: result.failed > 0 ? "info" : "success",
        text: `Очистка VK: ${formatVkOrphanCleanupSummary(result)}.${sample}`,
      });
    } catch (caught) {
      setRetryNotice({
        variant: "error",
        text: caught instanceof Error ? caught.message : "Не удалось удалить товары VK",
      });
    } finally {
      setOrphanBusy(false);
    }
  };

  const runRefreshAlbumCovers = async () => {
    const confirmed = window.confirm(
      "Обновить обложки всех подборок VK?\n\nДля подборок производителей — логотип из карточек фабрик, для остальных — коллаж из фото дверей.",
    );
    if (!confirmed) return;
    setCoversBusy(true);
    setRetryNotice(null);
    try {
      const response = await fetch("/api/admin/vk/refresh-album-covers", { method: "POST" });
      const payload = (await response.json().catch(() => ({}))) as {
        message?: string;
        updated?: number;
        skipped?: number;
        failed?: number;
      };
      if (!response.ok) {
        throw new Error(typeof payload.message === "string" ? payload.message : `HTTP ${response.status}`);
      }
      setRetryNotice({
        variant: (payload.failed || 0) > 0 ? "info" : "success",
        text: `Обложки VK: обновлено ${payload.updated ?? 0}, без изменений ${payload.skipped ?? 0}, ошибок ${payload.failed ?? 0}`,
      });
    } catch (caught) {
      setRetryNotice({
        variant: "error",
        text: caught instanceof Error ? caught.message : "Не удалось обновить обложки",
      });
    } finally {
      setCoversBusy(false);
    }
  };

  const runFailedRetry = async () => {
    if (failedCount < 1) {
      setRetryNotice({ variant: "info", text: "Нет товаров с ошибкой в журнале синхронизации." });
      return;
    }
    const confirmed = window.confirm(
      `Повторно выгрузить в VK ${failedCount} ${failedCount === 1 ? "позицию" : "позиций"} с ошибкой?\n\nБудут взяты SKU из журнала «С ошибкой», не вся витрина.`,
    );
    if (!confirmed) return;

    setRetryingFailed(true);
    setRetryNotice(null);
    setVkProgress(null);
    try {
      const result = await retryFailedVkExport(setVkProgress);
      setVkProgress(result);
      const summary = formatVkExportSummary(result);
      const sample = result.errors[0]
        ? ` Пример ошибки (${result.errors[0].sku}): ${result.errors[0].reason}`
        : "";
      setRetryNotice({
        variant: result.failed > 0 ? "info" : "success",
        text: `VK: ${summary}.${sample}`,
      });
      await load();
    } catch (caught) {
      setRetryNotice({
        variant: "error",
        text: caught instanceof Error ? caught.message : "Не удалось повторить выгрузку",
      });
    } finally {
      setRetryingFailed(false);
    }
  };

  return (
    <AdminPage
      title="Синхронизация VK"
      description="Статус последней выгрузки, история запусков и журнал ошибок по SKU."
      actions={
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void runRefreshAlbumCovers()}
            disabled={loading || retryingFailed || orphanBusy || coversBusy || !data?.configured}
          >
            {coversBusy ? "Обложки…" : "Обложки подборок"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void runOrphanDryRun()}
            disabled={loading || retryingFailed || orphanBusy || coversBusy || !data?.configured}
          >
            {orphanBusy ? "VK…" : "Проверить лишние"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void runOrphanDelete()}
            disabled={loading || retryingFailed || orphanBusy || coversBusy || !data?.configured}
          >
            Удалить лишние
          </Button>
          <Button
            size="sm"
            onClick={() => void runFailedRetry()}
            disabled={loading || retryingFailed || orphanBusy || failedCount < 1}
          >
            {retryingFailed
              ? "Повторная выгрузка…"
              : failedCount > 0
                ? `Повторить ошибочные (${failedCount})`
                : "Повторить ошибочные"}
          </Button>
          <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading || retryingFailed || orphanBusy}>
            {loading ? "Обновление…" : "Обновить"}
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link href="/admin/products">К товарам</Link>
          </Button>
        </div>
      }
    >
      {error ? <AdminNotice variant="error">{error}</AdminNotice> : null}
      {retryNotice ? <AdminNotice variant={retryNotice.variant}>{retryNotice.text}</AdminNotice> : null}
      {vkProgress ? <AdminVkExportProgress progress={vkProgress} className="mb-6" /> : null}

      <div className="mb-6 grid gap-4 md:grid-cols-3">
        <AdminCard title="Подключение VK">
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-admin-text-muted">Статус</dt>
              <dd className={cn("font-medium", data?.configured ? "text-emerald-700" : "text-amber-700")}>
                {data?.configured ? "Настроено" : "Не настроено"}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-admin-text-muted">Группа</dt>
              <dd>{data?.groupId ? `ID ${data.groupId}` : "—"}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-admin-text-muted">Автообновление</dt>
              <dd className={data?.refreshConfigured ? "text-emerald-700" : "text-amber-700"}>
                {data?.refreshConfigured ? "Включено" : "Нет refresh"}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-admin-text-muted">App ID</dt>
              <dd>{data?.clientId || "—"}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-admin-text-muted">Токен Market</dt>
              <dd className={cn("font-medium", data?.tokenCheck?.ok ? "text-emerald-700" : "text-amber-700")}>
                {data?.tokenCheck?.ok ? "Готов" : data?.tokenCheck?.message || "Не проверен"}
              </dd>
            </div>
            {data?.tokenCheck?.missingScopes && data.tokenCheck.missingScopes.length > 0 ? (
              <div className="flex justify-between gap-3">
                <dt className="text-admin-text-muted">Нет прав</dt>
                <dd className="text-amber-700">{data.tokenCheck.missingScopes.join(", ")}</dd>
              </div>
            ) : null}
            <div className="flex justify-between gap-3">
              <dt className="text-admin-text-muted">Категория VK</dt>
              <dd>{data?.marketCategoryId ?? "—"}</dd>
            </div>
            <dd className="pt-2 text-xs text-admin-text-muted">{data?.tokenCheck?.hint || data?.tokenHint}</dd>
          </dl>
        </AdminCard>

        <AdminCard title="Последняя синхронизация">
          {latest ? (
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-admin-text-muted">Запуск</dt>
                <dd>{formatDateTime(latest.startedAt)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-admin-text-muted">Завершение</dt>
                <dd>{formatDateTime(latest.finishedAt)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-admin-text-muted">Режим</dt>
                <dd>{scopeLabel(latest.scope)}{latest.dryRun ? " (dry run)" : ""}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-admin-text-muted">Статус</dt>
                <dd>
                  <span className={cn("rounded px-2 py-0.5 text-xs font-medium", statusBadgeClass(latest.status))}>
                    {statusLabel(latest.status)}
                  </span>
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-admin-text-muted">Итог</dt>
                <dd className="text-right">
                  +{latest.created} / ~{latest.updated} / !{latest.failed}
                </dd>
              </div>
            </dl>
          ) : (
            <p className="text-sm text-admin-text-muted">Запусков ещё не было.</p>
          )}
        </AdminCard>

        <AdminCard title="Товары в VK">
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-admin-text-muted">Синхронизировано</dt>
              <dd className="font-medium text-emerald-700">{data?.stats.synced ?? 0}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-admin-text-muted">С ошибкой</dt>
              <dd className="font-medium text-amber-700">{data?.stats.failed ?? 0}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-admin-text-muted">Всего в журнале</dt>
              <dd>{data?.stats.total ?? 0}</dd>
            </div>
          </dl>
        </AdminCard>
      </div>

      {orphanPreview && orphanPreview.preview.length > 0 ? (
        <AdminCard
          title="Лишние товары во ВК (пример)"
          description={`Показано до ${orphanPreview.preview.length} из ${orphanPreview.orphanCount} без привязки к сайту.`}
          className="mb-6"
        >
          <AdminTable>
            <AdminTableHead>
              <AdminTableRow>
                <AdminTableCell header>ID во ВК</AdminTableCell>
                <AdminTableCell header>Название</AdminTableCell>
              </AdminTableRow>
            </AdminTableHead>
            <AdminTableBody>
              {orphanPreview.preview.map((item) => (
                <AdminTableRow key={item.vkItemId}>
                  <AdminTableCell className="font-mono text-xs">{item.vkItemId}</AdminTableCell>
                  <AdminTableCell>{item.title || "—"}</AdminTableCell>
                </AdminTableRow>
              ))}
            </AdminTableBody>
          </AdminTable>
        </AdminCard>
      ) : null}

      <AdminCard
        title="Ошибки последнего запуска"
        description="SKU и причины из последней завершённой синхронизации."
        className="mb-6"
      >
        {lastRunErrors.length > 0 ? (
          <AdminTable>
            <AdminTableHead>
              <AdminTableRow>
                <AdminTableCell header>SKU</AdminTableCell>
                <AdminTableCell header>ID товара</AdminTableCell>
                <AdminTableCell header>Ошибка</AdminTableCell>
              </AdminTableRow>
            </AdminTableHead>
            <AdminTableBody>
              {lastRunErrors.map((item) => (
                <AdminTableRow key={`${item.productId}-${item.sku}`}>
                  <AdminTableCell className="font-mono text-xs">{item.sku || "—"}</AdminTableCell>
                  <AdminTableCell>{item.productId}</AdminTableCell>
                  <AdminTableCell className="text-red-700">{item.reason}</AdminTableCell>
                </AdminTableRow>
              ))}
            </AdminTableBody>
          </AdminTable>
        ) : (
          <AdminEmptyState
            title={latest?.failed ? "Ошибки не сохранены" : "Ошибок нет"}
            description={
              latest?.failed
                ? "В последнем запуске были ошибки, но детали не записались."
                : "В последнем запуске ошибок не было."
            }
          />
        )}
      </AdminCard>

      <AdminCard
        title="Журнал ошибок по SKU"
        description="Товары, у которых последняя синхронизация с VK завершилась ошибкой. Повтор — кнопка «Повторить ошибочные» сверху."
        className="mb-6"
      >
        {data?.failedProducts.length ? (
          <AdminTable bleedOnMobile minWidth="64rem">
            <AdminTableHead>
              <AdminTableRow>
                <AdminTableCell header>SKU</AdminTableCell>
                <AdminTableCell header>Название</AdminTableCell>
                <AdminTableCell header>Обновлено</AdminTableCell>
                <AdminTableCell header>Ошибка</AdminTableCell>
              </AdminTableRow>
            </AdminTableHead>
            <AdminTableBody>
              {data.failedProducts.map((item) => (
                <AdminTableRow key={item.productId}>
                  <AdminTableCell className="font-mono text-xs">{item.sku}</AdminTableCell>
                  <AdminTableCell>{item.productName}</AdminTableCell>
                  <AdminTableCell className="whitespace-nowrap text-xs">
                    {formatDateTime(item.updatedAt)}
                  </AdminTableCell>
                  <AdminTableCell className="text-red-700">{item.lastError || "—"}</AdminTableCell>
                </AdminTableRow>
              ))}
            </AdminTableBody>
          </AdminTable>
        ) : (
          <AdminEmptyState title="Нет ошибок" description="Нет товаров с ошибками синхронизации." />
        )}
      </AdminCard>

      <AdminCard title="История запусков" description={`Всего запусков: ${data?.runs.total ?? 0}`}>
        {data?.runs.items.length ? (
          <AdminTable bleedOnMobile minWidth="64rem">
            <AdminTableHead>
              <AdminTableRow>
                <AdminTableCell header>Дата</AdminTableCell>
                <AdminTableCell header>Режим</AdminTableCell>
                <AdminTableCell header>Статус</AdminTableCell>
                <AdminTableCell header>К выгрузке</AdminTableCell>
                <AdminTableCell header>Создано</AdminTableCell>
                <AdminTableCell header>Обновлено</AdminTableCell>
                <AdminTableCell header>Ошибки</AdminTableCell>
              </AdminTableRow>
            </AdminTableHead>
            <AdminTableBody>
              {data.runs.items.map((run) => (
                <AdminTableRow key={run.operationId}>
                  <AdminTableCell className="whitespace-nowrap text-xs">
                    {formatDateTime(run.startedAt)}
                  </AdminTableCell>
                  <AdminTableCell>{scopeLabel(run.scope)}</AdminTableCell>
                  <AdminTableCell>
                    <span className={cn("rounded px-2 py-0.5 text-xs font-medium", statusBadgeClass(run.status))}>
                      {statusLabel(run.status)}
                    </span>
                  </AdminTableCell>
                  <AdminTableCell>{run.exportable}</AdminTableCell>
                  <AdminTableCell>{run.created}</AdminTableCell>
                  <AdminTableCell>{run.updated}</AdminTableCell>
                  <AdminTableCell className={run.failed > 0 ? "text-amber-700" : ""}>{run.failed}</AdminTableCell>
                </AdminTableRow>
              ))}
            </AdminTableBody>
          </AdminTable>
        ) : (
          <AdminEmptyState
            title="История пуста"
            description="Запустите выгрузку на странице товаров."
          />
        )}
      </AdminCard>
    </AdminPage>
  );
}
