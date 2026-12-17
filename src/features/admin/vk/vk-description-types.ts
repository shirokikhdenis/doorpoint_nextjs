export type VkDescriptionMatchRules = {
  rootCategorySlugs: string[];
  categories: string[];
  subcategories: string[];
  manufacturers: string[];
};

export type VkDescriptionBlockType =
  | "kit_price"
  | "kit_includes"
  | "characteristics"
  | "pogonazh_list"
  | "store_info"
  | "text";

export type VkDescriptionBlock = {
  id: string;
  type: VkDescriptionBlockType;
  enabled: boolean;
  body?: string;
  fallbackBody?: string;
  heading?: string;
};

export type VkDescriptionTemplate = {
  id?: number;
  name: string;
  sortOrder: number;
  isActive: boolean;
  isDefault: boolean;
  match: VkDescriptionMatchRules;
  blocks: VkDescriptionBlock[];
};

export const VK_DESCRIPTION_BLOCK_META: Record<
  VkDescriptionBlockType,
  { label: string; hint: string }
> = {
  kit_price: {
    label: "Цена комплекта",
    hint: "Только межкомнатные. Плейсхолдер {kit_price}.",
  },
  kit_includes: {
    label: "Состав комплекта",
    hint: "Текст «в комплект входит…» для межкомнатных.",
  },
  characteristics: {
    label: "Характеристики",
    hint: "Видимые атрибуты карточки. Заголовок необязателен.",
  },
  pogonazh_list: {
    label: "Погонаж с ценами",
    hint: "Список погонажа для межкомнатных.",
  },
  store_info: {
    label: "Магазин и услуги",
    hint: "Несколько строк: адрес, доставка, монтаж.",
  },
  text: {
    label: "Свой текст",
    hint: "Плейсхолдеры: {product_name}, {sku}, {price}, {manufacturer}, {category}, {subcategory}.",
  },
};

export const VK_ROOT_CATEGORY_OPTIONS = [
  { slug: "interior-doors", label: "Межкомнатные двери" },
  { slug: "entry-doors", label: "Входные двери" },
  { slug: "fittings", label: "Фурнитура" },
];