import assert from "node:assert/strict";
import test from "node:test";
import { gatePortalPatch, guestGalleryUrl, publicOrderView } from "./portal-view.js";

const DRIVE = "https://drive.google.com/drive/folders/abc";

test("a private stage stores an empty gallery url on the guest mirror", () => {
  for (const status of ["col-new", "col-basic-edit", ""]) {
    const view = publicOrderView("order-1", {
      status,
      galleryUrl: `  ${DRIVE}  `,
      petName: "Mochi",
      depositAmount: ""
    });
    assert.equal(view.galleryUrl, "");
    assert.equal(view.status, status || "col-new");
    assert.equal(view.depositAmount, null);
    assert.equal(view.petName, "Mochi");
  }
  assert.equal(guestGalleryUrl("col-basic-edit", DRIVE), "");
});

test("揀相, 精修, and 已完成 copy the saved gallery url", () => {
  for (const status of ["col-pick-photos", "col-final-retouch", "col-completed"]) {
    const view = publicOrderView("order-1", { status, galleryUrl: `  ${DRIVE}  ` });
    assert.equal(view.status, status);
    assert.equal(view.galleryUrl, DRIVE);
  }
  assert.equal(guestGalleryUrl("col-pick-photos", `\u200b${DRIVE}`), DRIVE);
});

test("moving into a guest stage publishes the orders gallery url", () => {
  const patched = gatePortalPatch(
    { status: "col-new", galleryUrl: "" },
    { status: "col-pick-photos", galleryUrl: DRIVE }
  );
  assert.equal(patched.status, "col-pick-photos");
  assert.equal(patched.galleryUrl, DRIVE);
});

test("moving back to an earlier stage clears the mirror link only", () => {
  const patched = gatePortalPatch(
    { status: "col-completed", galleryUrl: DRIVE },
    { status: "col-basic-edit", galleryUrl: DRIVE }
  );
  assert.equal(patched.status, "col-basic-edit");
  assert.equal(patched.galleryUrl, "");
});

test("a gallery paste before 揀相 does not leak onto the mirror", () => {
  const patched = gatePortalPatch(
    { status: "col-new", galleryUrl: "" },
    { galleryUrl: DRIVE }
  );
  assert.equal(patched.galleryUrl, "");
  assert.equal("status" in patched, false);
});

test("a gallery paste on 精修 keeps the link and leaves unrelated patches alone", () => {
  const shown = gatePortalPatch(
    { status: "col-final-retouch", galleryUrl: "" },
    { galleryUrl: DRIVE }
  );
  assert.equal(shown.galleryUrl, DRIVE);

  const notes = gatePortalPatch(
    { status: "col-new", galleryUrl: DRIVE },
    { notes: "穿襪子" }
  );
  assert.deepEqual(notes, { notes: "穿襪子" });
});

test("stepping from 揀相 to 已完成 keeps the link already on the mirror", () => {
  const patched = gatePortalPatch(
    { status: "col-pick-photos", galleryUrl: DRIVE },
    { status: "col-completed" }
  );
  assert.equal(patched.galleryUrl, DRIVE);
});
