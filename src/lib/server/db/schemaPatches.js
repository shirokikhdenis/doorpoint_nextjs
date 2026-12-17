const { query } = require("./postgres");
const { backfillMissingProductSlugs, rebuildAllProductSlugs, productNeedsGlassInSlug } = require("../domain/productSlug");

let productBadgesColumnEnsured = false;
let productSaleColumnsEnsured = false;
let productSlugColumnEnsured = false;
let productSlugLatinEnsured = false;
let productSlugGlassEnsured = false;
let portfolioTablesEnsured = false;
let promotionTablesEnsured = false;
let leadTablesEnsured = false;
let leadMeasureNoteEnsured = false;
let leadInvoiceNumberEnsured = false;
let leadPurchaseCostEnsured = false;
let leadItemManufacturerIdEnsured = false;
let servicesTablesEnsured = false;
let seoColumnsEnsured = false;
let catalogPageFilterDefaultsEnsured = false;
let catalogPageGridColumnsEnsured = false;
let catalogPageCardImageHeightEnsured = false;
let catalogPageSlugRenamesEnsured = false;
let factoryStorefrontTablesEnsured = false;
let doorFinishTablesEnsured = false;
let doorOptionModuleTablesEnsured = false;
let homeProductSectionTablesEnsured = false;
let doorOfWeekTablesEnsured = false;
let doorOfWeekTablesEnsurePromise = null;
let homeInStockTablesEnsured = false;
let homeInStockTablesEnsurePromise = null;
let testimonialTablesEnsured = false;
let homeFactoryLogoTablesEnsured = false;
let vkSyncTablesEnsured = false;
let vkSyncTablesEnsurePromise = null;
let exhibitionDoorTablesEnsured = false;
let manufacturerIdAttributeEnsured = false;
let manufacturerIdProductScopeMigrated = false;
let manufacturerSkuAttributeRemoved = false;
let doorFactoryFittingBrandTablesEnsured = false;
let interiorInstallTablesEnsured = false;
let interiorInstallTablesEnsurePromise = null;
let interiorInstallSpecificationEnsured = false;
let productMergedImageUrlEnsured = false;
let productFlagColumnsEnsured = false;
let configuratorTablesEnsured = false;
let configuratorTablesEnsurePromise = null;

const ensureProductMergedImageUrlColumn = async () => {
  if (productMergedImageUrlEnsured) return;
  await query(`ALTER TABLE products ADD COLUMN IF NOT EXISTS merged_image_url TEXT`);
  productMergedImageUrlEnsured = true;
};

const ensureProductFlagColumns = async () => {
  if (productFlagColumnsEnsured) return;
  await query(`ALTER TABLE products ADD COLUMN IF NOT EXISTS flag_label TEXT`);
  await query(`ALTER TABLE products ADD COLUMN IF NOT EXISTS flag_color TEXT`);
  productFlagColumnsEnsured = true;
};

const ensureManufacturerIdAttribute = async () => {
  if (!manufacturerIdAttributeEnsured) {
    const maxOrderRes = await query(
      `SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM attribute_definitions`,
    );
    const sortOrder = Number(maxOrderRes.rows[0]?.max_order || 0) + 10;
    await query(
      `
      INSERT INTO attribute_definitions(
        code, name, type, unit, options, scope, is_filterable, is_visible_on_product, sort_order
      )
      VALUES ($1, $2, $3, $4, '[]'::jsonb, $5, FALSE, FALSE, $6)
      ON CONFLICT (code) DO NOTHING
      `,
      ["manufacturer_id", "ID у производителя", "text", null, "product", sortOrder],
    );
    manufacturerIdAttributeEnsured = true;
  }

  await query(
    `
    UPDATE attribute_definitions
    SET
      scope = 'product',
      is_filterable = FALSE,
      is_visible_on_product = FALSE,
      name = 'ID у производителя'
    WHERE code = 'manufacturer_id'
    `,
  );

  if (manufacturerIdProductScopeMigrated) return;

  await query(`
    UPDATE products p
    SET
      attrs = jsonb_set(
        COALESCE(p.attrs, '{}'::jsonb),
        '{manufacturer_id}',
        to_jsonb(v.manufacturer_id::text),
        true
      ),
      updated_at = NOW()
    FROM (
      SELECT DISTINCT ON (pv.product_id)
        pv.product_id,
        TRIM(pv.attrs->>'manufacturer_id') AS manufacturer_id
      FROM product_variants pv
      WHERE TRIM(COALESCE(pv.attrs->>'manufacturer_id', '')) <> ''
      ORDER BY pv.product_id, pv.sort_order ASC, pv.id ASC
    ) v
    WHERE p.id = v.product_id
      AND TRIM(COALESCE(p.attrs->>'manufacturer_id', '')) = ''
  `);

  manufacturerIdProductScopeMigrated = true;
};

/** Legacy duplicate of manufacturer_id («артикул производителя») — not used in code. */
const removeManufacturerSkuAttribute = async () => {
  if (manufacturerSkuAttributeRemoved) return;

  await query(`
    UPDATE products
    SET attrs = attrs - 'manufacturer_sku', updated_at = NOW()
    WHERE attrs ? 'manufacturer_sku'
  `);
  await query(`
    UPDATE product_variants
    SET attrs = attrs - 'manufacturer_sku', updated_at = NOW()
    WHERE attrs ? 'manufacturer_sku'
  `);
  await query(`
    DELETE FROM attribute_definitions
    WHERE code = 'manufacturer_sku'
  `);

  manufacturerSkuAttributeRemoved = true;
};

const CATALOG_PAGE_SLUG_RENAMES = [
  ["entry-doors", "vhodnye-dveri"],
  ["thermal-break-doors", "termo-dveri"],
  ["interior-doors", "dveri-mezhkomnatnyye"],
  ["fittings", "furnitura"],
];

const ensureProductBadgesColumn = async () => {
  if (productBadgesColumnEnsured) return;
  await query(`
    ALTER TABLE products
    ADD COLUMN IF NOT EXISTS badges TEXT[] NOT NULL DEFAULT '{}'::text[]
  `);
  productBadgesColumnEnsured = true;
};

const ensureProductSaleColumns = async () => {
  if (productSaleColumnsEnsured) return;
  await query(`
    ALTER TABLE products
    ADD COLUMN IF NOT EXISTS is_on_sale BOOLEAN NOT NULL DEFAULT FALSE
  `);
  await query(`ALTER TABLE products ADD COLUMN IF NOT EXISTS compare_at_price INTEGER`);
  productSaleColumnsEnsured = true;
};

const ensurePromotionTables = async () => {
  if (promotionTablesEnsured) return;
  await ensureProductSaleColumns();
  await query(`
    CREATE TABLE IF NOT EXISTS promotion_banners (
      id BIGSERIAL PRIMARY KEY,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL DEFAULT '',
      background_image_url TEXT NOT NULL,
      catalog_page_slug TEXT NOT NULL DEFAULT 'all',
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await query(`
    CREATE INDEX IF NOT EXISTS idx_promotion_banners_active_sort
    ON promotion_banners(is_active, sort_order)
  `);
  await query(`ALTER TABLE promotion_banners ADD COLUMN IF NOT EXISTS filter_manufacturer TEXT`);
  await query(`ALTER TABLE promotion_banners ADD COLUMN IF NOT EXISTS filter_collection TEXT`);
  promotionTablesEnsured = true;
};

const ensureProductSlugColumn = async () => {
  if (productSlugColumnEnsured) return;
  await query(`ALTER TABLE products ADD COLUMN IF NOT EXISTS slug TEXT`);
  await query(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_products_slug_unique
    ON products(slug)
    WHERE slug IS NOT NULL AND BTRIM(slug) <> ''
  `);
  await backfillMissingProductSlugs();
  productSlugColumnEnsured = true;
};

const ensureProductSlugRedirectsTable = async () => {
  await query(`
    CREATE TABLE IF NOT EXISTS product_slug_redirects (
      old_slug TEXT PRIMARY KEY,
      product_id BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE
    )
  `);
};

const ensureLatinProductSlugs = async () => {
  await ensureProductSlugColumn();
  await ensureProductSlugRedirectsTable();
  if (!productSlugLatinEnsured) {
    const check = await query(`SELECT id FROM products WHERE slug ~ '[а-яёА-ЯЁ]' LIMIT 1`);
    if (check.rows.length > 0) {
      await rebuildAllProductSlugs();
    }
    productSlugLatinEnsured = true;
  }
  await ensureGlassInProductSlugs();
};

const ensureGlassInProductSlugs = async () => {
  if (productSlugGlassEnsured) return;
  await ensureProductSlugColumn();
  await ensureProductSlugRedirectsTable();
  const rowsRes = await query(`SELECT name, attrs, slug FROM products`);
  const needsRebuild = rowsRes.rows.some((row) =>
    productNeedsGlassInSlug(row.name, row.attrs, row.slug),
  );
  if (needsRebuild) {
    await rebuildAllProductSlugs();
  }
  productSlugGlassEnsured = true;
};

const ensurePortfolioTables = async () => {
  if (portfolioTablesEnsured) return;
  await query(`
    CREATE TABLE IF NOT EXISTS portfolio_projects (
      id BIGSERIAL PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS portfolio_images (
      id BIGSERIAL PRIMARY KEY,
      project_id BIGINT NOT NULL REFERENCES portfolio_projects(id) ON DELETE CASCADE,
      image_url TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      UNIQUE(project_id, image_url)
    )
  `);
  await query(`
    CREATE INDEX IF NOT EXISTS idx_portfolio_images_project_id
    ON portfolio_images(project_id)
  `);
  portfolioTablesEnsured = true;
};

const ensureTestimonialTables = async () => {
  if (testimonialTablesEnsured) return;
  await query(`
    CREATE TABLE IF NOT EXISTS testimonials (
      id BIGSERIAL PRIMARY KEY,
      author_name TEXT NOT NULL,
      body TEXT NOT NULL,
      rating SMALLINT CHECK (rating IS NULL OR (rating >= 1 AND rating <= 5)),
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  testimonialTablesEnsured = true;
};

const ensureHomeFactoryLogoTables = async () => {
  if (homeFactoryLogoTablesEnsured) return;
  await query(`
    CREATE TABLE IF NOT EXISTS home_factory_logos (
      id BIGSERIAL PRIMARY KEY,
      manufacturer_name TEXT NOT NULL UNIQUE,
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_visible BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await query(`
    CREATE INDEX IF NOT EXISTS idx_home_factory_logos_sort
    ON home_factory_logos(is_visible, sort_order, id)
  `);
  homeFactoryLogoTablesEnsured = true;
};

const ensureLeadMeasureNoteColumn = async () => {
  if (leadMeasureNoteEnsured) return;
  await query(`
    ALTER TABLE leads
    ADD COLUMN IF NOT EXISTS measure_note TEXT NOT NULL DEFAULT ''
  `);
  leadMeasureNoteEnsured = true;
};

const ensureLeadInvoiceNumberColumn = async () => {
  if (leadInvoiceNumberEnsured) return;
  await query(`
    ALTER TABLE leads
    ADD COLUMN IF NOT EXISTS invoice_number TEXT NOT NULL DEFAULT ''
  `);
  leadInvoiceNumberEnsured = true;
};

const ensureLeadPurchaseCostColumn = async () => {
  if (leadPurchaseCostEnsured) return;
  await query(`
    ALTER TABLE leads
    ADD COLUMN IF NOT EXISTS purchase_cost INTEGER NOT NULL DEFAULT 0
  `);
  leadPurchaseCostEnsured = true;
};

const ensureLeadItemManufacturerIdColumn = async () => {
  if (leadItemManufacturerIdEnsured) return;
  await query(`
    ALTER TABLE lead_items
    ADD COLUMN IF NOT EXISTS manufacturer_id TEXT NOT NULL DEFAULT ''
  `);
  leadItemManufacturerIdEnsured = true;
};

const ensureLeadTables = async () => {
  if (leadTablesEnsured) {
    await ensureLeadMeasureNoteColumn();
    await ensureLeadInvoiceNumberColumn();
    await ensureLeadPurchaseCostColumn();
    await ensureLeadItemManufacturerIdColumn();
    return;
  }
  await query(`
    CREATE TABLE IF NOT EXISTS leads (
      id BIGSERIAL PRIMARY KEY,
      type TEXT NOT NULL DEFAULT 'admin_order',
      customer_name TEXT NOT NULL,
      address TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL,
      contract_number TEXT NOT NULL DEFAULT '',
      contract_date DATE,
      total_price INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'not_issued',
      manager_notes TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS lead_items (
      id BIGSERIAL PRIMARY KEY,
      lead_id BIGINT NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
      product_id INTEGER,
      name TEXT NOT NULL DEFAULT '',
      sku TEXT NOT NULL DEFAULT '',
      manufacturer_id TEXT NOT NULL DEFAULT '',
      color TEXT NOT NULL DEFAULT '',
      price INTEGER NOT NULL DEFAULT 0,
      quantity INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0
    )
  `);
  await query(`
    CREATE INDEX IF NOT EXISTS idx_leads_created_at
    ON leads(created_at DESC)
  `);
  await query(`
    CREATE INDEX IF NOT EXISTS idx_leads_status
    ON leads(status)
  `);
  await query(`
    CREATE INDEX IF NOT EXISTS idx_lead_items_lead_id
    ON lead_items(lead_id)
  `);
  await query(`
    ALTER TABLE leads
    ADD COLUMN IF NOT EXISTS discount_kind TEXT NOT NULL DEFAULT 'none'
  `);
  await query(`
    ALTER TABLE leads
    ADD COLUMN IF NOT EXISTS discount_value INTEGER NOT NULL DEFAULT 0
  `);
  await query(`
    ALTER TABLE leads
    ADD COLUMN IF NOT EXISTS client_comment TEXT NOT NULL DEFAULT ''
  `);
  await query(`
    ALTER TABLE leads
    ADD COLUMN IF NOT EXISTS source_page TEXT NOT NULL DEFAULT ''
  `);
  await query(`
    CREATE INDEX IF NOT EXISTS idx_leads_type_created_at
    ON leads(type, created_at DESC)
  `);
  await query(`
    ALTER TABLE leads
    ADD COLUMN IF NOT EXISTS delivery_days INTEGER
  `);
  await query(`
    UPDATE leads
    SET status = CASE status
      WHEN 'new' THEN 'not_issued'
      WHEN 'cancelled' THEN 'not_issued'
      WHEN 'in_progress' THEN 'issued'
      WHEN 'done' THEN 'shipped'
      ELSE status
    END
    WHERE status IN ('new', 'cancelled', 'in_progress', 'done')
  `);
  await query(`
    ALTER TABLE leads
    ALTER COLUMN status SET DEFAULT 'not_issued'
  `);
  await query(`
    ALTER TABLE leads
    ADD COLUMN IF NOT EXISTS arrival_date DATE
  `);
  await ensureLeadMeasureNoteColumn();
  await ensureLeadInvoiceNumberColumn();
  await ensureLeadPurchaseCostColumn();
  await ensureLeadItemManufacturerIdColumn();
  leadTablesEnsured = true;
};

const saleSettingsRepository = require("../repositories/saleSettingsRepository");

let saleSettingsTableEnsured = false;
const ensureSaleSettingsTable = async () => {
  if (saleSettingsTableEnsured) return;
  await saleSettingsRepository.ensureSaleSettingsTable();
  saleSettingsTableEnsured = true;
};

const ensureServicesTables = async () => {
  if (servicesTablesEnsured) return;
  await query(`
    CREATE TABLE IF NOT EXISTS service_sections (
      id BIGSERIAL PRIMARY KEY,
      title TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS service_rows (
      id BIGSERIAL PRIMARY KEY,
      section_id BIGINT NOT NULL REFERENCES service_sections(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      price TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0
    )
  `);
  await query(`
    CREATE INDEX IF NOT EXISTS idx_service_rows_section_id
    ON service_rows(section_id)
  `);
  servicesTablesEnsured = true;
};

const ensureSeoColumns = async () => {
  if (seoColumnsEnsured) return;
  await query(`ALTER TABLE catalog_pages ADD COLUMN IF NOT EXISTS seo_title TEXT`);
  await query(`ALTER TABLE catalog_pages ADD COLUMN IF NOT EXISTS seo_description TEXT`);
  await query(`ALTER TABLE products ADD COLUMN IF NOT EXISTS seo_title TEXT`);
  await query(`ALTER TABLE products ADD COLUMN IF NOT EXISTS seo_description TEXT`);
  seoColumnsEnsured = true;
};

const ensureCatalogPageGridColumns = async () => {
  if (catalogPageGridColumnsEnsured) return;
  await query(`
    ALTER TABLE catalog_pages
    ADD COLUMN IF NOT EXISTS cards_per_row INTEGER
  `);
  await query(`
    ALTER TABLE catalog_pages
    ADD COLUMN IF NOT EXISTS grid_rows INTEGER
  `);
  await query(`
    UPDATE catalog_pages
    SET
      cards_per_row = CASE WHEN slug = 'furnitura' THEN 6 ELSE 4 END,
      grid_rows = CASE WHEN slug = 'furnitura' THEN 4 ELSE 5 END
    WHERE cards_per_row IS NULL OR grid_rows IS NULL
  `);
  await query(`
    ALTER TABLE catalog_pages
    ALTER COLUMN cards_per_row SET DEFAULT 4,
    ALTER COLUMN cards_per_row SET NOT NULL
  `);
  await query(`
    ALTER TABLE catalog_pages
    ALTER COLUMN grid_rows SET DEFAULT 5,
    ALTER COLUMN grid_rows SET NOT NULL
  `);
  catalogPageGridColumnsEnsured = true;
};

const ensureCatalogPageCardImageHeightColumn = async () => {
  if (catalogPageCardImageHeightEnsured) return;
  await query(`
    ALTER TABLE catalog_pages
    ADD COLUMN IF NOT EXISTS card_image_height TEXT
  `);
  await query(`
    UPDATE catalog_pages
    SET card_image_height = CASE WHEN slug = 'furnitura' THEN 'compact' ELSE 'default' END
    WHERE card_image_height IS NULL
  `);
  await query(`
    ALTER TABLE catalog_pages
    ALTER COLUMN card_image_height SET DEFAULT 'default'
  `);
  await query(`
    ALTER TABLE catalog_pages
    ALTER COLUMN card_image_height SET NOT NULL
  `);
  catalogPageCardImageHeightEnsured = true;
};

const ensureCatalogPageFilterDefaultsColumn = async () => {
  if (catalogPageFilterDefaultsEnsured) return;
  await ensureSeoColumns();
  await ensureCatalogPageGridColumns();
  await ensureCatalogPageCardImageHeightColumn();
  await query(`
    ALTER TABLE catalog_pages
    ADD COLUMN IF NOT EXISTS collapsed_filter_sections TEXT[]
  `);
  catalogPageFilterDefaultsEnsured = true;
};

const ensureCatalogPageSlugRenames = async () => {
  if (catalogPageSlugRenamesEnsured) return;
  for (const [oldSlug, newSlug] of CATALOG_PAGE_SLUG_RENAMES) {
    await query(`UPDATE catalog_pages SET slug = $1 WHERE slug = $2`, [newSlug, oldSlug]);
    await query(
      `UPDATE promotion_banners SET catalog_page_slug = $1 WHERE catalog_page_slug = $2`,
      [newSlug, oldSlug],
    );
  }
  catalogPageSlugRenamesEnsured = true;
};

const ensureFactoryStorefrontTables = async () => {
  if (factoryStorefrontTablesEnsured) return;
  await query(`
    CREATE TABLE IF NOT EXISTS factory_cards (
      id BIGSERIAL PRIMARY KEY,
      section_id TEXT NOT NULL,
      manufacturer_name TEXT NOT NULL,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      image_url TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(section_id, manufacturer_name)
    )
  `);
  await query(`
    CREATE INDEX IF NOT EXISTS idx_factory_cards_section_sort
    ON factory_cards(section_id, sort_order, id)
  `);
  await query(`
    ALTER TABLE factory_cards
    ADD COLUMN IF NOT EXISTS logo_url TEXT
  `);
  await query(`
    ALTER TABLE factory_cards
    ADD COLUMN IF NOT EXISTS badge_label TEXT
  `);
  await query(`
    ALTER TABLE factory_cards
    ADD COLUMN IF NOT EXISTS link_target TEXT NOT NULL DEFAULT 'collections'
  `);
  await query(`
    ALTER TABLE factory_cards
    ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT ''
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS collection_cards (
      id BIGSERIAL PRIMARY KEY,
      section_id TEXT NOT NULL,
      manufacturer_name TEXT NOT NULL,
      collection_name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT 'описание',
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      image_url TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(section_id, manufacturer_name, collection_name)
    )
  `);
  await query(`
    ALTER TABLE collection_cards
    ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT 'описание'
  `);
  await query(`
    UPDATE collection_cards
    SET description = 'описание'
    WHERE description IS NULL OR BTRIM(description) = ''
  `);
  await query(`
    CREATE INDEX IF NOT EXISTS idx_collection_cards_scope_sort
    ON collection_cards(section_id, manufacturer_name, sort_order, id)
  `);
  factoryStorefrontTablesEnsured = true;
};

const ensureDoorFinishTables = async () => {
  if (doorFinishTablesEnsured) return;
  await query(`
    CREATE TABLE IF NOT EXISTS door_finishes (
      id BIGSERIAL PRIMARY KEY,
      manufacturer_name TEXT NOT NULL,
      group_key TEXT NOT NULL DEFAULT 'other',
      name TEXT NOT NULL,
      image_url TEXT NOT NULL DEFAULT '',
      price_delta INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(manufacturer_name, name)
    )
  `);
  await query(`
    CREATE INDEX IF NOT EXISTS idx_door_finishes_manufacturer_active_sort
    ON door_finishes(manufacturer_name, is_active, sort_order, id)
  `);
  doorFinishTablesEnsured = true;
};

const ensureDoorOptionModuleTables = async () => {
  if (doorOptionModuleTablesEnsured) return;
  await query(`
    CREATE TABLE IF NOT EXISTS door_hardware_services (
      id BIGSERIAL PRIMARY KEY,
      manufacturer_name TEXT NOT NULL,
      code TEXT NOT NULL,
      name TEXT NOT NULL,
      price INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(manufacturer_name, code)
    )
  `);
  await query(`
    CREATE INDEX IF NOT EXISTS idx_door_hardware_services_manufacturer_active_sort
    ON door_hardware_services(manufacturer_name, is_active, sort_order, id)
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS door_glass_options (
      id BIGSERIAL PRIMARY KEY,
      manufacturer_name TEXT NOT NULL,
      parent_sku TEXT NOT NULL,
      glass_name TEXT NOT NULL,
      price_delta INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(manufacturer_name, parent_sku, glass_name)
    )
  `);
  await query(`
    CREATE INDEX IF NOT EXISTS idx_door_glass_options_parent_sku
    ON door_glass_options(manufacturer_name, parent_sku, is_active, sort_order, id)
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS door_manufacturer_modules (
      manufacturer_name TEXT PRIMARY KEY,
      finish_picker_enabled BOOLEAN NOT NULL DEFAULT TRUE,
      hardware_services_enabled BOOLEAN NOT NULL DEFAULT FALSE,
      glass_options_enabled BOOLEAN NOT NULL DEFAULT FALSE,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await query(`
    INSERT INTO door_manufacturer_modules(
      manufacturer_name,
      finish_picker_enabled,
      hardware_services_enabled,
      glass_options_enabled
    )
    VALUES ('Аэлита', TRUE, FALSE, FALSE)
    ON CONFLICT (manufacturer_name) DO NOTHING
  `);
  doorOptionModuleTablesEnsured = true;
};

const ensureHomeProductSectionTables = async () => {
  if (homeProductSectionTablesEnsured) return;
  await query(`
    CREATE TABLE IF NOT EXISTS home_product_sections (
      id BIGSERIAL PRIMARY KEY,
      title TEXT NOT NULL,
      catalog_page_slug TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      product_limit INTEGER NOT NULL DEFAULT 8,
      filters JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await query(`
    CREATE INDEX IF NOT EXISTS idx_home_product_sections_active_sort
    ON home_product_sections(is_active, sort_order, id)
  `);
  homeProductSectionTablesEnsured = true;
};

const ensureDoorOfWeekTables = async () => {
  if (doorOfWeekTablesEnsured) return;
  if (!doorOfWeekTablesEnsurePromise) {
    doorOfWeekTablesEnsurePromise = (async () => {
      await query(`
        CREATE TABLE IF NOT EXISTS door_of_week_settings (
          id SMALLINT PRIMARY KEY,
          is_enabled BOOLEAN NOT NULL DEFAULT FALSE,
          discount_percent INTEGER NOT NULL DEFAULT 10,
          title TEXT NOT NULL DEFAULT 'Дверь недели',
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);
      await query(`
        CREATE TABLE IF NOT EXISTS door_of_week_products (
          id BIGSERIAL PRIMARY KEY,
          slot SMALLINT NOT NULL DEFAULT 1,
          product_id BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
          sort_order INTEGER NOT NULL DEFAULT 0,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);
      await query(`
        ALTER TABLE door_of_week_settings
        DROP CONSTRAINT IF EXISTS door_of_week_settings_id_check
      `);
      await query(`
        DO $$ BEGIN
          ALTER TABLE door_of_week_settings
          ADD CONSTRAINT door_of_week_settings_id_check
          CHECK (id IN (1, 2));
        EXCEPTION
          WHEN duplicate_object THEN NULL;
        END $$;
      `);
      await query(`
        ALTER TABLE door_of_week_products
        ADD COLUMN IF NOT EXISTS slot SMALLINT NOT NULL DEFAULT 1
      `);
      await query(`
        ALTER TABLE door_of_week_products
        DROP CONSTRAINT IF EXISTS door_of_week_products_product_id_key
      `);
      await query(`
        DO $$ BEGIN
          ALTER TABLE door_of_week_products
          ADD CONSTRAINT door_of_week_products_slot_check
          CHECK (slot IN (1, 2));
        EXCEPTION
          WHEN duplicate_object THEN NULL;
        END $$;
      `);
      await query(`
        CREATE UNIQUE INDEX IF NOT EXISTS idx_door_of_week_products_slot_product
        ON door_of_week_products(slot, product_id)
      `);
      await query(`
        CREATE INDEX IF NOT EXISTS idx_door_of_week_products_sort
        ON door_of_week_products(slot, sort_order, id)
      `);
      await query(`
        INSERT INTO door_of_week_settings (id, is_enabled, discount_percent, title)
        VALUES (1, FALSE, 10, 'Дверь недели')
        ON CONFLICT (id) DO NOTHING
      `);
      await query(`
        INSERT INTO door_of_week_settings (id, is_enabled, discount_percent, title)
        VALUES (2, FALSE, 10, 'Дверь недели')
        ON CONFLICT (id) DO NOTHING
      `);
      doorOfWeekTablesEnsured = true;
    })().catch((error) => {
      doorOfWeekTablesEnsurePromise = null;
      throw error;
    });
  }
  await doorOfWeekTablesEnsurePromise;
};

const ensureHomeInStockTables = async () => {
  if (homeInStockTablesEnsured) return;
  if (!homeInStockTablesEnsurePromise) {
    homeInStockTablesEnsurePromise = (async () => {
      await query(`
        CREATE TABLE IF NOT EXISTS home_in_stock_settings (
          section_code TEXT PRIMARY KEY,
          is_enabled BOOLEAN NOT NULL DEFAULT FALSE,
          product_limit INTEGER NOT NULL DEFAULT 4,
          title TEXT NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          CONSTRAINT home_in_stock_settings_section_check
            CHECK (section_code IN ('entry', 'interior')),
          CONSTRAINT home_in_stock_settings_limit_check
            CHECK (product_limit >= 1 AND product_limit <= 48)
        )
      `);
      await query(`
        CREATE TABLE IF NOT EXISTS home_in_stock_products (
          id BIGSERIAL PRIMARY KEY,
          section_code TEXT NOT NULL,
          product_id BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
          sort_order INTEGER NOT NULL DEFAULT 0,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          CONSTRAINT home_in_stock_products_section_check
            CHECK (section_code IN ('entry', 'interior'))
        )
      `);
      await query(`
        CREATE UNIQUE INDEX IF NOT EXISTS idx_home_in_stock_products_section_product
        ON home_in_stock_products(section_code, product_id)
      `);
      await query(`
        CREATE INDEX IF NOT EXISTS idx_home_in_stock_products_sort
        ON home_in_stock_products(section_code, sort_order, id)
      `);
      await query(`
        INSERT INTO home_in_stock_settings (section_code, is_enabled, product_limit, title)
        VALUES ('entry', FALSE, 4, 'Входные двери в наличии')
        ON CONFLICT (section_code) DO NOTHING
      `);
      await query(`
        INSERT INTO home_in_stock_settings (section_code, is_enabled, product_limit, title)
        VALUES ('interior', FALSE, 4, 'Межкомнатные двери в наличии')
        ON CONFLICT (section_code) DO NOTHING
      `);
      homeInStockTablesEnsured = true;
    })().catch((error) => {
      homeInStockTablesEnsurePromise = null;
      throw error;
    });
  }
  await homeInStockTablesEnsurePromise;
};

const ensureVkSyncTables = async () => {
  if (vkSyncTablesEnsured) return;
  if (!vkSyncTablesEnsurePromise) {
    vkSyncTablesEnsurePromise = (async () => {
      await query(`
        CREATE TABLE IF NOT EXISTS vk_album_mappings (
          id BIGSERIAL PRIMARY KEY,
          scope_key TEXT NOT NULL UNIQUE,
          title TEXT NOT NULL,
          vk_album_id BIGINT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);
      await query(`
        CREATE TABLE IF NOT EXISTS vk_product_sync (
          product_id BIGINT PRIMARY KEY REFERENCES products(id) ON DELETE CASCADE,
          vk_item_id BIGINT,
          vk_album_id BIGINT,
          vk_photo_id BIGINT,
          payload_hash TEXT,
          status TEXT NOT NULL DEFAULT 'pending',
          last_error TEXT,
          synced_at TIMESTAMPTZ,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);
      await query(`
        CREATE INDEX IF NOT EXISTS idx_vk_product_sync_status
        ON vk_product_sync(status, updated_at DESC)
      `);
      await query(`
        CREATE TABLE IF NOT EXISTS vk_sync_runs (
          id BIGSERIAL PRIMARY KEY,
          operation_id UUID NOT NULL UNIQUE,
          scope TEXT NOT NULL DEFAULT 'filtered',
          dry_run BOOLEAN NOT NULL DEFAULT FALSE,
          filters JSONB NOT NULL DEFAULT '{}'::jsonb,
          total INTEGER NOT NULL DEFAULT 0,
          exportable INTEGER NOT NULL DEFAULT 0,
          created_count INTEGER NOT NULL DEFAULT 0,
          updated_count INTEGER NOT NULL DEFAULT 0,
          skipped_unchanged INTEGER NOT NULL DEFAULT 0,
          skipped_inactive INTEGER NOT NULL DEFAULT 0,
          skipped_no_image INTEGER NOT NULL DEFAULT 0,
          failed_count INTEGER NOT NULL DEFAULT 0,
          status TEXT NOT NULL DEFAULT 'running',
          errors JSONB NOT NULL DEFAULT '[]'::jsonb,
          started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          finished_at TIMESTAMPTZ
        )
      `);
      await query(`
        CREATE INDEX IF NOT EXISTS idx_vk_sync_runs_started_at
        ON vk_sync_runs(started_at DESC)
      `);
      await query(`
        ALTER TABLE vk_sync_runs
        ADD COLUMN IF NOT EXISTS processed_count INTEGER NOT NULL DEFAULT 0
      `);
      await query(`
        ALTER TABLE vk_album_mappings
        ADD COLUMN IF NOT EXISTS cover_hash TEXT
      `);
      vkSyncTablesEnsured = true;
    })().catch((error) => {
      vkSyncTablesEnsurePromise = null;
      throw error;
    });
  }
  await vkSyncTablesEnsurePromise;
};

const ensureExhibitionDoorTables = async () => {
  if (exhibitionDoorTablesEnsured) return;
  await query(`
    CREATE TABLE IF NOT EXISTS exhibition_doors (
      id BIGSERIAL PRIMARY KEY,
      category_type TEXT NOT NULL CHECK (category_type IN ('entry', 'interior')),
      product_id BIGINT REFERENCES products(id) ON DELETE SET NULL,
      product_name TEXT NOT NULL,
      product_sku TEXT NOT NULL DEFAULT '',
      coating_color TEXT NOT NULL DEFAULT '',
      coating_type TEXT NOT NULL DEFAULT '',
      manufacturer_name TEXT NOT NULL DEFAULT '',
      accessories JSONB NOT NULL DEFAULT '[]'::jsonb,
      price INTEGER,
      kit_price INTEGER,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await query(`
    CREATE INDEX IF NOT EXISTS idx_exhibition_doors_category_sort
    ON exhibition_doors(category_type, sort_order, id)
  `);
  await query(`
    CREATE INDEX IF NOT EXISTS idx_exhibition_doors_manufacturer
    ON exhibition_doors(manufacturer_name)
  `);
  exhibitionDoorTablesEnsured = true;
};

let armaPhotoTagTablesEnsured = false;

const ensureArmaPhotoTagTables = async () => {
  if (armaPhotoTagTablesEnsured) return;
  await query(`
    CREATE TABLE IF NOT EXISTS arma_photo_tag_categories (
      id BIGSERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await query(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_arma_photo_tag_categories_name_lower
    ON arma_photo_tag_categories (LOWER(name))
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS arma_photo_tags (
      id BIGSERIAL PRIMARY KEY,
      category_id BIGINT NOT NULL REFERENCES arma_photo_tag_categories(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await query(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_arma_photo_tags_category_name_lower
    ON arma_photo_tags (category_id, LOWER(name))
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS arma_photo_tag_links (
      photo_id TEXT NOT NULL,
      tag_id BIGINT NOT NULL REFERENCES arma_photo_tags(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (photo_id, tag_id)
    )
  `);
  await query(`
    CREATE INDEX IF NOT EXISTS idx_arma_photo_tag_links_tag
    ON arma_photo_tag_links (tag_id)
  `);

  const existing = await query(`SELECT COUNT(*)::int AS count FROM arma_photo_tag_categories`);
  if (Number(existing.rows[0]?.count || 0) === 0) {
    const seeded = await query(
      `
      INSERT INTO arma_photo_tag_categories (name, sort_order)
      VALUES ('Цвет', 10), ('Остекление', 20), ('Количество створок', 30)
      RETURNING id, name
      `,
    );
    const idByName = Object.fromEntries(seeded.rows.map((row) => [row.name, Number(row.id)]));
    await query(
      `
      INSERT INTO arma_photo_tags (category_id, name, sort_order)
      VALUES
        ($1, 'черный', 10),
        ($2, 'со стеклопакетом', 10),
        ($3, 'двухстворчатая', 10)
      `,
      [idByName["Цвет"], idByName["Остекление"], idByName["Количество створок"]],
    );
  }

  armaPhotoTagTablesEnsured = true;
};

const ensureDoorFactoryFittingBrandTables = async () => {
  if (doorFactoryFittingBrandTablesEnsured) return;
  await query(`
    CREATE TABLE IF NOT EXISTS door_factory_fitting_brands (
      door_manufacturer_name TEXT PRIMARY KEY,
      fittings_manufacturer_name TEXT NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  doorFactoryFittingBrandTablesEnsured = true;
};

let fittingsCatalogTaxonomyEnsured = false;

const FITTINGS_SUBCATEGORIES = [
  { name: "Ручки", slug: "ручки", sortOrder: 10 },
  { name: "Защелки", slug: "защелки", sortOrder: 20 },
  { name: "Фиксаторы", slug: "фиксаторы", sortOrder: 30 },
  { name: "Петли", slug: "петли", sortOrder: 40 },
  { name: "Ограничители", slug: "ограничители", sortOrder: 50 },
  { name: "Шпингалеты", slug: "шпингалеты", sortOrder: 60 },
];

const FITTINGS_PRODUCT_ATTRIBUTES = [
  {
    code: "ottenok",
    name: "Оттенок",
    type: "text",
    scope: "product",
    isFilterable: true,
    isVisibleOnProduct: true,
  },
  {
    code: "handle_color_code",
    name: "Код цвета фурнитуры",
    type: "text",
    scope: "product",
    isFilterable: false,
    isVisibleOnProduct: false,
  },
  {
    code: "color_article",
    name: "Артикул цвета фурнитуры",
    type: "text",
    scope: "product",
    isFilterable: false,
    isVisibleOnProduct: true,
  },
  {
    code: "rosette",
    name: "Розетка",
    type: "text",
    scope: "product",
    isFilterable: false,
    isVisibleOnProduct: true,
  },
  {
    code: "LOCK_TYPE",
    name: "LOCK_TYPE",
    type: "text",
    scope: "product",
    isFilterable: false,
    isVisibleOnProduct: true,
  },
  {
    code: "HINGE_TYPE",
    name: "HINGE_TYPE",
    type: "text",
    scope: "product",
    isFilterable: false,
    isVisibleOnProduct: true,
  },
];

/** Fittings subcategories (slug «ручки»…) + attrs for related-fittings matching. */
const ensureFittingsCatalogTaxonomy = async () => {
  if (fittingsCatalogTaxonomyEnsured) return;

  const rootRes = await query(
    `
    SELECT id FROM categories
    WHERE parent_id IS NULL AND slug = 'fittings'
    LIMIT 1
    `,
  );
  const fittingsRootId = Number(rootRes.rows[0]?.id);
  if (!fittingsRootId) {
    fittingsCatalogTaxonomyEnsured = true;
    return;
  }

  await query(
    `
    UPDATE categories
    SET slug = 'ручки'
    WHERE parent_id = $1 AND LOWER(name) = LOWER('Ручки') AND slug = 'handles'
    `,
    [fittingsRootId],
  );

  for (const sub of FITTINGS_SUBCATEGORIES) {
    await query(
      `
      INSERT INTO categories(parent_id, name, slug, sort_order)
      VALUES ($1, $2, $3, $4)
      ON CONFLICT (parent_id, name) DO UPDATE
      SET slug = EXCLUDED.slug, sort_order = EXCLUDED.sort_order
      `,
      [fittingsRootId, sub.name, sub.slug, sub.sortOrder],
    );
  }

  const maxOrderRes = await query(
    `SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM attribute_definitions`,
  );
  let sortOrder = Number(maxOrderRes.rows[0]?.max_order || 0);

  for (const attr of FITTINGS_PRODUCT_ATTRIBUTES) {
    sortOrder += 10;
    await query(
      `
      INSERT INTO attribute_definitions(
        code, name, type, unit, options, scope, is_filterable, is_visible_on_product, sort_order
      )
      VALUES ($1, $2, $3, NULL, '[]'::jsonb, $4, $5, $6, $7)
      ON CONFLICT (code) DO UPDATE
      SET
        name = EXCLUDED.name,
        scope = EXCLUDED.scope,
        is_filterable = EXCLUDED.is_filterable,
        is_visible_on_product = EXCLUDED.is_visible_on_product
      `,
      [
        attr.code,
        attr.name,
        attr.type,
        attr.scope,
        attr.isFilterable,
        attr.isVisibleOnProduct,
        sortOrder,
      ],
    );
  }

  fittingsCatalogTaxonomyEnsured = true;
};

const ARCHIE_FITTINGS_MANUFACTURER = "Archie";

/** Door factories → Archie (only rows missing in door_factory_fitting_brands). */
const ensureArchieDoorFactoryFittingBrandDefaults = async () => {
  await ensureDoorFactoryFittingBrandTables();
  const doorFactories = [
    "Аэлита",
    "Браво",
    "Двери Регионов",
    "Убертюре",
    "Профиль Дорс",
    "Профильдорс",
  ];
  for (const doorManufacturerName of doorFactories) {
    await query(
      `
      INSERT INTO door_factory_fitting_brands(door_manufacturer_name, fittings_manufacturer_name)
      SELECT $1, $2
      WHERE NOT EXISTS (
        SELECT 1 FROM door_factory_fitting_brands
        WHERE LOWER(TRIM(door_manufacturer_name)) = LOWER(TRIM($1))
      )
      `,
      [doorManufacturerName, ARCHIE_FITTINGS_MANUFACTURER],
    );
  }
};

const addCheckConstraintIfMissing = async (tableName, constraintName, checkSql) => {
  await query(
    `
    DO $$ BEGIN
      ALTER TABLE ${tableName}
      ADD CONSTRAINT ${constraintName}
      CHECK (${checkSql});
    EXCEPTION
      WHEN duplicate_object THEN NULL;
    END $$;
    `,
  );
};

const ensureInteriorInstallSpecificationColumn = async () => {
  if (interiorInstallSpecificationEnsured) return;
  await query(`
    ALTER TABLE interior_installations
    ADD COLUMN IF NOT EXISTS specification TEXT NOT NULL DEFAULT ''
  `);
  await query(`
    UPDATE interior_installations
    SET specification = doors_summary, doors_summary = ''
    WHERE specification = '' AND doors_summary <> ''
  `);
  interiorInstallSpecificationEnsured = true;
};

const ensureInteriorInstallTables = async () => {
  if (interiorInstallTablesEnsured) {
    await ensureInteriorInstallSpecificationColumn();
    return;
  }
  if (!interiorInstallTablesEnsurePromise) {
    interiorInstallTablesEnsurePromise = (async () => {
      await ensureLeadTables();
      await query(`
    CREATE TABLE IF NOT EXISTS installation_brigades (
      id BIGSERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      color TEXT NOT NULL DEFAULT '#2563eb',
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
      await query(`
    CREATE TABLE IF NOT EXISTS interior_installations (
      id BIGSERIAL PRIMARY KEY,
      install_date DATE NOT NULL,
      lead_id BIGINT REFERENCES leads(id) ON DELETE SET NULL,
      order_number TEXT NOT NULL DEFAULT '',
      doors_summary TEXT NOT NULL DEFAULT '',
      brigade_id BIGINT REFERENCES installation_brigades(id) ON DELETE RESTRICT,
      kind TEXT NOT NULL DEFAULT 'install',
      doors_on_site BOOLEAN NOT NULL DEFAULT FALSE,
      customer_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      address TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      install_end_date DATE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
      await query(`
    ALTER TABLE interior_installations
    ADD COLUMN IF NOT EXISTS notes TEXT NOT NULL DEFAULT ''
  `);
      await query(`
    ALTER TABLE interior_installations
    ADD COLUMN IF NOT EXISTS install_end_date DATE
  `);
      await query(`
    UPDATE interior_installations
    SET install_end_date = install_date
    WHERE install_end_date IS NULL
  `);
      await query(`
    ALTER TABLE interior_installations
    ALTER COLUMN install_end_date SET NOT NULL
  `);
      await query(`
    ALTER TABLE interior_installations
    ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'install'
  `);
      await query(`
    ALTER TABLE interior_installations
    ALTER COLUMN brigade_id DROP NOT NULL
  `);
      await addCheckConstraintIfMissing(
        "interior_installations",
        "interior_installations_kind_check",
        "kind IN ('install', 'delivery')",
      );
      await addCheckConstraintIfMissing(
        "interior_installations",
        "interior_installations_kind_brigade_chk",
        "(kind = 'install' AND brigade_id IS NOT NULL) OR (kind = 'delivery' AND brigade_id IS NULL)",
      );
      await query(`
    CREATE INDEX IF NOT EXISTS idx_interior_installations_date
    ON interior_installations(install_date, id)
  `);
      await query(`
    CREATE INDEX IF NOT EXISTS idx_interior_installations_brigade
    ON interior_installations(brigade_id, install_date)
  `);
      await ensureInteriorInstallSpecificationColumn();
      interiorInstallTablesEnsured = true;
    })().catch((error) => {
      interiorInstallTablesEnsurePromise = null;
      throw error;
    });
  }
  await interiorInstallTablesEnsurePromise;
};

const ensureConfiguratorTables = async () => {
  if (configuratorTablesEnsured) return;
  if (!configuratorTablesEnsurePromise) {
    configuratorTablesEnsurePromise = (async () => {
      await query(`
        CREATE TABLE IF NOT EXISTS configurator_models (
          id BIGSERIAL PRIMARY KEY,
          source_id BIGINT NOT NULL UNIQUE,
          name TEXT NOT NULL,
          type TEXT NOT NULL,
          classification TEXT,
          image_url TEXT NOT NULL DEFAULT '',
          has_primary_film_color BOOLEAN NOT NULL DEFAULT FALSE,
          has_secondary_film_color BOOLEAN NOT NULL DEFAULT FALSE,
          has_casing_film_color BOOLEAN NOT NULL DEFAULT FALSE,
          has_primary_paint BOOLEAN NOT NULL DEFAULT FALSE,
          has_secondary_paint BOOLEAN NOT NULL DEFAULT FALSE,
          has_casing_paint BOOLEAN NOT NULL DEFAULT FALSE,
          default_primary_film_color_id BIGINT,
          default_secondary_film_color_id BIGINT,
          default_casing_film_color_id BIGINT,
          default_primary_paint_id BIGINT,
          default_secondary_paint_id BIGINT,
          default_casing_paint_id BIGINT,
          film_color_source TEXT,
          paint_color_source TEXT,
          peephole_position TEXT,
          markup_abs INTEGER NOT NULL DEFAULT 0,
          sort_order INTEGER NOT NULL DEFAULT 0,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          CONSTRAINT configurator_models_type_check CHECK (type IN ('exterior', 'interior'))
        )
      `);
      await query(`
        CREATE INDEX IF NOT EXISTS idx_configurator_models_type
        ON configurator_models(type, sort_order, id)
      `);
      await query(`
        CREATE TABLE IF NOT EXISTS configurator_nomenclature (
          id BIGSERIAL PRIMARY KEY,
          source_id BIGINT NOT NULL,
          kind TEXT NOT NULL,
          name TEXT NOT NULL,
          image_url TEXT NOT NULL DEFAULT '',
          base_price INTEGER NOT NULL DEFAULT 0,
          unit TEXT,
          properties JSONB NOT NULL DEFAULT '{}'::jsonb,
          sort_order INTEGER NOT NULL DEFAULT 0,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          UNIQUE (kind, source_id)
        )
      `);
      await query(`
        CREATE INDEX IF NOT EXISTS idx_configurator_nomenclature_kind
        ON configurator_nomenclature(kind, sort_order, id)
      `);
      await query(`
        CREATE TABLE IF NOT EXISTS configurator_furniture (
          id BIGSERIAL PRIMARY KEY,
          source_id BIGINT NOT NULL UNIQUE,
          title TEXT NOT NULL,
          type TEXT NOT NULL,
          shape TEXT NOT NULL DEFAULT '',
          color TEXT NOT NULL DEFAULT '',
          preview_url TEXT NOT NULL DEFAULT '',
          interior_preview_url TEXT NOT NULL DEFAULT '',
          overlays JSONB NOT NULL DEFAULT '{}'::jsonb,
          handle_id BIGINT,
          primary_cylindrical_lock_id BIGINT,
          primary_lever_lock_id BIGINT,
          secondary_cylindrical_lock_id BIGINT,
          secondary_lever_lock_id BIGINT,
          peephole_id BIGINT,
          night_latch_id BIGINT,
          cylinder_rod_id BIGINT,
          sort_order INTEGER NOT NULL DEFAULT 0,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);
      await query(`
        CREATE INDEX IF NOT EXISTS idx_configurator_furniture_filters
        ON configurator_furniture(type, color, shape, sort_order, id)
      `);
      await query(`
        CREATE TABLE IF NOT EXISTS configurator_price_options (
          code TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          delta INTEGER NOT NULL DEFAULT 0,
          category TEXT NOT NULL DEFAULT '',
          comment TEXT NOT NULL DEFAULT ''
        )
      `);
      configuratorTablesEnsured = true;
    })().catch((error) => {
      configuratorTablesEnsurePromise = null;
      throw error;
    });
  }
  await configuratorTablesEnsurePromise;
};

let vkDescriptionTemplatesEnsured = false;
let vkDescriptionTemplatesEnsurePromise = null;

const ensureVkDescriptionTemplates = async () => {
  if (vkDescriptionTemplatesEnsured) return;
  if (!vkDescriptionTemplatesEnsurePromise) {
    vkDescriptionTemplatesEnsurePromise = (async () => {
      await query(`
        CREATE TABLE IF NOT EXISTS vk_description_templates (
          id BIGSERIAL PRIMARY KEY,
          name TEXT NOT NULL,
          sort_order INTEGER NOT NULL DEFAULT 0,
          is_active BOOLEAN NOT NULL DEFAULT TRUE,
          is_default BOOLEAN NOT NULL DEFAULT FALSE,
          match_rules JSONB NOT NULL DEFAULT '{}'::jsonb,
          blocks JSONB NOT NULL DEFAULT '[]'::jsonb,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);
      await query(`
        CREATE INDEX IF NOT EXISTS idx_vk_description_templates_sort
        ON vk_description_templates(sort_order ASC, id ASC)
      `);
      vkDescriptionTemplatesEnsured = true;
    })().catch((error) => {
      vkDescriptionTemplatesEnsurePromise = null;
      throw error;
    });
  }
  await vkDescriptionTemplatesEnsurePromise;
};

module.exports = {
  CATALOG_PAGE_SLUG_RENAMES,
  ensureProductBadgesColumn,
  ensureProductSaleColumns,
  ensureProductMergedImageUrlColumn,
  ensureProductFlagColumns,
  ensureProductSlugColumn,
  ensureLatinProductSlugs,
  ensurePortfolioTables,
  ensurePromotionTables,
  ensureLeadTables,
  ensureSaleSettingsTable,
  ensureServicesTables,
  ensureSeoColumns,
  ensureCatalogPageGridColumns,
  ensureCatalogPageCardImageHeightColumn,
  ensureCatalogPageFilterDefaultsColumn,
  ensureCatalogPageSlugRenames,
  ensureFactoryStorefrontTables,
  ensureDoorFinishTables,
  ensureDoorOptionModuleTables,
  ensureHomeProductSectionTables,
  ensureDoorOfWeekTables,
  ensureHomeInStockTables,
  ensureTestimonialTables,
  ensureHomeFactoryLogoTables,
  ensureVkSyncTables,
  ensureVkDescriptionTemplates,
  ensureExhibitionDoorTables,
  ensureArmaPhotoTagTables,
  ensureManufacturerIdAttribute,
  removeManufacturerSkuAttribute,
  ensureDoorFactoryFittingBrandTables,
  ensureFittingsCatalogTaxonomy,
  ensureArchieDoorFactoryFittingBrandDefaults,
  ensureInteriorInstallTables,
  ensureConfiguratorTables,
};
