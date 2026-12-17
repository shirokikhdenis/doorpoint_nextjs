const vkSyncRepository = require("../repositories/vkSyncRepository");
const { isVkConfigured, assertVkConfigured } = require("../vk/vkConfig");
const { ensureFreshVkAccessToken } = require("../vk/vkTokenService");
const { getVkTokenDiagnostics } = require("../vk/vkTokenDiagnostics");
const vkApiClient = require("../vk/vkApiClient");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const PREVIEW_LIMIT = 50;

const classifyOrphanMarketItems = async () => {
  const [vkItems, knownIds] = await Promise.all([
    vkApiClient.listAllMarketItems(),
    vkSyncRepository.listKnownVkItemIds(),
  ]);
  const knownSet = new Set(knownIds);
  const orphans = vkItems.filter((item) => !knownSet.has(item.id));
  const kept = vkItems.length - orphans.length;
  return {
    vkTotal: vkItems.length,
    knownFromSite: knownSet.size,
    keptOnVk: kept,
    orphans,
  };
};

const deleteOrphanVkProducts = async (body = {}) => {
  if (!isVkConfigured()) {
    return {
      ok: false,
      status: 503,
      message:
        "VK не настроен: задайте VK_GROUP_ID и VK_ACCESS_TOKEN или VK_REFRESH_TOKEN + VK_CLIENT_ID + VK_CLIENT_SECRET",
    };
  }

  await ensureFreshVkAccessToken();
  const tokenCheck = await getVkTokenDiagnostics();
  if (!tokenCheck.ok) {
    return {
      ok: false,
      status: 503,
      message: tokenCheck.message,
      hint: tokenCheck.hint,
      tokenCheck,
    };
  }

  const config = assertVkConfigured();
  const dryRun = body.dryRun === true;

  let classification;
  try {
    classification = await classifyOrphanMarketItems();
  } catch (error) {
    const reason = error instanceof Error ? error.message : "Не удалось получить список товаров VK";
    return { ok: false, status: 502, message: reason };
  }

  const { vkTotal, knownFromSite, keptOnVk, orphans } = classification;
  const result = {
    ok: true,
    dryRun,
    vkTotal,
    knownFromSite,
    keptOnVk,
    orphanCount: orphans.length,
    deleted: 0,
    failed: 0,
    errors: [],
    preview: orphans.slice(0, PREVIEW_LIMIT).map((item) => ({
      vkItemId: item.id,
      title: item.title,
    })),
  };

  if (dryRun || orphans.length === 0) {
    return result;
  }

  for (const item of orphans) {
    try {
      await vkApiClient.deleteMarketItem(item.id);
      result.deleted += 1;
    } catch (error) {
      result.failed += 1;
      const reason = error instanceof Error ? error.message : "Неизвестная ошибка";
      result.errors.push({
        vkItemId: item.id,
        title: item.title,
        reason,
      });
    }
    if (config.batchDelayMs > 0) {
      await sleep(config.batchDelayMs);
    }
  }

  if (result.failed > 0) result.ok = false;
  return result;
};

module.exports = {
  classifyOrphanMarketItems,
  deleteOrphanVkProducts,
};