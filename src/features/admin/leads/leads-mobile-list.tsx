"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import type { CalendarEntryKind } from "@/features/admin/install-calendar/types";
import {
  LeadInvoiceNumberInput,
  LeadMeasureNoteInput,
  LeadProductNameInput,
} from "@/features/admin/leads/lead-list-inputs";
import { LeadListLineItems } from "@/features/admin/leads/lead-list-line-items";
import type { LeadLineItem, LeadListItem } from "@/features/admin/leads/lead-list-types";
import { LeadScheduleCell } from "@/features/admin/leads/lead-schedule-cell";
import { LeadStatusSelect } from "@/features/admin/leads/lead-status-select";
import { formatPrice } from "@/lib/client/format";
import { LEAD_STATUS_COLORS } from "@/lib/client/lead-status";
import { cn } from "@/lib/utils";

function Field({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0 space-y-1", className)}>
      <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">{label}</p>
      <div className="text-sm text-zinc-900">{children}</div>
    </div>
  );
}

const truncateText = (value: string, max = 80) => {
  const text = String(value || "").trim();
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1)}…`;
};

export type LeadsMobileListProps = {
  items: LeadListItem[];
  showContractColumn: boolean;
  showProductNameColumn: boolean;
  showAmountColumn: boolean;
  showCommentColumn: boolean;
  showScheduleColumns: boolean;
  savingId: number | null;
  copiedLeadId: number | null;
  expandedId: number | null;
  expandedItems: Record<number, LeadLineItem[]>;
  expandLoadingId: number | null;
  expandError: string;
  formatDateTime: (value: string) => string;
  onCopyContact: (item: LeadListItem) => void;
  onPatch: (
    item: LeadListItem,
    patch: Partial<{
      status: string;
      arrivalDate: string | null;
      invoiceNumber: string;
      measureNote: string;
      firstProductName: string;
    }>,
  ) => void;
  onToggleExpand: (id: number) => void;
  onOpenSchedule: (item: LeadListItem, kind: CalendarEntryKind, jobId: number | null) => void;
};

export function LeadsMobileList({
  items,
  showContractColumn,
  showProductNameColumn,
  showAmountColumn,
  showCommentColumn,
  showScheduleColumns,
  savingId,
  copiedLeadId,
  expandedId,
  expandedItems,
  expandLoadingId,
  expandError,
  formatDateTime,
  onCopyContact,
  onPatch,
  onToggleExpand,
  onOpenSchedule,
}: LeadsMobileListProps) {
  return (
    <ul className="space-y-3 md:hidden">
      {items.map((item) => {
        const expanded = expandedId === item.id;
        const statusColors = LEAD_STATUS_COLORS[item.status] || LEAD_STATUS_COLORS.not_issued;
        return (
          <li
            key={item.id}
            className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm"
          >
            <div className="mb-3 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="text-sm font-semibold text-zinc-900">
                  {item.customerName || "Без имени"}
                </span>
                <span className="mt-0.5 block text-xs text-zinc-500">
                  {formatDateTime(item.createdAt)}
                </span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="shrink-0"
                onClick={() => void onToggleExpand(item.id)}
              >
                {expandLoadingId === item.id ? "…" : expanded ? "Скрыть позиции" : "Позиции"}
              </Button>
            </div>

            <div className="grid gap-3">
              <Field label="Адрес">
                {item.address?.trim() ? (
                  <button
                    type="button"
                    onClick={() => void onCopyContact(item)}
                    className="text-left text-sm underline decoration-zinc-300 underline-offset-2"
                  >
                    {copiedLeadId === item.id ? "Скопировано" : item.address.trim()}
                  </button>
                ) : (
                  "—"
                )}
              </Field>
              <Field label="Телефон">
                <a href={`tel:${item.phone.replace(/\s/g, "")}`} className="tabular-nums">
                  {item.phone}
                </a>
              </Field>
              {showContractColumn ? (
                <Field label="№ договора">
                  {item.contractNumber ? (
                    <Link
                      href={`/admin/leads/${item.id}`}
                      className="text-brand underline underline-offset-2"
                    >
                      {item.contractNumber}
                    </Link>
                  ) : (
                    "—"
                  )}
                </Field>
              ) : null}
              {showProductNameColumn ? (
                <Field label="Наименование товара">
                  <LeadProductNameInput
                    value={item.firstProductName || ""}
                    disabled={savingId === item.id}
                    onSave={(firstProductName) => void onPatch(item, { firstProductName })}
                  />
                </Field>
              ) : null}
              {showCommentColumn ? (
                <Field label="Комментарий">
                  {truncateText(item.clientComment, 200) || "—"}
                </Field>
              ) : null}
              {showAmountColumn ? (
                <Field label="Сумма">
                  <span className="font-medium tabular-nums">{formatPrice(item.totalPrice)}</span>
                </Field>
              ) : null}
              <Field label="Статус">
                <div
                  className="rounded-md p-1"
                  style={{ backgroundColor: statusColors.background }}
                >
                  <LeadStatusSelect
                    value={item.status}
                    disabled={savingId === item.id}
                    onChange={(status) => void onPatch(item, { status })}
                    className="w-full px-2 py-1.5 text-sm"
                  />
                </div>
              </Field>
              <Field label="Дата прихода">
                <input
                  type="date"
                  value={item.arrivalDate || ""}
                  disabled={savingId === item.id}
                  onChange={(event) =>
                    void onPatch(item, { arrivalDate: event.target.value || null })
                  }
                  className="h-9 w-full rounded border border-zinc-200 bg-white px-2 text-sm disabled:bg-zinc-50"
                  aria-label="Дата прихода"
                />
              </Field>
              <Field label="Комментарии">
                <LeadInvoiceNumberInput
                  value={item.invoiceNumber || ""}
                  disabled={savingId === item.id}
                  onSave={(invoiceNumber) => void onPatch(item, { invoiceNumber })}
                />
              </Field>
              <Field label="Замер">
                {item.status === "measure" ? (
                  <LeadMeasureNoteInput
                    value={item.measureNote || ""}
                    disabled={savingId === item.id}
                    onSave={(measureNote) => void onPatch(item, { measureNote })}
                  />
                ) : (
                  <span className="text-zinc-400">—</span>
                )}
              </Field>
              {showScheduleColumns ? (
                <>
                  <Field label="Доставка">
                    <LeadScheduleCell
                      from={item.deliveryDate}
                      to={item.deliveryEndDate}
                      kind="delivery"
                      disabled={savingId === item.id}
                      onAdd={() => onOpenSchedule(item, "delivery", null)}
                      onEdit={() => onOpenSchedule(item, "delivery", item.deliveryId ?? null)}
                    />
                  </Field>
                  <Field label="Монтаж">
                    <LeadScheduleCell
                      from={item.installDate}
                      to={item.installEndDate}
                      kind="install"
                      disabled={savingId === item.id}
                      onAdd={() => onOpenSchedule(item, "install", null)}
                      onEdit={() => onOpenSchedule(item, "install", item.installId ?? null)}
                    />
                  </Field>
                </>
              ) : null}
            </div>

            {expanded ? (
              <div className="mt-4 border-t border-zinc-100 pt-3">
                <LeadListLineItems
                  loading={expandLoadingId === item.id}
                  error={expandError}
                  lines={expandedItems[item.id] || []}
                />
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}