const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  parseRetailPrice,
  parseSectionNumber,
  normalizeShade,
  splitArticleModelColor,
  buildCsvRowFromPriceRow,
  assignSectionsAndBuildCsvRows,
  MANUFACTURER,
} = require("../src/lib/server/domain/archieFittingsImport");

test("parseRetailPrice reads column 11 style values", () => {
  assert.equal(parseRetailPrice("        4 790   "), 4790);
  assert.equal(parseRetailPrice("390"), 390);
  assert.equal(parseRetailPrice("-            10"), null);
});

test("parseSectionNumber extracts section index", () => {
  assert.equal(parseSectionNumber("12. Петли дверные"), 12);
  assert.equal(parseSectionNumber("1. Ручки"), 1);
});

test("splitArticleModelColor splits model and color tail", () => {
  assert.deepEqual(splitArticleModelColor("L040 120IMP"), {
    model: "L040",
    colorCode: "120IMP",
    displayArticle: "L040 120IMP",
  });
  assert.deepEqual(splitArticleModelColor("OL-L IMP").model, "OL-L");
});

test("buildCsvRowFromPriceRow builds handle row with rosette from section", () => {
  const row = buildCsvRowFromPriceRow({
    supplierCode: "940002024032",
    article: "L040 120IMP",
    description: "Императорское золото",
    price: 4790,
    imageUrl: "https://disk.yandex.ru/i/example",
    sectionNum: 1,
  });
  assert.ok(row);
  assert.equal(row.sku, "ARCHIE-940002024032");
  assert.equal(row["attr:manufacturer"], MANUFACTURER);
  assert.equal(row["attr:rosette"], "Квадрат");
  assert.equal(row.model_key, "archie-l040");
  assert.match(row.name, /Дверные ручки Archie/);
});

test("assignSectionsAndBuildCsvRows follows section headers", () => {
  const { csvRows } = assignSectionsAndBuildCsvRows([
    { article: "1. Ручки:", description: "", supplierCode: "", priceRaw: "", imageUrl: "" },
    {
      supplierCode: "940002024032",
      article: "L040 120IMP",
      description: "Императорское золото",
      priceRaw: "4790",
      imageUrl: "",
    },
    { article: "22. Замки", description: "", supplierCode: "", priceRaw: "", imageUrl: "" },
    {
      supplierCode: "999",
      article: "LOCK 01",
      description: "Хром",
      priceRaw: "5000",
      imageUrl: "",
    },
  ]);
  assert.equal(csvRows.length, 1);
  assert.equal(csvRows[0].sku, "ARCHIE-940002024032");
});