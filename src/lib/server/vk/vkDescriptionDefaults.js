const { KIT_INCLUDES, VK_STORE_LINES } = require("./vkInteriorDoorDescription");

const DEFAULT_VK_DESCRIPTION_TEMPLATES = [
  {
    name: "Межкомнатные двери",
    sortOrder: 10,
    isActive: true,
    isDefault: false,
    match: {
      rootCategorySlugs: ["interior-doors"],
      categories: [],
      subcategories: [],
      manufacturers: [],
    },
    blocks: [
      {
        id: "kit-price",
        type: "kit_price",
        enabled: true,
        body: "Стоимость комплекта составляет {kit_price}.",
        fallbackBody: "Стоимость комплекта уточняйте у менеджера.",
      },
      {
        id: "kit-includes",
        type: "kit_includes",
        enabled: true,
        body: KIT_INCLUDES,
      },
      {
        id: "characteristics",
        type: "characteristics",
        enabled: true,
        heading: "Характеристики:",
      },
      {
        id: "pogonazh",
        type: "pogonazh_list",
        enabled: true,
        heading: "Погонаж:",
      },
      {
        id: "store",
        type: "store_info",
        enabled: true,
        body: VK_STORE_LINES.join("\n"),
      },
    ],
  },
  {
    name: "По умолчанию (остальные товары)",
    sortOrder: 100,
    isActive: true,
    isDefault: true,
    match: {
      rootCategorySlugs: [],
      categories: [],
      subcategories: [],
      manufacturers: [],
    },
    blocks: [
      {
        id: "characteristics",
        type: "characteristics",
        enabled: true,
        heading: "",
      },
    ],
  },
];

module.exports = {
  DEFAULT_VK_DESCRIPTION_TEMPLATES,
};