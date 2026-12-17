#!/usr/bin/env node
/**
 * Related-fittings audit summary for Archie handles only.
 */
require("dotenv").config();

const fs = require("fs");
const path = require("path");
const { query } = require("../src/lib/server/db/postgres");
const attributeRepository = require("../src/lib/server/repositories/attributeRepository");
const { loadRelatedFittingsForHandle } = require("../src/lib/server/domain/fittingsRelated");
const { MANUFACTURER } = require("../src/lib/server/domain/archieFittingsImport");

const SLOT_GROUPS = [
  "magnetic_latch",
  "fixator",
  "flush_hinge",
  "butterfly_hinge",
  "limiter",
  "shootbolt",
];

async function main() {
  const res = await query(
    `
    SELECT p.id, p.name, p.sku, p.attrs
    FROM products p
    JOIN categories c ON c.id = p.category_id
    LEFT JOIN categories parent ON parent.id = c.parent_id
    WHERE p.is_active = TRUE
      AND COALESCE(parent.slug, '') = 'fittings'
      AND c.slug = 'ручки'
      AND LOWER(TRIM(p.attrs->>'manufacturer')) = LOWER($1)
    ORDER BY p.name ASC, p.id ASC
    `,
    [MANUFACTURER],
  );

  const attrDefs = await attributeRepository.listAttributes();
  const counts = Object.fromEntries(SLOT_GROUPS.map((group) => [group, 0]));
  const rows = [];

  for (const handle of res.rows) {
    const related = await loadRelatedFittingsForHandle({
      productId: Number(handle.id),
      productAttrs: handle.attrs || {},
      taxonomy: { categorySlug: "fittings", subcategorySlug: "ручки" },
      attrDefs,
    });
    const items = Array.isArray(related?.items) ? related.items : [];
    const byGroup = new Map(items.map((item) => [item.group, item.name]));
    for (const group of SLOT_GROUPS) {
      if (byGroup.get(group)) counts[group] += 1;
    }
    rows.push({
      handle: handle.name,
      slots: SLOT_GROUPS.map((group) => byGroup.get(group) || ""),
    });
  }

  const total = res.rows.length;
  console.log(`Archie handles: ${total}`);
  for (const group of SLOT_GROUPS) {
    console.log(`  ${group}: ${counts[group]}/${total}`);
  }

  const outPath = path.join(__dirname, "..", "tmp", "archie-handles-audit.csv");
  const header = ["Ручка", ...SLOT_GROUPS].join(";");
  const body = rows.map((row) => [row.handle, ...row.slots].join(";")).join("\r\n");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, `\uFEFF${header}\r\n${body}`, "utf8");
  console.log(`CSV: ${outPath}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});