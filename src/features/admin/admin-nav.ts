export type AdminNavItem = {
  href: string;
  label: string;
  /** Exact match only (e.g. /admin dashboard) */
  exact?: boolean;
};

export type AdminNavGroup = {
  label: string;
  items: AdminNavItem[];
};

export const ADMIN_NAV_GROUPS: AdminNavGroup[] = [
  {
    label: "Работа",
    items: [
      { href: "/admin/leads", label: "Заявки" },
      { href: "/admin/fin", label: "Финучёт" },
      { href: "/admin/configurator", label: "Конфигуратор" },
      { href: "/admin/install-calendar", label: "График доставки/монтажа" },
      { href: "/admin/arrivals", label: "Приходы" },
      { href: "/admin/exhibition", label: "Учёт выставки" },
      { href: "/admin/direct-creatives", label: "Креативы Директ" },
      { href: "/admin/booklets", label: "Буклеты" },
    ],
  },
  {
    label: "Каталог",
    items: [
      { href: "/admin/products", label: "Товары" },
      { href: "/admin/stock", label: "Остатки" },
      { href: "/admin/dveri-catalog", label: "Каталог Dveri" },
      { href: "/admin/import", label: "Импорт CSV" },
      { href: "/admin/vk-sync", label: "Синхронизация VK" },
      { href: "/admin/vk-description", label: "Описания VK" },
    ],
  },
  {
    label: "Витрина",
    items: [
      { href: "/admin/catalog-pages", label: "Витрины каталога" },
      { href: "/admin/catalog-labels", label: "Ярлыки витрин" },
      { href: "/admin/factories", label: "Фабрики" },
      { href: "/admin/factory-collections", label: "Коллекции фабрик" },
      { href: "/admin/door-finishes", label: "Покрытия дверей" },
      { href: "/admin/promotions", label: "Акции на главной" },
      { href: "/admin/door-of-week", label: "Дверь недели" },
      { href: "/admin/home-in-stock", label: "Двери в наличии" },
      { href: "/admin/home-sections", label: "Блоки на главной" },
      { href: "/admin/home-factory-logos", label: "Логотипы на главной" },
      { href: "/admin/related-fittings", label: "Сопутствующая фурнитура" },
    ],
  },
  {
    label: "Фронтенд",
    items: [
      { href: "/admin/frontend-cards", label: "Карточки" },
    ],
  },
  {
    label: "Контент",
    items: [
      { href: "/admin/portfolio", label: "Портфолио" },
      { href: "/admin/arma-photos", label: "Арма фото" },
      { href: "/admin/testimonials", label: "Отзывы" },
      { href: "/admin/services", label: "Услуги" },
    ],
  },
  {
    label: "Структура",
    items: [
      { href: "/admin", label: "Категории", exact: true },
      { href: "/admin/attributes", label: "Атрибуты" },
    ],
  },
  {
    label: "Система",
    items: [
      { href: "/admin/seo", label: "SEO" },
      { href: "/admin/settings", label: "Настройки" },
    ],
  },
];

const PAGE_TITLES: Record<string, string> = {
  "/admin": "Категории",
  "/admin/leads": "Заявки",
  "/admin/fin": "Финучёт",
  "/admin/configurator": "Конфигуратор",
  "/admin/install-calendar": "График доставки/монтажа",
  "/admin/arrivals": "Приходы",
  "/admin/exhibition": "Учёт выставки",
  "/admin/direct-creatives": "Креативы Директ",
  "/admin/booklets": "Буклеты",
  "/admin/products": "Товары",
  "/admin/stock": "Остатки",
  "/admin/dveri-catalog": "Каталог Dveri",
  "/admin/import": "Импорт CSV",
  "/admin/vk-sync": "Синхронизация VK",
  "/admin/vk-description": "Описания VK",
  "/admin/catalog-pages": "Витрины каталога",
  "/admin/catalog-labels": "Ярлыки витрин",
  "/admin/factories": "Фабрики",
  "/admin/factory-collections": "Коллекции фабрик",
  "/admin/door-finishes": "Покрытия дверей",
  "/admin/promotions": "Акции на главной",
  "/admin/door-of-week": "Дверь недели",
  "/admin/home-in-stock": "Двери в наличии",
  "/admin/home-sections": "Блоки на главной",
  "/admin/home-factory-logos": "Логотипы на главной",
  "/admin/related-fittings": "Сопутствующая фурнитура",
  "/admin/frontend-cards": "Фронтенд-карточки",
  "/admin/portfolio": "Портфолио",
  "/admin/arma-photos": "Арма фото",
  "/admin/testimonials": "Отзывы",
  "/admin/services": "Услуги",
  "/admin/attributes": "Атрибуты",
  "/admin/seo": "SEO",
  "/admin/settings": "Настройки",
};

export const isAdminNavItemActive = (item: AdminNavItem, pathname: string) => {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
};

export const getAdminPageTitle = (pathname: string): string => {
  if (PAGE_TITLES[pathname]) return PAGE_TITLES[pathname];
  if (pathname.startsWith("/admin/leads/")) return "Заявка";
  return "Админка";
};

export const getAdminBreadcrumbs = (
  pathname: string,
): Array<{ href?: string; label: string }> => {
  const crumbs: Array<{ href?: string; label: string }> = [{ href: "/admin", label: "Админка" }];

  if (pathname === "/admin") return crumbs;

  if (pathname.startsWith("/admin/leads/")) {
    crumbs.push({ href: "/admin/leads", label: "Заявки" });
    crumbs.push({ label: "Детали" });
    return crumbs;
  }

  const title = getAdminPageTitle(pathname);
  if (title !== "Админка") {
    crumbs.push({ label: title });
  }
  return crumbs;
};
