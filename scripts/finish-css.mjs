// Stamps tailwind.css and fails if a real Tailwind class used in HTML/JS
// was left out of the build. Ids, icon names, and unknown tokens are ignored.
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { createContext } = require("tailwindcss/lib/lib/setupContextUtils.js");
const { generateRules } = require("tailwindcss/lib/lib/generateRules.js");
const resolveConfig = require("tailwindcss/resolveConfig.js");
const userConfig = require("../tailwind.config.js");

const banner = "/* Prebuilt Tailwind for GitHub Pages. After class changes run: npm run build:css */\n";
const cssPath = new URL("../tailwind.css", import.meta.url);
let css = readFileSync(cssPath, "utf8");
if (!css.startsWith(banner)) {
  css = banner + css;
  writeFileSync(cssPath, css);
}

const root = new URL("../", import.meta.url);
const sources = readdirSync(root).filter((name) => name.endsWith(".html") || name.endsWith(".js"));

function addTokens(bucket, raw) {
  const cleaned = String(raw)
    .replace(/\$\{[^}]*\}/g, " ")
    .replace(/\$\{[^"']*$/g, " ");
  for (const token of cleaned.split(/\s+/)) {
    if (/^[a-zA-Z0-9_:/.[\]%-]+$/.test(token) && /[-:/[\]]/.test(token)) bucket.add(token);
    else if (/^(flex|grid|hidden|block|inline|relative|absolute|fixed|sticky|truncate|border|rounded|shadow|contents|table|uppercase|italic|underline|transition|transform|grow)$/.test(token)) bucket.add(token);
  }
}

const used = new Set();
const classAttr = /class\s*=\s*(?:"([^"]*)"|'([^']*)'|`([^`]*)`)/g;
const classListCall = /classList\.(?:add|remove|toggle)\(([^)]*)\)/g;
const quoted = /"([^"\\]*)"|'([^'\\]*)'/g;

for (const name of sources) {
  const text = readFileSync(new URL(name, root), "utf8");
  if (text.includes("cdn.tailwindcss.com")) {
    console.error(name + " still loads the Tailwind Play CDN");
    process.exit(1);
  }
  for (const match of text.matchAll(classAttr)) addTokens(used, match[1] || match[2] || match[3] || "");
  for (const match of text.matchAll(classListCall)) {
    for (const part of match[1].matchAll(quoted)) addTokens(used, part[1] ?? part[2] ?? "");
  }
  for (const match of text.matchAll(quoted)) {
    const value = match[1] ?? match[2] ?? "";
    if (!value.includes(" ") && !value.includes(":")) continue;
    const tokens = value.trim().split(/\s+/);
    if (tokens.every((token) => /^[a-zA-Z0-9_:/.[\]%-]+$/.test(token))) addTokens(used, value);
  }
}

const context = createContext(resolveConfig(userConfig));
function isRealUtility(token) {
  try {
    return generateRules([token], context).length > 0;
  } catch {
    return false;
  }
}

function cssEscape(value) {
  return value.replace(/[!"#$%&'()*+,./:;<=>?@[\\\]^`{|}~]/g, "\\$&");
}

function cssHasClass(token) {
  const needle = "." + cssEscape(token);
  let from = 0;
  while (from < css.length) {
    const at = css.indexOf(needle, from);
    if (at < 0) return false;
    const next = css[at + needle.length];
    if (!next || " \n\r\t{,:)>+~".includes(next)) return true;
    from = at + needle.length;
  }
  return false;
}

const missing = [...used].filter((token) => isRealUtility(token) && !cssHasClass(token)).sort();
if (missing.length) {
  console.error("tailwind.css is missing classes:\n" + missing.join("\n"));
  process.exit(1);
}
console.log(`tailwind.css ok (${used.size} tokens scanned)`);
