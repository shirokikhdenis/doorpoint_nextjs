const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { loadEnv } = require("../env");

const TOKEN_ENDPOINTS = ["https://id.vk.ru/oauth2/auth", "https://id.vk.com/oauth2/auth"];
const EXPIRY_BUFFER_MS = 5 * 60 * 1000;

/** In-process cache. A successful refresh is also written to .env. */
const session = {
  accessToken: null,
  refreshToken: null,
  deviceId: null,
  expiresAtMs: 0,
};

const readDotEnv = (envPath) => {
  if (!fs.existsSync(envPath)) return {};
  const values = {};
  for (const line of fs.readFileSync(envPath, "utf8").split("\n")) {
    const match = line.match(/^([^#=]+)=(.*)$/);
    if (match) values[match[1].trim()] = match[2].trim();
  }
  return values;
};

const envFilePath = () => path.join(process.cwd(), ".env");

const getVkOAuthCredentials = () => {
  loadEnv();
  const file = readDotEnv(envFilePath());
  const fileExpiresAt = Number(file.VK_ACCESS_EXPIRES_AT) || 0;
  const pick = (key) =>
    String((fileExpiresAt > 0 ? file[key] : "") || process.env[key] || "").trim();
  return {
    accessToken: pick("VK_ACCESS_TOKEN"),
    refreshToken: pick("VK_REFRESH_TOKEN"),
    deviceId: pick("VK_DEVICE_ID"),
    clientId: String(process.env.VK_CLIENT_ID || process.env.VK_APP_ID || file.VK_CLIENT_ID || "").trim(),
    clientSecret: String(process.env.VK_CLIENT_SECRET || file.VK_CLIENT_SECRET || "").trim(),
    expiresAtMs: fileExpiresAt || Number(process.env.VK_ACCESS_EXPIRES_AT) || 0,
  };
};

const persistVkOAuthTokens = ({ accessToken, refreshToken, deviceId, expiresAtMs }) => {
  const updates = {};
  if (accessToken) updates.VK_ACCESS_TOKEN = accessToken;
  if (refreshToken) updates.VK_REFRESH_TOKEN = refreshToken;
  if (deviceId) updates.VK_DEVICE_ID = deviceId;
  if (expiresAtMs) updates.VK_ACCESS_EXPIRES_AT = String(expiresAtMs);
  for (const [key, value] of Object.entries(updates)) {
    process.env[key] = value;
  }

  const envPath = envFilePath();
  if (!fs.existsSync(envPath)) return;
  let env = fs.readFileSync(envPath, "utf8");
  for (const [key, value] of Object.entries(updates)) {
    const pattern = new RegExp(`^${key}=.*$`, "m");
    if (pattern.test(env)) env = env.replace(pattern, `${key}=${value}`);
    else env += `\n${key}=${value}`;
  }
  fs.writeFileSync(envPath, `${env.trim()}\n`);
};

const createOAuthState = () => crypto.randomBytes(24).toString("base64url");

const buildRefreshBody = (refreshToken, credentials, state = createOAuthState()) =>
  new URLSearchParams({
    grant_type: "refresh_token",
    client_id: credentials.clientId,
    client_secret: credentials.clientSecret,
    refresh_token: refreshToken,
    device_id: credentials.deviceId,
    state,
  });

const canAutoRefresh = (credentials = getVkOAuthCredentials()) =>
  Boolean(
    credentials.refreshToken &&
      credentials.clientId &&
      credentials.clientSecret &&
      credentials.deviceId,
  );

const isVkAuthConfigured = (credentials = getVkOAuthCredentials()) => {
  const groupId = Number(process.env.VK_GROUP_ID);
  const hasGroup = Number.isInteger(groupId) && groupId > 0;
  const hasToken = Boolean(credentials.accessToken) || canAutoRefresh(credentials);
  return hasGroup && hasToken;
};

const parseRefreshResponse = async (response, endpoint) => {
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.error) {
    const description = payload.error_description || payload.error || `HTTP ${response.status}`;
    throw new Error(`Не удалось обновить VK access_token (${endpoint}): ${description}`);
  }
  const accessToken = String(payload.access_token || "").trim();
  if (!accessToken) {
    throw new Error("VK не вернул access_token при обновлении");
  }
  return {
    accessToken,
    refreshToken: String(payload.refresh_token || "").trim() || null,
    expiresInSec: Number(payload.expires_in) || 3600,
  };
};

const requestTokenRefresh = async (refreshToken, credentials) => {
  let lastError = null;
  for (const endpoint of TOKEN_ENDPOINTS) {
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: buildRefreshBody(refreshToken, credentials),
      });
      const refreshed = await parseRefreshResponse(response, endpoint);
      const expiresAtMs = Date.now() + Math.max(60, refreshed.expiresInSec) * 1000;
      persistVkOAuthTokens({
        accessToken: refreshed.accessToken,
        refreshToken: refreshed.refreshToken,
        deviceId: credentials.deviceId,
        expiresAtMs,
      });
      return { ...refreshed, expiresAtMs, deviceId: credentials.deviceId };
    } catch (error) {
      lastError = error;
      const transient = error instanceof TypeError || /fetch failed|network|ECONN/i.test(String(error?.message || ""));
      if (!transient) throw error;
    }
  }
  throw lastError || new Error("Не удалось обновить VK access_token");
};

const applyRefreshedToken = ({ accessToken, refreshToken, deviceId, expiresInSec, expiresAtMs }) => {
  session.accessToken = accessToken;
  if (refreshToken) session.refreshToken = refreshToken;
  if (deviceId) session.deviceId = deviceId;
  session.expiresAtMs = expiresAtMs || Date.now() + Math.max(60, expiresInSec || 3600) * 1000;
  return accessToken;
};

const currentAccessToken = (credentials, now) => {
  if (session.accessToken && session.expiresAtMs > now + EXPIRY_BUFFER_MS) {
    return session.accessToken;
  }
  const expiresAtMs = session.expiresAtMs || credentials.expiresAtMs || 0;
  if (!credentials.accessToken) return "";
  if (expiresAtMs > 0 && expiresAtMs <= now + EXPIRY_BUFFER_MS) return "";
  session.accessToken = credentials.accessToken;
  session.refreshToken = session.refreshToken || credentials.refreshToken || null;
  session.deviceId = session.deviceId || credentials.deviceId || null;
  session.expiresAtMs = expiresAtMs;
  return credentials.accessToken;
};

/**
 * Берёт сохранённый access_token, пока VK его принимает.
 * Новый токен запрашивается только когда срок известен и почти вышел, либо force=true
 * (ответ API «invalid access_token»). Удачный refresh сразу пишется в .env:
 * старая пара после обмена больше не действует.
 */
const ensureFreshVkAccessToken = async ({ force = false } = {}) => {
  const credentials = getVkOAuthCredentials();
  const now = Date.now();
  const usable = currentAccessToken(credentials, now);
  if (!force && usable) return usable;

  if (canAutoRefresh(credentials)) {
    const refreshToken = session.refreshToken || credentials.refreshToken;
    const refreshed = await requestTokenRefresh(refreshToken, {
      ...credentials,
      deviceId: session.deviceId || credentials.deviceId,
    });
    return applyRefreshedToken(refreshed);
  }

  if (credentials.accessToken) {
    session.accessToken = credentials.accessToken;
    session.expiresAtMs = now + EXPIRY_BUFFER_MS;
    return credentials.accessToken;
  }

  throw new Error(
    "VK не настроен для API: задайте VK_ACCESS_TOKEN или пару VK_REFRESH_TOKEN + VK_CLIENT_ID + VK_CLIENT_SECRET",
  );
};

const getActiveVkAccessToken = () => {
  const credentials = getVkOAuthCredentials();
  return session.accessToken || credentials.accessToken || "";
};

const resetVkTokenSession = () => {
  session.accessToken = null;
  session.refreshToken = null;
  session.deviceId = null;
  session.expiresAtMs = 0;
};

module.exports = {
  getVkOAuthCredentials,
  canAutoRefresh,
  isVkAuthConfigured,
  ensureFreshVkAccessToken,
  getActiveVkAccessToken,
  resetVkTokenSession,
  applyRefreshedToken,
  requestTokenRefresh,
  buildRefreshBody,
  createOAuthState,
};
