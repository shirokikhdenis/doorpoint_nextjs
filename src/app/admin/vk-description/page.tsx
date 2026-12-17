"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { AdminCard } from "@/features/admin/ui/admin-card";
import { AdminNotice } from "@/features/admin/ui/admin-notice";
import { AdminPage } from "@/features/admin/ui/admin-page";
import {
  VK_DESCRIPTION_BLOCK_META,
  VK_ROOT_CATEGORY_OPTIONS,
  type VkDescriptionBlock,
  type VkDescriptionBlockType,
  type VkDescriptionTemplate,
} from "@/features/admin/vk/vk-description-types";

const emptyMatch = () => ({
  rootCategorySlugs: [] as string[],
  categories: [] as string[],
  subcategories: [] as string[],
  manufacturers: [] as string[],
});

const newBlock = (type: VkDescriptionBlockType): VkDescriptionBlock => ({
  id: crypto.randomUUID(),
  type,
  enabled: true,
  body: type === "store_info" ? "Архангельск, ТЦ Новосел\nПр. Московский, д. 25 к. 4, стр. 1" : "",
  heading: type === "characteristics" ? "Характеристики:" : type === "pogonazh_list" ? "Погонаж:" : "",
});

const newTemplate = (): VkDescriptionTemplate => ({
  name: "Новый шаблон",
  sortOrder: 50,
  isActive: true,
  isDefault: false,
  match: emptyMatch(),
  blocks: [newBlock("characteristics")],
});

const splitCsv = (value: string) =>
  value
    .split(/[,;]+/)
    .map((part) => part.trim())
    .filter(Boolean);

const joinCsv = (items: string[] | undefined) => (items ?? []).join(", ");

const normalizeTemplate = (row: VkDescriptionTemplate): VkDescriptionTemplate => ({
  ...row,
  match: {
    rootCategorySlugs: row.match?.rootCategorySlugs ?? [],
    categories: row.match?.categories ?? [],
    subcategories: row.match?.subcategories ?? [],
    manufacturers: row.match?.manufacturers ?? [],
  },
  blocks: Array.isArray(row.blocks) ? row.blocks : [],
});

const move = <T,>(items: T[], from: number, to: number): T[] => {
  if (from < 0 || to < 0 || from >= items.length || to >= items.length || from === to) {
    return items;
  }
  const copy = [...items];
  const [item] = copy.splice(from, 1);
  copy.splice(to, 0, item!);
  return copy;
};

export default function AdminVkDescriptionPage() {
  const [templates, setTemplates] = useState<VkDescriptionTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ variant: "success" | "error" | "info"; text: string } | null>(
    null,
  );
  const [previewSku, setPreviewSku] = useState("");
  const [previewText, setPreviewText] = useState("");
  const [previewBusy, setPreviewBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setNotice(null);
    try {
      const response = await fetch("/api/admin/vk/description-templates");
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const json = (await response.json()) as { templates?: VkDescriptionTemplate[] };
      setTemplates(
        Array.isArray(json.templates) ? json.templates.map(normalizeTemplate) : [],
      );
    } catch (caught) {
      setNotice({
        variant: "error",
        text: caught instanceof Error ? caught.message : "Не удалось загрузить шаблоны",
      });
      setTemplates([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async () => {
    setSaving(true);
    setNotice(null);
    try {
      const response = await fetch("/api/admin/vk/description-templates", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ templates }),
      });
      const json = (await response.json().catch(() => ({}))) as {
        message?: string;
        templates?: VkDescriptionTemplate[];
      };
      if (!response.ok) throw new Error(json.message || `HTTP ${response.status}`);
      setTemplates(Array.isArray(json.templates) ? json.templates : templates);
      setNotice({ variant: "success", text: "Шаблоны описаний VK сохранены" });
    } catch (caught) {
      setNotice({
        variant: "error",
        text: caught instanceof Error ? caught.message : "Ошибка сохранения",
      });
    } finally {
      setSaving(false);
    }
  };

  const runPreview = async () => {
    const sku = previewSku.trim();
    if (!sku) {
      setNotice({ variant: "info", text: "Введите SKU для предпросмотра" });
      return;
    }
    setPreviewBusy(true);
    setPreviewText("");
    try {
      const search = new URLSearchParams({ search: sku, limit: "1", page: "1" });
      const listRes = await fetch(`/api/admin/products-table?${search}`);
      if (!listRes.ok) throw new Error("Не найден товар по SKU");
      const listJson = (await listRes.json()) as { rows?: { id: number; sku: string }[] };
      const productId = listJson.rows?.[0]?.id;
      if (!productId) throw new Error("Товар не найден");

      const response = await fetch("/api/admin/vk/description-preview", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ productId }),
      });
      const json = (await response.json()) as { message?: string; description?: string };
      if (!response.ok) throw new Error(json.message || `HTTP ${response.status}`);
      setPreviewText(json.description || "");
    } catch (caught) {
      setNotice({
        variant: "error",
        text: caught instanceof Error ? caught.message : "Ошибка предпросмотра",
      });
    } finally {
      setPreviewBusy(false);
    }
  };

  const updateTemplate = (index: number, patch: Partial<VkDescriptionTemplate>) => {
    setTemplates((current) =>
      current.map((row, i) => {
        if (i !== index) {
          if (patch.isDefault) return { ...row, isDefault: false };
          return row;
        }
        return { ...row, ...patch };
      }),
    );
  };

  return (
    <AdminPage
      title="Описания VK"
      description="Шаблоны текста для выгрузки в VK: порядок блоков, содержание и привязка к группам товаров."
      actions={
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => void save()} disabled={loading || saving}>
            {saving ? "Сохранение…" : "Сохранить"}
          </Button>
          <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading || saving}>
            Обновить
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link href="/admin/vk-sync">Синхронизация VK</Link>
          </Button>
        </div>
      }
    >
      {notice ? <AdminNotice variant={notice.variant}>{notice.text}</AdminNotice> : null}

      <AdminCard title="Предпросмотр" description="Какой шаблон применится — по правилам совпадения." className="mb-6">
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex min-w-[12rem] flex-1 flex-col gap-1 text-sm">
            <span className="text-zinc-600">SKU товара</span>
            <input
              className="rounded-md border border-zinc-200 px-2 py-1.5"
              value={previewSku}
              onChange={(e) => setPreviewSku(e.target.value)}
              placeholder="например 4953"
            />
          </label>
          <Button type="button" variant="outline" size="sm" disabled={previewBusy} onClick={() => void runPreview()}>
            {previewBusy ? "Сборка…" : "Показать описание"}
          </Button>
        </div>
        {previewText ? (
          <pre className="mt-4 max-h-64 overflow-auto whitespace-pre-wrap rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs">
            {previewText}
          </pre>
        ) : null}
      </AdminCard>

      <div className="mb-3 flex justify-end">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setTemplates((t) => [...t, newTemplate()])}
          disabled={loading}
        >
          Добавить шаблон
        </Button>
      </div>

      {loading ? (
        <p className="text-sm text-zinc-500">Загрузка…</p>
      ) : (
        <div className="space-y-6">
          {templates.map((template, templateIndex) => (
            <AdminCard
              key={template.id ?? `new-${templateIndex}`}
              title={template.name || `Шаблон ${templateIndex + 1}`}
              description={template.isDefault ? "Запасной шаблон, если ничего не подошло" : "Правила + блоки"}
            >
              <div className="mb-4 grid gap-3 md:grid-cols-2">
                <label className="flex flex-col gap-1 text-sm">
                  <span className="text-zinc-600">Название</span>
                  <input
                    className="rounded-md border border-zinc-200 px-2 py-1.5"
                    value={template.name}
                    onChange={(e) => updateTemplate(templateIndex, { name: e.target.value })}
                  />
                </label>
                <label className="flex flex-col gap-1 text-sm">
                  <span className="text-zinc-600">Порядок (меньше — раньше при равной специфичности)</span>
                  <input
                    type="number"
                    className="rounded-md border border-zinc-200 px-2 py-1.5"
                    value={template.sortOrder}
                    onChange={(e) => updateTemplate(templateIndex, { sortOrder: Number(e.target.value) || 0 })}
                  />
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={template.isActive}
                    onChange={(e) => updateTemplate(templateIndex, { isActive: e.target.checked })}
                  />
                  Активен
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={template.isDefault}
                    onChange={(e) => updateTemplate(templateIndex, { isDefault: e.target.checked })}
                  />
                  Шаблон по умолчанию
                </label>
              </div>

              <div className="mb-4 rounded-lg border border-zinc-200 bg-zinc-50/80 p-3">
                <p className="mb-2 text-sm font-medium text-zinc-900">Группы товаров</p>
                <p className="mb-3 text-xs text-zinc-500">Пустые поля = любое значение. Совпадают все заполненные условия.</p>
                <div className="mb-3 flex flex-wrap gap-3">
                  {VK_ROOT_CATEGORY_OPTIONS.map((opt) => (
                    <label key={opt.slug} className="flex items-center gap-1.5 text-sm">
                      <input
                        type="checkbox"
                        checked={template.match.rootCategorySlugs.includes(opt.slug)}
                        onChange={(e) => {
                          const set = new Set(template.match.rootCategorySlugs);
                          if (e.target.checked) set.add(opt.slug);
                          else set.delete(opt.slug);
                          updateTemplate(templateIndex, {
                            match: { ...template.match, rootCategorySlugs: [...set] },
                          });
                        }}
                      />
                      {opt.label}
                    </label>
                  ))}
                </div>
                <div className="grid gap-2 md:grid-cols-3">
                  <label className="flex flex-col gap-1 text-xs">
                    <span>Категории (через запятую)</span>
                    <input
                      className="rounded border border-zinc-200 px-2 py-1 text-sm"
                      value={joinCsv(template.match.categories)}
                      onChange={(e) =>
                        updateTemplate(templateIndex, {
                          match: { ...template.match, categories: splitCsv(e.target.value) },
                        })
                      }
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs">
                    <span>Подкатегории (через запятую)</span>
                    <input
                      className="rounded border border-zinc-200 px-2 py-1 text-sm"
                      value={joinCsv(template.match.subcategories)}
                      onChange={(e) =>
                        updateTemplate(templateIndex, {
                          match: { ...template.match, subcategories: splitCsv(e.target.value) },
                        })
                      }
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs">
                    <span>Производители (через запятую)</span>
                    <input
                      className="rounded border border-zinc-200 px-2 py-1 text-sm"
                      value={joinCsv(template.match.manufacturers)}
                      onChange={(e) =>
                        updateTemplate(templateIndex, {
                          match: { ...template.match, manufacturers: splitCsv(e.target.value) },
                        })
                      }
                    />
                  </label>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium">Блоки описания</p>
                  <select
                    className="rounded border border-zinc-200 px-2 py-1 text-sm"
                    defaultValue=""
                    onChange={(e) => {
                      const type = e.target.value as VkDescriptionBlockType;
                      if (!type) return;
                      setTemplates((current) =>
                        current.map((row, i) =>
                          i === templateIndex
                            ? { ...row, blocks: [...row.blocks, newBlock(type)] }
                            : row,
                        ),
                      );
                      e.target.value = "";
                    }}
                  >
                    <option value="">+ Добавить блок</option>
                    {Object.entries(VK_DESCRIPTION_BLOCK_META).map(([type, meta]) => (
                      <option key={type} value={type}>
                        {meta.label}
                      </option>
                    ))}
                  </select>
                </div>

                {template.blocks.map((block, blockIndex) => {
                  const meta = VK_DESCRIPTION_BLOCK_META[block.type];
                  return (
                    <div key={block.id} className="rounded-lg border border-zinc-200 bg-white p-3">
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium">{meta?.label || block.type}</span>
                          <label className="flex items-center gap-1 text-xs text-zinc-600">
                            <input
                              type="checkbox"
                              checked={block.enabled}
                              onChange={(e) => {
                                const blocks = template.blocks.map((b, i) =>
                                  i === blockIndex ? { ...b, enabled: e.target.checked } : b,
                                );
                                updateTemplate(templateIndex, { blocks });
                              }}
                            />
                            Вкл
                          </label>
                        </div>
                        <div className="flex gap-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={blockIndex === 0}
                            onClick={() =>
                              updateTemplate(templateIndex, {
                                blocks: move(template.blocks, blockIndex, blockIndex - 1),
                              })
                            }
                          >
                            ↑
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={blockIndex >= template.blocks.length - 1}
                            onClick={() =>
                              updateTemplate(templateIndex, {
                                blocks: move(template.blocks, blockIndex, blockIndex + 1),
                              })
                            }
                          >
                            ↓
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              updateTemplate(templateIndex, {
                                blocks: template.blocks.filter((_, i) => i !== blockIndex),
                              })
                            }
                          >
                            Удалить
                          </Button>
                        </div>
                      </div>
                      <p className="mb-2 text-xs text-zinc-500">{meta?.hint}</p>

                      {(block.type === "characteristics" || block.type === "pogonazh_list") && (
                        <label className="mb-2 flex flex-col gap-1 text-sm">
                          <span className="text-zinc-600">Заголовок</span>
                          <input
                            className="rounded-md border border-zinc-200 px-2 py-1.5"
                            value={block.heading || ""}
                            onChange={(e) => {
                              const blocks = template.blocks.map((b, i) =>
                                i === blockIndex ? { ...b, heading: e.target.value } : b,
                              );
                              updateTemplate(templateIndex, { blocks });
                            }}
                          />
                        </label>
                      )}

                      {(block.type === "kit_price" ||
                        block.type === "kit_includes" ||
                        block.type === "store_info" ||
                        block.type === "text") && (
                        <label className="flex flex-col gap-1 text-sm">
                          <span className="text-zinc-600">Текст</span>
                          <textarea
                            rows={block.type === "store_info" ? 6 : 3}
                            className="rounded-md border border-zinc-200 px-2 py-1.5 font-mono text-xs"
                            value={block.body || ""}
                            onChange={(e) => {
                              const blocks = template.blocks.map((b, i) =>
                                i === blockIndex ? { ...b, body: e.target.value } : b,
                              );
                              updateTemplate(templateIndex, { blocks });
                            }}
                          />
                        </label>
                      )}

                      {block.type === "kit_price" && (
                        <label className="mt-2 flex flex-col gap-1 text-sm">
                          <span className="text-zinc-600">Если цену комплекта посчитать нельзя</span>
                          <input
                            className="rounded-md border border-zinc-200 px-2 py-1.5 text-sm"
                            value={block.fallbackBody || ""}
                            onChange={(e) => {
                              const blocks = template.blocks.map((b, i) =>
                                i === blockIndex ? { ...b, fallbackBody: e.target.value } : b,
                              );
                              updateTemplate(templateIndex, { blocks });
                            }}
                          />
                        </label>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="mt-4 flex justify-end">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="text-red-700"
                  onClick={() => setTemplates((t) => t.filter((_, i) => i !== templateIndex))}
                >
                  Удалить шаблон
                </Button>
              </div>
            </AdminCard>
          ))}
        </div>
      )}
    </AdminPage>
  );
}