const { query } = require("../db/postgres");
const { ensureHomeInStockTables } = require("../db/schemaPatches");
const {
  HOME_IN_STOCK_SECTIONS,
  getHomeInStockSectionMeta,
  normalizeHomeInStockSection,
  clampProductLimit,
} = require("../domain/homeInStock");

const mapSettingsRow = (row) => {
  const meta = getHomeInStockSectionMeta(row.sectionCode);
  return {
    sectionCode: String(row.sectionCode),
    isEnabled: row.isEnabled === true,
    productLimit: clampProductLimit(row.productLimit, 4),
    title: String(row.title || meta?.title || ""),
    catalogPage: meta?.catalogPage || "",
    rootCategorySlug: meta?.rootCategorySlug || "",
  };
};

const mapPoolRow = (row) => ({
  id: Number(row.id),
  sectionCode: String(row.sectionCode),
  productId: Number(row.productId),
  sortOrder: Number(row.sortOrder) || 0,
  name: String(row.name || ""),
  sku: String(row.sku || ""),
  slug: String(row.slug || ""),
  image: String(row.image || ""),
  price: Number(row.price) || 0,
});

const getSettings = async (sectionCode) => {
  const code = normalizeHomeInStockSection(sectionCode);
  if (!code) return null;
  await ensureHomeInStockTables();
  const res = await query(
    `
    SELECT
      section_code AS "sectionCode",
      is_enabled AS "isEnabled",
      product_limit AS "productLimit",
      title
    FROM home_in_stock_settings
    WHERE section_code = $1
    LIMIT 1
    `,
    [code],
  );
  return res.rows[0] ? mapSettingsRow(res.rows[0]) : null;
};

const listSettings = async () => {
  await ensureHomeInStockTables();
  const res = await query(
    `
    SELECT
      section_code AS "sectionCode",
      is_enabled AS "isEnabled",
      product_limit AS "productLimit",
      title
    FROM home_in_stock_settings
    WHERE section_code = ANY($1::text[])
    ORDER BY CASE section_code WHEN 'entry' THEN 1 WHEN 'interior' THEN 2 ELSE 9 END
    `,
    [HOME_IN_STOCK_SECTIONS],
  );
  return res.rows.map(mapSettingsRow);
};

const updateSettings = async (sectionCode, patch) => {
  const code = normalizeHomeInStockSection(sectionCode);
  if (!code) return null;
  await ensureHomeInStockTables();
  const current = await getSettings(code);
  if (!current) return null;

  const isEnabled = patch.isEnabled !== undefined ? patch.isEnabled === true : current.isEnabled;
  const productLimit =
    patch.productLimit !== undefined
      ? clampProductLimit(patch.productLimit, current.productLimit)
      : current.productLimit;
  const title =
    patch.title !== undefined
      ? String(patch.title || "").trim() || current.title
      : current.title;

  const res = await query(
    `
    UPDATE home_in_stock_settings
    SET
      is_enabled = $1,
      product_limit = $2,
      title = $3,
      updated_at = NOW()
    WHERE section_code = $4
    RETURNING
      section_code AS "sectionCode",
      is_enabled AS "isEnabled",
      product_limit AS "productLimit",
      title
    `,
    [isEnabled, productLimit, title, code],
  );
  return res.rows[0] ? mapSettingsRow(res.rows[0]) : null;
};

const listProducts = async (sectionCode) => {
  const code = normalizeHomeInStockSection(sectionCode);
  if (!code) return [];
  await ensureHomeInStockTables();
  const res = await query(
    `
    SELECT
      d.id,
      d.section_code AS "sectionCode",
      d.product_id AS "productId",
      d.sort_order AS "sortOrder",
      p.name,
      p.sku,
      p.slug,
      p.price,
      (
        SELECT pi.image_url
        FROM product_images pi
        WHERE pi.product_id = p.id
        ORDER BY pi.sort_order ASC, pi.id ASC
        LIMIT 1
      ) AS image
    FROM home_in_stock_products d
    JOIN products p ON p.id = d.product_id
    WHERE p.is_active = TRUE
      AND d.section_code = $1
    ORDER BY d.sort_order ASC, d.id ASC
    `,
    [code],
  );
  return res.rows.map(mapPoolRow);
};

const listProductIds = async (sectionCode, { limit = null } = {}) => {
  const code = normalizeHomeInStockSection(sectionCode);
  if (!code) return [];
  await ensureHomeInStockTables();
  const params = [code];
  let limitSql = "";
  if (Number.isInteger(limit) && limit > 0) {
    params.push(limit);
    limitSql = `LIMIT $${params.length}`;
  }
  const res = await query(
    `
    SELECT d.product_id AS "productId"
    FROM home_in_stock_products d
    JOIN products p ON p.id = d.product_id
    WHERE p.is_active = TRUE
      AND d.section_code = $1
    ORDER BY d.sort_order ASC, d.id ASC
    ${limitSql}
    `,
    params,
  );
  return res.rows.map((row) => Number(row.productId)).filter((id) => id > 0);
};

const findRootCategoryIdBySlug = async (slug) => {
  const normalized = String(slug || "").trim();
  if (!normalized) return null;
  const res = await query(
    `
    SELECT id
    FROM categories
    WHERE slug = $1 AND parent_id IS NULL
    LIMIT 1
    `,
    [normalized],
  );
  const id = Number(res.rows[0]?.id);
  return Number.isInteger(id) && id > 0 ? id : null;
};

const productMatchesSection = async (sectionCode, productId) => {
  const meta = getHomeInStockSectionMeta(sectionCode);
  const numericId = Number(productId);
  if (!meta || !Number.isInteger(numericId) || numericId <= 0) return false;

  const res = await query(
    `
    SELECT 1
    FROM products p
    JOIN categories c ON c.id = p.category_id
    LEFT JOIN categories parent ON parent.id = c.parent_id
    WHERE p.id = $1
      AND p.is_active = TRUE
      AND COALESCE(parent.slug, c.slug) = $2
    LIMIT 1
    `,
    [numericId, meta.rootCategorySlug],
  );
  return res.rows.length > 0;
};

const addProduct = async (sectionCode, productId) => {
  const code = normalizeHomeInStockSection(sectionCode);
  if (!code) return null;
  await ensureHomeInStockTables();
  const numericId = Number(productId);
  if (!Number.isInteger(numericId) || numericId <= 0) return null;
  if (!(await productMatchesSection(code, numericId))) return null;

  const maxRes = await query(
    `SELECT COALESCE(MAX(sort_order), 0) AS max FROM home_in_stock_products WHERE section_code = $1`,
    [code],
  );
  const nextSort = Number(maxRes.rows[0]?.max || 0) + 1;

  await query(
    `
    INSERT INTO home_in_stock_products (section_code, product_id, sort_order)
    VALUES ($1, $2, $3)
    ON CONFLICT (section_code, product_id) DO NOTHING
    `,
    [code, numericId, nextSort],
  );

  const pool = await listProducts(code);
  return pool.find((row) => row.productId === numericId) || null;
};

const removeProduct = async (sectionCode, productId) => {
  const code = normalizeHomeInStockSection(sectionCode);
  if (!code) return false;
  await ensureHomeInStockTables();
  const numericId = Number(productId);
  if (!Number.isInteger(numericId) || numericId <= 0) return false;
  const res = await query(
    `DELETE FROM home_in_stock_products WHERE section_code = $1 AND product_id = $2`,
    [code, numericId],
  );
  return res.rowCount > 0;
};

const moveProduct = async (sectionCode, productId, direction) => {
  const code = normalizeHomeInStockSection(sectionCode);
  if (!code) return null;
  await ensureHomeInStockTables();
  const numericId = Number(productId);
  if (!Number.isInteger(numericId) || numericId <= 0) return null;
  const pool = await listProducts(code);
  const index = pool.findIndex((row) => row.productId === numericId);
  if (index < 0) return null;
  const swapIndex = direction === "up" ? index - 1 : index + 1;
  if (swapIndex < 0 || swapIndex >= pool.length) return pool;

  const current = pool[index];
  const other = pool[swapIndex];
  await query(`UPDATE home_in_stock_products SET sort_order = $2 WHERE id = $1`, [
    current.id,
    other.sortOrder,
  ]);
  await query(`UPDATE home_in_stock_products SET sort_order = $2 WHERE id = $1`, [
    other.id,
    current.sortOrder,
  ]);
  return listProducts(code);
};

module.exports = {
  getSettings,
  listSettings,
  updateSettings,
  listProducts,
  listProductIds,
  findRootCategoryIdBySlug,
  addProduct,
  removeProduct,
  moveProduct,
};
