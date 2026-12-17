import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { query } = require("../src/lib/server/db/postgres.js");

const run = async () => {
  const res = await query(`
    SELECT
      p.sku,
      p.name,
      char_length(trim(p.name)) AS name_len
    FROM vk_product_sync s
    JOIN products p ON p.id = s.product_id
    WHERE s.status = 'failed'
    ORDER BY name_len, p.sku
  `);
  console.log(JSON.stringify(res.rows, null, 2));
};

run()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });