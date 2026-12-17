const { originalImageUrls } = require("../domain/entryDoorMerge");
const { resolveAbsoluteUrl } = require("./vkAbsoluteUrl");

const MAX_VK_PHOTOS = 5;

const resolvePrimaryImageUrl = (product, siteUrl) => {
  const merged = resolveAbsoluteUrl(product.mergedImageUrl, siteUrl);
  if (merged) return merged;
  const fromGallery = (product.imageUrls || [])
    .map((url) => resolveAbsoluteUrl(url, siteUrl))
    .find(Boolean);
  return fromGallery || resolveAbsoluteUrl(product.primaryImageUrl, siteUrl);
};

/** Упорядоченные абсолютные URL: склейка, затем оригиналы галереи без дублей. */
const collectProductGalleryUrls = (product, siteUrl) => {
  const mergedRelative = String(product.mergedImageUrl || "").trim();
  const merged = resolveAbsoluteUrl(mergedRelative, siteUrl);
  const originals = originalImageUrls(product.imageUrls || [])
    .map((url) => resolveAbsoluteUrl(url, siteUrl))
    .filter(Boolean);
  const urls = [];
  const seen = new Set();
  const push = (url) => {
    if (!url || seen.has(url)) return;
    seen.add(url);
    urls.push(url);
  };
  if (merged) push(merged);
  for (const url of originals) push(url);
  if (urls.length === 0) {
    const fallback = resolvePrimaryImageUrl(product, siteUrl);
    if (fallback) push(fallback);
  }
  return urls;
};

/** Порядок URL галереи для VK (до 5); каждый кадр на сервере приводится к квадрату с полями. */
const buildVkPhotoPlan = (product, siteUrl) => {
  const gallery = collectProductGalleryUrls(product, siteUrl);
  const primaryUrl = gallery[0] || "";
  const extraUrls = gallery.slice(1, MAX_VK_PHOTOS);
  return {
    primaryUrl,
    extraUrls,
    fingerprint: gallery.slice(0, MAX_VK_PHOTOS),
  };
};

const productHasExportableImage = (product, siteUrl) =>
  Boolean(resolvePrimaryImageUrl(product, siteUrl));

module.exports = {
  MAX_VK_PHOTOS,
  resolvePrimaryImageUrl,
  collectProductGalleryUrls,
  buildVkPhotoPlan,
  productHasExportableImage,
};