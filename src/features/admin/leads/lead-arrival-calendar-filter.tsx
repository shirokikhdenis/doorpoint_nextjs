"use client";

import { cn } from "@/lib/utils";

const WEEKDAY_LABELS = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];

export type LeadArrivalDateStat = { date: string; count: number };

export const currentMonthKey = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
};

export const shiftMonth = (monthKey: string, delta: number) => {
  const [year, month] = monthKey.split("-").map((part) => Number(part));
  const date = new Date(year, month - 1 + delta, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
};

const formatMonthLabel = (monthKey: string) => {
  const [year, month] = monthKey.split("-").map((part) => Number(part));
  return new Date(year, month - 1, 1).toLocaleDateString("ru-RU", {
    month: "long",
    year: "numeric",
  });
};

const buildMonthGrid = (monthKey: string) => {
  const [year, month] = monthKey.split("-").map((part) => Number(part));
  const firstWeekday = new Date(year, month - 1, 1).getDay();
  const leadingBlanks = (firstWeekday + 6) % 7;
  const daysInMonth = new Date(year, month, 0).getDate();
  const cells: Array<{ iso: string | null; day: number }> = [];
  for (let index = 0; index < leadingBlanks; index += 1) {
    cells.push({ iso: null, day: 0 });
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push({
      iso: `${monthKey}-${String(day).padStart(2, "0")}`,
      day,
    });
  }
  return cells;
};

type LeadArrivalCalendarFilterProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  month: string;
  onMonthChange: (monthKey: string) => void;
  datesWithArrivals: Map<string, number>;
  selectedDate: string;
  onSelectDate: (isoDate: string) => void;
  noArrivalDate: boolean;
  onNoArrivalDateChange: (checked: boolean) => void;
  loadingDates?: boolean;
};

const formatArrivalFilterLabel = (iso: string) => {
  try {
    const [y, m, d] = iso.split("-").map((part) => Number(part));
    return new Date(y, m - 1, d).toLocaleDateString("ru-RU");
  } catch {
    return iso;
  }
};

export function LeadArrivalCalendarFilter({
  open,
  onOpenChange,
  month,
  onMonthChange,
  datesWithArrivals,
  selectedDate,
  onSelectDate,
  noArrivalDate,
  onNoArrivalDateChange,
  loadingDates,
}: LeadArrivalCalendarFilterProps) {
  const cells = buildMonthGrid(month);
  const now = new Date();
  const todayKey =
    currentMonthKey() === month
      ? `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`
      : "";
  const filterActive = noArrivalDate || Boolean(selectedDate);

  return (
    <div className="w-full min-w-0 sm:max-w-[20rem]">
      <div className="rounded-lg border border-zinc-200 bg-white p-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <button
            type="button"
            className="text-left text-sm font-medium text-zinc-800 hover:text-zinc-950"
            aria-expanded={open}
            onClick={() => onOpenChange(!open)}
          >
            Дата прихода
            <span className="ml-1 text-zinc-500">{open ? "▾" : "▸"}</span>
          </button>
          {!open && filterActive ? (
            <span className="text-xs text-sky-800">
              {noArrivalDate
                ? "фильтр: без даты"
                : `фильтр: ${formatArrivalFilterLabel(selectedDate)}`}
            </span>
          ) : null}
          <label className="ml-auto flex cursor-pointer items-center gap-2 text-sm text-zinc-700">
            <input
              type="checkbox"
              checked={noArrivalDate}
              onChange={(event) => {
                onNoArrivalDateChange(event.target.checked);
                if (event.target.checked) onSelectDate("");
              }}
              className="size-4 rounded border-zinc-300"
            />
            Без даты прихода
          </label>
        </div>
        {open ? (
          <>
        <div className="mb-2 mt-3 flex items-center justify-between gap-2">
          <button
            type="button"
            className="rounded border border-zinc-200 px-2 py-0.5 text-sm hover:bg-zinc-50"
            onClick={() => onMonthChange(shiftMonth(month, -1))}
            aria-label="Предыдущий месяц"
          >
            ‹
          </button>
          <span className="text-sm font-medium capitalize text-zinc-800">
            {formatMonthLabel(month)}
          </span>
          <button
            type="button"
            className="rounded border border-zinc-200 px-2 py-0.5 text-sm hover:bg-zinc-50"
            onClick={() => onMonthChange(shiftMonth(month, 1))}
            aria-label="Следующий месяц"
          >
            ›
          </button>
        </div>
        <div className="mb-1 grid grid-cols-7 gap-0.5 text-center text-[10px] font-medium uppercase text-zinc-400">
          {WEEKDAY_LABELS.map((label) => (
            <span key={label}>{label}</span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-0.5">
          {cells.map((cell, index) => {
            if (!cell.iso) {
              return <span key={`empty-${index}`} className="aspect-square" />;
            }
            const iso = cell.iso;
            const hasArrival = datesWithArrivals.has(iso);
            const isSelected = !noArrivalDate && selectedDate === iso;
            const isToday = todayKey === iso;
            const count = datesWithArrivals.get(iso) ?? 0;
            return (
              <button
                key={iso}
                type="button"
                title={hasArrival ? `Заявок: ${count}` : undefined}
                onClick={() => {
                  onNoArrivalDateChange(false);
                  onSelectDate(selectedDate === iso ? "" : iso);
                }}
                className={cn(
                  "flex aspect-square items-center justify-center rounded text-xs tabular-nums transition",
                  hasArrival
                    ? "bg-sky-100 font-semibold text-sky-900 hover:bg-sky-200"
                    : "text-zinc-700 hover:bg-zinc-100",
                  isSelected && "ring-2 ring-sky-600 ring-offset-1",
                  isToday && !isSelected && "border border-zinc-300",
                )}
              >
                {cell.day}
              </button>
            );
          })}
        </div>
        {loadingDates ? (
          <p className="mt-2 text-center text-[11px] text-zinc-500">Обновление…</p>
        ) : null}
        {!noArrivalDate && selectedDate ? (
          <button
            type="button"
            className="mt-2 w-full text-center text-xs text-sky-700 hover:underline"
            onClick={() => onSelectDate("")}
          >
            Сбросить дату прихода
          </button>
        ) : null}
          </>
        ) : null}
      </div>
    </div>
  );
}