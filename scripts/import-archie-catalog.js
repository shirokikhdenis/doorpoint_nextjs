#!/usr/bin/env node
/**
 * Ensure fittings taxonomy, optional door-factory defaults, import Archie CSV.
 *
 * Usage:
 *   node scripts/import-archie-catalog.js [--csv path] [--skip-brands]
 *
 * Requires DATABASE_URL (same as app).
 */
require("dotenv").config();

const fs = require("fs");
const path = require("path");
const { importRows } = require("../src/lib/server/services/csvImportService");
const {
  ensureFittingsCatalogTaxonomy,
  ensureArchieDoorFactoryFittingBrandDefaults,
} = require("../src/lib/server/db/schemaPatches");

const defaultJson = path.join(__dirname, "..", "data", "archie", "archie-import.json");

const parseSemicolonCsv = (text) => {
  const lines = String(text || "")
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((line) => line.trim() !== "");
  if (lines.length === 0) return [];
  const headers = lines[0].split(";").map((header) => header.replace(/^\uFEFF/, ""));
  return lines.slice(1).map((line) => {
    const cols = line.split(";");
    const row = {};
    headers.forEach((header, index) => {
      row[header] = cols[index] ?? "";
    });
    return row;
  });
};

const main = async () => {
  const args = process.argv.slice(2);
  let dataPath = defaultJson;
  let skipBrands = false;
  let skipImages = false;
  for (let i = 0; i < args.length; i += 1) {
    if ((args[i] === "--json" || args[i] === "--csv") && args[i + 1]) {
      dataPath = path.resolve(args[i + 1]);
      i += 1;
    } else if (args[i] === "--skip-brands") {
      skipBrands = true;
    } else if (args[i] === "--no-images") {
      skipImages = true;
    }
  }

  if (!fs.existsSync(dataPath)) {
    console.error(`Import file not found: ${dataPath}`);
    console.error("Run: node scripts/archie-price-to-import-csv.mjs");
    process.exit(1);
  }

  await ensureFittingsCatalogTaxonomy();
  if (!skipBrands) {
    await ensureArchieDoorFactoryFittingBrandDefaults();
  }

  let rows;
  if (dataPath.toLowerCase().endsWith(".json")) {
    rows = JSON.parse(fs.readFileSync(dataPath, "utf8"));
  } else {
    const text = fs.readFileSync(dataPath, "utf8");
    rows = parseSemicolonCsv(text);
  }
  if (skipImages) {
    rows = rows.map((row) => {
      const next = { ...row };
      delete next.imageUrl;
      return next;
    });
  }
  const result = await importRows(rows, { mode: "upsert" });

  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) process.exit(1);
};

main().catch((error) => {
  console.error(error);
  process.exit(1);
});