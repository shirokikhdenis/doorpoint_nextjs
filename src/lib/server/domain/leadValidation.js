const LEAD_STATUSES = ["not_issued", "estimate", "measure", "issued", "in_transit", "in_stock", "shipped"];
const MEASURE_NOTE_MAX_LENGTH = 300;
const INVOICE_NUMBER_MAX_LENGTH = 120;
const DEFAULT_LEAD_STATUS = "not_issued";
const ADMIN_ORDER_TYPE = "admin_order";
const CART_LEAD_TYPE = "cart_lead";
const MEASURE_LEAD_TYPE = "measure_lead";
const LEAD_TYPES = [ADMIN_ORDER_TYPE, CART_LEAD_TYPE, MEASURE_LEAD_TYPE];
const measureLeadService = require("../services/measureLeadService");
const { formatCartItemName } = require("../../cart-item-name");
const { computeLeadTotals, normalizeDiscountKind } = require("./leadPricing");

const normalizePhone = (value) => String(value || "").replace(/[^\d+]/g, "").trim();

const normalizeAdminPhone = (value) => String(value ?? "").trim().slice(0, 120);

const parseContractDate = (value) => {
  if (value === undefined || value === null || value === "") return { value: null };
  const raw = String(value).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return { error: "Некорректная дата договора" };
  }
  const date = new Date(`${raw}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) {
    return { error: "Некорректная дата договора" };
  }
  return { value: raw };
};

const parseDeliveryDays = (value) => {
  if (value === undefined || value === null || value === "") {
    return { value: null };
  }
  const raw = Number(value);
  if (!Number.isInteger(raw) || raw < 1 || raw > 999) {
    return { error: "Срок поставки: укажите целое число от 1 до 999" };
  }
  return { value: raw };
};

const normalizeLeadItem = (item, index) => {
  const productId = Number(item?.id ?? item?.productId);
  const price = Number(item?.price);
  const quantity = Number(item?.quantity);
  const name = formatCartItemName(
    String(item?.name || "").trim(),
    String(item?.color || "").trim(),
    String(item?.finishName || "").trim(),
    String(item?.glassOptionName || "").trim(),
    item?.hardwareServices,
    String(item?.glass || "").trim(),
    String(item?.manufacturerName || "").trim(),
    String(item?.categorySlug || "").trim(),
  );
  if (!name) return { error: `Позиция ${index + 1}: укажите наименование` };
  if (!Number.isFinite(price) || price < 0) {
    return { error: `Позиция ${index + 1}: некорректная цена` };
  }
  if (!Number.isInteger(quantity) || quantity < 1) {
    return { error: `Позиция ${index + 1}: количество должно быть не меньше 1` };
  }
  return {
    value: {
      productId: Number.isInteger(productId) && productId > 0 ? productId : null,
      name,
      sku: String(item?.sku || "").trim(),
      manufacturerId: String(item?.manufacturerId || "").trim().slice(0, 120),
      manufacturerName: String(item?.manufacturerName || "").trim().slice(0, 120),
      categorySlug: String(item?.categorySlug || "").trim().slice(0, 120),
      color: String(item?.color || "").trim(),
      price: Math.floor(price),
      quantity,
      sortOrder: index,
    },
  };
};

const computeItemsTotal = (items) =>
  items.reduce((sum, item) => sum + item.price * item.quantity, 0);

const validateAdminOrderPayload = (body) => {
  const customerName = String(body?.customerName ?? body?.name ?? "").trim();
  if (customerName.length < 2) {
    return { ok: false, message: "Укажите ФИО (минимум 2 символа)" };
  }

  const phone = normalizeAdminPhone(body?.phone);
  if (phone.length < 2) {
    return { ok: false, message: "Укажите телефон" };
  }

  const contractDateResult = parseContractDate(body?.contractDate);
  if (contractDateResult?.error) {
    return { ok: false, message: contractDateResult.error };
  }

  const deliveryDaysResult = parseDeliveryDays(body?.deliveryDays);
  if (deliveryDaysResult?.error) {
    return { ok: false, message: deliveryDaysResult.error };
  }

  const arrivalDateResult = parseContractDate(body?.arrivalDate);
  if (arrivalDateResult?.error) {
    return { ok: false, message: "Некорректная дата прихода" };
  }

  const invoiceNumber = String(body?.invoiceNumber ?? "").trim();
  if (invoiceNumber.length > INVOICE_NUMBER_MAX_LENGTH) {
    return {
      ok: false,
      message: `Комментарии: не больше ${INVOICE_NUMBER_MAX_LENGTH} символов`,
    };
  }

  const rawItems = Array.isArray(body?.items) ? body.items : [];
  if (rawItems.length === 0) {
    return { ok: false, message: "Добавьте хотя бы одну позицию в корзину" };
  }

  const items = [];
  for (let index = 0; index < rawItems.length; index += 1) {
    const itemResult = normalizeLeadItem(rawItems[index], index);
    if (itemResult.error) {
      return { ok: false, message: itemResult.error };
    }
    items.push(itemResult.value);
  }

  const contractNumber = String(body?.contractNumber || "").trim();
  // Numeric contract number (cart create) → default status "Оформлена"
  const status = /^\d+$/.test(contractNumber) ? "issued" : DEFAULT_LEAD_STATUS;

  const discountKind = normalizeDiscountKind(body?.discountKind);
  const discountValueRaw = Number(body?.discountValue);
  const discountValue =
    discountKind === "none"
      ? 0
      : Math.max(0, Math.floor(Number.isFinite(discountValueRaw) ? discountValueRaw : 0));
  if (discountKind === "percent" && discountValue > 100) {
    return { ok: false, message: "Скидка не может быть больше 100%" };
  }
  const totals = computeLeadTotals(items, discountKind, discountValue);

  return {
    ok: true,
    data: {
      type: ADMIN_ORDER_TYPE,
      customerName,
      address: String(body?.address || "").trim(),
      phone,
      contractNumber,
      contractDate: contractDateResult.value,
      deliveryDays: deliveryDaysResult.value ?? 15,
      arrivalDate: arrivalDateResult.value,
      invoiceNumber,
      discountKind: totals.discountKind,
      discountValue: totals.discountValue,
      totalPrice: totals.total,
      clientComment: "",
      sourcePage: "",
      status,
      items,
    },
  };
};

const validateCartLeadPayload = (body, meta = {}) => {
  const validated = measureLeadService.validateCartPayload(body);
  if (validated.error) {
    return { ok: false, message: validated.error };
  }

  const { name, phone, comment, items: rawItems } = validated.data;
  const items = [];
  for (let index = 0; index < rawItems.length; index += 1) {
    const itemResult = normalizeLeadItem(rawItems[index], index);
    if (itemResult.error) {
      return { ok: false, message: itemResult.error };
    }
    items.push(itemResult.value);
  }

  return {
    ok: true,
    data: {
      type: CART_LEAD_TYPE,
      customerName: name,
      address: "",
      phone,
      contractNumber: "",
      contractDate: null,
      deliveryDays: null,
      clientComment: comment,
      sourcePage: String(meta.sourcePage || "").trim(),
      totalPrice: computeItemsTotal(items),
      items,
    },
  };
};

const validateMeasureLeadPayload = (body, meta = {}) => {
  const validated = measureLeadService.validatePayload(body);
  if (validated.error) {
    return { ok: false, message: validated.error };
  }

  const { name, phone, comment } = validated.data;
  return {
    ok: true,
    data: {
      type: MEASURE_LEAD_TYPE,
      customerName: name,
      address: "",
      phone,
      contractNumber: "",
      contractDate: null,
      deliveryDays: null,
      clientComment: comment,
      sourcePage: String(meta.sourcePage || "").trim(),
      totalPrice: 0,
      items: [],
    },
  };
};

const validateLeadStatusUpdate = (body) => validateLeadPatch(body);

const validateLeadPatch = (body) => {
  const data = {};

  if (body?.status !== undefined) {
    const status = String(body.status).trim();
    if (!LEAD_STATUSES.includes(status)) {
      return { ok: false, message: "Некорректный статус" };
    }
    data.status = status;
  }

  if (body?.managerNotes !== undefined) {
    data.managerNotes = String(body.managerNotes).trim();
  }

  if (body?.discountKind !== undefined) {
    data.discountKind = normalizeDiscountKind(body.discountKind);
    if (data.discountKind === "none") {
      data.discountValue = 0;
    }
  }

  if (body?.discountValue !== undefined) {
    const raw = Number(body.discountValue);
    if (!Number.isFinite(raw) || raw < 0) {
      return { ok: false, message: "Некорректное значение скидки" };
    }
    data.discountValue = Math.floor(raw);
  }

  if (body?.items !== undefined) {
    if (!Array.isArray(body.items) || body.items.length === 0) {
      return { ok: false, message: "Укажите хотя бы одну позицию" };
    }
    const items = [];
    for (let index = 0; index < body.items.length; index += 1) {
      const raw = body.items[index];
      const id = Number(raw?.id);
      const price = Number(raw?.price);
      const quantity = Number(raw?.quantity);
      if (!Number.isInteger(id) || id <= 0) {
        return { ok: false, message: `Позиция ${index + 1}: некорректный id` };
      }
      if (!Number.isFinite(price) || price < 0) {
        return { ok: false, message: `Позиция ${index + 1}: некорректная цена` };
      }
      if (!Number.isInteger(quantity) || quantity < 1) {
        return { ok: false, message: `Позиция ${index + 1}: количество должно быть не меньше 1` };
      }
      const name = String(raw?.name ?? "").trim();
      if (!name) {
        return { ok: false, message: `Позиция ${index + 1}: укажите наименование` };
      }
      items.push({
        id,
        name: name.slice(0, 500),
        price: Math.floor(price),
        quantity,
      });
    }
    data.items = items;
  }

  if (body?.addItems !== undefined) {
    if (!Array.isArray(body.addItems)) {
      return { ok: false, message: "addItems должен быть массивом" };
    }
    if (body.addItems.length === 0) {
      return { ok: false, message: "Укажите позиции для добавления" };
    }
    const addItems = [];
    for (let index = 0; index < body.addItems.length; index += 1) {
      const itemResult = normalizeLeadItem(body.addItems[index], index);
      if (itemResult.error) {
        return { ok: false, message: itemResult.error };
      }
      addItems.push(itemResult.value);
    }
    data.addItems = addItems;
  }

  if (body?.deleteItemIds !== undefined) {
    if (!Array.isArray(body.deleteItemIds)) {
      return { ok: false, message: "deleteItemIds должен быть массивом" };
    }
    const deleteItemIds = [];
    for (let index = 0; index < body.deleteItemIds.length; index += 1) {
      const id = Number(body.deleteItemIds[index]);
      if (!Number.isInteger(id) || id <= 0) {
        return { ok: false, message: `deleteItemIds[${index}]: некорректный id` };
      }
      deleteItemIds.push(id);
    }
    data.deleteItemIds = [...new Set(deleteItemIds)];
  }

  if (body?.deliveryDays !== undefined) {
    const deliveryDaysResult = parseDeliveryDays(body.deliveryDays);
    if (deliveryDaysResult?.error) {
      return { ok: false, message: deliveryDaysResult.error };
    }
    data.deliveryDays = deliveryDaysResult.value;
  }

  if (body?.arrivalDate !== undefined) {
    const arrivalResult = parseContractDate(body.arrivalDate);
    if (arrivalResult?.error) {
      return { ok: false, message: "Некорректная дата прихода" };
    }
    data.arrivalDate = arrivalResult.value;
  }

  if (body?.measureNote !== undefined) {
    const measureNote = String(body.measureNote ?? "").trim();
    if (measureNote.length > MEASURE_NOTE_MAX_LENGTH) {
      return { ok: false, message: `Текст замера: не больше ${MEASURE_NOTE_MAX_LENGTH} символов` };
    }
    data.measureNote = measureNote;
  }

  if (body?.firstProductName !== undefined) {
    data.firstProductName = String(body.firstProductName ?? "").trim().slice(0, 500);
  }

  if (body?.invoiceNumber !== undefined) {
    const invoiceNumber = String(body.invoiceNumber ?? "").trim();
    if (invoiceNumber.length > INVOICE_NUMBER_MAX_LENGTH) {
      return {
        ok: false,
        message: `Комментарии: не больше ${INVOICE_NUMBER_MAX_LENGTH} символов`,
      };
    }
    data.invoiceNumber = invoiceNumber;
  }

  if (body?.purchaseCost !== undefined) {
    const raw = Number(body.purchaseCost);
    if (!Number.isFinite(raw) || raw < 0) {
      return { ok: false, message: "Некорректная сумма закупа" };
    }
    data.purchaseCost = Math.floor(raw);
  }

  if (Object.keys(data).length === 0) {
    return { ok: false, message: "Нет данных для обновления" };
  }

  if (data.discountKind === "percent" && data.discountValue > 100) {
    return { ok: false, message: "Скидка не может быть больше 100%" };
  }

  return { ok: true, data };
};

module.exports = {
  LEAD_STATUSES,
  DEFAULT_LEAD_STATUS,
  LEAD_TYPES,
  ADMIN_ORDER_TYPE,
  CART_LEAD_TYPE,
  MEASURE_LEAD_TYPE,
  normalizePhone,
  normalizeAdminPhone,
  parseContractDate,
  parseDeliveryDays,
  normalizeLeadItem,
  computeItemsTotal,
  validateAdminOrderPayload,
  validateCartLeadPayload,
  validateMeasureLeadPayload,
  validateLeadStatusUpdate,
  validateLeadPatch,
};
