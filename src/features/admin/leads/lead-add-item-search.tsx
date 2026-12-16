"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { formatPrice } from "@/lib/client/format";

export type LeadProductSearchHit = {
  productId: number;
  name: string;
  sku: string;
  manufacturerId: string;
  color: string;
  price: number;
};

type ProductsTableRow = {
  id: unknown;
  name: unknown;
  sku: unknown;
  price?: unknown;
  attrs?: Record<string, unknown>;
  manufacturerIdFromVariants?: unknown;
};

export const mapProductsTableRowToLeadHit = (row: ProductsTableRow): LeadProductSearchHit => {
  const attrs = row.attrs && typeof row.attrs === "object" ? row.attrs : {};
  const color = String(attrs.color ?? attrs.coating_color ?? "").trim();
  const manufacturerId = String(
    row.manufacturerIdFromVariants ?? attrs.manufacturer_id ?? "",
  ).trim();
  return {
    productId: Number(row.id),
    name: String(row.name ?? "").trim(),
    sku: String(row.sku ?? "").trim(),
    manufacturerId,
    color,
    price: Math.max(0, Math.floor(Number(row.price) || 0)),
  };
};

export type PendingLeadLineItem = LeadProductSearchHit & {
  tempId: string;
  /** Editable line quantity before save. */
  quantity: number;
};

type LeadAddItemSearchProps = {
  disabled?: boolean;
  onAdd: (hit: LeadProductSearchHit) => void;
  onClose: () => void;
};

export function LeadAddItemSearch({ disabled, onAdd, onClose }: LeadAddItemSearchProps) {
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<LeadProductSearchHit[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const q = search.trim();
    if (q.length < 2) {
      setResults([]);
      return;
    }

    const timer = window.setTimeout(() => {
      const run = async () => {
        setSearching(true);
        try {
          const params = new URLSearchParams({ search: q, limit: "12", page: "1" });
          const response = await fetch(`/api/admin/products-table?${params.toString()}`);
          if (!response.ok) throw new Error("search failed");
          const json = (await response.json()) as { rows?: ProductsTableRow[] };
          setResults(
            Array.isArray(json.rows)
              ? json.rows
                  .map((row) => mapProductsTableRowToLeadHit(row))
                  .filter((row) => row.productId > 0 && row.name)
              : [],
          );
        } catch {
          setResults([]);
        } finally {
          setSearching(false);
        }
      };
      void run();
    }, 300);

    return () => window.clearTimeout(timer);
  }, [search]);

  return (
    <div className="space-y-3 rounded-lg border border-zinc-200 bg-zinc-50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-zinc-800">Поиск товара</p>
        <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={onClose}>
          Закрыть
        </Button>
      </div>
      <input
        type="search"
        value={search}
        disabled={disabled}
        onChange={(event) => setSearch(event.target.value)}
        placeholder="Артикул или наименование (от 2 символов)…"
        className="w-full rounded border border-zinc-200 bg-white px-3 py-2 text-sm"
        autoFocus
      />
      {searching ? <p className="text-xs text-zinc-500">Поиск…</p> : null}
      {!searching && search.trim().length >= 2 && results.length === 0 ? (
        <p className="text-xs text-zinc-500">Ничего не найдено</p>
      ) : null}
      {results.length > 0 ? (
        <ul className="max-h-56 space-y-1 overflow-y-auto rounded border border-zinc-100 bg-white p-1">
          {results.map((row) => (
            <li key={row.productId}>
              <button
                type="button"
                disabled={disabled}
                className="flex w-full items-start justify-between gap-3 rounded px-2 py-2 text-left text-sm hover:bg-zinc-50 disabled:opacity-60"
                onClick={() => {
                  onAdd(row);
                  setSearch("");
                  setResults([]);
                }}
              >
                <span className="min-w-0">
                  <span className="block font-medium text-zinc-900">{row.name}</span>
                  <span className="text-xs text-zinc-500">
                    {[row.manufacturerId || row.sku, row.color].filter(Boolean).join(" · ") ||
                      "Без артикула"}
                  </span>
                </span>
                <span className="shrink-0 whitespace-nowrap text-xs font-medium tabular-nums text-zinc-700">
                  {formatPrice(row.price)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}