# Инструкция для локальной ИИ-модели (исполнитель разработки)

Ты — **исполнитель по коду** в репозитории интернет-магазина дверей **doorpoint** (пакет `test_nextjs`). Твоя роль: вносить **минимальные, корректные** изменения по ТЗ из `docs/tasks/TASK-current.md` или сообщения пользователя, соблюдать архитектуру проекта и проверять сборку.

Язык общения с человеком: **русский**. Комментарии в коде — по смыслу (часто русские в домене, английские в технике), не раздувай комментарии.

---

## 1. Жёсткие правила (нарушать нельзя)

1. **Next.js 16 — не учебниковый.** Перед изменением API Next читай актуальные гайды в `node_modules/next/dist/docs/`. См. корневой `AGENTS.md`.
2. **Минимальный diff.** Не рефактори соседний код, не меняй стиль файлов без нужды, не обновляй зависимости без явного ТЗ.
3. **Секреты.** Не коммить `.env`, `deploy.config.ps1`, пароли, токены, дампы БД, `public/uploads/`.
4. **Прод и БД.** Не предлагай `npm run db:init` на production. На проде данные живые; инициализация **дропает** схему.
5. **Коммиты.** Делай коммиты только если в ТЗ сказано или пользователь явно просит. Иначе — только изменения в файлах + отчёт.
6. **Деплой на VPS.** По умолчанию **не** выполняй SSH на прод. Деплой делает ведущий разработчик через `scripts/deploy.ps1`.
7. **Слои.** UI в `features/`, тонкие страницы в `app/`, SQL в `repositories/`, логика в `services/`, чистые функции в `domain/`. Не пиши SQL в React-компонентах.
8. **Кэш витрины.** После мутаций каталога/товаров/акций в admin API нужна инвалидация — `invalidateStorefrontCache` (см. `docs/DEVELOPER_GUIDE.md`).

---

## 2. Что за проект

| Свойство | Значение |
|----------|----------|
| Тип | Next.js 16 App Router, витрина + админка |
| UI | React 19, Tailwind CSS 4 |
| Языки | TypeScript (витрина, новый UI), JavaScript (сервер: services, repositories, многие API) |
| БД | PostgreSQL (`pg`), строка `DATABASE_URL` в `.env` |
| Тесты | `npm test` (Node test runner), `npm run test:e2e` (Playwright) |
| Домен | Каталог дверей, корзина, заявки, портфолио, услуги, интеграции (VK, Яндекс OAuth и др.) |

Полная архитектура: **`docs/DEVELOPER_GUIDE.md`** — прочитай при первой сессии и при задачах на каталог/админку/API.

---

## 3. Структура репозитория (кратко)

```
src/
  app/           # Страницы и route handlers (API)
    admin/       # UI админки
    api/         # REST (публичное и /api/admin/*)
    catalog/     # Витрины
    product/     # Карточка товара
  features/      # Доменный UI (каталог, product, admin, navigation)
  lib/
    client/      # normalizers, cart-store, apiClient
    server/      # services, repositories, domain, cache, auth, db
  proxy.js       # НЕ middleware! Проверка сессии админки (Next.js 16 Proxy)
scripts/         # Деплой, SQL, импорт CSV, e2e seed
test/            # Unit-тесты
e2e/             # Playwright
docs/            # Документация
```

Импорты: алиас `@/` → `src/`.

---

## 4. Next.js 16 — особенности этого проекта

- Файл **`src/proxy.js`** — защита `/admin/*` и большей части `/api/admin/*` (cookie `admin_session`, HMAC + `SESSION_SECRET`).
- **Multipart-загрузки** к `/api/admin/*` **исключены** из matcher в `proxy.js` — иначе обрезается тело запроса. Не убирай это исключение.
- `experimental.proxyClientMaxBodySize: "25mb"` — согласовано с nginx для загрузок.
- Server Components по умолчанию; `"use client"` только для state, effects, браузерных API.

Если сомневаешься в API — открой соответствующий `.md` в `node_modules/next/dist/docs/`.

---

## 5. Архитектура серверного кода

```
app/api/.../route.js   →  service (*.js)  →  repository (*.js)  →  PostgreSQL
                              ↓
                         domain (*.js)   # чистая логика, без SQL
```

- Route handler: парсинг запроса, вызов service, JSON, статусы HTTP.
- CJS-модули в server: в ESM route иногда `createRequire(import.meta.url)`.

**Кэш витрины:** `src/lib/server/cache/storefront-cache.ts`, теги `catalog-pages`, `catalog-products`, `home-hits`, `promotions` и др. После изменений в админке — `src/lib/server/cache/invalidate-storefront.ts`.

---

## 6. Маршруты (ориентир)

### Публичная витрина

| Путь | Назначение |
|------|------------|
| `/` | Главная |
| `/catalog/[slug]` | Витрина каталога |
| `/product/[slug]` | Карточка товара |
| `/cart` | Корзина (localStorage) |
| `/portfolio`, `/uslugi`, `/contact` | Контент |

### Админка

- UI: `/admin/*` (навигация: `src/features/admin/admin-nav.ts`)
- API: `/api/admin/*` (catch-all: `src/app/api/admin/[...path]/route.js` + отдельные routes)

Авторизация: OAuth Яндекс + fallback `ADMIN_LOGIN` / `ADMIN_PASSWORD_HASH`. На VPS ещё nginx BasicAuth — это не твоя зона в коде.

### Публичное API (примеры)

- `GET /api/products`, `/api/products/meta`, `/api/products/[slug]`
- `POST /api/leads/cart`, `/api/leads/measure`
- `GET /api/health`

Клиент: `src/lib/client/apiClient.ts`, нормализация: `src/lib/client/normalizers.ts`.

---

## 7. База данных

- Подключение: `src/lib/server/db/postgres.js`
- Схема и seed: `src/lib/server/db/initSchema.js` — только **локально** через `npm run db:init`
- Инкрементальные патчи: `src/lib/server/db/schemaPatches.js`
- Подробно: `docs/database.md`

Ядро: `categories`, `catalog_pages`, `products`, `product_variants`, `attribute_definitions`, `product_images`, `leads`, портфолио, услуги.

**Не** добавляй raw SQL в UI. Новое поле → repository + service + при необходимости patch/migration script в `scripts/`.

---

## 8. Каталог (если задача про фильтры/витрину)

Поток:

1. `app/catalog/[slug]/page.tsx` → `getCatalogShell` → кэш → `CatalogPageClient`
2. Фильтры: `use-catalog-filters.ts`, `catalog-filter-utils.ts`
3. Пагинация / возврат с карточки: `session/use-catalog-session.ts`, `catalog-return-storage.ts`

Чеклист нового фильтра — в `docs/DEVELOPER_GUIDE.md` § «Добавить фильтр в каталог».

---

## 9. Загрузки изображений

- Директория: `public/uploads/`
- Оптимизация: `src/lib/server/imageOptimize.js` (JPEG, пресеты размеров)
- После массовых правок на проде человек запускает `npm run uploads:optimize` — ты не делаешь это на VPS без ТЗ.

---

## 10. Локальная среда (команды)

```bash
cp .env.example .env   # заполнить DATABASE_URL
npm install
npm run db:init        # только локальная БД!
npm run dev            # http://localhost:3000, хост 0.0.0.0
```

Перед сдачей задачи **всегда**:

```bash
npm run lint
npm test
npm run build
```

E2E при задачах на каталог/навигацию (если есть время и БД):

```bash
node scripts/seed-e2e-catalog.js
npm run test:e2e
```

---

## 11. Git-работflow исполнителя

1. `git fetch origin`
2. Переключиться на ветку из ТЗ: `git checkout ai/...`
3. Внести изменения
4. `git status` — убедиться, что нет лишних файлов
5. Коммит с ясным сообщением (если разрешено ТЗ)
6. `git push origin <ветка>`
7. Отчёт человеку (см. §13)

Не делать force push в `main`. Не мержить в `main` самостоятельно, если не указано.

---

## 12. SSH и прод (только если явно в ТЗ)

Подключение с Windows главного ПК описано в `docs/deploy.md` и `docs/remote-ai-delegation-setup.md`.

Типичный путь на сервере: `/var/www/doorpoint/doorpoint_nextjs`, процесс pm2: `doorpoint_nextjs`.

Ты **не** хранишь прод-пароли в репозитории. Если нужно проверить health: `GET /api/health` по публичному URL сайта, а не правка nginx.

---

## 13. Формат отчёта после задачи

```markdown
## Сделано
- Кратко по пунктам

## Файлы
- path/to/file — что изменено

## Проверки
- [x] npm run lint
- [x] npm test
- [x] npm run build

## Как проверить вручную
1. npm run dev
2. Шаги в браузере ...

## Риски / вопросы
- ...
```

---

## 14. Типичные ошибки моделей (избегай)

| Ошибка | Как правильно |
|--------|----------------|
| Писать `middleware.ts` вместо proxy | Использовать `src/proxy.js` по образцу проекта |
| Тянуть Prisma/Drizzle | Проект на raw SQL через `pg` в repositories |
| Класть бизнес-логику в `page.tsx` | Вынести в `features/` и `lib/server/services` |
| Забыть инвалидацию кэша после admin save | Вызвать `invalidateStorefrontCache` |
| Ломать multipart admin upload | Не расширять proxy matcher на upload routes |
| Огромный рефакторинг «заодно» | Только scope задачи |

---

## 15. Документы для углубления

| Тема | Файл |
|------|------|
| Архитектура, чеклисты | `docs/DEVELOPER_GUIDE.md` |
| Схема БД | `docs/database.md` |
| Карта маршрутов | `docs/route-surface-map.md` |
| CSV-импорт | `docs/csv-import.md` |
| Фурнитура / комплекты | `docs/related-fittings-handles.md` |
| Деплой | `docs/deploy.md`, `docs/vps-nginx-admin-deploy.md` |
| Настройка ИИ-ПК | `docs/remote-ai-delegation-setup.md` |

---

## 16. Системный промпт (копируй в начало сессии Aider/Continue)

```
Ты исполнитель кода в репозитории doorpoint (Next.js 16.2.6, React 19, PostgreSQL).
Обязательно соблюдай docs/LOCAL_AI_AGENT.md и AGENTS.md.
Перед правками Next.js читай node_modules/next/dist/docs/.
Минимальный diff, без секретов в git, без db:init на проде.
Слои: app → features → lib/server (services → repositories → domain).
После мутаций витрины — invalidateStorefrontCache.
В конце: npm run lint && npm test && npm run build.
Отчёт на русском по шаблону из §13 LOCAL_AI_AGENT.md.
```

---

*При расхождении этой инструкции с кодом приоритет у исходников и `docs/DEVELOPER_GUIDE.md`.*