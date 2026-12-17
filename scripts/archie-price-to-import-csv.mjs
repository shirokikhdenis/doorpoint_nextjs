#!/usr/bin/env node
/**
 * Archie XLS price → import CSV (semicolon, UTF-8 BOM).
 *
 * Usage:
 *   node scripts/archie-price-to-import-csv.mjs [--xls path] [--json path] [--out path]
 *
 * On Windows with Excel, --xls runs read-archie-price-rows.ps1.
 * Or pass --json from a prior export.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { assignSectionsAndBuildCsvRows } = require("../src/lib/server/domain/archieFittingsImport.js");
const { buildCsvContent } = require("../src/lib/server/domain/csvFormat.js");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.join(__dirname, "..");

const defaultXls = path.join(projectRoot, "data", "archie", "price-2026-09.xls");
const defaultOut = path.join(projectRoot, "data", "archie", "archie-import.csv");

const parseArgs = () => {
  const args = process.argv.slice(2);
  const opts = { xls: defaultXls, json: "", out: defaultOut };
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--xls" && args[i + 1]) {
      opts.xls = path.resolve(args[i + 1]);
      i += 1;
    } else if (args[i] === "--json" && args[i + 1]) {
      opts.json = path.resolve(args[i + 1]);
      i += 1;
    } else if (args[i] === "--out" && args[i + 1]) {
      opts.out = path.resolve(args[i + 1]);
      i += 1;
    }
  }
  return opts;
};

const loadRowsFromXls = (xlsPath) => {
  const ps1 = path.join(__dirname, "read-archie-price-rows.ps1");
  const result = spawnSync(
    "powershell",
    ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", ps1, "-Path", xlsPath],
    { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  if (result.status !== 0) {
    throw new Error(result.stderr || result.stdout || `PowerShell exit ${result.status}`);
  }
  const payload = JSON.parse(result.stdout);
  return Array.isArray(payload.rows) ? payload.rows : [];
};

const loadRows = (opts) => {
  if (opts.json) {
    const payload = JSON.parse(fs.readFileSync(opts.json, "utf8"));
    return Array.isArray(payload.rows) ? payload.rows : payload;
  }
  if (!fs.existsSync(opts.xls)) {
    throw new Error(
      `XLS not found: ${opts.xls}. Copy the price file to data/archie/ or pass --json.`,
    );
  }
  if (process.platform !== "win32") {
    throw new Error("Reading .xls requires Windows + Excel, or pass --json.");
  }
  return loadRowsFromXls(opts.xls);
};

const CSV_HEADERS = [
  "sku",
  "name",
  "category",
  "price",
  "imageUrl",
  "model_key",
  "attr:manufacturer",
  "attr:manufacturer_id",
  "attr:color",
  "attr:ottenok",
  "attr:color_article",
  "attr:handle_color_code",
  "attr:rosette",
  "attr:LOCK_TYPE",
  "attr:HINGE_TYPE",
];

const main = () => {
  const opts = parseArgs();
  const rawRows = loadRows(opts);
  const { csvRows, skipped } = assignSectionsAndBuildCsvRows(rawRows);
  const lines = csvRows.map((row) => {
    const out = {};
    for (const key of CSV_HEADERS) {
      out[key] = row[key] ?? "";
    }
    return out;
  });

  const body = buildCsvContent(CSV_HEADERS, lines, ";");
  fs.mkdirSync(path.dirname(opts.out), { recursive: true });
  fs.writeFileSync(opts.out, body, "utf8");
  const jsonPath = opts.out.replace(/\.csv$/i, ".json");
  fs.writeFileSync(jsonPath, JSON.stringify(csvRows, null, 2), "utf8");

  console.log(`Archie CSV: ${opts.out}`);
  console.log(`Archie JSON: ${jsonPath}`);
  console.log(`Rows: ${csvRows.length}, skipped: ${skipped.length}`);
};

main();