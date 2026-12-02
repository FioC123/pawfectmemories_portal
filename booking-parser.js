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
const HOME_WORDS = ["屋企", "家中", "上門", "屋苑"];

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

function maskClocks(text) {
  return String(text)
    .replace(/\d{1,2}\s*[:：.]\s*\d{2}\s*(?:am|pm)?/gi, " ")
    .replace(/(?:上午|下午|中午|晚上|凌晨|早上)\s*\d{1,2}\s*(?:[:：點时時]\s*(?:半|\d{1,2})?\s*分?)?/g, " ");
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

  // Clock ranges like 15:00-16:30 must not be read as a day and a month.
  match = maskClocks(text).match(/(?<!\d)(\d{1,2})\s*[\/\-]\s*(\d{1,2})(?!\s*[\/\-.]\s*\d)(?!\d)/);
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

function isHomeShoot(text) {
  const value = String(text || "");
  if (HOME_WORDS.some((word) => value.includes(word))) return true;
  return value.includes("半島") && value.includes("座");
}

function homeShootPackage(text, names) {
  if (!isHomeShoot(text)) return "";
  const onsite = names.find((name) => /on[\s-]?site/i.test(name));
  if (onsite) return onsite;
  return names.find((name) => name.includes("上門")) || "";
}

function matchPackage(text, packages) {
  const names = packageNames(packages);
  if (!names.length) return "";
  const labeled = text.match(/(?:服務套餐|套餐|package)\s*[:：]\s*([^\n]{1,80})/i);
  if (labeled) {
    const chunk = cleanValue(labeled[1]);
    return bestPackageName(chunk, names)
      || keywordPackage(chunk, names)
      || bestPackageName(text, names)
      || keywordPackage(text, names)
      || homeShootPackage(text, names);
  }
  return bestPackageName(text, names) || keywordPackage(text, names) || homeShootPackage(text, names);
}

const FIELD_LABELS = [
  "預想拍攝日期同時間", "拍攝日期同時間", "日期同時間", "電話號碼", "聯絡電話", "手機號碼",
  "拍攝人數", "拍攝日期", "拍攝時間", "拍攝地點", "服務套餐", "寵物稱呼", "毛孩稱呼", "寵物名稱",
  "毛孩名字", "客人姓名", "客戶姓名", "主人稱呼", "客人稱呼", "WhatsApp", "whatsapp",
  "毛孩名", "寵物名", "客戶名", "電話", "手機", "日期", "時間", "時段", "人數", "地點", "場地",
  "影樓", "套餐", "毛孩", "寵物", "狗狗", "貓貓", "兔兔", "主人", "姓名", "客人", "客戶", "名字"
];

const LABEL_BOUNDARY = new RegExp(
  `(?:${[...FIELD_LABELS].sort((a, b) => b.length - a.length).join("|")})\\s*[:：]`,
  "i"
);

const CLIENT_LABELS = ["主人稱呼", "客人稱呼", "客人姓名", "客戶姓名", "客戶名", "主人", "姓名", "客人", "客戶", "名字"];
const PET_LABELS = ["寵物稱呼", "毛孩稱呼", "寵物名稱", "毛孩名字", "毛孩名", "寵物名", "毛孩", "寵物", "狗狗", "貓貓", "兔兔"];

function stripNextLabel(value) {
  return String(value || "").split(LABEL_BOUNDARY)[0].trim();
}

function cleanLine(value) {
  return stripNextLabel(value).replace(/[。；;！!？?，,\s]+$/g, "").trim();
}

function cleanValue(value) {
  return cleanLine(value).split(/[，,。；;！!？?]/)[0].trim();
}

function parseLabeled(text, labels, keepComma) {
  const ordered = [...labels].sort((a, b) => b.length - a.length);
  const match = text.match(new RegExp(`(?:${ordered.join("|")})\\s*[:：]\\s*([^\\n]{1,80})`));
  if (!match) return "";
  return keepComma ? cleanLine(match[1]) : cleanValue(match[1]);
}

export function splitPetNames(value) {
  const text = String(value || "").trim();
  if (!text) return [];
  const parts = [];
  let buf = "";
  const flush = () => {
    const name = buf.trim();
    if (name) parts.push(name);
    buf = "";
  };
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const comma = ch === "," || ch === "，" || ch === "、" || ch === "/" || ch === "／" || ch === "&" || ch === "＆";
    const word = ch === "和" || ch === "同" || ch === "及";
    if (comma) {
      flush();
      continue;
    }
    if (word && buf.trim() && text.slice(i + 1).trim()) {
      flush();
      continue;
    }
    buf += ch;
  }
  flush();
  return parts;
}

function parseHeadcount(text) {
  const match = text.match(/(?:拍攝人數|人數)\s*[:：]\s*([^\n]{1,40})/);
  if (!match) return { peopleCount: 0, kidsCount: 0, peopleFound: false };
  const chunk = cleanValue(match[1]);
  const adults = chunk.match(/(\d+)\s*大/);
  const little = chunk.match(/(\d+)\s*(?:小童|細|小)/);
  let people = 0;
  let kids = 0;
  let peopleFound = false;
  if (adults) {
    people = Number(adults[1]);
    peopleFound = true;
  }
  if (little) {
    kids = Number(little[1]);
    peopleFound = true;
  }
  if (!adults && !little) {
    const plain = chunk.match(/(\d+)\s*[人位個]?/);
    if (plain) {
      people = Number(plain[1]);
      peopleFound = true;
    }
  }
  return { peopleCount: people, kidsCount: kids, peopleFound };
}

function parseLocation(text) {
  const labeled = text.match(/(?:拍攝地點|地點|場地|影樓)\s*[:：]\s*([^\n]{1,80})/);
  if (labeled) {
    const value = cleanLine(labeled[1]);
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
    petNames: [],
    peopleCount: 0,
    kidsCount: 0,
    peopleFound: false,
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
  const clientName = parseLabeled(text, CLIENT_LABELS, true);
  const petNames = splitPetNames(parseLabeled(text, PET_LABELS, true));
  const petName = petNames.join("、");
  const headcount = parseHeadcount(text);
  const summary = [];
  if (phone) summary.push(`電話 ${phone}`);
  if (clientName) summary.push(`客人 ${clientName}`);
  if (petName) summary.push(`毛孩 ${petName}`);
  if (headcount.peopleFound) summary.push(`人數 ${headcount.peopleCount}`);
  if (headcount.kidsCount) summary.push(`小童 ${headcount.kidsCount}`);
  if (shootDate) summary.push(`日期 ${shootDate}`);
  if (shootTime) summary.push(`時間 ${shootTime}`);
  if (packageName) summary.push(`套餐 ${packageName}`);
  if (location) summary.push(`地點 ${location}`);
  return {
    phone,
    shootDate,
    shootTime,
    packageName,
    location,
    clientName,
    petName,
    petNames,
    peopleCount: headcount.peopleCount,
    kidsCount: headcount.kidsCount,
    peopleFound: headcount.peopleFound,
    summary
  };
}
