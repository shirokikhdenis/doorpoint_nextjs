"use client";

import { formatPrice } from "@/lib/client/format";
import type { LeadLineItem } from "@/features/admin/leads/lead-list-types";

type LeadListLineItemsProps = {
  loading: boolean;
  error: string;
  lines: LeadLineItem[];
};

export function LeadListLineItems({ loading, error, lines }: LeadListLineItemsProps) {
  if (loading) {
    return <p className="text-sm text-zinc-500">Загрузка позиций…</p>;
  }
  if (error) {
    return <p className="text-sm text-red-600">{error}</p>;
  }
  if (lines.length === 0) {
    return <p className="text-sm text-zinc-500">В заявке нет позиций</p>;
  }

  return (
    <div className="overflow-x-auto rounded border border-zinc-200 bg-white">
      <table className="w-full min-w-[36rem] text-left text-xs">
        <thead className="bg-zinc-50 text-[11px] uppercase tracking-wide text-zinc-500">
          <tr>
            <th className="px-3 py-2 font-semibold">Наименование</th>
            <th className="px-3 py-2 font-semibold">Артикул</th>
            <th className="px-3 py-2 font-semibold">Цвет</th>
            <th className="px-3 py-2 font-semibold text-right">Цена</th>
            <th className="px-3 py-2 font-semibold text-right">Кол-во</th>
            <th className="px-3 py-2 font-semibold text-right">Сумма</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100">
          {lines.map((line) => (
            <tr key={line.id}>
              <td className="px-3 py-2 break-words text-zinc-900">{line.name || "—"}</td>
              <td className="px-3 py-2 whitespace-nowrap text-zinc-600">{line.sku || "—"}</td>
              <td className="px-3 py-2 break-words text-zinc-600">{line.color || "—"}</td>
              <td className="px-3 py-2 whitespace-nowrap text-right tabular-nums">
                {formatPrice(line.price)}
              </td>
              <td className="px-3 py-2 whitespace-nowrap text-right tabular-nums">
                {line.quantity}
              </td>
              <td className="px-3 py-2 whitespace-nowrap text-right font-medium tabular-nums">
                {formatPrice(line.price * line.quantity)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}