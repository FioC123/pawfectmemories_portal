import assert from "node:assert/strict";
import test from "node:test";
import {
  fillWhatsAppTemplate,
  resolveWhatsAppTemplates,
  whatsAppChatUrl,
  whatsAppTemplateKeyForStatus
} from "./whatsapp-templates.js";

test("missing template keys still produce a message", () => {
  const templates = resolveWhatsAppTemplates(null);
  assert.match(templates.pick_photos, /揀/);
  assert.match(templates.finished, /完成/);
  assert.match(templates.reminder, /聽日/);
  assert.match(templates.balance, /尾數/);
});

test("a saved template replaces only that key", () => {
  const templates = resolveWhatsAppTemplates({ reminder: "自訂提醒 {name}", pick_photos: "   " });
  assert.equal(templates.reminder, "自訂提醒 {name}");
  assert.match(templates.pick_photos, /揀/);
});

test("placeholders fill the album message", () => {
  const templates = resolveWhatsAppTemplates(null);
  const pick = fillWhatsAppTemplate(templates.pick_photos, {
    name: "陳大文",
    pets: "Mochi",
    link: "https://drive.google.com/drive/folders/abc"
  });
  assert.match(pick, /陳大文/);
  assert.match(pick, /Mochi/);
  assert.match(pick, /https:\/\/drive\.google\.com\/drive\/folders\/abc/);
  const done = fillWhatsAppTemplate(templates.finished, { name: "陳大文", pets: "Mochi", link: "https://example.com/a" });
  assert.match(done, /完成/);
});

test("an 8-digit number opens wa.me with the 852 prefix", () => {
  const href = whatsAppChatUrl("9123 4567", "哈囉");
  assert.equal(href, `https://wa.me/85291234567?text=${encodeURIComponent("哈囉")}`);
  assert.equal(whatsAppChatUrl("", "哈囉"), "");
  assert.equal(whatsAppChatUrl("+852 9123 4567", "a").startsWith("https://wa.me/85291234567?text="), true);
});

test("揀相 and 已完成 pick the matching template", () => {
  assert.equal(whatsAppTemplateKeyForStatus("col-pick-photos"), "pick_photos");
  assert.equal(whatsAppTemplateKeyForStatus("col-final-retouch"), "pick_photos");
  assert.equal(whatsAppTemplateKeyForStatus("col-completed"), "finished");
  assert.equal(whatsAppTemplateKeyForStatus("col-new"), "");
});
