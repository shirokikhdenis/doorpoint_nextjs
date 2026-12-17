const test = require("node:test");
const assert = require("node:assert/strict");
const {
  canAutoRefresh,
  applyRefreshedToken,
  getActiveVkAccessToken,
  resetVkTokenSession,
  ensureFreshVkAccessToken,
  buildRefreshBody,
} = require("../src/lib/server/vk/vkTokenService");

test("canAutoRefresh requires refresh token, client id, secret and device id", () => {
  assert.equal(
    canAutoRefresh({ refreshToken: "r", clientId: "1", clientSecret: "s", deviceId: "d" }),
    true,
  );
  assert.equal(
    canAutoRefresh({ refreshToken: "r", clientId: "1", clientSecret: "s", deviceId: "" }),
    false,
  );
  assert.equal(canAutoRefresh({ refreshToken: "", clientId: "1", clientSecret: "s" }), false);
  assert.equal(canAutoRefresh({ refreshToken: "r", clientId: "", clientSecret: "s" }), false);
});

test("applyRefreshedToken stores access token in session", () => {
  resetVkTokenSession();
  applyRefreshedToken({
    accessToken: "vk2.a.test",
    refreshToken: "vk2.r.test",
    expiresInSec: 3600,
  });
  assert.equal(getActiveVkAccessToken(), "vk2.a.test");
  resetVkTokenSession();
});

test("buildRefreshBody sends state and a fresh body for each call", () => {
  const credentials = {
    clientId: "54664168",
    clientSecret: "secret",
    deviceId: "device-id-device-id-device-id-1234",
  };
  const first = buildRefreshBody("refresh-a", credentials, "state-state-state-state-state-123456");
  const second = buildRefreshBody("refresh-b", credentials, "state-state-state-state-state-654321");
  assert.equal(first.get("grant_type"), "refresh_token");
  assert.equal(first.get("refresh_token"), "refresh-a");
  assert.equal(first.get("state"), "state-state-state-state-state-123456");
  assert.equal(second.get("refresh_token"), "refresh-b");
  assert.notEqual(first.get("state"), second.get("state"));
});

test("ensureFreshVkAccessToken keeps a live access token when refresh is rejected", async () => {
  const previous = {
    VK_ACCESS_TOKEN: process.env.VK_ACCESS_TOKEN,
    VK_REFRESH_TOKEN: process.env.VK_REFRESH_TOKEN,
    VK_DEVICE_ID: process.env.VK_DEVICE_ID,
    VK_CLIENT_ID: process.env.VK_CLIENT_ID,
    VK_CLIENT_SECRET: process.env.VK_CLIENT_SECRET,
    VK_ACCESS_EXPIRES_AT: process.env.VK_ACCESS_EXPIRES_AT,
  };
  const originalFetch = global.fetch;
  process.env.VK_ACCESS_TOKEN = "vk2.a.live-access";
  process.env.VK_REFRESH_TOKEN = "vk2.a.dead-refresh";
  process.env.VK_DEVICE_ID = "device-id-device-id-device-id-1234";
  process.env.VK_CLIENT_ID = "54664168";
  process.env.VK_CLIENT_SECRET = "secret";
  delete process.env.VK_ACCESS_EXPIRES_AT;
  resetVkTokenSession();
  global.fetch = async () => {
    throw new Error("refresh should not run");
  };

  try {
    const token = await ensureFreshVkAccessToken();
    assert.equal(token, "vk2.a.live-access");
    assert.equal(getActiveVkAccessToken(), "vk2.a.live-access");
  } finally {
    global.fetch = originalFetch;
    resetVkTokenSession();
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("decodePermissions extracts market and photos scopes", () => {
  const { decodePermissions } = require("../src/lib/server/vk/vkTokenDiagnostics");
  const mask = (1 << 27) + (1 << 2) + (1 << 18);
  assert.deepEqual(decodePermissions(mask).sort(), ["groups", "market", "photos"]);
});
