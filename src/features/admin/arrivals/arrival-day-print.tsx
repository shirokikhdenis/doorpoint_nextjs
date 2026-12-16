"use client";

import type { ArrivalDayLead } from "@/features/admin/arrivals/arrivals-types";
import { LEAD_STATUS_LABELS } from "@/lib/client/lead-status";

type ArrivalDayPrintProps = {
  dateLabel: string;
  isoDate: string;
  leads: ArrivalDayLead[];
};

export function ArrivalDayPrint({ dateLabel, isoDate, leads }: ArrivalDayPrintProps) {
  const printedAt = new Date().toLocaleString("ru-RU", {
    dateStyle: "short",
    timeStyle: "short",
  });

  return (
    <div className="arrivals-print-sheet hidden bg-white text-black print:block">
      <header className="border-b border-zinc-300 pb-3">
        <h1 className="text-lg font-bold">Лист прихода на {dateLabel}</h1>
        <p className="mt-1 text-sm text-zinc-600">
          Дата прихода: {isoDate} · Заявок: {leads.length} · Печать: {printedAt}
        </p>
      </header>

      <div className="mt-4 space-y-6">
        {leads.map((lead, index) => (
          <section key={lead.id} className="break-inside-avoid">
            <div className="border-b border-zinc-200 pb-1">
              <p className="text-sm font-semibold">
                {index + 1}. {lead.customerName || "—"}
                {lead.contractNumber ? ` · № ${lead.contractNumber}` : ""}
              </p>
              <p className="text-xs text-zinc-600">
                {[lead.address, lead.phone].filter(Boolean).join(" · ") || "—"}
                {lead.status ? ` · ${LEAD_STATUS_LABELS[lead.status] || lead.status}` : ""}
              </p>
            </div>
            {lead.items.length > 0 ? (
              <table className="mt-2 w-full text-left text-[11px]">
                <thead>
                  <tr className="border-b border-zinc-200 text-[10px] uppercase text-zinc-500">
                    <th className="py-1 pr-2 font-semibold">Наименование</th>
                    <th className="py-1 pr-2 font-semibold">Артикул</th>
                    <th className="py-1 pr-2 font-semibold">Цвет</th>
                    <th className="py-1 pr-2 text-right font-semibold">Кол-во</th>
                    <th className="py-1 text-left font-semibold">Принято</th>
                  </tr>
                </thead>
                <tbody>
                  {lead.items.map((line) => (
                    <tr key={line.id} className="border-b border-zinc-100">
                      <td className="py-1 pr-2 align-top">{line.name || "—"}</td>
                      <td className="py-1 pr-2 align-top whitespace-nowrap">{line.sku || "—"}</td>
                      <td className="py-1 pr-2 align-top">{line.color || "—"}</td>
                      <td className="py-1 pr-2 align-top text-right tabular-nums">{line.quantity}</td>
                      <td className="py-1 align-top">
                        <span className="inline-block min-w-[4rem] border-b border-zinc-400">&nbsp;</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="mt-1 text-xs text-zinc-500">Нет позиций</p>
            )}
          </section>
        ))}
      </div>

      <footer className="mt-8 border-t border-zinc-300 pt-4 text-sm">
        <p>Подпись ответственного: _________________________</p>
      </footer>
    </div>
  );
}