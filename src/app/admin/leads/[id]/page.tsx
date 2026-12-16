"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { AdminCard } from "@/features/admin/ui/admin-card";
import { AdminConfirmButton } from "@/features/admin/ui/admin-confirm-button";
import { AdminEmptyState } from "@/features/admin/ui/admin-empty-state";
import { AdminNotice } from "@/features/admin/ui/admin-notice";
import { AdminPage } from "@/features/admin/ui/admin-page";
import {
  formatUpcomingDateLabel,
  scheduleCreateHref,
  scheduleJobHref,
} from "@/features/admin/install-calendar/calendar-utils";
import { formatCartItemName } from "@/lib/client/cart-item-name";
import { formatPrice } from "@/lib/client/format";
import { computeLeadTotals, type DiscountKind } from "@/lib/client/lead-pricing";
import {
  LeadAddItemSearch,
  type LeadProductSearchHit,
  type PendingLeadLineItem,
} from "@/features/admin/leads/lead-add-item-search";
import { LeadStatusSelect } from "@/features/admin/leads/lead-status-select";
import { loadLeadIntoCart } from "@/features/store/load-lead-into-cart";
import { cartStore } from "@/lib/client/cart-store";
import {
  readAdminCartCustomLines,
} from "@/features/store/admin-cart-custom-lines";
import {
  matchAdminCartServiceKey,
  readAdminCartServiceLines,
  type AdminCartServiceKey,
} from "@/features/store/admin-cart-service-lines";
import { DEFAULT_LEAD_STATUS } from "@/lib/client/lead-status";
import { cn } from "@/lib/utils";

type LeadItem = {
  id: number;
  productId?: number | null;
  name: string;
  sku: string;
  manufacturerId?: string;
  color: string;
  image?: string;
  price: number;
  quantity: number;
};

type ItemDraft = {
  id: number;
  name: string;
  price: string;
  quantity: string;
};

type ScheduleEntry = {
  id: number;
  kind: "install" | "delivery";
  installDate: string;
  installEndDate: string;
};

type LeadDetail = {
  id: number;
  type: string;
  customerName: string;
  address: string;
  phone: string;
  contractNumber: string;
  contractDate: string | null;
  deliveryDays: number | null;
  arrivalDate?: string | null;
  invoiceNumber?: string;
  measureNote?: string;
  clientComment: string;
  sourcePage: string;
  totalPrice: number;
  subtotalPrice: number;
  discountAmount: number;
  discountKind: DiscountKind;
  discountValue: number;
  status: string;
  managerNotes: string;
  createdAt: string;
  updatedAt: string;
  items: LeadItem[];
};

const DISCOUNT_OPTIONS: { value: DiscountKind; label: string }[] = [
  { value: "none", label: "Без скидки" },
  { value: "percent", label: "Процент от суммы" },
  { value: "amount", label: "Сумма в ₽" },
];

const LEAD_TYPE_LABELS: Record<string, string> = {
  admin_order: "Салон",
  cart_lead: "С сайта",
  measure_lead: "Замер",
};

const LEAD_TYPE_BADGE: Record<string, string> = {
  admin_order: "bg-violet-100 text-violet-800",
  cart_lead: "bg-sky-100 text-sky-800",
  measure_lead: "bg-emerald-100 text-emerald-800",
};

const formatDate = (value: string | null) => {
  if (!value) return "—";
  try {
    return new Date(value).toLocaleDateString("ru-RU");
  } catch {
    return value;
  }
};

const formatDateTime = (value: string) => {
  try {
    return new Date(value).toLocaleString("ru-RU");
  } catch {
    return value;
  }
};

const toItemDrafts = (items: LeadItem[]): ItemDraft[] =>
  items.map((item) => ({
    id: item.id,
    name: item.name,
    price: String(item.price),
    quantity: String(item.quantity),
  }));

const parseDraftItems = (
  items: LeadItem[],
  drafts: ItemDraft[],
  excludeIds?: ReadonlySet<number>,
) =>
  drafts
    .filter((draft) => !excludeIds?.has(draft.id))
    .map((draft, index) => {
      const source = items.find((item) => item.id === draft.id);
      const price = Number(draft.price);
      const quantity = Number(draft.quantity);
      if (!Number.isFinite(price) || price < 0) {
        throw new Error(`Позиция ${index + 1}: некорректная цена`);
      }
      if (!Number.isInteger(quantity) || quantity < 1) {
        throw new Error(`Позиция ${index + 1}: количество должно быть не меньше 1`);
      }
      const name = String(draft.name ?? source?.name ?? "").trim();
      if (!name) {
        throw new Error(`Позиция ${index + 1}: укажите наименование`);
      }
      return {
        id: draft.id,
        price: Math.floor(price),
        quantity,
        name,
        sku: source?.sku || "",
        color: source?.color || "",
      };
    });

const SERVICE_REMOVE_LABELS: Record<AdminCartServiceKey, string> = {
  delivery: "Убрать доставку",
  montage: "Убрать монтаж",
};

const isMeasureLead = (lead: LeadDetail) => lead.type === "measure_lead";
const hasOrderItems = (lead: LeadDetail) => !isMeasureLead(lead) && lead.items.length > 0;
const canEditOrderPositions = (lead: LeadDetail) => !isMeasureLead(lead);

function LeadFact({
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
      <dt className="text-xs font-medium uppercase tracking-wide text-zinc-500">{label}</dt>
      <dd className="text-sm leading-6 text-zinc-900">{children}</dd>
    </div>
  );
}

function LeadServiceContractAction({
  leadItems,
  serviceKey,
  removedItemIdSet,
  onRemove,
  onRestore,
  disabled,
}: {
  leadItems: LeadItem[];
  serviceKey: AdminCartServiceKey;
  removedItemIdSet: ReadonlySet<number>;
  onRemove: (item: LeadItem) => void;
  onRestore: (itemId: number) => void;
  disabled?: boolean;
}) {
  const line = leadItems.find(
    (item) => matchAdminCartServiceKey(item.name) === serviceKey,
  );
  if (!line) return null;
  const isRemoved = removedItemIdSet.has(line.id);
  if (isRemoved) {
    return (
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={disabled}
        onClick={() => onRestore(line.id)}
      >
        Вернуть в договор
      </Button>
    );
  }
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={disabled}
      onClick={() => onRemove(line)}
    >
      {SERVICE_REMOVE_LABELS[serviceKey]} из договора
    </Button>
  );
}

function LeadScheduleValue({
  items,
  addHref,
  addLabel,
}: {
  items: ScheduleEntry[];
  addHref: string;
  addLabel: string;
}) {
  if (items.length === 0) {
    return (
      <Button size="sm" variant="outline" asChild>
        <Link href={addHref}>{addLabel}</Link>
      </Button>
    );
  }
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
      {items.map((item, index) => (
        <span key={item.id}>
          {index > 0 ? <span className="text-zinc-400">, </span> : null}
          <Link
            href={scheduleJobHref(item)}
            className="font-medium text-sky-700 underline-offset-2 hover:underline"
          >
            {formatUpcomingDateLabel(item.installDate, item.installEndDate)}
          </Link>
        </span>
      ))}
    </span>
  );
}

export default function AdminLeadDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const router = useRouter();
  const [leadId, setLeadId] = useState<number | null>(null);
  const [lead, setLead] = useState<LeadDetail | null>(null);
  const [itemDrafts, setItemDrafts] = useState<ItemDraft[]>([]);
  const [status, setStatus] = useState(DEFAULT_LEAD_STATUS);
  const [managerNotes, setManagerNotes] = useState("");
  const [discountKind, setDiscountKind] = useState<DiscountKind>("none");
  const [discountValue, setDiscountValue] = useState("0");
  const [deliveryDays, setDeliveryDays] = useState("15");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [schedule, setSchedule] = useState<{ delivery: ScheduleEntry[]; install: ScheduleEntry[] }>({
    delivery: [],
    install: [],
  });
  const [removedItemIds, setRemovedItemIds] = useState<number[]>([]);
  const [pendingNewItems, setPendingNewItems] = useState<PendingLeadLineItem[]>([]);
  const [addItemOpen, setAddItemOpen] = useState(false);
  const [positionsEditMode, setPositionsEditMode] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const resolved = await params;
      const numericId = Number(resolved.id);
      if (!cancelled) setLeadId(numericId);
    })();
    return () => {
      cancelled = true;
    };
  }, [params]);

  const applyLead = useCallback((payload: LeadDetail) => {
    setLead(payload);
    setItemDrafts(toItemDrafts(payload.items));
    setRemovedItemIds([]);
    setPendingNewItems([]);
    setAddItemOpen(false);
    setPositionsEditMode(false);
    setStatus(payload.status);
    setManagerNotes(payload.managerNotes || "");
    setDiscountKind(payload.discountKind || "none");
    setDiscountValue(String(payload.discountValue || 0));
    setDeliveryDays(payload.deliveryDays != null ? String(payload.deliveryDays) : "15");
  }, []);

  const reload = useCallback(async () => {
    if (!leadId) return;
    const response = await fetch(`/api/admin/leads/${leadId}`);
    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      throw new Error(payload.message || "Не удалось загрузить заявку");
    }
    applyLead((await response.json()) as LeadDetail);
  }, [leadId, applyLead]);

  useEffect(() => {
    if (!leadId) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError("");
      try {
        await reload();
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
  }, [leadId, reload]);

  useEffect(() => {
    if (!leadId) return;
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch(
          `/api/admin/interior-installations/for-lead?leadId=${leadId}`,
        );
        if (!response.ok) return;
        const json = (await response.json()) as { items?: ScheduleEntry[] };
        const items = Array.isArray(json.items) ? json.items : [];
        if (!cancelled) {
          setSchedule({
            delivery: items.filter((item) => item.kind === "delivery"),
            install: items.filter((item) => item.kind === "install"),
          });
        }
      } catch {
        if (!cancelled) setSchedule({ delivery: [], install: [] });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [leadId]);

  const removedItemIdSet = useMemo(() => new Set(removedItemIds), [removedItemIds]);

  const markServiceRemoved = (item: LeadItem) => {
    const serviceKey = matchAdminCartServiceKey(item.name);
    if (!serviceKey) return;
    setRemovedItemIds((current) =>
      current.includes(item.id) ? current : [...current, item.id],
    );
    setNotice("");
  };

  const restoreRemovedItem = (itemId: number) => {
    setRemovedItemIds((current) => current.filter((id) => id !== itemId));
  };

  const updatePendingNewItem = (
    tempId: string,
    field: "name" | "price" | "quantity",
    value: string,
  ) => {
    setPendingNewItems((current) =>
      current.map((row) => {
        if (row.tempId !== tempId) return row;
        if (field === "name") {
          return { ...row, name: value };
        }
        if (field === "price") {
          return { ...row, price: Math.max(0, Math.floor(Number(value) || 0)) };
        }
        return {
          ...row,
          quantity: Math.max(1, Math.floor(Number(value) || 1)),
        };
      }),
    );
  };

  const removePendingNewItem = (tempId: string) => {
    setPendingNewItems((current) => current.filter((row) => row.tempId !== tempId));
  };

  const addProductToLead = (hit: LeadProductSearchHit) => {
    setPendingNewItems((current) => [
      ...current,
      {
        ...hit,
        tempId: crypto.randomUUID(),
        quantity: 1,
      },
    ]);
    setAddItemOpen(false);
    setNotice("");
  };

  const previewItems = useMemo(() => {
    if (!lead || isMeasureLead(lead)) return [];
    let existing: Array<{ price: number; quantity: number }> = [];
    try {
      existing = parseDraftItems(lead.items, itemDrafts, removedItemIdSet);
    } catch {
      existing = lead.items
        .filter((item) => !removedItemIdSet.has(item.id))
        .map((item) => ({ price: item.price, quantity: item.quantity }));
    }
    const added = pendingNewItems.map((row) => ({
      price: Math.max(0, Math.floor(Number(row.price) || 0)),
      quantity: Math.max(1, Math.floor(Number(row.quantity) || 1)),
    }));
    return [...existing, ...added];
  }, [lead, itemDrafts, removedItemIdSet, pendingNewItems]);

  const previewTotals = useMemo(() => {
    const discountNumeric = Number(discountValue) || 0;
    return computeLeadTotals(previewItems, discountKind, discountNumeric);
  }, [previewItems, discountKind, discountValue]);

  const updateItemDraft = (
    id: number,
    field: "name" | "price" | "quantity",
    value: string,
  ) => {
    setItemDrafts((current) =>
      current.map((draft) => (draft.id === id ? { ...draft, [field]: value } : draft)),
    );
  };

  const onSave = async (event: FormEvent) => {
    event.preventDefault();
    if (!leadId || !lead || saving) return;

    setSaving(true);
    setNotice("");
    setError("");

    try {
      const body: Record<string, unknown> = {
        status,
        managerNotes,
      };

      if (canEditOrderPositions(lead)) {
        const items =
          lead.items.length > 0
            ? parseDraftItems(lead.items, itemDrafts, removedItemIdSet).map((item) => ({
                id: item.id,
                name: item.name,
                price: item.price,
                quantity: item.quantity,
              }))
            : [];
        const addItems = pendingNewItems.map((row) => {
          const name = String(row.name || "").trim();
          const price = Math.floor(Number(row.price) || 0);
          const quantity = Math.floor(Number(row.quantity) || 1);
          if (!name) throw new Error("У новой позиции укажите наименование");
          if (price < 0) throw new Error("Некорректная цена у новой позиции");
          if (!Number.isInteger(quantity) || quantity < 1) {
            throw new Error("Количество новой позиции должно быть не меньше 1");
          }
          return {
            productId: row.productId,
            name,
            sku: row.sku,
            manufacturerId: row.manufacturerId,
            color: row.color,
            price,
            quantity,
          };
        });
        if (items.length + addItems.length === 0) {
          throw new Error("В заявке должна остаться хотя бы одна позиция");
        }
        const discountNumeric = Number(discountValue) || 0;
        if (discountKind === "percent" && discountNumeric > 100) {
          throw new Error("Скидка не может быть больше 100%");
        }
        body.discountKind = discountKind;
        body.discountValue = discountKind === "none" ? 0 : Math.floor(discountNumeric);
        if (items.length > 0) body.items = items;
        if (addItems.length > 0) body.addItems = addItems;
        if (removedItemIds.length > 0) body.deleteItemIds = removedItemIds;
      }

      if (lead.type === "admin_order") {
        body.deliveryDays = deliveryDays.trim() ? Number(deliveryDays) : null;
      }

      const response = await fetch(`/api/admin/leads/${leadId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.message || "Не удалось сохранить");
      }
      applyLead(payload as LeadDetail);
      setNotice("Изменения сохранены");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Ошибка сохранения");
    } finally {
      setSaving(false);
    }
  };

  const onDelete = async () => {
    if (!leadId || deleting) return;

    setDeleting(true);
    setNotice("");
    setError("");
    try {
      const response = await fetch(`/api/admin/leads/${leadId}`, { method: "DELETE" });
      if (response.status !== 204) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.message || "Не удалось удалить заявку");
      }
      router.replace("/admin/leads");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Ошибка удаления");
      setDeleting(false);
    }
  };

  const onLoadIntoCart = () => {
    if (!lead || !hasOrderItems(lead)) return;

    const cartBusy =
      cartStore.getItems().length > 0 ||
      readAdminCartCustomLines().length > 0 ||
      readAdminCartServiceLines().some((line) => line.enabled);
    if (cartBusy) {
      const ok = window.confirm(
        "В корзине уже есть позиции. Заменить содержимое составом этой заявки?",
      );
      if (!ok) return;
    }

    try {
      const draftsById = new Map(itemDrafts.map((draft) => [draft.id, draft]));
      const items = lead.items.map((item) => {
        const draft = draftsById.get(item.id);
        const price = Number(draft?.price);
        const quantity = Number(draft?.quantity);
        return {
          productId: item.productId ?? null,
          name: item.name,
          sku: item.sku,
          manufacturerId: item.manufacturerId,
          color: item.color,
          image: item.image,
          price: Number.isFinite(price) && price >= 0 ? Math.floor(price) : item.price,
          quantity:
            Number.isInteger(quantity) && quantity >= 1 ? quantity : item.quantity,
        };
      });
      const loaded = loadLeadIntoCart({
        items,
        discountKind,
        discountValue: Number(discountValue) || 0,
      });
      if (loaded === 0) {
        setError("В заявке нет позиций для загрузки в корзину");
        return;
      }
      router.push("/cart");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Не удалось загрузить в корзину");
    }
  };

  if (loading) {
    return (
      <AdminPage title="Заявка">
        <p className="text-zinc-600">Загрузка…</p>
      </AdminPage>
    );
  }

  if (!lead) {
    return (
      <AdminPage title="Заявка">
        <AdminNotice variant="error">{error || "Заявка не найдена"}</AdminNotice>
        <Button variant="outline" size="sm" asChild>
          <Link href="/admin/leads">К списку заявок</Link>
        </Button>
      </AdminPage>
    );
  }

  const leadDescription = `Создана ${formatDateTime(lead.createdAt)}${
    lead.updatedAt !== lead.createdAt ? ` · обновлена ${formatDateTime(lead.updatedAt)}` : ""
  }`;
  const typeLabel = LEAD_TYPE_LABELS[lead.type] || lead.type;
  const showContractFields = lead.type === "admin_order";
  const showPublicMeta = lead.type === "cart_lead" || lead.type === "measure_lead";

  return (
    <AdminPage
      title={`Заявка №${lead.id}`}
      description={leadDescription}
      actions={
        <>
          <span
            className={cn(
              "inline-flex rounded-full px-2.5 py-1 text-xs font-medium",
              LEAD_TYPE_BADGE[lead.type] || "bg-zinc-100 text-zinc-700",
            )}
          >
            {typeLabel}
          </span>
          {hasOrderItems(lead) ? (
            <>
              <Button size="sm" variant="outline" type="button" onClick={onLoadIntoCart}>
                В корзину
              </Button>
              <Button size="sm" asChild>
                <a href={`/api/admin/leads/${lead.id}/contract`}>Скачать договор (.docx)</a>
              </Button>
            </>
          ) : null}
          <AdminConfirmButton
            confirmMessage={`Удалить заявку «${lead.customerName || `№${lead.id}`}»? Действие нельзя отменить.`}
            disabled={deleting}
            onConfirm={() => void onDelete()}
          >
            {deleting ? "Удаление…" : "Удалить"}
          </AdminConfirmButton>
        </>
      }
    >
      <AdminCard title="Клиент">
        <div className="space-y-5">
          <dl className="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2">
            <LeadFact label="ФИО">{lead.customerName}</LeadFact>
            <LeadFact label="Телефон">{lead.phone}</LeadFact>
            {showContractFields ? (
              <LeadFact label="Адрес" className="sm:col-span-2">
                {lead.address || "—"}
              </LeadFact>
            ) : null}
          </dl>

          {showContractFields ? (
            <dl className="grid grid-cols-1 gap-x-8 gap-y-4 border-t border-zinc-100 pt-5 sm:grid-cols-2 lg:grid-cols-4">
              <LeadFact label="№ договора">{lead.contractNumber || "—"}</LeadFact>
              <LeadFact label="Дата договора">{formatDate(lead.contractDate)}</LeadFact>
              <LeadFact label="Срок поставки">
                {lead.deliveryDays != null ? `${lead.deliveryDays} дн.` : "—"}
              </LeadFact>
              <LeadFact label="Дата прихода">{formatDate(lead.arrivalDate || null)}</LeadFact>
              <LeadFact label="Комментарий" className="sm:col-span-2 lg:col-span-4">
                {lead.invoiceNumber?.trim() || "—"}
              </LeadFact>
            </dl>
          ) : null}

          {showPublicMeta && (lead.clientComment || lead.sourcePage) ? (
            <dl className="grid grid-cols-1 gap-x-8 gap-y-4 border-t border-zinc-100 pt-5">
              {lead.clientComment ? (
                <LeadFact label="Комментарий клиента">
                  <span className="whitespace-pre-wrap">{lead.clientComment}</span>
                </LeadFact>
              ) : null}
              {lead.sourcePage ? (
                <LeadFact label="Страница отправки">
                  <a
                    href={lead.sourcePage}
                    target="_blank"
                    rel="noreferrer"
                    className="break-all text-sky-700 underline-offset-2 hover:underline"
                  >
                    {lead.sourcePage}
                  </a>
                </LeadFact>
              ) : null}
            </dl>
          ) : null}

          <dl className="grid grid-cols-1 gap-4 border-t border-zinc-100 pt-5 sm:grid-cols-3">
            <LeadFact label="Замер">{lead.measureNote?.trim() || "—"}</LeadFact>
            <LeadFact label="Доставка">
              <div className="flex flex-wrap items-center gap-2">
                <LeadScheduleValue
                  items={schedule.delivery}
                  addHref={scheduleCreateHref("delivery", lead.id)}
                  addLabel="Добавить доставку"
                />
                <LeadServiceContractAction
                  leadItems={lead.items}
                  serviceKey="delivery"
                  removedItemIdSet={removedItemIdSet}
                  onRemove={markServiceRemoved}
                  onRestore={restoreRemovedItem}
                  disabled={saving}
                />
              </div>
            </LeadFact>
            <LeadFact label="Монтаж">
              <div className="flex flex-wrap items-center gap-2">
                <LeadScheduleValue
                  items={schedule.install}
                  addHref={scheduleCreateHref("install", lead.id)}
                  addLabel="Добавить монтаж"
                />
                <LeadServiceContractAction
                  leadItems={lead.items}
                  serviceKey="montage"
                  removedItemIdSet={removedItemIdSet}
                  onRemove={markServiceRemoved}
                  onRestore={restoreRemovedItem}
                  disabled={saving}
                />
              </div>
            </LeadFact>
          </dl>
        </div>
      </AdminCard>

      <form onSubmit={(event) => void onSave(event)} className="space-y-6">
        {isMeasureLead(lead) ? (
          <AdminCard title="Позиции">
            <AdminEmptyState title="Позиций нет — заявка на замер" />
          </AdminCard>
        ) : (
          <AdminCard title="Позиции" contentClassName="overflow-x-auto p-0">
            <div className="space-y-3 border-b border-zinc-100 p-4">
              {addItemOpen ? (
                <LeadAddItemSearch
                  disabled={saving}
                  onAdd={addProductToLead}
                  onClose={() => setAddItemOpen(false)}
                />
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={saving}
                    onClick={() => setAddItemOpen(true)}
                  >
                    Добавить позицию
                  </Button>
                  <Button
                    type="button"
                    variant={positionsEditMode ? "default" : "outline"}
                    size="sm"
                    disabled={saving}
                    aria-pressed={positionsEditMode}
                    onClick={() => setPositionsEditMode((current) => !current)}
                  >
                    Редактировать
                  </Button>
                </div>
              )}
            </div>
            {lead.items.length === 0 && pendingNewItems.length === 0 ? (
              <div className="p-4">
                <AdminEmptyState title="Позиций нет" />
              </div>
            ) : (
              <>
                <table className="w-full min-w-[640px] text-sm">
                  <thead className="bg-zinc-50 text-left text-xs uppercase tracking-wide text-zinc-500">
                    <tr>
                      <th className="px-4 py-2 font-medium">Наименование</th>
                      <th className="px-4 py-2 font-medium">Артикул производителя</th>
                      <th className="w-28 px-4 py-2 font-medium">Цена, ₽</th>
                      <th className="w-24 px-4 py-2 font-medium">Кол-во</th>
                      <th className="px-4 py-2 text-right font-medium">Сумма</th>
                      <th className="w-28 px-4 py-2 font-medium" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {lead.items.map((item) => {
                      const draft = itemDrafts.find((row) => row.id === item.id);
                      const price = Number(draft?.price) || 0;
                      const quantity = Number(draft?.quantity) || 0;
                      const serviceKey = matchAdminCartServiceKey(item.name);
                      const isRemoved = removedItemIdSet.has(item.id);
                      return (
                        <tr
                          key={item.id}
                          className={isRemoved ? "bg-zinc-50 text-zinc-400 opacity-70" : undefined}
                        >
                          <td className="px-4 py-3">
                            {positionsEditMode && !isRemoved ? (
                              <input
                                type="text"
                                className="w-full min-w-[12rem] rounded border px-2 py-1 text-sm font-medium"
                                value={draft?.name ?? ""}
                                onChange={(event) =>
                                  updateItemDraft(item.id, "name", event.target.value)
                                }
                                disabled={saving}
                              />
                            ) : (
                              <p className="font-medium">
                                {formatCartItemName(draft?.name ?? item.name, item.color)}
                                {isRemoved ? (
                                  <span className="ml-2 text-xs font-normal text-zinc-500">
                                    (будет убрано)
                                  </span>
                                ) : null}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3 font-mono text-sm">
                            {item.manufacturerId || item.sku || "—"}
                          </td>
                          <td className="px-4 py-3">
                            {positionsEditMode && !isRemoved ? (
                              <input
                                type="number"
                                min={0}
                                step={1}
                                className="w-full rounded border px-2 py-1 text-sm"
                                value={draft?.price ?? ""}
                                onChange={(event) =>
                                  updateItemDraft(item.id, "price", event.target.value)
                                }
                                disabled={saving}
                              />
                            ) : (
                              <span className="tabular-nums">
                                {isRemoved ? "—" : formatPrice(price)}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            {positionsEditMode && !isRemoved ? (
                              <input
                                type="number"
                                min={1}
                                step={1}
                                className="w-full rounded border px-2 py-1 text-sm"
                                value={draft?.quantity ?? ""}
                                onChange={(event) =>
                                  updateItemDraft(item.id, "quantity", event.target.value)
                                }
                                disabled={saving}
                              />
                            ) : (
                              <span className="tabular-nums">{isRemoved ? "—" : quantity}</span>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right">
                            {isRemoved ? "—" : formatPrice(price * quantity)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {serviceKey ? (
                              isRemoved ? (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  className="h-8 text-xs"
                                  disabled={saving}
                                  onClick={() => restoreRemovedItem(item.id)}
                                >
                                  Вернуть
                                </Button>
                              ) : (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="h-8 text-xs"
                                  disabled={saving}
                                  onClick={() => markServiceRemoved(item)}
                                >
                                  {SERVICE_REMOVE_LABELS[serviceKey]}
                                </Button>
                              )
                            ) : null}
                          </td>
                        </tr>
                      );
                    })}
                    {pendingNewItems.map((row) => {
                      const price = Number(row.price) || 0;
                      const quantity = Number(row.quantity) || 1;
                      return (
                        <tr key={row.tempId} className="bg-emerald-50/60">
                          <td className="px-4 py-3">
                            {positionsEditMode ? (
                              <input
                                type="text"
                                className="w-full min-w-[12rem] rounded border px-2 py-1 text-sm font-medium"
                                value={row.name}
                                onChange={(event) =>
                                  updatePendingNewItem(row.tempId, "name", event.target.value)
                                }
                                disabled={saving}
                              />
                            ) : (
                              <p className="font-medium">
                                {formatCartItemName(row.name, row.color)}
                                <span className="ml-2 text-xs font-normal text-emerald-800">
                                  (новая)
                                </span>
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3 font-mono text-sm">
                            {row.manufacturerId || row.sku || "—"}
                          </td>
                          <td className="px-4 py-3">
                            {positionsEditMode ? (
                              <input
                                type="number"
                                min={0}
                                step={1}
                                className="w-full rounded border px-2 py-1 text-sm"
                                value={row.price}
                                onChange={(event) =>
                                  updatePendingNewItem(row.tempId, "price", event.target.value)
                                }
                                disabled={saving}
                              />
                            ) : (
                              <span className="tabular-nums">{formatPrice(price)}</span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            {positionsEditMode ? (
                              <input
                                type="number"
                                min={1}
                                step={1}
                                className="w-full rounded border px-2 py-1 text-sm"
                                value={row.quantity}
                                onChange={(event) =>
                                  updatePendingNewItem(row.tempId, "quantity", event.target.value)
                                }
                                disabled={saving}
                              />
                            ) : (
                              <span className="tabular-nums">{quantity}</span>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right">
                            {formatPrice(price * quantity)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-8 text-xs text-red-700"
                              disabled={saving}
                              onClick={() => removePendingNewItem(row.tempId)}
                            >
                              Убрать
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                <div className="space-y-3 border-t px-4 py-4">
                  {showContractFields ? (
                    <div className="flex flex-wrap items-end gap-3">
                      <label className="block text-sm text-zinc-600">
                        Срок поставки для договора, дней
                        <input
                          type="number"
                          min={1}
                          max={999}
                          step={1}
                          className="mt-1 w-32 rounded border px-2 py-1.5 text-sm"
                          value={deliveryDays}
                          onChange={(event) => setDeliveryDays(event.target.value)}
                          placeholder="15"
                          disabled={saving}
                        />
                      </label>
                      <p className="pb-2 text-xs text-zinc-500">
                        В договоре: число и пропись в скобках, например «15 (пятнадцати)».
                      </p>
                    </div>
                  ) : null}
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-sm font-medium text-zinc-700">Скидка на договор</span>
                    <select
                      className="rounded border px-3 py-1.5 text-sm"
                      value={discountKind}
                      onChange={(event) => {
                        const next = event.target.value as DiscountKind;
                        setDiscountKind(next);
                        if (next === "none") setDiscountValue("0");
                      }}
                      disabled={saving}
                    >
                      {DISCOUNT_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                    {discountKind !== "none" ? (
                      <input
                        type="number"
                        min={0}
                        max={discountKind === "percent" ? 100 : undefined}
                        step={1}
                        className="w-28 rounded border px-2 py-1.5 text-sm"
                        value={discountValue}
                        onChange={(event) => setDiscountValue(event.target.value)}
                        disabled={saving}
                      />
                    ) : null}
                    {discountKind === "percent" ? (
                      <span className="text-sm text-zinc-500">%</span>
                    ) : null}
                    {discountKind === "amount" ? (
                      <span className="text-sm text-zinc-500">₽</span>
                    ) : null}
                  </div>

                  <div className="space-y-1 text-right text-sm">
                    <div className="text-zinc-600">
                      Подытог:{" "}
                      <span className="font-medium text-zinc-900">
                        {formatPrice(previewTotals.subtotal)}
                      </span>
                    </div>
                    {previewTotals.discountAmount > 0 ? (
                      <div className="text-rose-700">
                        Скидка:{" "}
                        <span className="font-medium">
                          −{formatPrice(previewTotals.discountAmount)}
                        </span>
                      </div>
                    ) : null}
                    <div className="text-base font-semibold">
                      Итого: {formatPrice(previewTotals.total)}
                    </div>
                  </div>
                </div>
              </>
            )}
          </AdminCard>
        )}

        <AdminCard title="Управление">
          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm text-zinc-600" htmlFor="lead-status">
                Статус
              </label>
              <LeadStatusSelect
                id="lead-status"
                className="max-w-xs"
                value={status}
                disabled={saving}
                onChange={setStatus}
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm text-zinc-600" htmlFor="lead-notes">
                Заметки менеджера
              </label>
              <textarea
                id="lead-notes"
                className="min-h-24 w-full rounded border px-3 py-2 text-sm"
                value={managerNotes}
                onChange={(event) => setManagerNotes(event.target.value)}
                disabled={saving}
              />
            </div>
            {removedItemIds.length > 0 || pendingNewItems.length > 0 ? (
              <p className="text-sm text-amber-800">
                {removedItemIds.length > 0 && pendingNewItems.length > 0
                  ? "Есть новые позиции и удаления услуг — сохраните заявку, чтобы обновить сумму и договор."
                  : removedItemIds.length > 0
                    ? "Услуги помечены к удалению — нажмите «Сохранить», чтобы обновить сумму и договор."
                    : "Новые позиции добавятся в договор после сохранения."}
              </p>
            ) : null}
            {notice ? <AdminNotice variant="success">{notice}</AdminNotice> : null}
            {error ? <AdminNotice variant="error">{error}</AdminNotice> : null}
            <button
              type="submit"
              disabled={saving}
              className="rounded bg-black px-4 py-2 text-sm text-white disabled:opacity-60"
            >
              {saving ? "Сохранение…" : "Сохранить"}
            </button>
          </div>
        </AdminCard>
      </form>
    </AdminPage>
  );
}
