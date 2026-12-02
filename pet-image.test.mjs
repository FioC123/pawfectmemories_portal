import assert from "node:assert/strict";
import test from "node:test";
import {
  PET_AVATAR_JPEG_QUALITY,
  compressPetAvatar,
  firstImageFile,
  fitWithin,
  imageFileFromClipboard,
  petJpegName
} from "./pet-image.js";

test("fit keeps aspect ratio and does not enlarge a small photo", () => {
  assert.deepEqual(fitWithin(2000, 1000, 512), { width: 512, height: 256 });
  assert.deepEqual(fitWithin(100, 400, 512), { width: 100, height: 400 });
  assert.deepEqual(fitWithin(80, 80, 512), { width: 80, height: 80 });
  assert.equal(fitWithin(0, 100, 512), null);
});

test("jpeg names drop the old extension and odd characters", () => {
  assert.equal(petJpegName("Mochi Photo.PNG"), "Mochi_Photo.jpg");
  assert.equal(petJpegName("毛孩.png"), "pet.jpg");
});

test("clipboard.read returns the first image and ignores text", async () => {
  const blob = new Blob(["img"], { type: "image/png" });
  const file = await imageFileFromClipboard({
    read: async () => [{ types: ["text/plain", "image/png"], getType: async (type) => (type === "image/png" ? blob : null) }]
  });
  assert.equal(file.type, "image/png");
  assert.equal(file.name, "pasted.jpg");
  assert.equal(await imageFileFromClipboard(null), null);
  assert.equal(await imageFileFromClipboard({}), null);
  assert.equal(await imageFileFromClipboard({
    read: async () => [{ types: ["text/plain"], getType: async () => blob }]
  }), null);
});

test("clipboard and drop sources yield the first image file", () => {
  const image = new File(["img"], "p.png", { type: "image/png" });
  const text = { kind: "string", type: "text/plain", getAsFile: () => null };
  assert.equal(firstImageFile({
    items: [text, { kind: "file", type: "image/png", getAsFile: () => image }]
  }), image);
  assert.equal(firstImageFile({ files: [new File(["a"], "a.txt", { type: "text/plain" }), image] }), image);
  assert.equal(firstImageFile({ items: [text] }), null);
  assert.equal(firstImageFile(null), null);
});

test("compress draws inside 512px and returns a jpeg", async () => {
  const draws = [];
  let blobQuality = null;
  const source = new File([new Uint8Array([1, 2, 3])], "Mochi Photo.PNG", { type: "image/png" });
  const out = await compressPetAvatar(source, {
    decode: async () => ({ width: 2000, height: 1000, close() {} }),
    canvasFactory: (width, height) => ({
      width,
      height,
      getContext: () => ({ drawImage: (...args) => draws.push(args) }),
      toBlob: (cb, type, quality) => {
        blobQuality = quality;
        assert.equal(type, "image/jpeg");
        cb(new Blob([new Uint8Array([9])], { type: "image/jpeg" }));
      }
    })
  });
  assert.equal(out.type, "image/jpeg");
  assert.equal(out.name, "Mochi_Photo.jpg");
  assert.equal(blobQuality, PET_AVATAR_JPEG_QUALITY);
  assert.equal(draws[0][3], 512);
  assert.equal(draws[0][4], 256);
  assert.notEqual(out, source);
});

test("a canvas failure keeps the original file", async () => {
  const source = new File(["x"], "a.png", { type: "image/png" });
  const out = await compressPetAvatar(source, {
    decode: async () => { throw new Error("no canvas"); }
  });
  assert.equal(out, source);

  const blank = await compressPetAvatar(source, {
    decode: async () => ({ width: 0, height: 0 })
  });
  assert.equal(blank, source);
});
