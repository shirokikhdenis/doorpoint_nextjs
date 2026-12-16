const { query, withTransaction } = require("../db/postgres");
const { ensureLeadTables } = require("../db/schemaPatches");
const { computeLeadTotals, normalizeDiscountKind } = require("../domain/leadPricing");
const { isServiceLineName } = require("../domain/interiorInstall");

/** @returns {{ clause: string | null, params: unknown[], nextIndex: number }} */
const appendLeadSearchFilter = (search, paramIndex) => {
  const searchTerm = String(search || "").trim();
  if (!searchTerm) {
    return { clause: null, params: [], nextIndex: paramIndex };
  }

  const likeParam = `%${searchTerm}%`;
  const parts = [
    `customer_name ILIKE $${paramIndex}`,
    `contract_number ILIKE $${paramIndex}`,
    `phone ILIKE $${paramIndex}`,
    `address ILIKE $${paramIndex}`,
    `EXISTS (
      SELECT 1
      FROM lead_items li
      WHERE li.lead_id = leads.id
        AND li.name ILIKE $${paramIndex}
    )`,
  ];
  const params = [likeParam];
  let nextIndex = paramIndex + 1;

  const digits = searchTerm.replace(/\D/g, "");
  if (digits.length >= 4) {
    parts.push(`regexp_replace(phone, '[^0-9]', '', 'g') LIKE $${nextIndex}`);
    params.push(`%${digits}%`);
    nextIndex += 1;
  }

  return {
    clause: `(${parts.join(" OR ")})`,
    params,
    nextIndex,
  };
};

const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_KEY_RE = /^\d{4}-\d{2}$/;
/** Same calendar day as «Дата» in the leads list (Moscow). */
const leadListDateExpr = `(created_at AT TIME ZONE 'Europe/Moscow')::date`;

const applyLeadListFilters = ({
  clauses,
  params,
  paramIndex,
  type,
  status,
  statuses,
  excludeStatuses,
  search,
  dateFrom,
  dateTo,
  arrivalDate,
  arrivalMissing,
}) => {
  let idx = paramIndex;

  if (type) {
    clauses.push(`type = $${idx}`);
    params.push(String(type));
    idx += 1;
  }
  const statusList = Array.isArray(statuses)
    ? statuses.map((item) => String(item).trim()).filter(Boolean)
    : status
      ? [String(status).trim()].filter(Boolean)
      : [];
  if (statusList.length === 1) {
    clauses.push(`status = $${idx}`);
    params.push(statusList[0]);
    idx += 1;
  } else if (statusList.length > 1) {
    const placeholders = statusList.map(() => `$${idx++}`).join(", ");
    clauses.push(`status IN (${placeholders})`);
    params.push(...statusList);
  }
  const excluded = Array.isArray(excludeStatuses)
    ? excludeStatuses.map((item) => String(item).trim()).filter(Boolean)
    : [];
  if (excluded.length > 0) {
    const placeholders = excluded.map(() => `$${idx++}`).join(", ");
    clauses.push(`status NOT IN (${placeholders})`);
    params.push(...excluded);
  }
  const searchFilter = appendLeadSearchFilter(search, idx);
  if (searchFilter.clause) {
    clauses.push(searchFilter.clause);
    params.push(...searchFilter.params);
    idx = searchFilter.nextIndex;
  }

  const fromKey = String(dateFrom || "").trim();
  const toKey = String(dateTo || "").trim();
  if (DATE_ONLY_RE.test(fromKey)) {
    clauses.push(`${leadListDateExpr} >= $${idx}::date`);
    params.push(fromKey);
    idx += 1;
  }
  if (DATE_ONLY_RE.test(toKey)) {
    clauses.push(`${leadListDateExpr} <= $${idx}::date`);
    params.push(toKey);
    idx += 1;
  }

  if (arrivalMissing) {
    clauses.push(`arrival_date IS NULL`);
  } else {
    const arrivalKey = String(arrivalDate || "").trim();
    if (DATE_ONLY_RE.test(arrivalKey)) {
      clauses.push(`arrival_date = $${idx}::date`);
      params.push(arrivalKey);
      idx += 1;
    }
  }

  return idx;
};

const leadSelectFields = `
  id,
  type,
  customer_name AS "customerName",
  address,
  phone,
  contract_number AS "contractNumber",
  contract_date AS "contractDate",
  delivery_days AS "deliveryDays",
  arrival_date::text AS "arrivalDate",
  invoice_number AS "invoiceNumber",
  measure_note AS "measureNote",
  total_price AS "totalPrice",
  purchase_cost AS "purchaseCost",
  discount_kind AS "discountKind",
  discount_value AS "discountValue",
  status,
  manager_notes AS "managerNotes",
  client_comment AS "clientComment",
  source_page AS "sourcePage",
  created_at AS "createdAt",
  updated_at AS "updatedAt"
`;

const mapLeadRow = (row) => ({
  id: Number(row.id),
  type: String(row.type || ""),
  customerName: String(row.customerName || ""),
  address: String(row.address || ""),
  phone: String(row.phone || ""),
  contractNumber: String(row.contractNumber || ""),
  contractDate: row.contractDate || null,
  deliveryDays: row.deliveryDays != null ? Number(row.deliveryDays) : null,
  arrivalDate: row.arrivalDate ? String(row.arrivalDate).slice(0, 10) : null,
  invoiceNumber: String(row.invoiceNumber || ""),
  measureNote: String(row.measureNote || ""),
  totalPrice: Number(row.totalPrice) || 0,
  purchaseCost: Number(row.purchaseCost) || 0,
  discountKind: normalizeDiscountKind(row.discountKind),
  discountValue: Number(row.discountValue) || 0,
  status: String(row.status || "not_issued"),
  managerNotes: String(row.managerNotes || ""),
  clientComment: String(row.clientComment || ""),
  sourcePage: String(row.sourcePage || ""),
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
  ...(row.firstProductName !== undefined
    ? { firstProductName: String(row.firstProductName || "") }
    : {}),
  ...(row.firstProductItemId !== undefined
    ? {
        firstProductItemId:
          row.firstProductItemId != null ? Number(row.firstProductItemId) : null,
      }
    : {}),
});

const enrichLead = (lead) => {
  const totals = computeLeadTotals(lead.items, lead.discountKind, lead.discountValue);
  return {
    ...lead,
    subtotalPrice: totals.subtotal,
    discountAmount: totals.discountAmount,
    totalPrice: totals.total,
  };
};

const mapLeadItemRow = (row) => ({
  id: Number(row.id),
  leadId: Number(row.leadId),
  productId: row.productId != null ? Number(row.productId) : null,
  name: String(row.name || ""),
  sku: String(row.sku || ""),
  manufacturerId: String(row.manufacturerId || "").trim(),
  color: String(row.color || ""),
  image: String(row.image || "").trim(),
  price: Number(row.price) || 0,
  quantity: Number(row.quantity) || 0,
  sortOrder: Number(row.sortOrder) || 0,
});

const leadItemSelectSql = `
  SELECT
    li.id,
    li.lead_id AS "leadId",
    li.product_id AS "productId",
    li.name,
    li.sku,
    COALESCE(
      NULLIF(TRIM(li.manufacturer_id), ''),
      (
        SELECT NULLIF(TRIM(pv.attrs->>'manufacturer_id'), '')
        FROM product_variants pv
        WHERE pv.product_id = li.product_id
          AND TRIM(COALESCE(li.sku, '')) <> ''
          AND TRIM(pv.sku) = TRIM(li.sku)
          AND TRIM(COALESCE(pv.attrs->>'manufacturer_id', '')) <> ''
        LIMIT 1
      ),
      (
        SELECT NULLIF(TRIM(pv.attrs->>'manufacturer_id'), '')
        FROM product_variants pv
        WHERE pv.product_id = li.product_id
          AND TRIM(COALESCE(pv.attrs->>'manufacturer_id', '')) <> ''
        LIMIT 1
      ),
      NULLIF(TRIM(p.attrs->>'manufacturer_id'), '')
    ) AS "manufacturerId",
    li.color,
    COALESCE(
      NULLIF(BTRIM(p.merged_image_url), ''),
      (
        SELECT pi.image_url
        FROM product_images pi
        WHERE pi.product_id = p.id
          AND NULLIF(BTRIM(pi.image_url), '') IS NOT NULL
          AND upper(trim(pi.image_url)) <> 'X'
        ORDER BY pi.sort_order, pi.id
        LIMIT 1
      ),
      (
        SELECT pv.image_url
        FROM product_variants pv
        WHERE pv.product_id = p.id
          AND pv.is_active = TRUE
          AND NULLIF(BTRIM(pv.image_url), '') IS NOT NULL
          AND upper(trim(pv.image_url)) <> 'X'
        ORDER BY pv.sort_order, pv.id
        LIMIT 1
      ),
      ''
    ) AS image,
    li.price,
    li.quantity,
    li.sort_order AS "sortOrder"
  FROM lead_items li
  LEFT JOIN products p ON p.id = li.product_id
`;

const selectLeadItemsByLeadId = async (leadId, client) => {
  const sql = `
    ${leadItemSelectSql}
    WHERE li.lead_id = $1
    ORDER BY li.sort_order ASC, li.id ASC
  `;
  const itemsRes = client ? await client.query(sql, [leadId]) : await query(sql, [leadId]);
  return itemsRes.rows.map(mapLeadItemRow);
};

/** Batch-load line items for many leads (finance CSV with nomenclature). */
const listLeadItemsByLeadIds = async (leadIds) => {
  await ensureLeadTables();
  const ids = Array.isArray(leadIds)
    ? [...new Set(leadIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0))]
    : [];
  if (ids.length === 0) return [];
  const res = await query(
    `
    ${leadItemSelectSql}
    WHERE li.lead_id = ANY($1::bigint[])
    ORDER BY li.lead_id ASC, li.sort_order ASC, li.id ASC
    `,
    [ids],
  );
  return res.rows.map(mapLeadItemRow);
};

const createLeadWithItems = async (lead, items) => {
  await ensureLeadTables();

  return withTransaction(async (client) => {
    const leadRes = await client.query(
      `
      INSERT INTO leads(
        type,
        customer_name,
        address,
        phone,
        contract_number,
        contract_date,
        delivery_days,
        arrival_date,
        invoice_number,
        total_price,
        status,
        manager_notes,
        client_comment,
        source_page,
        discount_kind,
        discount_value
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, '', $12, $13, $14, $15)
      RETURNING ${leadSelectFields}
      `,
      [
        lead.type,
        lead.customerName,
        lead.address,
        lead.phone,
        lead.contractNumber,
        lead.contractDate,
        lead.deliveryDays,
        lead.arrivalDate || null,
        lead.invoiceNumber || "",
        lead.totalPrice,
        lead.status || "not_issued",
        lead.clientComment || "",
        lead.sourcePage || "",
        normalizeDiscountKind(lead.discountKind),
        Math.max(0, Math.floor(Number(lead.discountValue) || 0)),
      ],
    );

    const createdLead = mapLeadRow(leadRes.rows[0]);
    const createdItems = [];

    for (const item of items) {
      const itemRes = await client.query(
        `
        INSERT INTO lead_items(
          lead_id,
          product_id,
          name,
          sku,
          manufacturer_id,
          color,
          price,
          quantity,
          sort_order
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        RETURNING
          id,
          lead_id AS "leadId",
          product_id AS "productId",
          name,
          sku,
          manufacturer_id AS "manufacturerId",
          color,
          price,
          quantity,
          sort_order AS "sortOrder"
        `,
        [
          createdLead.id,
          item.productId,
          item.name,
          item.sku,
          item.manufacturerId || "",
          item.color,
          item.price,
          item.quantity,
          item.sortOrder,
        ],
      );
      createdItems.push(mapLeadItemRow(itemRes.rows[0]));
    }

    return enrichLead({ ...createdLead, items: createdItems });
  });
};

const listLeads = async ({
  limit = 50,
  offset = 0,
  status,
  statuses,
  type,
  search,
  excludeStatuses,
  dateFrom,
  dateTo,
  arrivalDate,
  arrivalMissing,
} = {}) => {
  await ensureLeadTables();
  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);
  const safeOffset = Math.max(Number(offset) || 0, 0);
  const params = [safeLimit, safeOffset];
  const clauses = [];
  applyLeadListFilters({
    clauses,
    params,
    paramIndex: 3,
    type,
    status,
    statuses,
    excludeStatuses,
    search,
    dateFrom,
    dateTo,
    arrivalDate,
    arrivalMissing,
  });

  const whereClause = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";

  const res = await query(
    `
    SELECT
      ${leadSelectFields},
      (
        SELECT li.name
        FROM lead_items li
        WHERE li.lead_id = leads.id
        ORDER BY li.sort_order ASC, li.id ASC
        LIMIT 1
      ) AS "firstProductName",
      (
        SELECT li.id
        FROM lead_items li
        WHERE li.lead_id = leads.id
        ORDER BY li.sort_order ASC, li.id ASC
        LIMIT 1
      ) AS "firstProductItemId"
    FROM leads
    ${whereClause}
    ORDER BY created_at DESC, id DESC
    LIMIT $1 OFFSET $2
    `,
    params,
  );

  return res.rows.map(mapLeadRow);
};

/** Distinct arrival dates in a month for calendar highlights (respects list filters except arrival). */
const listLeadArrivalDatesInMonth = async ({
  type,
  status,
  statuses,
  excludeStatuses,
  search,
  dateFrom,
  dateTo,
  month,
} = {}) => {
  await ensureLeadTables();
  const monthKey = String(month || "").trim();
  if (!MONTH_KEY_RE.test(monthKey)) return [];

  const clauses = [];
  const params = [];
  applyLeadListFilters({
    clauses,
    params,
    paramIndex: 1,
    type,
    status,
    statuses,
    excludeStatuses,
    search,
    dateFrom,
    dateTo,
    arrivalDate: undefined,
    arrivalMissing: false,
  });

  const monthStart = `${monthKey}-01`;
  let paramIndex = params.length + 1;
  clauses.push(`arrival_date IS NOT NULL`);
  clauses.push(`arrival_date >= $${paramIndex}::date`);
  params.push(monthStart);
  paramIndex += 1;
  clauses.push(`arrival_date < ($${paramIndex}::date + INTERVAL '1 month')`);
  params.push(monthStart);

  const whereClause = `WHERE ${clauses.join(" AND ")}`;
  const res = await query(
    `
    SELECT arrival_date::text AS date, COUNT(*)::int AS count
    FROM leads
    ${whereClause}
    GROUP BY arrival_date
    ORDER BY arrival_date
    `,
    params,
  );

  return res.rows.map((row) => ({
    date: String(row.date || "").slice(0, 10),
    count: Number(row.count) || 0,
  }));
};

const ARRIVALS_ORDER_TYPE = "admin_order";

/** Salon orders with arrival_date, grouped by day (Приходы page). */
const listArrivalDatesSummary = async ({ month } = {}) => {
  await ensureLeadTables();
  const clauses = [
    `type = $1`,
    `arrival_date IS NOT NULL`,
    `status <> 'estimate'`,
  ];
  const params = [ARRIVALS_ORDER_TYPE];
  let paramIndex = 2;
  const monthKey = String(month || "").trim();
  if (MONTH_KEY_RE.test(monthKey)) {
    const monthStart = `${monthKey}-01`;
    clauses.push(`arrival_date >= $${paramIndex}::date`);
    params.push(monthStart);
    paramIndex += 1;
    clauses.push(`arrival_date < ($${paramIndex}::date + INTERVAL '1 month')`);
    params.push(monthStart);
  }
  const whereClause = `WHERE ${clauses.join(" AND ")}`;
  const res = await query(
    `
    SELECT arrival_date::text AS date, COUNT(*)::int AS count
    FROM leads
    ${whereClause}
    GROUP BY arrival_date
    ORDER BY arrival_date ASC
    `,
    params,
  );
  return res.rows.map((row) => ({
    date: String(row.date || "").slice(0, 10),
    count: Number(row.count) || 0,
  }));
};

const listLeadsByArrivalDate = async (date) => {
  await ensureLeadTables();
  const dateKey = String(date || "").trim();
  if (!DATE_ONLY_RE.test(dateKey)) return [];

  const leadRes = await query(
    `
    SELECT ${leadSelectFields}
    FROM leads
    WHERE type = $1
      AND arrival_date = $2::date
      AND status <> 'estimate'
    ORDER BY contract_number NULLS LAST, customer_name ASC, id ASC
    `,
    [ARRIVALS_ORDER_TYPE, dateKey],
  );
  const leads = leadRes.rows.map(mapLeadRow);
  if (leads.length === 0) return [];

  const lineItems = await listLeadItemsByLeadIds(leads.map((lead) => lead.id));
  const itemsByLeadId = new Map();
  for (const line of lineItems) {
    const leadId = line.leadId;
    if (!itemsByLeadId.has(leadId)) itemsByLeadId.set(leadId, []);
    itemsByLeadId.get(leadId).push(line);
  }

  return leads.map((lead) => ({
    ...lead,
    items: itemsByLeadId.get(lead.id) || [],
  }));
};

const getLeadById = async (id) => {
  await ensureLeadTables();
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) return null;

  const leadRes = await query(
    `
    SELECT ${leadSelectFields}
    FROM leads
    WHERE id = $1
    LIMIT 1
    `,
    [numericId],
  );
  if (leadRes.rows.length === 0) return null;

  const items = await selectLeadItemsByLeadId(numericId);

  return enrichLead({
    ...mapLeadRow(leadRes.rows[0]),
    items,
  });
};

const updateLead = async (id, patch) => {
  await ensureLeadTables();
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) return null;

  return withTransaction(async (client) => {
    const currentRes = await client.query(
      `SELECT ${leadSelectFields} FROM leads WHERE id = $1 LIMIT 1`,
      [numericId],
    );
    if (currentRes.rows.length === 0) return null;

    const current = mapLeadRow(currentRes.rows[0]);

    if (patch.firstProductName !== undefined) {
      const firstItemRes = await client.query(
        `
        SELECT id
        FROM lead_items
        WHERE lead_id = $1
        ORDER BY sort_order ASC, id ASC
        LIMIT 1
        `,
        [numericId],
      );
      if (firstItemRes.rows[0]) {
        await client.query(`UPDATE lead_items SET name = $1 WHERE id = $2 AND lead_id = $3`, [
          patch.firstProductName,
          firstItemRes.rows[0].id,
          numericId,
        ]);
      }
    }

    if (Array.isArray(patch.addItems) && patch.addItems.length > 0) {
      const maxSortRes = await client.query(
        `SELECT COALESCE(MAX(sort_order), -1) AS max FROM lead_items WHERE lead_id = $1`,
        [numericId],
      );
      let sortOrder = Number(maxSortRes.rows[0]?.max) + 1;
      for (const item of patch.addItems) {
        await client.query(
          `
          INSERT INTO lead_items(
            lead_id,
            product_id,
            name,
            sku,
            manufacturer_id,
            color,
            price,
            quantity,
            sort_order
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
          `,
          [
            numericId,
            item.productId,
            item.name,
            item.sku,
            item.manufacturerId || "",
            item.color,
            item.price,
            item.quantity,
            sortOrder,
          ],
        );
        sortOrder += 1;
      }
    }

    if (Array.isArray(patch.deleteItemIds) && patch.deleteItemIds.length > 0) {
      const currentItems = await selectLeadItemsByLeadId(numericId, client);
      const byId = new Map(currentItems.map((item) => [item.id, item]));
      for (const itemId of patch.deleteItemIds) {
        const row = byId.get(itemId);
        if (!row) {
          throw new Error(`Позиция ${itemId} не найдена в заявке`);
        }
        if (!isServiceLineName(row.name)) {
          throw new Error(`Удалять из заявки можно только доставку и монтаж`);
        }
        const deleted = await client.query(
          `DELETE FROM lead_items WHERE id = $1 AND lead_id = $2`,
          [itemId, numericId],
        );
        if (deleted.rowCount === 0) {
          throw new Error(`Позиция ${itemId} не найдена в заявке`);
        }
      }
    }

    if (Array.isArray(patch.items) && patch.items.length > 0) {
      for (const item of patch.items) {
        const updated = await client.query(
          `
          UPDATE lead_items
          SET price = $1, quantity = $2, name = $3
          WHERE id = $4 AND lead_id = $5
          `,
          [item.price, item.quantity, item.name, item.id, numericId],
        );
        if (updated.rowCount === 0) {
          throw new Error(`Позиция ${item.id} не найдена в заявке`);
        }
      }
    }

    const items = await selectLeadItemsByLeadId(numericId, client);
    if (items.length === 0) {
      throw new Error("В заявке должна остаться хотя бы одна позиция");
    }

    const discountKind =
      patch.discountKind !== undefined ? patch.discountKind : current.discountKind;
    const discountValue =
      patch.discountValue !== undefined ? patch.discountValue : current.discountValue;
    const deliveryDays =
      patch.deliveryDays !== undefined ? patch.deliveryDays : current.deliveryDays;
    const arrivalDate =
      patch.arrivalDate !== undefined ? patch.arrivalDate : current.arrivalDate;
    const measureNote =
      patch.measureNote !== undefined ? patch.measureNote : current.measureNote;
    const invoiceNumber =
      patch.invoiceNumber !== undefined ? patch.invoiceNumber : current.invoiceNumber;
    const purchaseCost =
      patch.purchaseCost !== undefined ? patch.purchaseCost : current.purchaseCost;
    const totals = computeLeadTotals(items, discountKind, discountValue);

    const updateRes = await client.query(
      `
      UPDATE leads
      SET
        status = COALESCE($2, status),
        manager_notes = COALESCE($3, manager_notes),
        discount_kind = $4,
        discount_value = $5,
        total_price = $6,
        delivery_days = $7,
        arrival_date = $8,
        measure_note = $9,
        invoice_number = $10,
        purchase_cost = $11,
        updated_at = NOW()
      WHERE id = $1
      RETURNING ${leadSelectFields}
      `,
      [
        numericId,
        patch.status ?? null,
        patch.managerNotes ?? null,
        totals.discountKind,
        totals.discountValue,
        totals.total,
        deliveryDays,
        arrivalDate,
        measureNote,
        invoiceNumber,
        purchaseCost,
      ],
    );

    if (updateRes.rows.length === 0) return null;

    return enrichLead({
      ...mapLeadRow(updateRes.rows[0]),
      items,
    });
  });
};

const deleteLead = async (id) => {
  await ensureLeadTables();
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) return null;

  const res = await query(`DELETE FROM leads WHERE id = $1 RETURNING id`, [numericId]);
  return res.rows[0] ? Number(res.rows[0].id) : null;
};

/** Month key from contract date, falling back to created_at. */
const financeDateExpr = `COALESCE(contract_date, (created_at AT TIME ZONE 'Europe/Moscow')::date)`;
const financeMonthExpr = `to_char(${financeDateExpr}, 'YYYY-MM')`;
const financeYearExpr = `EXTRACT(YEAR FROM ${financeDateExpr})`;

const DEFAULT_FINANCE_STATUSES = ["issued", "in_transit", "in_stock", "shipped"];

/**
 * Monthly revenue / purchase / profit for finance page.
 * Includes salon and website leads with amounts; only financed statuses.
 */
const listFinanceMonthlySummary = async ({ year, types, statuses } = {}) => {
  await ensureLeadTables();
  const safeYear = Math.floor(Number(year));
  if (!Number.isInteger(safeYear) || safeYear < 2000 || safeYear > 2100) {
    return [];
  }

  const params = [safeYear];
  const clauses = [`${financeYearExpr} = $1`];
  let paramIndex = 2;

  const typeList = Array.isArray(types)
    ? types.map((item) => String(item).trim()).filter(Boolean)
    : ["admin_order", "cart_lead"];
  if (typeList.length > 0) {
    const placeholders = typeList.map(() => `$${paramIndex++}`).join(", ");
    clauses.push(`type IN (${placeholders})`);
    params.push(...typeList);
  }

  const statusList = Array.isArray(statuses)
    ? statuses.map((item) => String(item).trim()).filter(Boolean)
    : DEFAULT_FINANCE_STATUSES;
  if (statusList.length > 0) {
    const placeholders = statusList.map(() => `$${paramIndex++}`).join(", ");
    clauses.push(`status IN (${placeholders})`);
    params.push(...statusList);
  }

  const res = await query(
    `
    SELECT
      ${financeMonthExpr} AS month,
      COUNT(*)::int AS "leadsCount",
      COALESCE(SUM(total_price), 0)::bigint AS revenue,
      COALESCE(SUM(purchase_cost), 0)::bigint AS "purchaseCost",
      COALESCE(SUM(total_price - purchase_cost), 0)::bigint AS profit
    FROM leads
    WHERE ${clauses.join(" AND ")}
    GROUP BY 1
    ORDER BY 1 ASC
    `,
    params,
  );

  return res.rows.map((row) => ({
    month: String(row.month || ""),
    leadsCount: Number(row.leadsCount) || 0,
    revenue: Number(row.revenue) || 0,
    purchaseCost: Number(row.purchaseCost) || 0,
    profit: Number(row.profit) || 0,
  }));
};

const listFinanceLeads = async ({
  year,
  month,
  dateFrom,
  dateTo,
  type,
  search,
  statuses,
  limit = 200,
  offset = 0,
} = {}) => {
  await ensureLeadTables();
  const maxLimit = Number(limit) > 500 ? 10000 : 500;
  const safeLimit = Math.min(Math.max(Number(limit) || 200, 1), maxLimit);
  const safeOffset = Math.max(Number(offset) || 0, 0);
  const params = [safeLimit, safeOffset];
  const clauses = [];
  let paramIndex = 3;

  const typeValue = String(type || "").trim();
  if (typeValue) {
    clauses.push(`type = $${paramIndex}`);
    params.push(typeValue);
    paramIndex += 1;
  } else {
    clauses.push(`type IN ('admin_order', 'cart_lead')`);
  }

  const statusList = Array.isArray(statuses)
    ? statuses.map((item) => String(item).trim()).filter(Boolean)
    : DEFAULT_FINANCE_STATUSES;
  if (statusList.length > 0) {
    const placeholders = statusList.map(() => `$${paramIndex++}`).join(", ");
    clauses.push(`status IN (${placeholders})`);
    params.push(...statusList);
  }

  const fromKey = String(dateFrom || "").trim();
  const toKey = String(dateTo || "").trim();
  const hasDateRange = DATE_ONLY_RE.test(fromKey) || DATE_ONLY_RE.test(toKey);

  if (DATE_ONLY_RE.test(fromKey)) {
    clauses.push(`${financeDateExpr} >= $${paramIndex}::date`);
    params.push(fromKey);
    paramIndex += 1;
  }
  if (DATE_ONLY_RE.test(toKey)) {
    clauses.push(`${financeDateExpr} <= $${paramIndex}::date`);
    params.push(toKey);
    paramIndex += 1;
  }

  if (!hasDateRange) {
    const safeYear = Math.floor(Number(year));
    if (Number.isInteger(safeYear) && safeYear >= 2000 && safeYear <= 2100) {
      clauses.push(`${financeYearExpr} = $${paramIndex}`);
      params.push(safeYear);
      paramIndex += 1;
    }

    const monthKey = String(month || "").trim();
    if (/^\d{4}-\d{2}$/.test(monthKey)) {
      clauses.push(`${financeMonthExpr} = $${paramIndex}`);
      params.push(monthKey);
      paramIndex += 1;
    }
  }

  const searchFilter = appendLeadSearchFilter(search, paramIndex);
  if (searchFilter.clause) {
    clauses.push(searchFilter.clause);
    params.push(...searchFilter.params);
    paramIndex = searchFilter.nextIndex;
  }

  const whereClause = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";

  const res = await query(
    `
    SELECT
      ${leadSelectFields},
      (
        SELECT li.name
        FROM lead_items li
        WHERE li.lead_id = leads.id
        ORDER BY li.sort_order ASC, li.id ASC
        LIMIT 1
      ) AS "firstProductName"
    FROM leads
    ${whereClause}
    ORDER BY ${financeDateExpr} DESC, id DESC
    LIMIT $1 OFFSET $2
    `,
    params,
  );

  return res.rows.map(mapLeadRow);
};

/** Recent non-empty contract numbers, newest first (for next-number suggestion). */
const listRecentContractNumbers = async ({ type = "admin_order", limit = 200 } = {}) => {
  await ensureLeadTables();
  const safeLimit = Math.min(Math.max(Number(limit) || 200, 1), 500);
  const params = [safeLimit];
  const clauses = [`TRIM(contract_number) <> ''`];
  if (type) {
    params.push(String(type));
    clauses.push(`type = $${params.length}`);
  }
  const res = await query(
    `
    SELECT contract_number AS "contractNumber"
    FROM leads
    WHERE ${clauses.join(" AND ")}
    ORDER BY created_at DESC, id DESC
    LIMIT $1
    `,
    params,
  );
  return res.rows.map((row) => String(row.contractNumber || "").trim()).filter(Boolean);
};

module.exports = {
  createLeadWithItems,
  listLeads,
  listLeadArrivalDatesInMonth,
  listArrivalDatesSummary,
  listLeadsByArrivalDate,
  listFinanceMonthlySummary,
  listFinanceLeads,
  listLeadItemsByLeadIds,
  listRecentContractNumbers,
  getLeadById,
  updateLead,
  deleteLead,
};
