import assert from "node:assert/strict";
import test from "node:test";
import { applySlipUpload } from "./payment-times.js";
import { gatePortalPatch } from "./portal-view.js";
import {
  DEPOSIT_PAID_LABEL,
  DEPOSIT_PAID_STATUS,
  PAYMENT_SLIP_JPEG_QUALITY,
  PAYMENT_SLIP_MAX_EDGE,
  SLIP_PASTE_FALLBACK,
  SLIP_PROMOTED_TOAST,
  compressPaymentSlip,
  describePasteFocus,
  handleImagePasteEvent,
  portalFieldsForSlip,
  promotePaymentOnSlip,
  readClipboardImage,
  routeImagePaste,
  slipRecordPatch,
  slipUploadedToast
} from "./payment-slip.js";

function chain(...nodes) {
  for (let i = 0; i < nodes.length; i += 1) nodes[i].parentElement = nodes[i + 1] || null;
  return nodes[0];
}

test("clipboard read returns an image and fails soft when denied", async () => {
  const blob = new Blob(["img"], { type: "image/png" });
  const file = await readClipboardImage({
    read: async () => [{ types: ["image/png"], getType: async () => blob }]
  });
  assert.equal(file.type, "image/png");
  assert.equal(await readClipboardImage(null), null);
  assert.equal(await readClipboardImage({ read: async () => { throw new Error("denied"); } }), null);
  assert.equal(await readClipboardImage({ read: async () => [{ types: ["text/plain"], getType: async () => blob }] }), null);
  assert.equal(SLIP_PASTE_FALLBACK, "請按 Cmd+V / Ctrl+V 貼上圖片");
});

test("Cmd+V routes to the focused slip and not the pet avatar", () => {
  const slipField = chain(
    { tagName: "INPUT", type: "datetime-local", dataset: {} },
    { tagName: "DIV", dataset: { slip: "deposit" } }
  );
  assert.deepEqual(routeImagePaste(slipField), { type: "slip", id: "deposit" });

  const petName = chain(
    { tagName: "INPUT", type: "text", dataset: { petName: "1" } },
    { tagName: "DIV", dataset: { petIndex: "1" } }
  );
  assert.deepEqual(routeImagePaste(petName), { type: "pet", index: 1 });

  const notes = chain({ tagName: "TEXTAREA", dataset: {} }, { tagName: "DIV", dataset: {} });
  assert.equal(routeImagePaste(notes), null);
  assert.equal(describePasteFocus(notes).inTextField, true);

  const idle = chain({ tagName: "DIV", dataset: {} });
  assert.equal(routeImagePaste(idle), null);

  const balanceBtn = chain(
    { tagName: "BUTTON", dataset: { slipPaste: "balance" } },
    { tagName: "DIV", dataset: { slip: "balance" } },
    { tagName: "DIV", dataset: { petIndex: "0" } }
  );
  assert.deepEqual(routeImagePaste(balanceBtn), { type: "slip", id: "balance" });
});

test("an image paste event follows the route and ignores text", () => {
  const image = new File(["img"], "slip.png", { type: "image/png" });
  const slips = [];
  const pets = [];
  const slipTarget = chain(
    { tagName: "DIV", dataset: { slip: "deposit" } }
  );
  let prevented = false;
  const route = handleImagePasteEvent({
    target: slipTarget,
    clipboardData: { files: [image] },
    preventDefault() { prevented = true; }
  }, {
    onSlip: (id, file) => slips.push([id, file]),
    onPet: (index, file) => pets.push([index, file])
  });
  assert.deepEqual(route, { type: "slip", id: "deposit" });
  assert.equal(prevented, true);
  assert.equal(slips.length, 1);
  assert.equal(slips[0][0], "deposit");
  assert.equal(pets.length, 0);

  const notes = chain({ tagName: "TEXTAREA", dataset: {} });
  const skipped = handleImagePasteEvent({
    target: notes,
    clipboardData: { files: [image] },
    preventDefault() { throw new Error("should not steal a text paste"); }
  }, { onSlip: () => slips.push("nope"), onPet: () => pets.push("nope") });
  assert.equal(skipped, null);
  assert.equal(slips.length, 1);

  const textOnly = handleImagePasteEvent({
    target: slipTarget,
    clipboardData: { files: [new File(["a"], "a.txt", { type: "text/plain" })] },
    preventDefault() { throw new Error("text has no image"); }
  });
  assert.equal(textOnly, null);
});

test("payment slips stay readable at 1600px instead of the 512px avatar size", async () => {
  const draws = [];
  let blobQuality = null;
  const source = new File([new Uint8Array([1, 2, 3])], "fps-slip.PNG", { type: "image/png" });
  const out = await compressPaymentSlip(source, {
    decode: async () => ({ width: 4000, height: 3000, close() {} }),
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
  assert.equal(blobQuality, PAYMENT_SLIP_JPEG_QUALITY);
  assert.equal(draws[0][3], PAYMENT_SLIP_MAX_EDGE);
  assert.equal(draws[0][4], 1200);
  assert.notEqual(draws[0][3], 512);

  const smallDraws = [];
  await compressPaymentSlip(source, {
    decode: async () => ({ width: 900, height: 600, close() {} }),
    canvasFactory: (width, height) => ({
      width,
      height,
      getContext: () => ({ drawImage: (...args) => smallDraws.push(args) }),
      toBlob: (cb) => cb(new Blob([new Uint8Array([9])], { type: "image/jpeg" }))
    })
  });
  assert.equal(smallDraws[0][3], 900);
  assert.equal(smallDraws[0][4], 600);
});

test("a slip promotes unpaid orders to 已付訂金 and leaves deposit or full alone", () => {
  const fromUnpaid = promotePaymentOnSlip({ paymentStatus: "unpaid", status: "col-new" });
  assert.equal(fromUnpaid.promoted, true);
  assert.equal(fromUnpaid.paymentStatus, DEPOSIT_PAID_STATUS);
  assert.equal(fromUnpaid.label, DEPOSIT_PAID_LABEL);
  assert.equal(slipUploadedToast("deposit", fromUnpaid), SLIP_PROMOTED_TOAST);
  assert.equal(SLIP_PROMOTED_TOAST, "已上載入數紙，狀態已自動更新為「已付訂金」");

  const legacyUnpaid = promotePaymentOnSlip({ depositPaid: false, status: "col-new" });
  assert.equal(legacyUnpaid.promoted, true);
  assert.equal(legacyUnpaid.paymentStatus, "deposit");

  const upper = promotePaymentOnSlip({ paymentStatus: "UNPAID" });
  assert.equal(upper.promoted, true);

  for (const current of ["deposit", "full", "Deposit", "FULL"]) {
    const next = promotePaymentOnSlip({ paymentStatus: current, status: "col-pick-photos" });
    assert.equal(next.promoted, false, current);
    assert.equal(next.paymentStatus, current.toLowerCase());
    assert.equal(portalFieldsForSlip(next), null);
  }

  const alreadyPaid = promotePaymentOnSlip({ depositPaid: true, status: "col-basic-edit" });
  assert.equal(alreadyPaid.promoted, false);
  assert.equal(alreadyPaid.paymentStatus, "deposit");

  const laterWorkflow = promotePaymentOnSlip({
    status: "col-completed",
    paymentStatus: "full"
  });
  assert.equal(laterWorkflow.promoted, false);
  assert.equal(laterWorkflow.paymentStatus, "full");

  const unknown = promotePaymentOnSlip({ paymentStatus: "partial", status: "col-final-retouch" });
  assert.equal(unknown.promoted, false);
  assert.equal(unknown.paymentStatus, "partial");

  assert.equal(slipUploadedToast("balance", { promoted: false }), "尾數入數紙上傳成功！");
  assert.equal(slipUploadedToast("deposit", { promoted: false }), "訂金入數紙上傳成功！");
});

test("the saved slip patch promotes only from earlier than 已付訂金 and keeps a typed 入數 time", () => {
  const now = new Date("2026-06-01T02:30:45.000Z");
  const stamp = applySlipUpload({ receivedAt: "" }, now);
  const promotion = promotePaymentOnSlip({ paymentStatus: "unpaid", status: "col-new" });
  const patch = slipRecordPatch("deposit", {
    url: "https://example.com/slip.jpg",
    stamp,
    existing: { paymentStatus: "unpaid", status: "col-new" },
    promotion
  });
  assert.equal(patch.depositReceiptUrl, "https://example.com/slip.jpg");
  assert.equal(patch.depositSlipUploadedAt, stamp.slipUploadedAt);
  assert.equal(patch.depositDate, stamp.legacyDate);
  assert.equal(patch.depositReceivedAt, stamp.slipUploadedAt.replace(/:\d{2}\.\d{3}Z$/, ":00.000Z"));
  assert.equal(patch.paymentStatus, "deposit");
  assert.equal(patch.depositPaid, true);
  assert.equal("status" in patch, false);
  assert.deepEqual(portalFieldsForSlip(promotion), { paymentStatus: "deposit", depositPaid: true });

  const kept = slipRecordPatch("balance", {
    url: "https://example.com/balance.jpg",
    stamp,
    existing: {
      paymentStatus: "full",
      status: "col-pick-photos",
      balanceReceivedAt: "2026-01-02T03:04:00.000Z"
    },
    promotion: promotePaymentOnSlip({ paymentStatus: "full", status: "col-pick-photos" })
  });
  assert.equal(kept.balanceReceiptUrl, "https://example.com/balance.jpg");
  assert.equal(kept.balanceReceivedAt, "2026-01-02T03:04:00.000Z");
  assert.equal("paymentStatus" in kept, false);
  assert.equal("depositPaid" in kept, false);
  assert.equal("status" in kept, false);

  const mirror = gatePortalPatch(
    { status: "col-new", galleryUrl: "https://drive.google.com/drive/folders/abc", paymentStatus: "unpaid" },
    portalFieldsForSlip(promotion)
  );
  assert.deepEqual(mirror, { paymentStatus: "deposit", depositPaid: true });
});
