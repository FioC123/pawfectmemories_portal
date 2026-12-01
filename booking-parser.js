// Local WhatsApp booking paste. Nothing leaves the browser: no fetch, no model.

export const SHOOT_LOCATION_PRESETS = Object.freeze([
  "室內 Studio",
  "上門拍攝",
  "西九藝術公園",
  "啟德空中花園",
  "數碼港海濱公園",
  "彭福公園"
]);

const SPECIFIC_LOCATIONS = SHOOT_LOCATION_PRESETS.filter((name) => name !== "室內 Studio" && name !== "上門拍攝");
const PACKAGE_KEYWORDS = ["上門", "室內", "戶外"];

function pad(n) {
  return String(n).padStart(2, "0");
}

function isoDate(year, month, day) {
  const y = Number(year);
  const m = Number(month);
  const d = Number(day);
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return "";
  if (m < 1 || m > 12 || d < 1 || d > 31) return "";
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return "";
  return `${y}-${pad(m)}-${pad(d)}`;
}

function looksLikeYmd(digits) {
  if (!/^20\d{6}$/.test(digits)) return false;
  return isoDate(digits.slice(0, 4), digits.slice(4, 6), digits.slice(6, 8)) !== "";
}

function toHkPhone(raw) {
  let digits = String(raw || "").replace(/\D/g, "");
  if (digits.startsWith("00852")) digits = digits.slice(5);
  else if (digits.startsWith("852") && digits.length === 11) digits = digits.slice(3);
  if (looksLikeYmd(digits)) return "";
  if (/^[2-9]\d{7}$/.test(digits)) return digits;
  return "";
}

function maskSchedule(text) {
  return text
    .replace(/(20\d{2})\s*[\/\-.年]\s*\d{1,2}\s*[\/\-.月]\s*\d{1,2}\s*日?/g, " ")
    .replace(/\d{1,2}\s*[\/\-.]\s*\d{1,2}\s*[\/\-.]\s*(?:20\d{2}|\d{2})/g, " ")
    .replace(/\d{1,2}\s*月\s*\d{1,2}\s*[日號]/g, " ")
    .replace(/(?:上午|下午|中午|晚上|凌晨|早上)\s*\d{1,2}\s*(?:[:：點时時]\s*(?:半|\d{1,2})?\s*分?)?/g, " ")
    .replace(/\d{1,2}\s*[:：.]\s*\d{2}\s*(?:am|pm)?/gi, " ");
}

function findPhones(masked) {
  const hits = [];
  const re = /(?:\+?[ \t]*852[ \t-]*)?\d(?:[ \t-]?\d){7,10}/g;
  let match;
  while ((match = re.exec(masked))) {
    const hk = toHkPhone(match[0]);
    if (hk) hits.push(hk);
  }
  return hits;
}

function parsePhone(text) {
  const masked = maskSchedule(text);
  const labeled = masked.match(/(?:電話號碼|聯絡電話|電話|手機號碼|手機|WhatsApp|whatsapp)\s*[:：]?\s*(\+?[ \t]*\d[\d \t-]{6,18}\d)/);
  if (labeled) {
    const hk = toHkPhone(labeled[1]);
    if (hk) return hk;
  }
  return findPhones(masked)[0] || "";
}

function rollYear(now, month, day) {
  const year = now.getFullYear();
  const today = new Date(year, now.getMonth(), now.getDate());
  const that = new Date(year, month - 1, day);
  if (Number.isNaN(that.getTime())) return "";
  const use = that < today ? year + 1 : year;
  return isoDate(use, month, day);
}

function parseDate(text, now) {
  let match = text.match(/(20\d{2})\s*[\/\-.年]\s*(\d{1,2})\s*[\/\-.月]\s*(\d{1,2})\s*日?/);
  if (match) return isoDate(match[1], match[2], match[3]);

  match = text.match(/(?<!\d)(\d{1,2})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(20\d{2}|\d{2})(?!\d)/);
  if (match) {
    const year = match[3].length === 2 ? 2000 + Number(match[3]) : Number(match[3]);
    return isoDate(year, match[2], match[1]);
  }

  match = text.match(/(\d{1,2})\s*月\s*(\d{1,2})\s*[日號]/);
  if (match) return rollYear(now, Number(match[1]), Number(match[2]));

  match = text.match(/(?<!\d)(\d{1,2})\s*[\/\-]\s*(\d{1,2})(?!\s*[\/\-.]\s*\d)(?!\d)/);
  if (match) return rollYear(now, Number(match[2]), Number(match[1]));
  return "";
}

function clock(hour, minute, meridiem) {
  let h = Number(hour);
  const m = minute == null || minute === "" ? 0 : Number(minute);
  if (!Number.isInteger(h) || !Number.isInteger(m) || m < 0 || m > 59 || h < 0 || h > 23) return "";
  const tag = String(meridiem || "").toLowerCase();
  const afternoon = tag === "pm" || tag === "下午" || tag === "晚上";
  const morning = tag === "am" || tag === "上午" || tag === "凌晨" || tag === "早上";
  const noon = tag === "中午";
  if (afternoon || morning || noon) {
    if (h > 12) return "";
    if (morning && h === 12) h = 0;
    else if ((afternoon || noon) && h < 12) h += 12;
  }
  if (h > 23) return "";
  return `${pad(h)}:${pad(m)}`;
}

function parseTimeChunk(source, allowBare) {
  const period = "(上午|下午|中午|晚上|凌晨|早上)";
  let match = source.match(new RegExp(`${period}\\s*(\\d{1,2})\\s*[:：]\\s*(\\d{2})`));
  if (match) return clock(match[2], match[3], match[1]);

  match = source.match(new RegExp(`${period}\\s*(\\d{1,2})\\s*(?:點|时|時)\\s*(半|\\d{1,2})?\\s*分?`));
  if (match) return clock(match[2], match[3] === "半" ? 30 : (match[3] || 0), match[1]);

  match = source.match(/(\d{1,2})\s*[:：.]\s*(\d{2})\s*(am|pm)\b/i);
  if (match) return clock(match[1], match[2], match[3]);

  match = source.match(/\b(\d{1,2})\s*(am|pm)\b/i);
  if (match) return clock(match[1], 0, match[2]);

  match = source.match(/(?<!\d)(\d{1,2})\s*[:：]\s*(\d{2})(?!\d)/);
  if (match) {
    const hit = clock(match[1], match[2], "");
    if (hit) return hit;
  }

  if (allowBare) {
    match = source.match(/(?:時間|時段)\s*[:：]\s*(\d{1,2})\s*(?:點|时|時)\s*(半|\d{1,2})?\s*分?/);
    if (match) {
      let hour = Number(match[1]);
      if (hour >= 1 && hour <= 6) hour += 12;
      return clock(hour, match[2] === "半" ? 30 : (match[2] || 0), "");
    }
  }
  return "";
}

function parseTime(text) {
  const lines = String(text).split(/\r?\n/);
  for (const line of lines) {
    if (/(?:時間|時段)\s*[:：]/.test(line)) {
      const hit = parseTimeChunk(line, true);
      if (hit) return hit;
    }
  }
  return parseTimeChunk(text, false);
}

function packageNames(packages) {
  return (Array.isArray(packages) ? packages : []).map((item) => {
    if (typeof item === "string") return item.trim();
    return item && item.name ? String(item.name).trim() : "";
  }).filter(Boolean);
}

function bestPackageName(text, names) {
  const folded = String(text || "").replace(/\s+/g, "");
  const sorted = [...names].sort((a, b) => b.length - a.length);
  for (const name of sorted) {
    const compact = name.replace(/\s+/g, "");
    if (compact && folded.includes(compact)) return name;
  }
  return "";
}

function keywordPackage(text, names) {
  for (const key of PACKAGE_KEYWORDS) {
    if (!String(text || "").includes(key)) continue;
    const hits = names.filter((name) => name.includes(key)).sort((a, b) => a.length - b.length);
    if (hits.length) return hits[0];
  }
  return "";
}

function matchPackage(text, packages) {
  const names = packageNames(packages);
  if (!names.length) return "";
  const labeled = text.match(/(?:服務套餐|套餐|package)\s*[:：]\s*([^\n]{1,40})/i);
  if (labeled) {
    const chunk = cleanValue(labeled[1]);
    return bestPackageName(chunk, names) || keywordPackage(chunk, names) || keywordPackage(text, names) || bestPackageName(text, names);
  }
  return bestPackageName(text, names) || keywordPackage(text, names);
}

function cleanValue(value) {
  let next = String(value || "").trim();
  next = next.split(/(?:電話號碼|聯絡電話|電話|手機|日期|時間|時段|拍攝地點|地點|場地|影樓|服務套餐|套餐|毛孩名字|毛孩名|毛孩|寵物名|寵物|狗狗|貓貓|兔兔|客人姓名|客戶姓名|客戶名|主人|姓名|客人|客戶|名字|WhatsApp|whatsapp)\s*[:：]/i)[0];
  next = next.split(/[，,。；;！!？?]/)[0];
  return next.trim();
}

function parseLabeled(text, labels) {
  const ordered = [...labels].sort((a, b) => b.length - a.length);
  const match = text.match(new RegExp(`(?:${ordered.join("|")})\\s*[:：]\\s*([^\\n]{1,40})`));
  if (!match) return "";
  return cleanValue(match[1]);
}

function parseLocation(text) {
  const labeled = text.match(/(?:拍攝地點|地點|場地|影樓)\s*[:：]\s*([^\n]{1,40})/);
  if (labeled) {
    const value = cleanValue(labeled[1]);
    if (value) return value;
  }
  for (const name of SPECIFIC_LOCATIONS) {
    if (text.includes(name)) return name;
  }
  if (text.includes("室內")) return "室內 Studio";
  if (text.includes("上門")) return "上門拍攝";
  return "";
}

function emptyResult() {
  return {
    phone: "",
    shootDate: "",
    shootTime: "",
    packageName: "",
    location: "",
    clientName: "",
    petName: "",
    summary: []
  };
}

export function parseBookingMessage(raw, options = {}) {
  const text = String(raw || "").replace(/\u00a0/g, " ").replace(/[\u200B-\u200D\uFEFF]/g, "").trim();
  if (!text) return emptyResult();
  const now = options.now instanceof Date ? options.now : new Date();
  const phone = parsePhone(text);
  const shootDate = parseDate(text, now);
  const shootTime = parseTime(text);
  const packageName = matchPackage(text, options.packages);
  const location = parseLocation(text);
  const clientName = parseLabeled(text, ["客人姓名", "客戶姓名", "客戶名", "主人", "姓名", "客人", "客戶", "名字"]);
  const petName = parseLabeled(text, ["毛孩名字", "毛孩名", "寵物名", "毛孩", "寵物", "狗狗", "貓貓", "兔兔"]);
  const summary = [];
  if (phone) summary.push(`電話 ${phone}`);
  if (clientName) summary.push(`客人 ${clientName}`);
  if (petName) summary.push(`毛孩 ${petName}`);
  if (shootDate) summary.push(`日期 ${shootDate}`);
  if (shootTime) summary.push(`時間 ${shootTime}`);
  if (packageName) summary.push(`套餐 ${packageName}`);
  if (location) summary.push(`地點 ${location}`);
  return { phone, shootDate, shootTime, packageName, location, clientName, petName, summary };
}
