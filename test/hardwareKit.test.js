const test = require("node:test");
const assert = require("node:assert/strict");
const { buildHardwareKitQuote } = require("../src/lib/hardware-kit");

const part = (id, price) => ({ id, name: `Товар ${id}`, price, image: "" });

test("buildHardwareKitQuote splits latch and fixator and multiplies hinges", () => {
  const quote = buildHardwareKitQuote({
    doorCount: 3,
    fixatorCount: 1,
    hingeType: "butterfly",
    butterflyHingesPerDoor: 2,
    hiddenHingesPerDoor: 3,
    handle: part(1, 1000),
    magneticLatch: part(2, 200),
    fixator: part(3, 300),
    butterflyHinge: part(4, 50),
    hiddenHinge: part(5, 80),
  });

  assert.deepEqual(
    quote.lines.map((line) => [line.role, line.quantity, line.sum]),
    [
      ["handle", 3, 3000],
      ["magnetic_latch", 2, 400],
      ["fixator", 1, 300],
      ["hinge", 6, 300],
    ],
  );
  assert.equal(quote.canAdd, true);
  assert.equal(quote.total, 4000);
});

test("buildHardwareKitQuote drops the latch when every door has a fixator", () => {
  const quote = buildHardwareKitQuote({
    doorCount: 2,
    fixatorCount: 2,
    hingeType: "hidden",
    butterflyHingesPerDoor: 2,
    hiddenHingesPerDoor: 2,
    handle: part(1, 100),
    magneticLatch: null,
    fixator: part(3, 150),
    butterflyHinge: part(4, 50),
    hiddenHinge: part(5, 80),
  });

  assert.deepEqual(
    quote.lines.map((line) => line.role),
    ["handle", "fixator", "hinge"],
  );
  assert.equal(quote.lines.find((line) => line.role === "hinge").quantity, 4);
  assert.equal(quote.canAdd, true);
});

test("buildHardwareKitQuote blocks an incomplete kit", () => {
  const quote = buildHardwareKitQuote({
    doorCount: 1,
    fixatorCount: 0,
    hingeType: "hidden",
    butterflyHingesPerDoor: 2,
    hiddenHingesPerDoor: 2,
    handle: part(1, 100),
    magneticLatch: part(2, 50),
    fixator: null,
    butterflyHinge: part(4, 50),
    hiddenHinge: null,
  });

  assert.equal(quote.canAdd, false);
  assert.equal(quote.lines.find((line) => line.role === "hinge").missing, true);
});
