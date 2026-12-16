"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminNotice } from "@/features/admin/ui/admin-notice";
import { AdminPage } from "@/features/admin/ui/admin-page";
import {
  HomeInStockSectionPanel,
  type HomeInStockBlock,
} from "@/features/admin/home-in-stock/home-in-stock-section-panel";

type HomeInStockPayload = {
  blocks: HomeInStockBlock[];
};

export default function AdminHomeInStockPage() {
  const [payload, setPayload] = useState<HomeInStockPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    const response = await fetch("/api/admin/home-in-stock");
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { message?: string } | null;
      throw new Error(body?.message || "Не удалось загрузить настройки");
    }
    return (await response.json()) as HomeInStockPayload;
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError("");
      try {
        const data = await reload();
        if (!cancelled) setPayload(data);
      } catch (caught) {
        if (!cancelled) {
          setError(caught instanceof Error ? caught.message : "Ошибка загрузки");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reload]);

  const handlePayload = (data: unknown) => {
    setSaving(false);
    setPayload(data as HomeInStockPayload);
  };

  const handleError = (message: string) => {
    setSaving(false);
    setError(message);
  };

  const handleActionStart = () => {
    setSaving(true);
    setError("");
  };

  return (
    <AdminPage
      title="Двери в наличии"
      description="Курируемые блоки на главной: входные и межкомнатные двери в наличии."
    >
      {error ? <AdminNotice variant="error">{error}</AdminNotice> : null}
      {loading || !payload ? (
        <p className="text-sm text-admin-text-muted">Загрузка…</p>
      ) : (
        <div className="grid gap-6 xl:grid-cols-2">
          {payload.blocks.map((block) => (
            <HomeInStockSectionPanel
              key={block.sectionCode}
              block={block}
              saving={saving}
              onActionStart={handleActionStart}
              onPayload={handlePayload}
              onError={handleError}
            />
          ))}
        </div>
      )}
    </AdminPage>
  );
}
