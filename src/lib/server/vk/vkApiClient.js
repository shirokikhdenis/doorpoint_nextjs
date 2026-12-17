const { assertVkConfigured } = require("./vkConfig");
const { ensureFreshVkAccessToken, getActiveVkAccessToken } = require("./vkTokenService");

const RETRYABLE_ERROR_CODES = new Set([6, 9, 10]);
const GROUP_AUTH_ERROR_CODE = 27;
const AUTH_FAILED_ERROR_CODE = 5;
const UNKNOWN_METHOD_ERROR_CODE = 3;
const MAX_RETRIES = 4;

const GROUP_AUTH_HINT =
  "Нужен пользовательский access token администратора группы с правами market и photos (Standalone-приложение VK), а не ключ доступа сообщества.";

const UNKNOWN_METHOD_HINT =
  "Токен не имеет доступа к VK API Market. Получите новый токен с scope: market photos groups offline (обмен code→token на VPS). Право market может потребовать согласования в devsupport@corp.vk.com.";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const buildVkError = (payload, method) => {
  const error = payload?.error || {};
  let message = error.error_msg || "VK API error";
  const code = Number(error.error_code) || 0;
  if (code === GROUP_AUTH_ERROR_CODE && /group auth/i.test(message)) {
    message = `${message}. ${GROUP_AUTH_HINT}`;
  }
  if (code === UNKNOWN_METHOD_ERROR_CODE) {
    message = `${message}. ${UNKNOWN_METHOD_HINT}`;
  }
  const err = new Error(method ? `${method}: ${message}` : message);
  err.vkErrorCode = code;
  err.vkError = error;
  err.vkMethod = method;
  return err;
};

const isAuthTokenError = (err) => {
  if (!err || err.vkErrorCode !== AUTH_FAILED_ERROR_CODE) return false;
  const message = String(err.message || "").toLowerCase();
  if (message.includes("could not check access_token") || message.includes("check later")) return false;
  return (
    message.includes("access_token") ||
    message.includes("ip address") ||
    message.includes("invalid access_token")
  );
};

const callVkMethod = async (method, params = {}, attempt = 0, authRetried = false) => {
  const config = assertVkConfigured();
  const accessToken = getActiveVkAccessToken() || config.accessToken;
  const body = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null) return;
    body.set(key, typeof value === "object" ? JSON.stringify(value) : String(value));
  });
  body.set("access_token", accessToken);
  body.set("v", config.apiVersion);

  const response = await fetch(`${config.apiBase}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });

  if (!response.ok) {
    throw new Error(`${method}: VK HTTP ${response.status}`);
  }

  const payload = await response.json();
  if (payload.error) {
    const err = buildVkError(payload, method);
    if (!authRetried && isAuthTokenError(err)) {
      await ensureFreshVkAccessToken({ force: true });
      return callVkMethod(method, params, attempt, true);
    }
    if (RETRYABLE_ERROR_CODES.has(err.vkErrorCode) && attempt < MAX_RETRIES) {
      const backoff = 400 * 2 ** attempt;
      await sleep(backoff);
      return callVkMethod(method, params, attempt + 1, authRetried);
    }
    throw err;
  }

  return payload.response;
};

/** VK API 5.199 отдаёт id числом или объектом { market_album_id | market_item_id }. */
const readVkEntityId = (value, keys) => {
  if (typeof value === "number" && Number.isInteger(value) && value > 0) return value;
  if (value && typeof value === "object") {
    for (const key of keys) {
      const parsed = Number(value[key]);
      if (Number.isInteger(parsed) && parsed > 0) return parsed;
    }
  }
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
};

const truncate = (value, max) => {
  const text = String(value || "").trim();
  if (text.length <= max) return text;
  return `${text.slice(0, Math.max(0, max - 1)).trim()}…`;
};

const extensionForContentType = (contentType) => {
  const value = String(contentType || "").toLowerCase();
  if (value.includes("png")) return "png";
  if (value.includes("webp")) return "webp";
  if (value.includes("gif")) return "gif";
  return "jpg";
};

const downloadImageBuffer = async (imageUrl) => {
  const imageResponse = await fetch(imageUrl);
  if (!imageResponse.ok) {
    throw new Error(`Не удалось скачать фото: HTTP ${imageResponse.status}`);
  }
  const contentType = imageResponse.headers.get("content-type") || "image/jpeg";
  return {
    buffer: Buffer.from(await imageResponse.arrayBuffer()),
    contentType,
    extension: extensionForContentType(contentType),
  };
};

const uploadMarketPhotoBuffer = async (buffer, contentType = "image/jpeg", extension = "jpg") => {
  const config = assertVkConfigured();
  const uploadServer = await callVkMethod("market.getProductPhotoUploadServer", {
    group_id: config.groupId,
  });
  if (!uploadServer?.upload_url) {
    throw new Error("VK не вернул upload_url для фото товара");
  }

  const form = new FormData();
  form.append("file", new Blob([buffer], { type: contentType }), `product.${extension}`);

  const uploadResponse = await fetch(uploadServer.upload_url, {
    method: "POST",
    body: form,
  });
  if (!uploadResponse.ok) {
    throw new Error(`Ошибка загрузки фото в VK: HTTP ${uploadResponse.status}`);
  }

  const uploadPayload = await uploadResponse.json();
  if (!uploadPayload || uploadPayload.error || typeof uploadPayload !== "object") {
    throw new Error("VK не вернул ответ загрузки фото");
  }

  const saved = await callVkMethod("market.saveProductPhoto", {
    upload_response: JSON.stringify(uploadPayload),
  });

  const photoId = Number(saved?.photo_id);
  if (!Number.isInteger(photoId) || photoId <= 0) {
    throw new Error("VK не вернул id сохранённого фото");
  }
  return photoId;
};

const uploadMarketPhoto = async (imageUrl) => {
  const { buffer, contentType, extension } = await downloadImageBuffer(imageUrl);
  return uploadMarketPhotoBuffer(buffer, contentType, extension);
};

const uploadMarketPhotosForExport = async (photoPlan) => {
  const { fitImageToWhiteSquare } = require("./vkMarketImage");
  const { primaryUrl, extraUrls } = photoPlan || {};
  if (!primaryUrl) {
    throw new Error("Нет фото для выгрузки в VK");
  }

  const urls = [primaryUrl, ...(extraUrls || [])];
  const seen = new Set();
  const ids = [];
  for (const url of urls) {
    if (ids.length >= 5 || !url || seen.has(url)) continue;
    seen.add(url);
    const { buffer } = await downloadImageBuffer(url);
    const square = await fitImageToWhiteSquare(buffer);
    ids.push(await uploadMarketPhotoBuffer(square, "image/jpeg", "jpg"));
  }
  return ids;
};

const listAlbums = async () => {
  const config = assertVkConfigured();
  const response = await callVkMethod("market.getAlbums", {
    owner_id: config.ownerId,
    count: 100,
  });
  return Array.isArray(response?.items) ? response.items : [];
};

const createAlbum = async (title, photoId = null) => {
  const config = assertVkConfigured();
  const params = {
    owner_id: config.ownerId,
    title: truncate(title, 128),
  };
  if (Number(photoId) > 0) params.photo_id = Number(photoId);
  const response = await callVkMethod("market.addAlbum", params);
  const albumId = readVkEntityId(response, ["market_album_id", "album_id", "id"]);
  if (!albumId) throw new Error("VK не вернул id подборки");
  return albumId;
};

const uploadMarketAlbumPhotoBuffer = async (buffer, contentType = "image/jpeg", extension = "jpg") => {
  const config = assertVkConfigured();
  const uploadServer = await callVkMethod("photos.getMarketAlbumUploadServer", {
    group_id: config.groupId,
  });
  if (!uploadServer?.upload_url) {
    throw new Error("VK не вернул upload_url для обложки подборки");
  }

  const form = new FormData();
  form.append("file", new Blob([buffer], { type: contentType }), `album-cover.${extension}`);

  const uploadResponse = await fetch(uploadServer.upload_url, {
    method: "POST",
    body: form,
  });
  if (!uploadResponse.ok) {
    throw new Error(`Ошибка загрузки обложки подборки в VK: HTTP ${uploadResponse.status}`);
  }

  const uploadPayload = await uploadResponse.json();
  if (!uploadPayload || uploadPayload.error) {
    throw new Error("VK не вернул ответ загрузки обложки подборки");
  }

  const saved = await callVkMethod("photos.saveMarketAlbumPhoto", {
    server: uploadPayload.server,
    photo: uploadPayload.photo,
    hash: uploadPayload.hash,
    gid: uploadPayload.gid ?? config.groupId,
  });

  const row = Array.isArray(saved) ? saved[0] : saved;
  const photoId = Number(row?.id);
  if (!Number.isInteger(photoId) || photoId <= 0) {
    throw new Error("VK не вернул id обложки подборки");
  }
  return photoId;
};

const editMarketAlbum = async (albumId, title, photoId = null) => {
  const config = assertVkConfigured();
  const params = {
    owner_id: config.ownerId,
    album_id: Number(albumId),
    title: truncate(title, 128),
  };
  if (Number(photoId) > 0) params.photo_id = Number(photoId);
  return callVkMethod("market.editAlbum", params);
};

const addMarketItem = async (payload) => {
  const config = assertVkConfigured();
  const response = await callVkMethod("market.add", {
    owner_id: config.ownerId,
    ...payload,
  });
  const itemId = readVkEntityId(response, ["market_item_id", "item_id", "id"]);
  if (!itemId) throw new Error("VK не вернул id товара");
  return itemId;
};

const editMarketItem = async (itemId, payload) => {
  const config = assertVkConfigured();
  return callVkMethod("market.edit", {
    owner_id: config.ownerId,
    item_id: itemId,
    ...payload,
  });
};

const addItemToAlbum = async (itemId, albumIdOrIds) => {
  const config = assertVkConfigured();
  const albumIds = Array.isArray(albumIdOrIds) ? albumIdOrIds : [albumIdOrIds];
  const unique = [...new Set(albumIds.map((id) => Number(id)).filter((id) => id > 0))];
  if (unique.length === 0) return null;
  return callVkMethod("market.addToAlbum", {
    owner_id: config.ownerId,
    item_id: itemId,
    album_ids: unique.join(","),
  });
};

const MARKET_PAGE_SIZE = 200;

const listMarketItemsPage = async (offset = 0) => {
  const config = assertVkConfigured();
  return callVkMethod("market.get", {
    owner_id: config.ownerId,
    count: MARKET_PAGE_SIZE,
    offset: Math.max(0, Number(offset) || 0),
    extended: 0,
  });
};

/** Все товары витрины группы (пагинация market.get). */
const listAllMarketItems = async () => {
  const items = [];
  let offset = 0;
  let total = Infinity;
  while (offset < total) {
    const response = await listMarketItemsPage(offset);
    const pageItems = Array.isArray(response?.items) ? response.items : [];
    total = Number(response?.count);
    if (!Number.isFinite(total) || total < 0) {
      total = offset + pageItems.length;
    }
    for (const item of pageItems) {
      const id = readVkEntityId(item?.id ?? item, ["market_item_id", "item_id", "id"]);
      if (!id) continue;
      items.push({
        id,
        title: String(item?.title || "").trim(),
        availability: item?.availability,
      });
    }
    if (pageItems.length === 0) break;
    offset += pageItems.length;
    if (pageItems.length < MARKET_PAGE_SIZE) break;
  }
  return items;
};

const deleteMarketItem = async (itemId) => {
  const config = assertVkConfigured();
  return callVkMethod("market.delete", {
    owner_id: config.ownerId,
    item_id: Number(itemId),
  });
};

module.exports = {
  callVkMethod,
  readVkEntityId,
  uploadMarketPhoto,
  uploadMarketPhotoBuffer,
  uploadMarketPhotosForExport,
  downloadImageBuffer,
  listAlbums,
  createAlbum,
  uploadMarketAlbumPhotoBuffer,
  editMarketAlbum,
  addMarketItem,
  editMarketItem,
  addItemToAlbum,
  listMarketItemsPage,
  listAllMarketItems,
  deleteMarketItem,
  truncate,
  GROUP_AUTH_HINT,
};
