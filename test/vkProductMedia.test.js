const test = require("node:test");
const assert = require("node:assert/strict");
const {
  collectProductGalleryUrls,
  buildVkPhotoPlan,
  resolvePrimaryImageUrl,
} = require("../src/lib/server/vk/vkProductMedia");

const siteUrl = "https://doorpoint29.ru";

test("resolvePrimaryImageUrl prefers merged image for entrance doors", () => {
  const url = resolvePrimaryImageUrl(
    {
      mergedImageUrl: "/uploads/merged/door_merged.jpg",
      imageUrls: ["/uploads/outside.jpg", "/uploads/inside.jpg"],
    },
    siteUrl,
  );
  assert.equal(url, "https://doorpoint29.ru/uploads/merged/door_merged.jpg");
});

test("buildVkPhotoPlan keeps merged first and originals as extras", () => {
  const plan = buildVkPhotoPlan(
    {
      mergedImageUrl: "/uploads/merged/door_merged.jpg",
      imageUrls: ["/uploads/merged/door_merged.jpg", "/uploads/outside.jpg", "/uploads/inside.jpg"],
    },
    siteUrl,
  );
  assert.equal(plan.primaryUrl, "https://doorpoint29.ru/uploads/merged/door_merged.jpg");
  assert.deepEqual(
    collectProductGalleryUrls(
      {
        mergedImageUrl: "/uploads/merged/door_merged.jpg",
        imageUrls: ["/uploads/merged/door_merged.jpg", "/uploads/outside.jpg"],
      },
      siteUrl,
    ),
    [
      "https://doorpoint29.ru/uploads/merged/door_merged.jpg",
      "https://doorpoint29.ru/uploads/outside.jpg",
    ],
  );
  assert.equal(plan.extraUrls.length, 2);
});