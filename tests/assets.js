"use strict";
// Keep static URLs usable over file://; only release preparation writes HTML.
const { createHash } = require("node:crypto");
const { readFileSync, writeFileSync } = require("node:fs");
const { resolve } = require("node:path");
const root = resolve(__dirname, "..");
const index = resolve(root, "index.html");
const html = readFileSync(index, "utf8");
const versioned = html.replace(
  /\b(src|href)=(["'])(src\/[^"'?]+\.(?:js|css))(?:\?v=[^"']*)?\2/g,
  (_, attr, quote, path) => {
    const hash = createHash("sha256")
      .update(readFileSync(resolve(root, path)))
      .digest("hex")
      .slice(0, 16);
    return `${attr}=${quote}${path}?v=${hash}${quote}`;
  },
);
if (html !== versioned) {
  if (!process.argv.includes("--write")) {
    console.error("Stale asset versions. Run: node tests/assets.js --write");
    process.exit(1);
  }
  writeFileSync(index, versioned);
  console.log("Updated asset versions in index.html");
}
