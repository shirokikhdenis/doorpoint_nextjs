const test = require("node:test");
const assert = require("node:assert/strict");
const sharp = require("sharp");
const { OUTPUT_SIZE, fitImageToWhiteSquare } = require("../src/lib/server/vk/vkMarketImage");

test("fitImageToWhiteSquare makes a fixed square with side margins for portrait doors", async () => {
  const portrait = await sharp({
    create: { width: 200, height: 800, channels: 3, background: { r: 10, g: 20, b: 30 } },
  })
    .jpeg()
    .toBuffer();

  const squared = await fitImageToWhiteSquare(portrait);
  const meta = await sharp(squared).metadata();
  assert.equal(meta.width, OUTPUT_SIZE);
  assert.equal(meta.height, OUTPUT_SIZE);
});

test("fitImageToWhiteSquare keeps landscape merged photos inside the square", async () => {
  const landscape = await sharp({
    create: { width: 1600, height: 900, channels: 3, background: { r: 40, g: 50, b: 60 } },
  })
    .jpeg()
    .toBuffer();

  const squared = await fitImageToWhiteSquare(landscape);
  const meta = await sharp(squared).metadata();
  assert.equal(meta.width, OUTPUT_SIZE);
  assert.equal(meta.height, OUTPUT_SIZE);
});