"use client";

import { formatPrice } from "@/lib/client/format";
import type { LeadLineItem } from "@/features/admin/leads/lead-list-types";
import { cn } from "@/lib/utils";

type ArrivalLeadItemsTableProps = {
  lines: LeadLineItem[];
  showPrices?: boolean;
  className?: string;
  compact?: boolean;
};

export function ArrivalLeadItemsTable({
  lines,
  showPrices = true,
  className,
  compact,
}: ArrivalLeadItemsTableProps) {
  if (lines.length === 0) {
    return <p className="text-sm text-admin-text-muted">В заявке нет позиций</p>;
  }

  const cellPad = compact ? "px-2 py-1.5" : "px-3 py-2";

  return (
    <div
      className={cn(
        "overflow-x-auto rounded border border-admin-border bg-admin-surface",
        className,
      )}
    >
      <table className="w-full min-w-[28rem] text-left text-xs">
        <thead className="bg-admin-bg text-[11px] uppercase tracking-wide text-admin-text-muted">
          <tr>
            <th className={cn(cellPad, "font-semibold")}>Наименование</th>
            <th className={cn(cellPad, "font-semibold")}>Артикул</th>
            <th className={cn(cellPad, "font-semibold")}>Цвет</th>
            {showPrices ? (
              <>
                <th className={cn(cellPad, "font-semibold text-right")}>Цена</th>
                <th className={cn(cellPad, "font-semibold text-right")}>Сумма</th>
              </>
            ) : null}
            <th className={cn(cellPad, "font-semibold text-right")}>Кол-во</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-admin-border">
          {lines.map((line) => (
            <tr key={line.id}>
              <td className={cn(cellPad, "break-words text-admin-text")}>{line.name || "—"}</td>
              <td className={cn(cellPad, "whitespace-nowrap text-admin-text-muted")}>
                {line.sku || "—"}
              </td>
              <td className={cn(cellPad, "break-words text-admin-text-muted")}>
                {line.color || "—"}
              </td>
              {showPrices ? (
                <>
                  <td className={cn(cellPad, "whitespace-nowrap text-right tabular-nums")}>
                    {formatPrice(line.price)}
                  </td>
                  <td className={cn(cellPad, "whitespace-nowrap text-right font-medium tabular-nums")}>
                    {formatPrice(line.price * line.quantity)}
                  </td>
                </>
              ) : null}
              <td className={cn(cellPad, "whitespace-nowrap text-right tabular-nums")}>
                {line.quantity}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}