"use strict";
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const url = pathToFileURL(
  require("node:path").resolve(__dirname, "../index.html"),
).href;
async function run() {
  const browser = await chromium.launch(
    process.env.CHROME_CHANNEL ? { channel: process.env.CHROME_CHANNEL } : {},
  );
  try {
    const page = await browser.newPage({
      offline: true,
      hasTouch: true,
      viewport: { width: 390, height: 844 },
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e));
    page.setDefaultTimeout(3400);
    const click = (selector) => page.click(selector);
    const state = () =>
      page.evaluate(
        () => JSON.parse(localStorage.getItem("timekeeper.v2")).state,
      );
    const center = async (selector) => {
      const rect = await page.locator(selector).boundingBox();
      return [rect.x + rect.width / 2, rect.y + rect.height / 2];
    };
    const apply = () => click("#actions .primary");
    await page.goto(url);
    await page.locator("#min").hover();
    await page.mouse.wheel(0, -100);
    await page.waitForFunction(
      () => document.querySelector("#min").textContent === "11",
    );
    const [x, y] = await center("#sec");
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y - 55, { steps: 4 });
    await page.mouse.up();
    assert.equal((await state()).items[0].seconds, 3);
    assert.equal(await page.isVisible("#panel"), false);
    await page.tap("#sec");
    await page.waitForSelector("#minutes");
    await click("#close");
    await page.mouse.move(...(await center("#more")));
    await page.mouse.down();
    await page.waitForSelector('[data-delta="30"]');
    await page.mouse.move(...(await center('[data-delta="30"]')));
    await page.mouse.up();
    assert.equal((await state()).adjustment, 30);
    const touch = await page.context().newCDPSession(page);
    const [tx, ty] = await center("#less");
    await touch.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: tx, y: ty }],
    });
    await page.waitForSelector('[data-delta="-10"]');
    await touch.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await page.tap('[data-delta="-10"]');
    assert.equal((await state()).adjustment, 20);
    console.log(
      "✓ Wheel, digit drag, tap, long-press slide and touch selection",
    );
    await click("#settings");
    await click("[name=effects][value=full]");
    await apply();
    await click("#start");
    await page.keyboard.press("r");
    assert.equal(await page.innerText("#cue"), "请注意时间");
    assert.equal((await state()).phase, "running");
    await page.waitForFunction(() => document.querySelector("#sec [data-old]"));
    await page.evaluate(() => {
      const data = JSON.parse(localStorage.getItem("timekeeper.v2"));
      data.state.startedAt = Date.now() - 682000;
      localStorage.setItem("timekeeper.v2", JSON.stringify(data));
    });
    await page.reload();
    await page.waitForSelector("body[data-level=over]");
    assert(await page.isVisible(".horizon"));
    assert.equal(await page.locator(".orbit-sun,.orbit-track").count(), 0);
    assert.equal(await page.textContent("#sign"), "+");
    await click("#start");
    await click("#settings");
    await click("[name=skin][value=anime]");
    await apply();
    await page.waitForSelector('body[data-skin="anime"][data-phase="paused"]');
    assert(await page.isVisible(".rail"));
    await click("#settings");
    assert.equal(await page.locator("#mascot,.af-cat").count(), 0);
    await click("[name=effects][value=off]");
    await apply();
    await click("#start");
    await page.waitForTimeout(1150);
    assert.equal(await page.getAttribute("body", "data-effects"), "off");
    assert.equal(await page.evaluate(() => document.getAnimations().length), 0);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await click("#settings");
    await click("[name=effects][value=full]");
    await apply();
    assert.equal(await page.getAttribute("body", "data-effects"), "off");
    await page.evaluate(() => {
      const data = JSON.parse(localStorage.getItem("timekeeper.v2"));
      data.options.skin = "winter";
      data.state.startedAt = Date.now() - 540000; // 11:23 minus 9:00
      localStorage.setItem("timekeeper.v2", JSON.stringify(data));
    });
    await page.reload();
    assert.equal(await page.locator("#snow > div").count(), 0);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const snowRate = async (level, rate, playState = "running") => {
      await page.waitForFunction(([level, rate, playState]) => {
        const layers = document.querySelector("#snow").getAnimations({ subtree: true })
          .filter((a) => a.effect.getTiming().iterations === Infinity);
        return document.body.dataset.level === level && layers.length > 0 &&
          layers.every((a) => a.playbackRate === rate && a.playState === playState);
      }, [level, rate, playState]);
    };
    await snowRate("normal", 1);
    await click("#less");
    await snowRate("warn", 1.8);
    await click("#less");
    await snowRate("urgent", 2.8);
    await click("#start");
    await snowRate("pause", 1, "paused");
    await click("#start");
    await snowRate("urgent", 2.8);
    await click("#more");
    await snowRate("warn", 1.8);
    await click("#settings");
    await click("[name=effects][value=off]");
    await apply();
    assert.equal(await page.locator("#snow > div").count(), 0);
    console.log("✓ Snow responds to alerts, pause, extra time and motion preferences");
    assert.deepEqual(errors, []);
    console.log(
      "✓ Live cue, rolling digits, zero crossing, minimal progress bars, effects off and reduced motion",
    );
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
