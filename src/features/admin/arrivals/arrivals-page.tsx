"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrivalDayPrint } from "@/features/admin/arrivals/arrival-day-print";
import { ArrivalLeadItemsTable } from "@/features/admin/arrivals/arrival-lead-items-table";
import type { ArrivalDateStat, ArrivalDayLead } from "@/features/admin/arrivals/arrivals-types";
import {
  currentMonthKey,
  shiftMonth,
} from "@/features/admin/leads/lead-arrival-calendar-filter";
import { AdminCard } from "@/features/admin/ui/admin-card";
import { AdminNotice } from "@/features/admin/ui/admin-notice";
import { AdminPage } from "@/features/admin/ui/admin-page";
import { Button } from "@/components/ui/button";
import { LEAD_STATUS_BADGE, LEAD_STATUS_LABELS } from "@/lib/client/lead-status";
import { cn } from "@/lib/utils";

const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;

const readError = async (response: Response) => {
  const payload = (await response.json().catch(() => null)) as { message?: string } | null;
  return payload?.message || (await response.text().catch(() => "")) || `HTTP ${response.status}`;
};

const todayIsoDate = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

const formatDateLabel = (iso: string) => {
  try {
    const [y, m, d] = iso.split("-").map((part) => Number(part));
    return new Date(y, m - 1, d).toLocaleDateString("ru-RU", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  } catch {
    return iso;
  }
};

const formatMonthLabel = (monthKey: string) => {
  const [year, month] = monthKey.split("-").map((part) => Number(part));
  return new Date(year, month - 1, 1).toLocaleDateString("ru-RU", {
    month: "long",
    year: "numeric",
  });
};

const formatShortDate = (iso: string) => {
  try {
    const [y, m, d] = iso.split("-").map((part) => Number(part));
    return new Date(y, m - 1, d).toLocaleDateString("ru-RU");
  } catch {
    return iso;
  }
};

export function ArrivalsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const dateFromUrl = searchParams.get("date")?.trim() || "";

  const initialMonth = useMemo(() => {
    if (DATE_ONLY_RE.test(dateFromUrl)) return dateFromUrl.slice(0, 7);
    return currentMonthKey();
  }, [dateFromUrl]);

  const [month, setMonth] = useState(initialMonth);
  const [dates, setDates] = useState<ArrivalDateStat[]>([]);
  const [datesLoading, setDatesLoading] = useState(true);
  const [datesError, setDatesError] = useState("");

  const [selectedDate, setSelectedDate] = useState(
    DATE_ONLY_RE.test(dateFromUrl) ? dateFromUrl : "",
  );
  const [dayLeads, setDayLeads] = useState<ArrivalDayLead[]>([]);
  const [dayLoading, setDayLoading] = useState(false);
  const [dayError, setDayError] = useState("");
  const [expandAll, setExpandAll] = useState(false);

  const today = todayIsoDate();

  const syncDateInUrl = useCallback(
    (iso: string) => {
      const params = new URLSearchParams(searchParams.toString());
      if (iso && DATE_ONLY_RE.test(iso)) {
        params.set("date", iso);
      } else {
        params.delete("date");
      }
      const query = params.toString();
      router.replace(query ? `/admin/arrivals?${query}` : "/admin/arrivals", { scroll: false });
    },
    [router, searchParams],
  );

  useEffect(() => {
    let cancelled = false;
    setDatesLoading(true);
    setDatesError("");
    void (async () => {
      try {
        const params = new URLSearchParams({ month });
        const response = await fetch(`/api/admin/arrivals/dates?${params.toString()}`);
        if (!response.ok) throw new Error(await readError(response));
        const payload = (await response.json()) as { dates?: ArrivalDateStat[] };
        if (cancelled) return;
        setDates(Array.isArray(payload.dates) ? payload.dates : []);
      } catch (error) {
        if (cancelled) return;
        setDates([]);
        setDatesError(error instanceof Error ? error.message : "Не удалось загрузить даты");
      } finally {
        if (!cancelled) setDatesLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [month]);

  useEffect(() => {
    if (DATE_ONLY_RE.test(dateFromUrl) && dateFromUrl !== selectedDate) {
      setSelectedDate(dateFromUrl);
      if (dateFromUrl.slice(0, 7) !== month) {
        setMonth(dateFromUrl.slice(0, 7));
      }
    }
  }, [dateFromUrl, month, selectedDate]);

  useEffect(() => {
    if (!selectedDate || !DATE_ONLY_RE.test(selectedDate)) {
      setDayLeads([]);
      setDayError("");
      return;
    }
    let cancelled = false;
    setDayLoading(true);
    setDayError("");
    void (async () => {
      try {
        const params = new URLSearchParams({ date: selectedDate });
        const response = await fetch(`/api/admin/arrivals/day?${params.toString()}`);
        if (!response.ok) throw new Error(await readError(response));
        const payload = (await response.json()) as { leads?: ArrivalDayLead[] };
        if (cancelled) return;
        setDayLeads(Array.isArray(payload.leads) ? payload.leads : []);
      } catch (error) {
        if (cancelled) return;
        setDayLeads([]);
        setDayError(error instanceof Error ? error.message : "Не удалось загрузить заявки");
      } finally {
        if (!cancelled) setDayLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedDate]);

  const { upcoming, past } = useMemo(() => {
    const up: ArrivalDateStat[] = [];
    const pa: ArrivalDateStat[] = [];
    for (const row of dates) {
      if (row.date >= today) up.push(row);
      else pa.push(row);
    }
    pa.reverse();
    return { upcoming: up, past: pa };
  }, [dates, today]);

  const onSelectDate = (iso: string) => {
    setSelectedDate(iso);
    setExpandAll(false);
    syncDateInUrl(iso);
  };

  const selectedLabel = selectedDate ? formatDateLabel(selectedDate) : "";

  const renderDateButton = (row: ArrivalDateStat) => {
    const active = row.date === selectedDate;
    return (
      <button
        key={row.date}
        type="button"
        onClick={() => onSelectDate(row.date)}
        className={cn(
          "flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-sm transition-colors",
          active
            ? "bg-brand/10 font-medium text-brand"
            : "text-admin-text hover:bg-admin-hover",
        )}
      >
        <span>{formatShortDate(row.date)}</span>
        <span
          className={cn(
            "rounded-full px-2 py-0.5 text-xs tabular-nums",
            active ? "bg-brand/15 text-brand" : "bg-admin-bg text-admin-text-muted",
          )}
        >
          {row.count}
        </span>
      </button>
    );
  };

  return (
    <div className="arrivals-page-root">
      <div className="print:hidden">
        <AdminPage
          title="Приходы"
          description="Заявки салона по дате прихода. Выберите дату, проверьте состав и распечатайте лист приёмки."
        >
          {datesError ? <AdminNotice variant="error">{datesError}</AdminNotice> : null}
          {dayError ? <AdminNotice variant="error">{dayError}</AdminNotice> : null}

          <div className="grid gap-6 lg:grid-cols-[minmax(14rem,18rem)_minmax(0,1fr)]">
            <AdminCard title="Даты прихода" className="h-fit">
              <div className="mb-4 flex items-center justify-center gap-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label="Предыдущий месяц"
                  onClick={() => setMonth((value) => shiftMonth(value, -1))}
                >
                  ‹
                </Button>
                <span className="min-w-[8rem] text-center text-xs font-medium capitalize text-admin-text">
                  {formatMonthLabel(month)}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label="Следующий месяц"
                  onClick={() => setMonth((value) => shiftMonth(value, 1))}
                >
                  ›
                </Button>
              </div>
              {datesLoading ? (
                <p className="text-sm text-admin-text-muted">Загрузка…</p>
              ) : dates.length === 0 ? (
                <p className="text-sm text-admin-text-muted">В этом месяце нет дат прихода</p>
              ) : (
                <div className="space-y-4">
                  {upcoming.length > 0 ? (
                    <div>
                      <p className="mb-1 px-2 text-xs font-semibold uppercase tracking-wide text-admin-text-faint">
                        Предстоящие
                      </p>
                      <div className="space-y-0.5">{upcoming.map(renderDateButton)}</div>
                    </div>
                  ) : null}
                  {past.length > 0 ? (
                    <div>
                      <p className="mb-1 px-2 text-xs font-semibold uppercase tracking-wide text-admin-text-faint">
                        Прошедшие
                      </p>
                      <div className="space-y-0.5">{past.map(renderDateButton)}</div>
                    </div>
                  ) : null}
                </div>
              )}
            </AdminCard>

            <AdminCard
              title={selectedDate ? selectedLabel : "День прихода"}
              className="min-w-0"
            >
              {selectedDate ? (
                <div className="mb-4 flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setExpandAll((value) => !value)}
                  >
                    {expandAll ? "Свернуть" : "Развернуть всю номенклатуру"}
                  </Button>
                  <Button type="button" size="sm" onClick={() => window.print()}>
                    Печать листа прихода
                  </Button>
                </div>
              ) : null}
              {!selectedDate ? (
                <p className="text-sm text-admin-text-muted">Выберите дату слева, чтобы увидеть заявки</p>
              ) : dayLoading ? (
                <p className="text-sm text-admin-text-muted">Загрузка заявок…</p>
              ) : dayLeads.length === 0 ? (
                <p className="text-sm text-admin-text-muted">На эту дату нет заявок салона</p>
              ) : (
                <ul className="space-y-4">
                  {dayLeads.map((lead) => {
                    const statusClass =
                      LEAD_STATUS_BADGE[lead.status] || LEAD_STATUS_BADGE.not_issued;
                    const statusLabel = LEAD_STATUS_LABELS[lead.status] || lead.status;
                    const items = lead.items ?? [];
                    return (
                      <li
                        key={lead.id}
                        className="rounded-lg border border-admin-border bg-admin-surface p-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 space-y-1">
                            <Link
                              href={`/admin/leads/${lead.id}`}
                              className="font-semibold text-brand hover:underline"
                            >
                              {lead.customerName || `Заявка #${lead.id}`}
                            </Link>
                            <p className="text-sm text-admin-text-muted">
                              {lead.contractNumber ? `Договор № ${lead.contractNumber}` : "Без номера договора"}
                              {lead.address ? ` · ${lead.address}` : ""}
                            </p>
                            {lead.phone ? (
                              <p className="text-sm text-admin-text-muted">{lead.phone}</p>
                            ) : null}
                          </div>
                          <span
                            className={cn(
                              "shrink-0 rounded px-2 py-0.5 text-xs font-medium",
                              statusClass,
                            )}
                          >
                            {statusLabel}
                          </span>
                        </div>
                        {expandAll ? (
                          <div className="mt-3">
                            <ArrivalLeadItemsTable lines={items} />
                          </div>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </AdminCard>
          </div>
        </AdminPage>
      </div>

      {selectedDate && dayLeads.length > 0 ? (
        <ArrivalDayPrint
          isoDate={selectedDate}
          dateLabel={selectedLabel}
          leads={dayLeads}
        />
      ) : null}
    </div>
  );
}