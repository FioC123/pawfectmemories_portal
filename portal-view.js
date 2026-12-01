// Guest-facing shape of one order. No Firebase imports, so the gallery gate
// can be tested on its own. portal-mirror.js writes this shape into
// portalByPhone and nowhere else.

import { CLIENT_GALLERY_STATUSES } from "./pets-avatars.js";

function text(value) {
  return value == null ? "" : String(value);
}

export function guestGalleryUrl(status, galleryUrl) {
  if (!CLIENT_GALLERY_STATUSES.has(String(status || ""))) return "";
  return text(galleryUrl).replace(/[\u200B-\u200D\uFEFF]/g, "").trim();
}

export function publicOrderView(orderId, order = {}) {
  const pets = Array.isArray(order.pets)
    ? order.pets.map((pet) => ({
        name: text(pet && pet.name),
        breed: text(pet && pet.breed),
        type: text(pet && pet.type),
        photoUrl: text(pet && pet.photoUrl)
      }))
    : [];
  const depositMissing = order.depositAmount == null || order.depositAmount === "";
  const status = text(order.status) || "col-new";
  return {
    id: String(orderId),
    status,
    pets,
    petName: text(order.petName),
    petBreed: text(order.petBreed),
    photoUrl: text(order.photoUrl),
    shootDate: text(order.shootDate),
    shootTime: text(order.shootTime),
    shootLocation: text(order.shootLocation),
    studio: text(order.studio),
    package: text(order.package),
    submissionDate: text(order.submissionDate),
    product: text(order.product),
    notes: text(order.notes),
    extraPaxCount: Number(order.extraPaxCount || 0),
    kidsCount: Number(order.kidsCount || 0),
    price: Number(order.price || 0),
    depositAmount: depositMissing ? null : Number(order.depositAmount),
    paymentStatus: text(order.paymentStatus),
    depositPaid: !!order.depositPaid,
    galleryUrl: guestGalleryUrl(status, order.galleryUrl)
  };
}

// A status or gallery patch on the mirror. The Orders document keeps the real
// link; this only decides what the guest document is allowed to store.
export function gatePortalPatch(existing = {}, partial = {}) {
  if (!partial || typeof partial !== "object") return {};
  const touchesStatus = Object.prototype.hasOwnProperty.call(partial, "status");
  const touchesGallery = Object.prototype.hasOwnProperty.call(partial, "galleryUrl");
  if (!touchesStatus && !touchesGallery) return { ...partial };
  const status = touchesStatus ? (text(partial.status) || "col-new") : (text(existing.status) || "col-new");
  const gallerySource = touchesGallery ? partial.galleryUrl : existing.galleryUrl;
  return { ...partial, galleryUrl: guestGalleryUrl(status, gallerySource) };
}
