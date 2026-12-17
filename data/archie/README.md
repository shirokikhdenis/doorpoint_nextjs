# Archie fittings import

1. Place the supplier price file as `price-2026-09.xls` (or pass `--xls`).
2. Generate CSV: `node scripts/archie-price-to-import-csv.mjs`
3. Import to DB: `node scripts/import-archie-catalog.js` (add `--no-images` if Yandex Disk is slow; upload photos later)
4. Audit related fittings: `node scripts/audit-related-fittings-handles.js tmp/archie-related-audit.csv`

Retail prices are read from **column 11** of the price sheet. Product photos use hyperlinks in **column 12** (often Yandex Disk).

Manufacturer attribute value: **Archie**.

## Сопутствующая фурнитура на карточке ручки

Подбор учитывает только товары **с фото** в каталоге. После импорта с `--no-images` залейте `imageUrl` повторным импортом или вручную в админке.

Проверка только Archie: `node scripts/audit-archie-handles.js`.