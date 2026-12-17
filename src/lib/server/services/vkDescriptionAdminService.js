const productRepository = require("../repositories/productRepository");
const vkDescriptionTemplateRepository = require("../repositories/vkDescriptionTemplateRepository");
const { buildVkDescriptionForProduct } = require("../vk/vkDescriptionRenderer");

const validateTemplate = (template, index) => {
  const name = String(template?.name || "").trim();
  if (!name) {
    return `Шаблон #${index + 1}: укажите название`;
  }
  if (!Array.isArray(template.blocks)) {
    return `Шаблон «${name}»: блоки должны быть массивом`;
  }
  return null;
};

const listVkDescriptionTemplates = async () => vkDescriptionTemplateRepository.seedDefaultsIfEmpty();

const saveVkDescriptionTemplates = async (templates) => {
  const rows = Array.isArray(templates) ? templates : [];
  for (let i = 0; i < rows.length; i += 1) {
    const error = validateTemplate(rows[i], i);
    if (error) return { ok: false, message: error };
  }
  const saved = await vkDescriptionTemplateRepository.replaceAllTemplates(rows);
  return { ok: true, templates: saved };
};

const previewVkDescription = async ({ productId, templateId = null }) => {
  const id = Number(productId);
  if (!Number.isInteger(id) || id <= 0) {
    return { ok: false, status: 400, message: "productId обязателен" };
  }

  const products = await productRepository.listProductsForExport({ ids: [id] });
  const product = products[0];
  if (!product) {
    return { ok: false, status: 404, message: "Товар не найден" };
  }

  const templates = await vkDescriptionTemplateRepository.seedDefaultsIfEmpty();
  const attrDefs = await require("../repositories/attributeRepository").listAttributes();

  let description;
  if (templateId) {
    const tid = Number(templateId);
    const template = templates.find((row) => row.id === tid);
    if (!template) {
      return { ok: false, status: 404, message: "Шаблон не найден" };
    }
    const { buildDescriptionFromTemplate } = require("../vk/vkDescriptionRenderer");
    description = await buildDescriptionFromTemplate(product, attrDefs, template);
  } else {
    description = await buildVkDescriptionForProduct(product, attrDefs, templates);
  }

  return {
    ok: true,
    productId: id,
    sku: product.sku,
    productName: product.name,
    description,
  };
};

module.exports = {
  listVkDescriptionTemplates,
  saveVkDescriptionTemplates,
  previewVkDescription,
};