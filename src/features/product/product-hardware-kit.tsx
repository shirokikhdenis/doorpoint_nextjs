"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { CartQuantityStepper } from "@/features/store/cart-quantity-stepper";
import { buildHardwareKitQuote, type HardwareKitPart } from "@/lib/hardware-kit";
import { cartToast } from "@/lib/client/cart-toast";
import { formatPrice } from "@/lib/client/format";
import { useCart } from "@/lib/client/use-cart";
import { cn } from "@/lib/utils";

type HingeType = "butterfly" | "hidden";

type HardwareKitResponse = {
  enabled: boolean;
  butterflyHingesPerDoor: number;
  hiddenHingesPerDoor: number;
  handle: HardwareKitPart | null;
  magneticLatch: HardwareKitPart | null;
  fixator: HardwareKitPart | null;
  butterflyHinge: HardwareKitPart | null;
  hiddenHinge: HardwareKitPart | null;
};

type ProductHardwareKitProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedHandleId: number | null;
  butterflyHingesPerDoor: number;
  hiddenHingesPerDoor: number;
};

const MISSING = "нет в этом цвете";

export function ProductHardwareKit({
  open,
  onOpenChange,
  selectedHandleId,
  butterflyHingesPerDoor,
  hiddenHingesPerDoor,
}: ProductHardwareKitProps) {
  const { addItem } = useCart();
  const [doorCount, setDoorCount] = useState(1);
  const [fixatorCount, setFixatorCount] = useState(0);
  const [hingeType, setHingeType] = useState<HingeType>("butterfly");
  const [kit, setKit] = useState<HardwareKitResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open || selectedHandleId == null) {
      setKit(null);
      setError("");
      return;
    }
    const handleId = selectedHandleId;
    let cancelled = false;
    void (async () => {
      setLoading(true);
      setError("");
      try {
        const response = await fetch(`/api/storefront/hardware-kit?handleId=${handleId}`);
        if (!response.ok) throw new Error("Не удалось подобрать фурнитуру");
        const json = (await response.json()) as HardwareKitResponse;
        if (!cancelled) setKit(json);
      } catch (caught) {
        if (!cancelled) {
          setKit(null);
          setError(caught instanceof Error ? caught.message : "Не удалось подобрать фурнитуру");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, selectedHandleId]);

  const butterflyPerDoor = kit?.butterflyHingesPerDoor || butterflyHingesPerDoor;
  const hiddenPerDoor = kit?.hiddenHingesPerDoor || hiddenHingesPerDoor;
  const quote = buildHardwareKitQuote({
    doorCount,
    fixatorCount,
    hingeType,
    butterflyHingesPerDoor: butterflyPerDoor,
    hiddenHingesPerDoor: hiddenPerDoor,
    handle: kit?.handle ?? null,
    magneticLatch: kit?.magneticLatch ?? null,
    fixator: kit?.fixator ?? null,
    butterflyHinge: kit?.butterflyHinge ?? null,
    hiddenHinge: kit?.hiddenHinge ?? null,
  });

  const hingeUnit = (type: HingeType) =>
    type === "hidden" ? kit?.hiddenHinge : kit?.butterflyHinge;
  const hingePerDoor = (type: HingeType) => (type === "hidden" ? hiddenPerDoor : butterflyPerDoor);

  const addKit = () => {
    if (!quote.canAdd) return;
    for (const line of quote.lines) {
      if (!line.part) continue;
      addItem(
        {
          id: line.part.id,
          name: line.part.name,
          image: line.part.image || "",
          price: line.part.price,
          quantity: line.quantity,
          ...(line.part.sku?.trim() ? { sku: line.part.sku.trim() } : {}),
        },
        { toast: false },
      );
    }
    cartToast.show("Комплект добавлен в корзину");
  };

  return (
    <div className="mt-5">
      <Button type="button" variant="outline" onClick={() => onOpenChange(!open)}>
        {open ? "Скрыть комплект фурнитуры" : "Добавить комплект фурнитуры"}
      </Button>
      {open ? (
        <div className="mt-4 space-y-5 rounded-lg border border-zinc-200 bg-zinc-50 p-4 sm:p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="font-medium text-zinc-900">Количество дверей</span>
              <div className="mt-2">
                <CartQuantityStepper
                  quantity={doorCount}
                  min={1}
                  max={30}
                  onQuantityChange={(next) => {
                    setDoorCount(next);
                    setFixatorCount((current) => Math.min(current, next));
                  }}
                />
              </div>
            </label>
            <label className="block text-sm">
              <span className="font-medium text-zinc-900">С фиксатором</span>
              <span className="mt-1 block text-xs text-zinc-500">
                Санузел, запирается изнутри. На остальные двери — магнитная защёлка.
              </span>
              <div className="mt-2">
                <CartQuantityStepper
                  quantity={fixatorCount}
                  min={0}
                  max={doorCount}
                  onQuantityChange={setFixatorCount}
                />
              </div>
            </label>
          </div>

          <div>
            <p className="text-sm font-medium text-zinc-900">Петли</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {(["butterfly", "hidden"] as const).map((type) => {
                const unit = hingeUnit(type);
                const perDoor = hingePerDoor(type);
                const selected = hingeType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    className={cn(
                      "rounded-md border px-3 py-2 text-left text-sm transition",
                      selected
                        ? "border-brand bg-white text-zinc-900 ring-2 ring-brand/30"
                        : "border-zinc-300 bg-white text-zinc-700 hover:border-brand",
                    )}
                    onClick={() => setHingeType(type)}
                  >
                    <span className="block font-medium">
                      {type === "butterfly" ? "Бабочки" : "Скрытые"}
                    </span>
                    <span className="mt-0.5 block text-xs text-zinc-500">
                      {selectedHandleId == null || loading
                        ? `${perDoor} шт. на дверь`
                        : unit
                          ? `${formatPrice(unit.price * perDoor)} за дверь`
                          : MISSING}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {selectedHandleId == null ? (
            <p className="text-sm text-zinc-600">Выберите ручку кнопкой «В комплект» на карточке выше.</p>
          ) : loading ? (
            <p className="text-sm text-zinc-500">Подбираем фурнитуру в цвет ручки…</p>
          ) : error ? (
            <p className="text-sm text-rose-700">{error}</p>
          ) : (
            <div>
              <ul className="divide-y divide-zinc-200 rounded-md border border-zinc-200 bg-white">
                {quote.lines.map((line) => (
                  <li key={line.role} className="flex items-start justify-between gap-3 px-3 py-2 text-sm">
                    <span className="min-w-0">
                      <span className="block text-zinc-500">{line.label}</span>
                      <span className={cn("block", line.missing && "text-rose-700")}>
                        {line.missing ? MISSING : line.part?.name}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-zinc-500">× {line.quantity}</span>
                      <span className="block font-medium">{line.missing ? "—" : formatPrice(line.sum)}</span>
                    </span>
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <p className="text-base font-semibold text-zinc-900">Итого {formatPrice(quote.total)}</p>
                <Button type="button" disabled={!quote.canAdd} onClick={addKit}>
                  Добавить комплект в корзину
                </Button>
              </div>
              {!quote.canAdd ? (
                <p className="mt-2 text-xs text-rose-700">
                  В цвете этой ручки не хватает позиции. Комплект не добавлен.
                </p>
              ) : null}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
