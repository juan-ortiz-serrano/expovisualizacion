const fs = require("fs");
const path = require("path");

const dir = process.argv[2] || path.join(__dirname, "..", "data");

function cleanJsonText(text) {
  return text
    .replace(/^\uFEFF/, "")
    .replace(/(^|[:,\[])\s*NaN(?=\s*[,}\]])/g, (_match, prefix) => `${prefix}null`)
    .replace(/(^|[:,\[])\s*Infinity(?=\s*[,}\]])/g, (_match, prefix) => `${prefix}null`)
    .replace(/(^|[:,\[])\s*-Infinity(?=\s*[,}\]])/g, (_match, prefix) => `${prefix}null`);
}

const files = fs
  .readdirSync(dir)
  .filter((file) => file.endsWith(".json"))
  .sort();

for (const file of files) {
  const fullPath = path.join(dir, file);
  const original = fs.readFileSync(fullPath, "utf8");
  const cleaned = cleanJsonText(original);
  JSON.parse(cleaned);
  if (cleaned !== original) {
    fs.writeFileSync(fullPath, cleaned, "utf8");
  }
}

console.log(`json ok ${files.length}`);
