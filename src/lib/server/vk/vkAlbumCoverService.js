const { createHash } = require("node:crypto");
const { query } = require("../db/postgres");
const { ensureVkSyncTables } = require("../db/schemaPatches");
const factoryCardRepository = require("../repositories/factoryCardRepository");
const vkSyncRepository = require("../repositories/vkSyncRepository");
const { getVkConfig } = require("./vkConfig");
const vkApiClient = require("./vkApiClient");
const { resolveAbsoluteUrl } = require("./vkAbsoluteUrl");
const { resolvePrimaryImageUrl } = require("./vkProductMedia");
const { buildDoorCollageBuffer, buildLogoCoverBuffer } = require("./vkAlbumCoverImage");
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

const hashCoverSource = (payload) =>
  createHash("sha256").update(JSON.stringify(payload)).digest("hex");

const getAlbumMappingCoverHash = async (scopeKey) => {
  await ensureVkSyncTables();
  const res = await query(`SELECT cover_hash AS "coverHash" FROM vk_album_mappings WHERE scope_key = $1`, [
    scopeKey,
  ]);
  return res.rows[0]?.coverHash ? String(res.rows[0].coverHash) : null;
};

const saveAlbumCoverHash = async (scopeKey, coverHash) => {
  await ensureVkSyncTables();
  await query(`UPDATE vk_album_mappings SET cover_hash = $2, updated_at = NOW() WHERE scope_key = $1`, [
    scopeKey,
    coverHash,
  ]);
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

const resolveManufacturerForAlbum = (scopeKey, title) => {
  const parsed = parseAlbumScopeKey(scopeKey);
  if (parsed?.type === "manufacturer" && parsed.manufacturer) {
    return parsed.manufacturer;
  }
  return extractManufacturerFromTitle(title);
};

const buildCoverBuffer = async ({ scopeKey, title, sampleUrls, siteUrl }) => {
  const manufacturer = resolveManufacturerForAlbum(scopeKey, title);
  if (manufacturer) {
    const logoRelative = await factoryCardRepository.getLogoUrlByManufacturerName(manufacturer);
    const logoUrl = resolveAbsoluteUrl(logoRelative, siteUrl);
    if (logoUrl) {
      try {
        const { buffer } = await vkApiClient.downloadImageBuffer(logoUrl);
        const cover = await buildLogoCoverBuffer(buffer);
        return { buffer: cover, source: { kind: "logo", manufacturer, logoUrl } };
      } catch {
        // fallback to door collage
      }
    }
  }

  const urls = (sampleUrls || []).filter(Boolean).slice(0, 4);
  if (urls.length === 0) {
    throw new Error("Нет фото для обложки подборки");
  }

  const squareBuffers = [];
  for (const url of urls) {
    const { buffer } = await vkApiClient.downloadImageBuffer(url);
    squareBuffers.push(await fitImageToWhiteSquare(buffer));
  }
  const buffer = await buildDoorCollageBuffer(squareBuffers);
  return { buffer, source: { kind: "collage", urls } };
};

const ensureVkAlbumCover = async ({ scopeKey, vkAlbumId, title, sampleUrls, siteUrl }) => {
  const safeTitle = String(title || "").trim();
  if (!scopeKey || !vkAlbumId || !safeTitle) return { ok: false, skipped: true };

  let urls = (sampleUrls || []).filter(Boolean);
  if (urls.length === 0) {
    urls = await listSampleImageUrlsForScope(scopeKey, siteUrl, 4);
  }

  const manufacturer = resolveManufacturerForAlbum(scopeKey, safeTitle);
  let logoUrl = null;
  if (manufacturer) {
    const logoRelative = await factoryCardRepository.getLogoUrlByManufacturerName(manufacturer);
    logoUrl = resolveAbsoluteUrl(logoRelative, siteUrl) || null;
  }

  const nextHash = hashCoverSource({
    scopeKey,
    manufacturer,
    logoUrl,
    urls: urls.slice(0, 4),
  });
  const prevHash = await getAlbumMappingCoverHash(scopeKey);
  if (prevHash === nextHash) {
    return { ok: true, skipped: true, reason: "unchanged" };
  }

  let built;
  try {
    built = await buildCoverBuffer({ scopeKey, title: safeTitle, sampleUrls: urls, siteUrl });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "Не удалось собрать обложку";
    return { ok: false, skipped: false, error: reason };
  }

  const photoId = await vkApiClient.uploadMarketAlbumPhotoBuffer(built.buffer, "image/jpeg", "jpg");
  await vkApiClient.editMarketAlbum(vkAlbumId, safeTitle, photoId);
  await saveAlbumCoverHash(scopeKey, nextHash);

  return {
    ok: true,
    skipped: false,
    photoId,
    source: built.source,
  };
};

const createVkAlbumCoverCollector = (siteUrl) => {
  const entries = new Map();

  const track = (scopeKey, title, product) => {
    if (!scopeKey) return;
    let entry = entries.get(scopeKey);
    if (!entry) {
      entry = { title: String(title || "").trim(), urls: [] };
      entries.set(scopeKey, entry);
    }
    if (title && !entry.title) entry.title = String(title).trim();
    const url = resolvePrimaryImageUrl(product, siteUrl);
    if (url && !entry.urls.includes(url) && entry.urls.length < 4) {
      entry.urls.push(url);
    }
  };

  return {
    track,
    entries,
  };
};

const flushVkAlbumCovers = async ({ albumCache, collector, siteUrl }) => {
  const results = [];
  for (const [scopeKey, vkAlbumId] of albumCache.entries()) {
    const collected = collector?.entries?.get(scopeKey);
    const mapping = await vkSyncRepository.getAlbumMappingByScope(scopeKey);
    const title = collected?.title || mapping?.title || "";
    const result = await ensureVkAlbumCover({
      scopeKey,
      vkAlbumId: Number(vkAlbumId),
      title,
      sampleUrls: collected?.urls || [],
      siteUrl,
    });
    results.push({ scopeKey, vkAlbumId, ...result });
    const config = getVkConfig();
    if (config.batchDelayMs > 0) {
      await new Promise((r) => setTimeout(r, config.batchDelayMs));
    }
  }
  return results;
};

const refreshAllVkAlbumCovers = async (siteUrl) => {
  await ensureVkSyncTables();
  const res = await query(`SELECT scope_key AS "scopeKey", title, vk_album_id AS "vkAlbumId" FROM vk_album_mappings`);
  const albumCache = new Map();
  for (const row of res.rows) {
    albumCache.set(row.scopeKey, Number(row.vkAlbumId));
  }
  const collector = createVkAlbumCoverCollector(siteUrl);
  return flushVkAlbumCovers({ albumCache, collector, siteUrl });
};

module.exports = {
  parseAlbumScopeKey,
  extractManufacturerFromTitle,
  createVkAlbumCoverCollector,
  ensureVkAlbumCover,
  flushVkAlbumCovers,
  refreshAllVkAlbumCovers,
  listSampleImageUrlsForScope,
};