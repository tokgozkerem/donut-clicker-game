// Run with Node, Playwright and Chrome. No live site or persistent profile.
const {chromium} = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const root = path.resolve(__dirname, "..");

(async () => {
  const browser = await chromium.launch({channel: "chrome", args: ["--disable-background-networking"]});
  try {
    const context = await browser.newContext({hasTouch:true,locale:"en-US",reducedMotion:"no-preference"});
    const errors = [];
    await context.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.hostname !== "game.test") return route.abort();
      const file = path.resolve(root, "." + (url.pathname === "/" ? "/index.html" : url.pathname));
      if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) return route.abort();
      return route.fulfill({path:file});
    });
    async function open() {
      const page = await context.newPage();
      page.setDefaultTimeout(5000);
      page.on("pageerror", e => errors.push(e.message));
      page.on("console", msg => {
        if (msg.type() === "error" && !msg.text().includes("Failed to load resource")) errors.push(msg.text());
      });
      await page.goto("https://game.test/", {timeout: 45000});
      await page.waitForFunction(() => window._game?._saveOwner || document.querySelector("#save-warning")?.hidden === false);
      return page;
    }
    await context.addInitScript(() => localStorage.setItem("feedbackClosed", "true"));
    const page = await open();
    assert(await page.isVisible("#bakery-canvas"));
    const panel = page.locator("#farm-panel");
    const actors = page.locator("#farm-herd button");
    async function capture(name) {
      if (process.env.FARM_SCREENSHOTS)
        await panel.screenshot({path: path.join(process.env.FARM_SCREENSHOTS, name + ".png")});
    }
    await page.evaluate(() => {
      _game.items.farm.count = 40;
      _game.creditDonuts(1e10);
      _game.openPanel("farm");
    });
    await page.waitForSelector("#farm-scene");
    assert.equal(await actors.count(), 0);
    await capture("pasture-empty");
    await page.click("#pasture-barn");
    assert(await page.isVisible("#farm-animal-grid"));
    await page.evaluate(() => {
      const g = _game;
      for (const [i, type] of Object.keys(g.farmAnimalDefs).entries()) {
        g.buyAnimal(type);
        g.farmState.habitats[type].level = i % 4;
      }
      g.openPanel("farm");
    });
    assert.equal(await actors.count(), 5);
    const start = await actors.first().boundingBox();
    await page.waitForFunction(left => Math.abs(document.querySelector("#farm-herd button").getBoundingClientRect().left - left) > 3, start.x);
    await page.evaluate(() => {
      const g = _game;
      for (const {good} of Object.values(g.farmAnimalDefs)) g.farmState.storage[good] = 0.999;
      g.tickFarm(2);
      g.updateFarmDisplay();
    });
    assert(await page.evaluate(() => _game.farmOverview.actors.every(a => a.until > performance.now())));
    await capture("pasture-day");
    await actors.nth(1).click();
    assert.equal(await page.textContent("#pasture-detail strong"), await page.evaluate(() => _game.farmState.animals[1].name));
    await capture("pasture-detail");
    await page.evaluate(() => { _game.farmOverview.start = performance.now() - 180000; });
    await page.waitForFunction(() => document.getElementById("farm-sky").textContent === "Night · Showers");
    await capture("pasture-night");
    for (const width of [390,320]) {
      await page.setViewportSize({width,height:width === 320 ? 568 : 844});
      await capture("pasture-" + width);
      assert(await panel.evaluate(el => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().top >= 0));
    }
    await page.tap("#pasture-detail button");
    await actors.nth(4).tap();
    assert.equal(await page.textContent("#pasture-detail strong"), await page.evaluate(() => _game.farmState.animals[4].name));
    await page.tap("#pasture-detail button");
    const coop = () => page.evaluate(() => {
      const ctx = _game.farmOverview.landscape.getContext("2d");
      return Array.from(ctx.getImageData(20, 45, 80, 75).data);
    });
    const basic = await coop();
    await page.evaluate(() => {
      _game.farmState.storage.egg = 3;
      if (!_game.habitatAction("chicken", "upgrade")) throw Error("upgrade failed");
    });
    await page.waitForFunction(() => _game.farmOverview.backgroundKey.startsWith("1,"));
    assert.notDeepEqual(await coop(), basic);
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.evaluate(() => {
      for (let i=0;i<8;i++) _game.buyAnimal("chicken");
      _game.updateFarmDisplay();
    });
    assert.equal(await actors.count(), 12);
    await capture("pasture-herd");
    await page.click("#pasture-pages button:last-child");
    assert.equal(await actors.count(), 1);
    await actors.first().press("Enter");
    assert(await page.isVisible("#pasture-detail"));
    await page.click('.farm-tab[data-tab="barn"]');
    assert(await page.evaluate(() => !_game.farmOverview.animation));
    await page.evaluate(() => { _game.closePanel(); _game.openPanel("farm"); });
    assert(await page.isVisible("#farm-scene"));
    assert.equal(await actors.count(), 12);
    await page.tap("#close-farm-panel");
    assert(await page.evaluate(() => !_game.farmOverview.animation));
    assert.deepEqual(errors, []);
    console.log("Living farm checks passed");
  } finally { await browser.close(); }
})().catch(error => {console.error(error); process.exitCode = 1;});
