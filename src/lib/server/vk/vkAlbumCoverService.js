const PizZip = require("pizzip");
const { query } = require("../db/postgres");
const { ensureVkSyncTables } = require("../db/schemaPatches");
const vkApiClient = require("./vkApiClient");
const { resolvePrimaryImageUrl } = require("./vkProductMedia");
const { buildDoorCollageBuffer } = require("./vkAlbumCoverImage");
const { fitImageToWhiteSquare } = require("./vkMarketImage");

const parseAlbumScopeKey = (scopeKey) => {
  const key = String(scopeKey || "").trim();
  if (key.startsWith("mfr:")) {
    const rest = key.slice(4);
    const split = rest.split(">>>");
    if (split.length < 2) return null;
    return { type: "manufacturer", rootCategory: split[0], manufacturer: split.slice(1).join(">>>") };
  }
  if (key.startsWith("sub:")) {
    const rest = key.slice(4);
    const split = rest.split(">>>");
    if (split.length < 2) return null;
    return { type: "subcategory", category: split[0], subcategory: split.slice(1).join(">>>") };
  }
  if (key.startsWith("cat:")) {
    return { type: "category", category: key.slice(4) };
  }
  return null;
};

const extractManufacturerFromTitle = (title) => {
  const text = String(title || "").trim();
  const dot = text.indexOf("·");
  if (dot === -1) return null;
  const part = text.slice(dot + 1).trim();
  return part || null;
};

const listSampleImageUrlsForScope = async (scopeKey, siteUrl, limit = 4) => {
  const parsed = parseAlbumScopeKey(scopeKey);
  if (!parsed) return [];

  const urls = [];
  const pushUrl = (product) => {
    const url = resolvePrimaryImageUrl(product, siteUrl);
    if (url && !urls.includes(url) && urls.length < limit) urls.push(url);
  };

  let rowsRes;
  if (parsed.type === "manufacturer") {
    rowsRes = await query(
      `
      SELECT
        NULLIF(BTRIM(p.merged_image_url), '') AS "mergedImageUrl",
        COALESCE(
          (SELECT json_agg(pi.image_url ORDER BY pi.sort_order, pi.id)
           FROM product_images pi WHERE pi.product_id = p.id),
          '[]'::json
        ) AS "imageUrls"
      FROM products p
      LEFT JOIN categories c ON c.id = p.category_id
      LEFT JOIN categories parent ON parent.id = c.parent_id
      WHERE p.is_active = TRUE
        AND TRIM(COALESCE(p.attrs->>'manufacturer', '')) = $1
        AND COALESCE(parent.name, c.name) = $2
      ORDER BY p.updated_at DESC
      LIMIT 12
      `,
      [parsed.manufacturer, parsed.rootCategory],
    );
  } else if (parsed.type === "subcategory") {
    rowsRes = await query(
      `
      SELECT
        NULLIF(BTRIM(p.merged_image_url), '') AS "mergedImageUrl",
        COALESCE(
          (SELECT json_agg(pi.image_url ORDER BY pi.sort_order, pi.id)
           FROM product_images pi WHERE pi.product_id = p.id),
          '[]'::json
        ) AS "imageUrls"
      FROM products p
      LEFT JOIN categories c ON c.id = p.category_id
      LEFT JOIN categories parent ON parent.id = c.parent_id
      WHERE p.is_active = TRUE
        AND COALESCE(parent.name, c.name) = $1
        AND c.name = $2
      ORDER BY p.updated_at DESC
      LIMIT 12
      `,
      [parsed.category, parsed.subcategory],
    );
  } else if (parsed.type === "category") {
    rowsRes = await query(
      `
      SELECT
        NULLIF(BTRIM(p.merged_image_url), '') AS "mergedImageUrl",
        COALESCE(
          (SELECT json_agg(pi.image_url ORDER BY pi.sort_order, pi.id)
           FROM product_images pi WHERE pi.product_id = p.id),
          '[]'::json
        ) AS "imageUrls"
      FROM products p
      LEFT JOIN categories c ON c.id = p.category_id
      LEFT JOIN categories parent ON parent.id = c.parent_id
      WHERE p.is_active = TRUE
        AND COALESCE(parent.name, c.name) = $1
        AND parent.id IS NULL
      ORDER BY p.updated_at DESC
      LIMIT 12
      `,
      [parsed.category],
    );
  } else {
    return [];
  }

  for (const row of rowsRes.rows) {
    pushUrl({
      mergedImageUrl: row.mergedImageUrl,
      imageUrls: Array.isArray(row.imageUrls) ? row.imageUrls : [],
    });
    if (urls.length >= limit) break;
  }
  return urls;
};

const buildCoverBuffer = async ({ scopeKey, title, sampleUrls, siteUrl }) => {
  let urls = (sampleUrls || []).filter(Boolean).slice(0, 4);
  if (urls.length === 0) {
    urls = await listSampleImageUrlsForScope(scopeKey, siteUrl, 4);
  }
  if (urls.length === 0) {
    const label = String(title || scopeKey || "подборка").trim();
    throw new Error(`Нет фото для обложки: ${label}`);
  }

  const squareBuffers = [];
  for (const url of urls) {
    const { buffer } = await vkApiClient.downloadImageBuffer(url);
    squareBuffers.push(await fitImageToWhiteSquare(buffer));
  }
  const buffer = await buildDoorCollageBuffer(squareBuffers);
  return { buffer, source: { kind: "collage", urls } };
};

const safeZipEntryName = (title, index) => {
  const base =
    String(title || "podborка")
      .replace(/[<>:"/\\|?*\n\r]+/g, "_")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 72) || "podborka";
  const suffix = String(index + 1).padStart(2, "0");
  return `${suffix}-${base}.jpg`;
};

const buildVkAlbumCoversZipArchive = async (siteUrl) => {
  await ensureVkSyncTables();
  const res = await query(
    `SELECT scope_key AS "scopeKey", title FROM vk_album_mappings ORDER BY title ASC`,
  );

  const zip = new PizZip();
  const manifest = [];

  for (let i = 0; i < res.rows.length; i += 1) {
    const row = res.rows[i];
    const scopeKey = row.scopeKey;
    const title = row.title;
    try {
      const built = await buildCoverBuffer({
        scopeKey,
        title,
        sampleUrls: [],
        siteUrl,
      });
      const filename = safeZipEntryName(title, i);
      zip.file(filename, built.buffer);
      manifest.push({ title, file: filename, scopeKey });
    } catch (error) {
      const reason = error instanceof Error ? error.message : "Ошибка генерации";
      manifest.push({ title, scopeKey, error: reason });
    }
  }

  zip.file("manifest.json", JSON.stringify(manifest, null, 2), { binary: false });
  const buffer = zip.generate({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });
  const date = new Date().toISOString().slice(0, 10);
  return {
    buffer,
    filename: `vk-album-covers-${date}.zip`,
    generated: manifest.filter((row) => row.file).length,
    failed: manifest.filter((row) => row.error).length,
    manifest,
  };
};

module.exports = {
  parseAlbumScopeKey,
  extractManufacturerFromTitle,
  buildVkAlbumCoversZipArchive,
  listSampleImageUrlsForScope,
};