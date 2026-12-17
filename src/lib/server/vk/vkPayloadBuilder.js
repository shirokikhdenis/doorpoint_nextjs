const { truncate } = require("./vkApiClient");
const { resolveVkMarketCategoryId } = require("./vkMarketCategory");
const { buildProductCardDescription } = require("./vkProductDescription");
const { buildVkPhotoPlan } = require("./vkProductMedia");
const { resolveAbsoluteUrl } = require("./vkAbsoluteUrl");

const MAX_NAME_LENGTH = 100;
const MIN_VK_MARKET_NAME_LENGTH = 4;

/** VK Market: name не короче 4 символов (иначе market.add отклоняет карточку). */
const buildVkMarketName = (product) => {
  const raw = String(product.name || "").trim();
  if (raw.length >= MIN_VK_MARKET_NAME_LENGTH) {
    return truncate(raw, MAX_NAME_LENGTH);
  }

  const withPrefix = raw ? `Дверь ${raw}`.trim() : "Дверь";
  if (withPrefix.length >= MIN_VK_MARKET_NAME_LENGTH) {
    return truncate(withPrefix, MAX_NAME_LENGTH);
  }

  const sku = String(product.sku || "").trim();
  const fallback = sku ? `Дверь ${sku}` : `Дверь ${product.id || "doorpoint"}`;
  return truncate(fallback, MAX_NAME_LENGTH);
};

const buildProductPageUrl = (product, siteUrl) => {
  const slug = String(product.slug || "").trim();
  if (!slug || !siteUrl) return "";
  return `${siteUrl.replace(/\/$/, "")}/product/${slug}`;
};

/** @deprecated используйте buildProductCardDescription */
const buildDescription = (product, _productUrl, attrDefs = []) =>
  buildProductCardDescription(product, attrDefs);

const buildVkPrice = (amountRub) => String(Math.max(0, Math.round(Number(amountRub) || 0)));

const buildMarketPayload = ({
  product,
  siteUrl,
  marketCategoryId,
  photoId,
  photoIds = [],
  attrDefs = [],
  description: descriptionOverride,
}) => {
  const photoPlan = buildVkPhotoPlan(product, siteUrl);
  const categoryId = marketCategoryId || resolveVkMarketCategoryId(product);
  const productUrl = buildProductPageUrl(product, siteUrl);
  const description =
    typeof descriptionOverride === "string"
      ? descriptionOverride
      : buildProductCardDescription(product, attrDefs);

  const payload = {
    name: buildVkMarketName(product),
    description,
    category_id: categoryId,
    price: buildVkPrice(product.price),
    main_photo_id: photoId,
    sku: String(product.sku || "").trim() || undefined,
    url: productUrl || undefined,
  };

  const extraPhotoIds = photoIds.filter((id) => Number(id) > 0);
  if (extraPhotoIds.length > 0) {
    payload.photo_ids = extraPhotoIds.join(",");
  }

  if (product.isOnSale && product.compareAtPrice && Number(product.compareAtPrice) > Number(product.price)) {
    payload.old_price = buildVkPrice(product.compareAtPrice);
  }

  return { payload, imageUrl: photoPlan.primaryUrl, productUrl, description, photoPlan, categoryId };
};

const buildPayloadFingerprint = ({
  product,
  imageUrl,
  photoFingerprint,
  productUrl,
  description,
  marketCategoryId,
  payload,
}) => ({
  sku: product.sku,
  name: buildVkMarketName(product),
  price: product.price,
  compareAtPrice: product.compareAtPrice,
  isOnSale: product.isOnSale,
  isActive: product.isActive,
  imageUrl,
  photoFingerprint: photoFingerprint || (imageUrl ? [imageUrl] : []),
  productUrl,
  description,
  marketCategoryId,
  category: product.category,
  subcategory: product.subcategory,
  rootCategorySlug: product.rootCategorySlug || null,
  vkPrice: payload?.price || null,
  vkOldPrice: payload?.old_price || null,
  payloadVersion: 4,
});

module.exports = {
  resolveAbsoluteUrl,
  buildProductPageUrl,
  buildDescription,
  buildVkMarketName,
  buildMarketPayload,
  buildPayloadFingerprint,
};