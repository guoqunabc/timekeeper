"use strict";
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { readFileSync } = require("node:fs");
const { createServer } = require("node:http");
const path = require("node:path");
const { chromium } = require("playwright");

async function run() {
  const root = path.resolve(__dirname, "..");
  const html = readFileSync(path.join(root, "index.html"), "utf8");
  const assets = new Map();
  for (const [, src] of html.matchAll(/(?:src|href)=["']([^"']+\.(?:js|css)(?:\?[^"']*)?)["']/g)) {
    const url = new URL(src, "http://localhost/");
    assets.set(url.pathname, readFileSync(path.join(root, url.pathname)));
  }
  const legacy = html.replace(/(\.(?:js|css))\?[^"']+/g, "$1");
  const requests = [];
  let upgraded = false;
  const server = createServer((req, res) => {
    const { pathname } = new URL(req.url, "http://localhost/");
    if (pathname === "/index.html") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
      return res.end(upgraded ? html : legacy);
    }
    if (!assets.has(pathname)) return res.writeHead(404).end();
    requests.push(req.url);
    const js = pathname.endsWith(".js");
    res.writeHead(200, {
      "Content-Type": js ? "text/javascript" : "text/css",
      "Cache-Control": "public, max-age=31536000, immutable",
    });
    if (upgraded) return res.end(assets.get(pathname));
    res.end(js ? "window.legacyJS = true;" : ":root { --legacy-css: old; }");
  });
  const browser = await chromium.launch(
    process.env.CHROME_CHANNEL ? { channel: process.env.CHROME_CHANNEL } : {},
  );
  try {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const url = `http://127.0.0.1:${server.address().port}/index.html`;
    const page = await browser.newPage();
    page.setDefaultTimeout(3000);
    const markers = () => page.evaluate(() => [
      !!window.legacyJS,
      getComputedStyle(document.documentElement).getPropertyValue("--legacy-css").trim(),
    ]);
    // Use normal navigations, not reload or request interception, to exercise HTTP caching.
    await page.goto(url);
    assert.deepEqual(requests.sort(), [...assets.keys()].sort());
    requests.length = 0;
    await page.goto(`${url}?probe`);
    assert.deepEqual(await markers(), [true, "old"]);
    assert.deepEqual(requests, [], "Legacy assets must come from cache");

    upgraded = true;
    await page.goto(url);
    assert.deepEqual(await markers(), [false, ""]);
    for (const request of requests) assert.match(request, /\?v=[a-f\d]+$/i);
    assert.deepEqual(requests.map((s) => s.split("?")[0]).sort(), [...assets.keys()].sort());
    await page.click("#settings");
    await page.click('#panel input[name="skin"][value="winter"]');
    await page.click("#actions .primary");
    await page.waitForSelector('body[data-skin="winter"]');
    console.log("✓ Versioned JS and CSS bypass legacy HTTP cache; winter is selectable");
  } finally {
    server.close();
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
