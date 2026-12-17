"use client";

import type { VkExportProgress } from "@/lib/client/admin-vk-export";
import { cn } from "@/lib/utils";

type AdminVkExportProgressProps = {
  progress: VkExportProgress | null;
  className?: string;
};

const formatEta = (seconds: number | null | undefined) => {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return "оценивается…";
  if (seconds < 45) return `~${Math.max(1, Math.round(seconds))} сек`;
  const minutes = Math.ceil(seconds / 60);
  if (minutes < 90) return `~${minutes} мин`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest > 0 ? `~${hours} ч ${rest} мин` : `~${hours} ч`;
};

export function AdminVkExportProgress({ progress, className }: AdminVkExportProgressProps) {
  if (!progress) return null;

  const exportable = progress.exportable || 0;
  const processed = progress.processed || 0;
  const pct =
    exportable > 0 ? Math.min(100, Math.round((processed / exportable) * 100)) : progress.status === "running" ? 0 : 100;
  const running = progress.status === "running";

  return (
    <div
      className={cn(
        "rounded-xl border border-sky-200 bg-sky-50/80 p-4 shadow-sm",
        className,
      )}
      role="status"
      aria-live="polite"
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-zinc-900">
          {running ? "Выгрузка в VK…" : progress.status === "failed" ? "Выгрузка прервана" : "Выгрузка завершена"}
        </p>
        <p className="text-xs text-zinc-600">
          {processed} / {exportable}
          {exportable > 0 ? ` (${pct}%)` : ""}
        </p>
      </div>
      <div className="mb-3 h-2.5 overflow-hidden rounded-full bg-white/80 ring-1 ring-sky-200/80">
        <div
          className={cn(
            "h-full rounded-full transition-[width] duration-500 ease-out",
            running ? "bg-sky-500" : progress.failed > 0 ? "bg-amber-500" : "bg-emerald-500",
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-zinc-700 sm:grid-cols-4">
        <div>
          <dt className="text-zinc-500">Осталось</dt>
          <dd className="font-medium tabular-nums">{progress.remaining}</dd>
        </div>
        <div>
          <dt className="text-zinc-500">Ошибок</dt>
          <dd className={cn("font-medium tabular-nums", progress.failed > 0 && "text-amber-800")}>
            {progress.failed}
          </dd>
        </div>
        <div>
          <dt className="text-zinc-500">Создано / обновлено</dt>
          <dd className="font-medium tabular-nums">
            {progress.created} / {progress.updated}
          </dd>
        </div>
        <div>
          <dt className="text-zinc-500">До конца</dt>
          <dd className="font-medium">{running ? formatEta(progress.etaSeconds) : "—"}</dd>
        </div>
      </dl>
      {progress.skippedUnchanged > 0 ? (
        <p className="mt-2 text-[11px] text-zinc-500">Без изменений (пропущено): {progress.skippedUnchanged}</p>
      ) : null}
    </div>
  );
}