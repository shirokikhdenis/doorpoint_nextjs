const sharp = require("sharp");

const WHITE = { r: 255, g: 255, b: 255 };
/** Единый размер для VK: квадрат с полями, чтобы cover в приложении не резал дверь. */
const OUTPUT_SIZE = 1200;
const SAFE_MARGIN_RATIO = 0.08;

/**
 * Вписывает изображение в белый квадрат фиксированного размера с полями по краям.
 * Портретные двери получают поля слева/справа, широкие склейки — сверху/снизу.
 */
const fitImageToWhiteSquare = async (buffer, { marginRatio = SAFE_MARGIN_RATIO } = {}) => {
  const meta = await sharp(buffer).rotate().metadata();
  const width = Number(meta.width) || 1;
  const height = Number(meta.height) || 1;
  const inner = Math.round(OUTPUT_SIZE * (1 - 2 * marginRatio));
  const scale = Math.min(inner / width, inner / height);
  const resizedW = Math.max(1, Math.round(width * scale));
  const resizedH = Math.max(1, Math.round(height * scale));
  const left = Math.round((OUTPUT_SIZE - resizedW) / 2);
  const top = Math.round((OUTPUT_SIZE - resizedH) / 2);

  const resized = await sharp(buffer).rotate().resize(resizedW, resizedH, { fit: "fill" }).toBuffer();

  return sharp({
    create: { width: OUTPUT_SIZE, height: OUTPUT_SIZE, channels: 3, background: WHITE },
  })
    .composite([{ input: resized, left, top }])
    .jpeg({ quality: 90, mozjpeg: true })
    .toBuffer();
};

module.exports = {
  OUTPUT_SIZE,
  SAFE_MARGIN_RATIO,
  fitImageToWhiteSquare,
};