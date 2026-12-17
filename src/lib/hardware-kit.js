const clampCount = (value, min, max) => {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
};

/**
 * Смета комплекта: ручка на каждую дверь, фиксатор на выбранные,
 * магнитная защёлка на остальные, петли выбранного вида.
 */
const buildHardwareKitQuote = ({
  doorCount,
  fixatorCount,
  hingeType,
  butterflyHingesPerDoor,
  hiddenHingesPerDoor,
  handle,
  magneticLatch,
  fixator,
  butterflyHinge,
  hiddenHinge,
}) => {
  const doors = clampCount(doorCount, 1, 30);
  const withFixator = clampCount(fixatorCount, 0, doors);
  const latchQty = doors - withFixator;
  const hidden = hingeType === "hidden";
  const perDoor = clampCount(hidden ? hiddenHingesPerDoor : butterflyHingesPerDoor, 1, 6);
  const hinge = hidden ? hiddenHinge : butterflyHinge;

  const lines = [
    { role: "handle", label: "Ручка", quantity: doors, part: handle || null },
    ...(latchQty > 0
      ? [{ role: "magnetic_latch", label: "Защёлка", quantity: latchQty, part: magneticLatch || null }]
      : []),
    ...(withFixator > 0
      ? [{ role: "fixator", label: "Фиксатор", quantity: withFixator, part: fixator || null }]
      : []),
    {
      role: "hinge",
      label: hidden ? "Скрытые петли" : "Петли-бабочки",
      quantity: doors * perDoor,
      part: hinge || null,
    },
  ].map((line) => ({
    ...line,
    missing: !line.part,
    sum: line.part ? (Number(line.part.price) || 0) * line.quantity : 0,
  }));

  return {
    doorCount: doors,
    fixatorCount: withFixator,
    lines,
    canAdd: Boolean(handle) && lines.every((line) => !line.missing),
    total: lines.reduce((sum, line) => sum + line.sum, 0),
  };
};

module.exports = { buildHardwareKitQuote };
