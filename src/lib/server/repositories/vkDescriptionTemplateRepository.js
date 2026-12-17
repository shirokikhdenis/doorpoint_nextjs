const { query } = require("../db/postgres");
const { ensureVkDescriptionTemplates } = require("../db/schemaPatches");
const { DEFAULT_VK_DESCRIPTION_TEMPLATES } = require("../vk/vkDescriptionDefaults");

const mapRow = (row) => ({
  id: Number(row.id),
  name: String(row.name || ""),
  sortOrder: Number(row.sortOrder) || 0,
  isActive: row.isActive !== false,
  isDefault: row.isDefault === true,
  match: row.match || {},
  blocks: Array.isArray(row.blocks) ? row.blocks : [],
  updatedAt: row.updatedAt || null,
});

const listTemplates = async () => {
  await ensureVkDescriptionTemplates();
  const res = await query(
    `
    SELECT
      id,
      name,
      sort_order AS "sortOrder",
      is_active AS "isActive",
      is_default AS "isDefault",
      match_rules AS "match",
      blocks,
      updated_at AS "updatedAt"
    FROM vk_description_templates
    ORDER BY sort_order ASC, id ASC
    `,
  );
  return res.rows.map(mapRow);
};

const seedDefaultsIfEmpty = async () => {
  await ensureVkDescriptionTemplates();
  const countRes = await query(`SELECT COUNT(*)::int AS total FROM vk_description_templates`);
  if ((countRes.rows[0]?.total || 0) > 0) return listTemplates();

  for (const template of DEFAULT_VK_DESCRIPTION_TEMPLATES) {
    await query(
      `
      INSERT INTO vk_description_templates(
        name, sort_order, is_active, is_default, match_rules, blocks
      )
      VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb)
      `,
      [
        template.name,
        template.sortOrder,
        template.isActive,
        template.isDefault,
        JSON.stringify(template.match || {}),
        JSON.stringify(template.blocks || []),
      ],
    );
  }
  return listTemplates();
};

const replaceAllTemplates = async (templates) => {
  await ensureVkDescriptionTemplates();
  const safe = Array.isArray(templates) ? templates : [];
  await query(`DELETE FROM vk_description_templates`);

  let defaultSeen = false;
  for (let index = 0; index < safe.length; index += 1) {
    const row = safe[index];
    const isDefault = row.isDefault === true && !defaultSeen;
    if (isDefault) defaultSeen = true;
    await query(
      `
      INSERT INTO vk_description_templates(
        name, sort_order, is_active, is_default, match_rules, blocks
      )
      VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb)
      `,
      [
        String(row.name || `Шаблон ${index + 1}`).trim(),
        Number(row.sortOrder) || index * 10,
        row.isActive !== false,
        isDefault,
        JSON.stringify(row.match || {}),
        JSON.stringify(Array.isArray(row.blocks) ? row.blocks : []),
      ],
    );
  }

  if (!defaultSeen) {
    await query(
      `
      INSERT INTO vk_description_templates(
        name, sort_order, is_active, is_default, match_rules, blocks
      )
      VALUES ($1, $2, TRUE, TRUE, '{}'::jsonb, $3::jsonb)
      `,
      [
        "По умолчанию",
        999,
        JSON.stringify([
          { id: "characteristics", type: "characteristics", enabled: true, heading: "" },
        ]),
      ],
    );
  }

  return listTemplates();
};

module.exports = {
  listTemplates,
  seedDefaultsIfEmpty,
  replaceAllTemplates,
};