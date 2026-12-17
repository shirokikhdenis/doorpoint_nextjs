const sharp = require("sharp");
const { fitImageToWhiteSquare, OUTPUT_SIZE } = require("./vkMarketImage");

const COLLAGE_CELL = Math.floor(OUTPUT_SIZE / 2);

const resizeCell = (buffer) =>
  sharp(buffer).resize(COLLAGE_CELL, COLLAGE_CELL, { fit: "cover" }).jpeg({ quality: 88 }).toBuffer();

const compositeOnWhite = async (layers) => {
  return sharp({
    create: {
      width: OUTPUT_SIZE,
      height: OUTPUT_SIZE,
      channels: 3,
      background: { r: 255, g: 255, b: 255 },
    },
  })
    .composite(layers)
    .jpeg({ quality: 90, mozjpeg: true })
    .toBuffer();
};

const layoutCollageLayers = (cellBuffers) => {
  const n = cellBuffers.length;
  if (n <= 0) return [];

  const at = (col, row, index) => ({
    input: cellBuffers[index],
    left: col * COLLAGE_CELL,
    top: row * COLLAGE_CELL,
  });

  if (n === 1) {
    return [
      {
        input: cellBuffers[0],
        left: Math.floor((OUTPUT_SIZE - COLLAGE_CELL) / 2),
        top: Math.floor((OUTPUT_SIZE - COLLAGE_CELL) / 2),
      },
    ];
  }
  if (n === 2) {
    return [at(0, 0, 0), { input: cellBuffers[1], left: COLLAGE_CELL, top: 0 }];
  }
  if (n === 3) {
    return [
      at(0, 0, 0),
      at(1, 0, 1),
      {
        input: cellBuffers[2],
        left: Math.floor((OUTPUT_SIZE - COLLAGE_CELL) / 2),
        top: COLLAGE_CELL,
      },
    ];
  }
  return [at(0, 0, 0), at(1, 0, 1), at(0, 1, 2), at(1, 1, 3)];
};

/** Коллаж из 1–4 квадратных кадров дверей на белом поле 1200×1200. */
const buildDoorCollageBuffer = async (squareBuffers) => {
  const list = squareBuffers.filter(Boolean).slice(0, 4);
  if (list.length === 0) {
    throw new Error("Нет изображений для коллажа обложки подборки");
  }
  if (list.length === 1) {
    return list[0];
  }
  const cells = await Promise.all(list.map((buffer) => resizeCell(buffer)));
  return compositeOnWhite(layoutCollageLayers(cells));
};

const buildLogoCoverBuffer = async (buffer) =>
  fitImageToWhiteSquare(buffer, { marginRatio: 0.12 });

module.exports = {
  buildDoorCollageBuffer,
  buildLogoCoverBuffer,
  COLLAGE_CELL,
};