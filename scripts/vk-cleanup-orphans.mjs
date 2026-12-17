/**
 * Удаляет из VK товары без привязки vk_item_id в vk_product_sync.
 * Использование: node scripts/vk-cleanup-orphans.mjs [--dry-run]
 */
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { deleteOrphanVkProducts } = require("../src/lib/server/services/vkOrphanCleanupService.js");

const dryRun = process.argv.includes("--dry-run");

const run = async () => {
  const result = await deleteOrphanVkProducts({ dryRun });
  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) process.exit(1);
};

run().catch((error) => {
  console.error(error);
  process.exit(1);
});