"use strict";
const { chromium } = require("playwright");
const { pathToFileURL } = require("node:url");
const path = require("node:path");
const assert = require("node:assert/strict");
const url = pathToFileURL(path.resolve(__dirname, "../index.html")).href;
async function run() {
  const browser = await chromium.launch(
    process.env.CHROME_CHANNEL ? { channel: process.env.CHROME_CHANNEL } : {},
  );
  try {
    const page = await browser.newPage({ offline: true });
    const errors = [];
    page.on("pageerror", (err) => errors.push(err));
    page.setDefaultTimeout(3000);
    const click = (s) => page.locator(s).click();
    const press = (k) => page.keyboard.press(k);
    const state = () =>
      page.evaluate(
        () => JSON.parse(localStorage.getItem("timekeeper.v2")).state,
      );
    const check = async (s, v) => assert.equal(await page.textContent(s), v);
    const apply = () => click("#actions .primary");
    const checkSkin = async (skin, theme) => {
      await page.waitForFunction(
        ([skin, theme]) =>
          document.body.dataset.skin === skin &&
          document.body.classList.contains("light") === (theme === "light"),
        [skin, theme],
      );
      assert.equal(await page.getAttribute("body", "data-skin"), skin);
      assert.equal(await page.isVisible("body.light"), theme === "light");
    };
    const choose = (name, value) =>
      click(`#panel input[type=radio][name=${name}][value=${value}]`);
    const selected = async (name, value) =>
      assert.equal(
        await page.inputValue(`#panel input[type=radio][name=${name}]:checked`),
        value,
      );
    const switchSkin = async (skin, theme) => {
      await click("#settings");
      await selected("theme", theme);
      await choose("skin", skin);
      await apply();
      await checkSkin(skin, theme);
    };
    await page.goto(url);
    await checkSkin("orbit", "dark");
    const github = page.locator("a#github");
    assert(await github.isVisible());
    assert.equal(
      await github.getAttribute("href"),
      "https://github.com/guoqunabc/timekeeper",
    );
    assert.equal(await github.getAttribute("target"), "_blank");
    assert.match(await github.getAttribute("rel"), /(?:^|\s)noopener(?:\s|$)/);
    assert.equal(await page.getAttribute("body", "data-effects"), "full");
    await click("#settings");
    await selected("effects", "full");
    await choose("effects", "soft");
    await apply();
    await page.reload();
    assert.equal(await page.getAttribute("body", "data-effects"), "soft");
    await click("#themeToggle");
    await checkSkin("orbit", "light");
    await page.reload();
    await checkSkin("orbit", "light");
    await click("#settings");
    assert.equal(await page.locator("#panel select").count(), 0);
    await selected("theme", "light");
    assert(!(await page.isVisible("#warn")));
    await choose("preset", "custom");
    await page.fill("#warn", "90");
    await page.fill("#urgent", "15");
    await apply();
    await page.reload();
    await click("#settings");
    await selected("preset", "custom");
    assert.equal(await page.inputValue("#warn"), "90");
    assert.equal(await page.inputValue("#urgent"), "15");
    await choose("preset", "short");
    assert(!(await page.isVisible("#warn")));
    await choose("theme", "dark");
    await press("Escape");
    await checkSkin("orbit", "light");
    await click("#settings");
    await selected("preset", "custom");
    await selected("theme", "light");
    await press("Escape");
    await click("#themeToggle");
    await checkSkin("orbit", "dark");
    await page.reload();
    await checkSkin("orbit", "dark");
    console.log(
      "✓ Radio settings, custom alerts, cancel and theme persistence",
    );
    await switchSkin("winter", "dark");
    for (const theme of ["light", "dark"]) {
      await click("#themeToggle");
      await checkSkin("winter", theme);
      await page.reload();
      await checkSkin("winter", theme);
      await click("#settings");
      await selected("skin", "winter");
      await selected("theme", theme);
      await press("Escape");
    }
    console.log("✓ Winter skin, theme switching and preference persistence");
    await switchSkin("classic", "dark");
    await click("#settings");
    await choose("theme", "light");
    await apply();
    await checkSkin("classic", "light");
    await page.fill("#classicName", "林晨");
    await page.fill("#classicMin", "3");
    await page.fill("#classicSec", "27");
    await click("#start");
    const running = await state();
    assert.equal(running.phase, "running");
    const { name, minutes, seconds } = running.items[running.index];
    assert.deepEqual([name, minutes, seconds], ["林晨", 3, 27]);
    await page.reload();
    await checkSkin("classic", "light");
    assert.deepEqual(await state(), running);
    await switchSkin("anime", "light");
    assert.deepEqual(await state(), running);
    assert.equal(await page.isVisible(".sky"), false);
    await page.reload();
    await checkSkin("anime", "light");
    await switchSkin("orbit", "light");
    await check("#subject", "林晨");
    await check("#status", "剩余时间");
    for (const [selector, color] of [
      ["#min", "rgb(19, 40, 65)"],
      ["#sec", "rgb(19, 40, 65)"],
      ["#status", "rgb(13, 82, 114)"],
    ]) {
      assert(await page.isVisible(selector));
      await page.waitForFunction(
        ([id, expected]) =>
          getComputedStyle(document.querySelector(id)).color === expected,
        [selector, color],
      );
    }
    assert.deepEqual(await state(), running);
    await click("#start");
    const paused = await state();
    assert.equal(paused.phase, "paused");
    await switchSkin("classic", "light");
    assert.deepEqual(await state(), paused);
    await page.reload();
    await checkSkin("classic", "light");
    assert.deepEqual(await state(), paused);
    await click("#start");
    assert.equal((await state()).phase, "running");
    await click("#finish");
    await click("#yes");
    const rows = page.locator("#classicRows .classicRow");
    assert.equal(await rows.count(), 1);
    assert(await rows.isVisible());
    assert.match(await rows.innerText(), /林晨/);
    console.log(
      "✓ Skin defaults, independent theme, classic timer, switching, reload and history",
    );
    await page.evaluate(() => {
      localStorage.clear();
      localStorage.setItem(
        "timerRecords",
        JSON.stringify(
          ["A", "B", "C"].map((speakerName) => ({
            speakerName,
            totalTime: 33,
            overtimeSeconds: 0,
            timestamp: "2026/12/01 11:22:33",
          })),
        ),
      );
    });
    await page.reload();
    await checkSkin("classic", "dark");
    assert.equal(await rows.count(), 3);
    await switchSkin("orbit", "dark");
    await page.reload();
    await checkSkin("orbit", "dark");
    await click("#history");
    await page.locator(".record button").first().click();
    await press("Enter");
    assert.deepEqual(
      (await state()).records.map((i) => i.speakerName),
      ["A", "B"],
    );
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      page.locator("#tools button").first().click(),
    ]);
    assert.match(file.suggestedFilename(), /csv$/);
    await press("Escape");
    console.log("✓ Legacy migration, targeted deletion and CSV download");
    await click("#agenda");
    for (const name of ["example.csv", "example.json", "example.json"]) {
      await page.setInputFiles("#file", path.resolve(__dirname, "..", name));
      await page.waitForFunction(() => !document.getElementById("file").value);
      assert.equal(
        await page.locator(".entry").count(),
        name.endsWith("csv") ? 5 : 4,
      );
    }
    await apply();
    await check("#min", "05");
    await click("#start");
    await click("#agenda");
    assert(await page.locator(".entry input").first().isDisabled());
    await page.locator(".entry input").last().fill("12");
    await apply();
    assert.equal((await state()).phase, "running");
    await click("#finish");
    await press("Escape");
    await page.waitForFunction(
      () =>
        JSON.parse(localStorage.getItem("timekeeper.v2")).state.phase ===
        "running",
    );
    await click("#finish");
    await click("#yes");
    await check("#min", "10");
    await check("#sec", "30");
    await check("#subject", "产品介绍");
    await click("#start");
    const s = await state();
    assert.equal(s.index, 1);
    assert.equal(s.phase, "running");
    await click("#more");
    await click("#start");
    await page.reload();
    await check("#status", "已暂停");
    await check("#min", "11");
    await click("#extra");
    await page.locator("#jump button").first().click();
    await click("#yes");
    await check("#subject", "技术分享");
    await click("#extra");
    await page.locator("#jump button").last().click();
    await check("#subject", "产品介绍");
    await check("#status", "已暂停");
    console.log(
      "✓ Re-import, live editing, cancel, instant advance, pause, reload, skip and undo",
    );
    await click("#start");
    await page.evaluate(() => {
      let data = JSON.parse(localStorage.getItem("timekeeper.v2"));
      data.state.startedAt -= 700000;
      localStorage.setItem("timekeeper.v2", JSON.stringify(data));
    });
    await page.reload();
    await check("#sign", "+");
    await check("#status", "已超时");
    assert.equal(await page.getAttribute("body", "data-level"), "over");
    await click("#lock");
    await press("Space");
    assert.equal((await state()).phase, "running");
    await press("l");
    await click("#settings");
    await choose("lang", "en");
    await choose("theme", "light");
    await choose("motion", "none");
    await apply();
    await checkSkin("orbit", "light");
    await check("#status", "Overtime");
    await page.waitForSelector("body.quiet", {
      state: "attached",
      timeout: 5000,
    });
    await page.mouse.move(1, 1);
    await click("#start");
    await check("#status", "Overtime · Paused");
    console.log(
      "✓ Overtime restoration, lock, language, light mode, auto-hide and wake",
    );
    for (const [width, height] of [
      [320, 640],
      [390, 844],
      [393, 852],
      [844, 390],
      [768, 1024],
      [1440, 900],
      [1920, 1080],
    ]) {
      await page.setViewportSize({ width, height });
      assert(await github.isVisible(), `${width}x${height}: GitHub hidden`);
      const box = await github.boundingBox();
      assert(
        box &&
          box.x >= 0 &&
          box.y >= 0 &&
          box.x + box.width <= width &&
          box.y + box.height <= height,
        `${width}x${height}: GitHub out of bounds ${JSON.stringify(box)}`,
      );
      const issues = await page.evaluate(() => {
        const issues = [];
        for (const selector of [
          "#timer",
          ".dock",
          "header",
          "footer",
          ".rail",
        ]) {
          const el = document.querySelector(selector),
            r = el.getBoundingClientRect();
          if (
            r.left < -1 ||
            r.right > innerWidth + 1 ||
            el.scrollWidth > innerWidth + 1
          )
            issues.push([selector, r.x, r.width, el.scrollWidth]);
        }
        for (const el of document.querySelectorAll(
          ".dock button,header button,footer button,a#github",
        )) {
          const r = el.getBoundingClientRect();
          if (
            r.width &&
            (!el.contains(
              document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2),
            ) ||
              r.x < 0 ||
              r.right > innerWidth)
          )
            issues.push(el.id);
        }
        return issues;
      });
      assert.deepEqual(
        issues,
        [],
        `${width}x${height}: ${JSON.stringify(issues)}`,
      );
    }
    console.log(
      "✓ Seven screen sizes, including landscape and narrow English layout",
    );
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await click("#timer");
    await page.fill("#minutes", "999");
    await page.fill("#seconds", "59");
    await apply();
    await check("#min", "999");
    await page.setViewportSize({ width: 320, height: 650 });
    const rect = await page.locator("#timer").boundingBox();
    assert(rect.x >= 0 && rect.x + rect.width <= 320);
    await page.evaluate(() => {
      Storage.prototype.setItem = () => {
        throw Error("quota");
      };
    });
    await click("#start");
    assert(await page.isVisible("#storage"));
    assert.deepEqual(errors, []);
    console.log(
      "✓ Three-digit clock, failed storage warning and no uncaught errors",
    );
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
