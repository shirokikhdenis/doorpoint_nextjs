"use client";

import { Suspense } from "react";
import { ArrivalsPage } from "@/features/admin/arrivals/arrivals-page";

export default function AdminArrivalsRoute() {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-admin-text-muted">Загрузка…</p>}>
      <ArrivalsPage />
    </Suspense>
  );
}