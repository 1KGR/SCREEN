import fs from "node:fs";
import path from "node:path";

const enPath = path.resolve(import.meta.dirname, "../src/i18n/en.json");
const taPath = path.resolve(import.meta.dirname, "../src/i18n/ta.json");

const en = JSON.parse(fs.readFileSync(enPath, "utf8"));
const ta = JSON.parse(fs.readFileSync(taPath, "utf8"));

function flatten(obj, prefix = "") {
  const keys = [];
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      keys.push(...flatten(v, full));
    } else {
      keys.push(full);
    }
  }
  return keys.sort();
}

const enKeys = flatten(en);
const taKeys = flatten(ta);
const missingInTa = enKeys.filter((k) => !taKeys.includes(k));
const missingInEn = taKeys.filter((k) => !enKeys.includes(k));

if (missingInTa.length || missingInEn.length) {
  console.error("i18n key parity failed:", { missingInTa, missingInEn });
  process.exit(1);
}

console.log(`i18n key parity passed: ${enKeys.length} keys in both en.json and ta.json.`);
