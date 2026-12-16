export type LeadContactFields = {
  address?: string | null;
  phone?: string | null;
  customerName?: string | null;
};

/** Как на /admin/leads: адрес, телефон, ФИО — каждое с новой строки. */
export const leadContactClipboardText = (item: LeadContactFields) =>
  [item.address, item.phone, item.customerName]
    .map((part) => String(part || "").trim())
    .filter(Boolean)
    .join("\n");