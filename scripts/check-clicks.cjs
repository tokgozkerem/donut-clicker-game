// Local Playwright regression test. Keep time and input independent of host load.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
const root = path.resolve(__dirname, "..");

(async () => {
  const browser = await chromium.launch({ channel: "chrome", args: ["--disable-background-networking"] });
  try {
    const page = await browser.newPage({ reducedMotion: "no-preference" });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.route("**/*", route => {
      const url = new URL(route.request().url());
      const file = path.resolve(root, "." + (url.pathname === "/" ? "/index.html" : url.pathname));
      if (url.hostname !== "game.test" || !file.startsWith(root + path.sep)) return route.abort();
      return route.fulfill({ path: file });
    });
    await page.addInitScript(() => localStorage.setItem("feedbackClosed", "true"));
    await page.clock.install();
    await page.goto("https://game.test/");
    await page.waitForFunction(() => window._game?._saveOwner);
    await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1000)));
    const click = () => page.evaluate(() => document.getElementById("donut").click());
    const totals = () => page.evaluate(() => [_game.totalClicks, _game.donutCount]);

    for (let i = 0; i < 30; i++) {
      await click();
      await page.clock.runFor(i % 2 ? 70 : 30);
    }
    assert.deepEqual(await totals(), [30, 30]);
    assert.equal(await page.locator("#donut-count").textContent(), "30 donuts");
    assert.equal(await page.locator(".plus-one").count(), 7);
    assert.deepEqual(await page.locator(".falling-donut").evaluateAll(images =>
      Promise.all(images.map(async image => {
        await image.decode();
        return image.naturalWidth;
      }))), Array(7).fill(128));

    // An instantaneous burst cannot bypass the sustained limit.
    await page.clock.runFor(250);
    await page.evaluate(() => {
      for (let i = 0; i < 50; i++) document.getElementById("donut").click();
    });
    assert.deepEqual(await totals(), [32, 32]);
    await page.clock.runFor(1000);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await click();
    assert.deepEqual(await totals(), [33, 33]);
    assert.equal(await page.evaluate(() => _game.nextEffectTime <= performance.now()), true);

    const toggle = () => page.evaluate(() => document.getElementById("combos").click());
    const upgrade = page.locator('#upgrade-list img[src$="autoCatcher.webp"]');
    await toggle();
    assert.equal(await upgrade.count(), 1);
    await page.clock.runFor(510);
    assert.equal(await page.evaluate(() => _game.autoCatcherConfig.processingInterval), null);
    await page.locator(".combo-donut").evaluate(node => node.click());
    assert.equal(await page.evaluate(() => _game.lastClickSuccess), true);
    await toggle();
    assert.equal(await upgrade.count(), 0);
    assert.equal(await page.evaluate(() => _game.lastClickSuccess), false);
    await toggle();
    await upgrade.evaluate(node => node.click());
    await page.evaluate(() => {
      _game.upgrades.nonItemUpgrades.find(u => u.specialEffect === "automation").multiplier = 1;
    });
    await page.clock.runFor(510);
    assert.equal(await page.evaluate(() => _game.autoCatcherConfig.catchQueue.size), 1);
    await toggle();
    await page.clock.runFor(3500);
    assert.deepEqual(await page.evaluate(() => [
      _game.fallingDonutInterval, _game.autoCatcherConfig.processingInterval,
      _game.autoCatcherConfig.catchQueue.size, _game.comboTimeout,
      document.querySelectorAll(".combo-donut").length,
    ]), [null, null, 0, null, 0]);
    assert.deepEqual(await totals(), [33, 33]);
    assert.deepEqual(errors, []);
    console.log("Click timing, economy, effect pool and combo cleanup passed");
  } finally {
    await browser.close();
  }
})();
