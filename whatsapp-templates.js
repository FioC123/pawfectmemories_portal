export const DEFAULT_WHATSAPP_TEMPLATES = {
  reminder: "哈囉 {name}！聽日 {date} 見，地點：{location}。",
  pick_photos: "哈囉 {name}！{pets} 嘅相可以揀啦：{link}",
  finished: "哈囉 {name}！{pets} 嘅相片已完成：{link}",
  balance: "哈囉 {name}！尾數 HK$ {balance} 未收。"
};

export function resolveWhatsAppTemplates(stored) {
  const source = stored && typeof stored === "object" ? stored : {};
  const resolved = { ...DEFAULT_WHATSAPP_TEMPLATES };
  for (const key of Object.keys(DEFAULT_WHATSAPP_TEMPLATES)) {
    const value = source[key];
    if (typeof value === "string" && value.trim()) resolved[key] = value;
  }
  return resolved;
}

export function fillWhatsAppTemplate(template, values = {}) {
  const map = {
    name: values.name || "",
    pets: values.pets || "",
    date: values.date || "待定",
    location: values.location || "待定",
    link: values.link || "[未提供連結]",
    balance: values.balance == null || values.balance === "" ? "0" : String(values.balance)
  };
  return String(template || "").replace(/\{(name|pets|date|location|link|balance)\}/g, (_, key) => map[key]);
}

export function whatsAppChatUrl(phone, text) {
  let digits = String(phone || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("00852")) digits = digits.slice(5);
  else if (digits.startsWith("852") && digits.length === 11) digits = digits.slice(3);
  if (digits.length === 8) digits = `852${digits}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text || "")}`;
}

export function whatsAppTemplateKeyForStatus(status) {
  if (status === "col-completed") return "finished";
  if (status === "col-pick-photos" || status === "col-final-retouch") return "pick_photos";
  return "";
}
