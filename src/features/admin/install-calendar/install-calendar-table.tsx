"use client";

import { Button } from "@/components/ui/button";
import { formatUpcomingDateLabel } from "@/features/admin/install-calendar/calendar-utils";
import type { InteriorInstallation } from "@/features/admin/install-calendar/types";
import { AdminCard } from "@/features/admin/ui/admin-card";
import { AdminEmptyState } from "@/features/admin/ui/admin-empty-state";
import {
  AdminTable,
  AdminTableBody,
  AdminTableCell,
  AdminTableHead,
  AdminTableRow,
} from "@/features/admin/ui/admin-table";

const kindLabel = (kind: InteriorInstallation["kind"]) =>
  kind === "delivery" ? "Доставка" : "Монтаж";

function CellText({ value }: { value: string }) {
  const text = value.trim() || "—";
  return (
    <span className="block min-w-0 truncate" title={text === "—" ? undefined : text}>
      {text}
    </span>
  );
}

const sortJobs = (jobs: InteriorInstallation[]) =>
  [...jobs].sort((left, right) => {
    const byStart = left.installDate.localeCompare(right.installDate);
    if (byStart !== 0) return byStart;
    const byEnd = (left.installEndDate || left.installDate).localeCompare(
      right.installEndDate || right.installDate,
    );
    if (byEnd !== 0) return byEnd;
    if (left.kind !== right.kind) return left.kind === "delivery" ? -1 : 1;
    return left.id - right.id;
  });

type InstallCalendarTableProps = {
  jobs: InteriorInstallation[];
  open: boolean;
  onToggle: () => void;
  onOpenJob: (job: InteriorInstallation) => void;
};

export function InstallCalendarTable({
  jobs,
  open,
  onToggle,
  onOpenJob,
}: InstallCalendarTableProps) {
  const rows = sortJobs(jobs);

  return (
    <AdminCard
      title="Таблица графика"
      description="Те же записи, что на календаре за выбранный месяц."
    >
      <div className="mb-4">
        <Button type="button" variant="outline" size="sm" onClick={onToggle}>
          {open ? "Скрыть таблицу" : `Показать таблицу (${rows.length})`}
        </Button>
      </div>

      {open ? (
        rows.length === 0 ? (
          <AdminEmptyState title="За этот месяц записей нет" />
        ) : (
          <>
            <ul className="space-y-3 md:hidden">
              {rows.map((job) => (
                <li
                  key={job.id}
                  className="rounded-lg border border-admin-border bg-white p-4 shadow-sm"
                >
                  <div className="mb-2 flex items-start justify-between gap-2">
                    <LinkPill kind={job.kind} />
                    <span className="text-xs text-admin-text-muted">
                      {formatUpcomingDateLabel(job.installDate, job.installEndDate)}
                    </span>
                  </div>
                  <dl className="grid gap-2 text-sm">
                    <Row label="№ договора" value={job.orderNumber} />
                    <Row label="Клиент" value={job.customerName} />
                    <Row label="Телефон" value={job.phone} />
                    <Row label="Адрес" value={job.address} multiline />
                    {job.kind === "install" ? (
                      <Row label="Бригада" value={job.brigadeName} />
                    ) : null}
                    <Row label="Описание" value={job.doorsSummary} multiline />
                  </dl>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="mt-3 w-full"
                    onClick={() => onOpenJob(job)}
                  >
                    Открыть
                  </Button>
                </li>
              ))}
            </ul>

            <AdminTable
              className="hidden md:block"
              bleedOnMobile
              minWidth="72rem"
            >
              <AdminTableHead>
                <AdminTableRow>
                  <AdminTableCell header className="w-[7rem]">
                    Тип
                  </AdminTableCell>
                  <AdminTableCell header className="w-[8rem]">
                    Дата
                  </AdminTableCell>
                  <AdminTableCell header className="w-[7rem]">
                    № договора
                  </AdminTableCell>
                  <AdminTableCell header className="w-[11rem]">
                    Клиент
                  </AdminTableCell>
                  <AdminTableCell header className="w-[9rem]">
                    Телефон
                  </AdminTableCell>
                  <AdminTableCell header className="w-[14rem]">
                    Адрес
                  </AdminTableCell>
                  <AdminTableCell header className="w-[8rem]">
                    Бригада
                  </AdminTableCell>
                  <AdminTableCell header className="w-[12rem]">
                    Краткое описание
                  </AdminTableCell>
                  <AdminTableCell header className="w-[16rem]">
                    Спецификация
                  </AdminTableCell>
                  <AdminTableCell header className="w-[12rem]">
                    Заметки
                  </AdminTableCell>
                  <AdminTableCell header className="w-[6.5rem]" />
                </AdminTableRow>
              </AdminTableHead>
              <AdminTableBody>
                {rows.map((job) => (
                  <AdminTableRow key={job.id} className="h-12">
                    <AdminTableCell className="max-w-0 overflow-hidden py-2 font-medium">
                      <CellText value={kindLabel(job.kind)} />
                    </AdminTableCell>
                    <AdminTableCell className="max-w-0 overflow-hidden py-2">
                      <CellText
                        value={formatUpcomingDateLabel(job.installDate, job.installEndDate)}
                      />
                    </AdminTableCell>
                    <AdminTableCell className="max-w-0 overflow-hidden py-2">
                      <CellText value={job.orderNumber} />
                    </AdminTableCell>
                    <AdminTableCell className="max-w-0 overflow-hidden py-2">
                      <CellText value={job.customerName} />
                    </AdminTableCell>
                    <AdminTableCell className="max-w-0 overflow-hidden py-2 whitespace-nowrap">
                      <CellText value={job.phone} />
                    </AdminTableCell>
                    <AdminTableCell className="max-w-0 overflow-hidden py-2">
                      <CellText value={job.address} />
                    </AdminTableCell>
                    <AdminTableCell className="max-w-0 overflow-hidden py-2">
                      <CellText value={job.kind === "install" ? job.brigadeName : ""} />
                    </AdminTableCell>
                    <AdminTableCell className="max-w-0 overflow-hidden py-2">
                      <CellText value={job.doorsSummary} />
                    </AdminTableCell>
                    <AdminTableCell className="max-w-0 overflow-hidden py-2">
                      <CellText value={job.specification} />
                    </AdminTableCell>
                    <AdminTableCell className="max-w-0 overflow-hidden py-2">
                      <CellText value={job.notes} />
                    </AdminTableCell>
                    <AdminTableCell className="overflow-hidden py-2 text-right">
                      <Button type="button" variant="outline" size="sm" onClick={() => onOpenJob(job)}>
                        Открыть
                      </Button>
                    </AdminTableCell>
                  </AdminTableRow>
                ))}
              </AdminTableBody>
            </AdminTable>
          </>
        )
      ) : null}
    </AdminCard>
  );
}

function LinkPill({ kind }: { kind: InteriorInstallation["kind"] }) {
  return (
    <span className="rounded bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-800">
      {kindLabel(kind)}
    </span>
  );
}

function Row({
  label,
  value,
  multiline,
}: {
  label: string;
  value: string;
  multiline?: boolean;
}) {
  const text = value.trim() || "—";
  return (
    <div>
      <dt className="text-[11px] font-medium uppercase tracking-wide text-admin-text-muted">
        {label}
      </dt>
      <dd className={multiline ? "mt-0.5 break-words text-admin-text" : "mt-0.5 text-admin-text"}>
        {text}
      </dd>
    </div>
  );
}