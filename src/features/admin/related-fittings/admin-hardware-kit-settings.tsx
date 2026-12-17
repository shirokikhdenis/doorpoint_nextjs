"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { AdminCard } from "@/features/admin/ui/admin-card";
import { AdminNotice } from "@/features/admin/ui/admin-notice";

type HardwareKitSettings = {
  hardwareKitEnabled: boolean;
  butterflyHingesPerDoor: number;
  hiddenHingesPerDoor: number;
};

const clampHinges = (value: number) => Math.min(6, Math.max(1, Math.round(value) || 2));

export function AdminHardwareKitSettings() {
  const [settings, setSettings] = useState<HardwareKitSettings>({
    hardwareKitEnabled: true,
    butterflyHingesPerDoor: 2,
    hiddenHingesPerDoor: 2,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      setError("");
      try {
        const response = await fetch("/api/admin/storefront-settings");
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const json = (await response.json()) as HardwareKitSettings;
        if (!cancelled) {
          setSettings({
            hardwareKitEnabled: json.hardwareKitEnabled !== false,
            butterflyHingesPerDoor: clampHinges(json.butterflyHingesPerDoor),
            hiddenHingesPerDoor: clampHinges(json.hiddenHingesPerDoor),
          });
        }
      } catch (caught) {
        if (!cancelled) {
          setError(caught instanceof Error ? caught.message : "Не удалось загрузить настройки");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const save = async () => {
    setSaving(true);
    setError("");
    setSaved(false);
    try {
      const payload = {
        hardwareKitEnabled: settings.hardwareKitEnabled,
        butterflyHingesPerDoor: clampHinges(settings.butterflyHingesPerDoor),
        hiddenHingesPerDoor: clampHinges(settings.hiddenHingesPerDoor),
      };
      const response = await fetch("/api/admin/storefront-settings", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { message?: string } | null;
        throw new Error(body?.message || `HTTP ${response.status}`);
      }
      const json = (await response.json()) as HardwareKitSettings;
      setSettings({
        hardwareKitEnabled: json.hardwareKitEnabled !== false,
        butterflyHingesPerDoor: clampHinges(json.butterflyHingesPerDoor),
        hiddenHingesPerDoor: clampHinges(json.hiddenHingesPerDoor),
      });
      setSaved(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Ошибка сохранения");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminCard
      title="Комплект фурнитуры"
      description="Кнопка «Добавить комплект фурнитуры» под блоком «Выберите ручки» на карточке межкомнатной двери."
    >
      <div className="space-y-4">
        <label className="flex cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            className="mt-1"
            disabled={loading || saving}
            checked={settings.hardwareKitEnabled}
            onChange={(event) => {
              setSaved(false);
              setSettings((current) => ({ ...current, hardwareKitEnabled: event.target.checked }));
            }}
          />
          <span className="min-w-0">
            <span className="block text-sm font-medium text-admin-text">
              Показывать комплект на витрине
            </span>
            <span className="mt-1 block text-xs text-admin-text-muted">
              Клиент выбирает число дверей, ручку, сколько из них с фиксатором и вид петель.
              В корзину попадают отдельные товары.
            </span>
          </span>
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="font-medium text-admin-text">Петель-бабочек на дверь</span>
            <input
              type="number"
              min={1}
              max={6}
              disabled={loading || saving}
              value={settings.butterflyHingesPerDoor}
              onChange={(event) => {
                setSaved(false);
                setSettings((current) => ({
                  ...current,
                  butterflyHingesPerDoor: Number(event.target.value),
                }));
              }}
              className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-admin-text">Скрытых петель на дверь</span>
            <input
              type="number"
              min={1}
              max={6}
              disabled={loading || saving}
              value={settings.hiddenHingesPerDoor}
              onChange={(event) => {
                setSaved(false);
                setSettings((current) => ({
                  ...current,
                  hiddenHingesPerDoor: Number(event.target.value),
                }));
              }}
              className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2"
            />
          </label>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button type="button" size="sm" disabled={loading || saving} onClick={() => void save()}>
          {saving ? "Сохранение…" : "Сохранить"}
        </Button>
        {saved ? <span className="text-xs text-brand">Сохранено</span> : null}
      </div>
      {error ? (
        <AdminNotice variant="error" className="mt-3">
          {error}
        </AdminNotice>
      ) : null}
    </AdminCard>
  );
}
