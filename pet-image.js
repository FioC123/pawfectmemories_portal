// Client-side pet avatar prep. Pure helpers stay free of Firebase so tests
// can run them, and the canvas step falls back to the original file.

export const PET_AVATAR_MAX_EDGE = 512;
export const PET_AVATAR_JPEG_QUALITY = 0.82;

export function fitWithin(width, height, maxEdge = PET_AVATAR_MAX_EDGE) {
  const w = Number(width);
  const h = Number(height);
  const max = Number(maxEdge);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return null;
  if (!Number.isFinite(max) || max <= 0) return { width: Math.round(w), height: Math.round(h) };
  const scale = Math.min(1, max / Math.max(w, h));
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale))
  };
}

export function petJpegName(originalName) {
  const base = String(originalName || "pet")
    .replace(/\.[^.]+$/, "")
    .replace(/[^\w\-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(-60);
  return `${base || "pet"}.jpg`;
}

export async function imageFileFromClipboard(clipboard) {
  if (!clipboard || typeof clipboard.read !== "function") return null;
  const items = await clipboard.read();
  if (!items || typeof items.length !== "number") return null;
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    const types = item && item.types ? Array.from(item.types) : [];
    const type = types.find((entry) => /^image\//.test(entry));
    if (!type || typeof item.getType !== "function") continue;
    const blob = await item.getType(type);
    if (!blob) continue;
    const mime = blob.type || type;
    if (typeof File === "function") return new File([blob], "pasted.jpg", { type: mime });
    return blob;
  }
  return null;
}

export function firstImageFile(source) {
  if (!source) return null;
  const items = source.items;
  if (items && typeof items.length === "number") {
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      const type = (item && item.type) || "";
      if (!/^image\//.test(type) || typeof item.getAsFile !== "function") continue;
      const file = item.getAsFile();
      if (file) return file;
    }
  }
  const files = source.files;
  if (files && typeof files.length === "number") {
    for (let i = 0; i < files.length; i += 1) {
      const file = files[i];
      if (file && /^image\//.test(file.type || "")) return file;
    }
  }
  return null;
}

function defaultCanvas(width, height) {
  if (typeof document === "undefined" || typeof document.createElement !== "function") {
    throw new Error("canvas unavailable");
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

async function defaultDecode(file) {
  if (typeof createImageBitmap === "function") return createImageBitmap(file);
  const url = URL.createObjectURL(file);
  try {
    return await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("decode failed"));
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

function canvasToBlob(canvas, quality) {
  if (canvas && typeof canvas.convertToBlob === "function") {
    return canvas.convertToBlob({ type: "image/jpeg", quality });
  }
  return new Promise((resolve) => {
    if (!canvas || typeof canvas.toBlob !== "function") {
      resolve(null);
      return;
    }
    canvas.toBlob((blob) => resolve(blob), "image/jpeg", quality);
  });
}

export async function compressPetAvatar(file, options = {}) {
  if (!file) return file;
  const maxEdge = options.maxEdge ?? PET_AVATAR_MAX_EDGE;
  const quality = options.quality ?? PET_AVATAR_JPEG_QUALITY;
  const decode = options.decode || defaultDecode;
  const canvasFactory = options.canvasFactory || defaultCanvas;
  try {
    const image = await decode(file);
    const size = fitWithin(image.width || image.naturalWidth, image.height || image.naturalHeight, maxEdge);
    if (!size) return file;
    const canvas = canvasFactory(size.width, size.height);
    const ctx = canvas.getContext && canvas.getContext("2d");
    if (!ctx || typeof ctx.drawImage !== "function") return file;
    ctx.drawImage(image, 0, 0, size.width, size.height);
    if (typeof image.close === "function") image.close();
    const blob = await canvasToBlob(canvas, quality);
    if (!blob) return file;
    const name = petJpegName(file.name);
    if (typeof File === "function") {
      return new File([blob], name, { type: "image/jpeg", lastModified: Date.now() });
    }
    blob.name = name;
    return blob;
  } catch {
    return file;
  }
}
