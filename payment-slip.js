// Payment-slip paste, readable JPEG prep, and the 已付訂金 promotion.
// Workflow columns (新預約 → 基本修輯 → 揀相 → 精修 → 已完成) stay untouched.
// The label「已付訂金」is paymentStatus "deposit". Earlier is "unpaid". Later is "full".

import { paymentStatus } from "./order-money.js";
import { hkWallToIso } from "./payment-times.js";
import {
  compressPetAvatar,
  firstImageFile,
  imageFileFromClipboard
} from "./pet-image.js";

export const PAYMENT_SLIP_MAX_EDGE = 1600;
export const PAYMENT_SLIP_JPEG_QUALITY = 0.92;
export const MAX_SLIP_BYTES = 8 * 1024 * 1024;

export const DEPOSIT_PAID_STATUS = "deposit";
export const DEPOSIT_PAID_LABEL = "已付訂金";
export const SLIP_PROMOTED_TOAST = "已上載入數紙，狀態已自動更新為「已付訂金」";
export const SLIP_PASTE_FALLBACK = "請按 Cmd+V / Ctrl+V 貼上圖片";

const PAYMENT_STATUS_ORDER = ["unpaid", "deposit", "full"];
const NON_TEXT_INPUTS = new Set([
  "button",
  "checkbox",
  "color",
  "file",
  "hidden",
  "radio",
  "range",
  "reset",
  "submit"
]);

export function compressPaymentSlip(file, options = {}) {
  return compressPetAvatar(file, {
    maxEdge: PAYMENT_SLIP_MAX_EDGE,
    quality: PAYMENT_SLIP_JPEG_QUALITY,
    ...options
  });
}

export function slipImageProblem(file) {
  if (!file || !/^image\/(jpeg|png|webp|gif)$/.test(file.type || "")) return "請上傳 JPG、PNG、WEBP 或 GIF";
  if (file.size > MAX_SLIP_BYTES) return "圖片須少於 8MB";
  return "";
}

export async function readClipboardImage(clipboard) {
  try {
    return await imageFileFromClipboard(clipboard);
  } catch {
    return null;
  }
}

function isTextControl(node) {
  const tag = String(node && node.tagName || "").toUpperCase();
  if (tag === "TEXTAREA") return true;
  if (node && node.isContentEditable) return true;
  if (tag !== "INPUT") return false;
  const type = String(node.type || "text").toLowerCase();
  return !NON_TEXT_INPUTS.has(type);
}

// Nearest slip or pet zone wins, including when a field inside that zone is focused.
// A text field outside both zones is left alone so Cmd+V cannot hit the wrong picture.
export function describePasteFocus(node) {
  let textField = false;
  let current = node;
  while (current) {
    const dataset = current.dataset || null;
    if (dataset && dataset.slip) {
      return { slipId: String(dataset.slip), petIndex: null, inTextField: false };
    }
    if (dataset && dataset.petIndex != null && dataset.petIndex !== "") {
      const index = Number(dataset.petIndex);
      if (Number.isInteger(index) && index >= 0) {
        return { slipId: null, petIndex: index, inTextField: false };
      }
    }
    if (!textField && isTextControl(current)) textField = true;
    current = current.parentElement || null;
  }
  return { slipId: null, petIndex: null, inTextField: textField };
}

export function routeImagePaste(node) {
  const focus = describePasteFocus(node);
  if (!focus || focus.inTextField) return null;
  if (focus.slipId) return { type: "slip", id: String(focus.slipId) };
  if (Number.isInteger(focus.petIndex) && focus.petIndex >= 0) return { type: "pet", index: focus.petIndex };
  return null;
}

export function handleImagePasteEvent(event, handlers = {}) {
  const file = firstImageFile(event && event.clipboardData);
  if (!file) return null;
  const route = routeImagePaste(event && event.target);
  if (!route) return null;
  if (event.preventDefault) event.preventDefault();
  if (route.type === "slip" && handlers.onSlip) handlers.onSlip(route.id, file);
  else if (route.type === "pet" && handlers.onPet) handlers.onPet(route.index, file);
  return route;
}

export function promotePaymentOnSlip(order) {
  const current = paymentStatus(order || {});
  const rank = PAYMENT_STATUS_ORDER.indexOf(current);
  const target = PAYMENT_STATUS_ORDER.indexOf(DEPOSIT_PAID_STATUS);
  if (rank >= 0 && rank < target) {
    return { paymentStatus: DEPOSIT_PAID_STATUS, promoted: true, label: DEPOSIT_PAID_LABEL };
  }
  return {
    paymentStatus: current,
    promoted: false,
    label: current === DEPOSIT_PAID_STATUS ? DEPOSIT_PAID_LABEL : ""
  };
}

export function slipUploadedToast(prefix, promotion) {
  if (promotion && promotion.promoted) return SLIP_PROMOTED_TOAST;
  return prefix === "balance" ? "尾數入數紙上傳成功！" : "訂金入數紙上傳成功！";
}

export function portalFieldsForSlip(promotion) {
  if (!promotion || !promotion.promoted) return null;
  return { paymentStatus: promotion.paymentStatus, depositPaid: true };
}

function keptText(value) {
  return typeof value === "string" ? value.trim() : "";
}

export function slipRecordPatch(prefix, { url, stamp = {}, existing = {}, promotion } = {}) {
  const balance = prefix === "balance";
  const receivedKey = balance ? "balanceReceivedAt" : "depositReceivedAt";
  const kept = keptText(existing[receivedKey]);
  const patch = {
    [balance ? "balanceReceiptUrl" : "depositReceiptUrl"]: url || "",
    [balance ? "balanceSlipUploadedAt" : "depositSlipUploadedAt"]: stamp.slipUploadedAt || "",
    [balance ? "balanceDate" : "depositDate"]: stamp.legacyDate || "",
    [receivedKey]: kept || hkWallToIso(stamp.receivedAt) || stamp.slipUploadedAt || ""
  };
  if (promotion && promotion.promoted) {
    patch.paymentStatus = promotion.paymentStatus;
    patch.depositPaid = true;
  }
  return patch;
}

export function bindPaymentSlipZones(root, handlers = {}) {
  if (!root || typeof root.querySelectorAll !== "function") return;
  root.querySelectorAll("[data-slip]").forEach((zone) => {
    if (zone.dataset.slipBound === "1") return;
    zone.dataset.slipBound = "1";
    const id = zone.dataset.slip;

    zone.addEventListener("dragover", (event) => {
      event.preventDefault();
      zone.classList.add("is-hot");
    });
    zone.addEventListener("dragleave", (event) => {
      const next = event.relatedTarget;
      if (next && typeof zone.contains === "function" && zone.contains(next)) return;
      zone.classList.remove("is-hot");
    });
    zone.addEventListener("drop", (event) => {
      event.preventDefault();
      zone.classList.remove("is-hot");
      const file = firstImageFile(event.dataTransfer);
      if (file && handlers.onImage) handlers.onImage(id, file);
    });
    zone.addEventListener("click", (event) => {
      const origin = event.target && event.target.closest ? event.target : null;
      if (!origin || typeof origin.closest !== "function") return;
      if (origin.closest("[data-slip-paste]")) {
        event.preventDefault();
        if (typeof zone.focus === "function") zone.focus();
        if (handlers.onPasteRequest) handlers.onPasteRequest(id);
        return;
      }
      if (origin.closest("[data-slip-upload]")) {
        event.preventDefault();
        const input = zone.querySelector("input[type='file']");
        if (input && typeof input.click === "function") input.click();
      }
    });

    const input = zone.querySelector("input[type='file']");
    if (!input) return;
    input.addEventListener("change", () => {
      const file = input.files && input.files[0];
      input.value = "";
      if (file && handlers.onImage) handlers.onImage(id, file);
    });
  });
}
