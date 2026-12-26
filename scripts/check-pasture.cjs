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
    const building = type => page.locator(`#farm-buildings button[data-building="${type}"]`);
    const detail = page.locator("#building-detail");
    const action = detail.locator("[data-action]");
    const eggStall = page.locator('#farm-buildings button[data-market="chicken"]');
    async function capture(name) {
      if (process.env.FARM_SCREENSHOTS)
        await panel.screenshot({path: path.join(process.env.FARM_SCREENSHOTS, name + ".png")});
    }
    await page.evaluate(() => {
      _game.items.farm.count = 1;
      _game.creditDonuts(1e10);
      _game.openPanel("farm");
    });
    await page.waitForSelector("#farm-scene");
    assert.equal(await actors.count(), 0);
    await capture("pasture-empty");
    await building("pigs").press("Enter");
    assert.match(await detail.innerText(), /\b40\b/);
    assert(!await detail.locator("[data-manage]:enabled, [data-action]:enabled").count());
    await capture("pasture-locked");
    await page.evaluate(() => {
      _game.items.farm.count = 40;
      _game.openPanel("farm");
    });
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
    await building("bees").click();
    assert(await detail.evaluate(el => el.getBoundingClientRect().bottom <= innerHeight));
    await capture("pasture-stall");
    await detail.locator("[data-close]").click();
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
      // A randomly rolled Generous trait could refund goods on the sale below.
      _game.farmState.animals.find(a => a.type === "chicken").traits = [];
      _game.network.pin("egg");
      _game.farmState.storage.egg = 3;
      _game.updateFarmDisplay();
    });
    await building("chicken").tap();
    assert.equal(await building("chicken").getAttribute("data-ready"), "false");
    assert(await action.isDisabled(), "One of three eggs is reserved");
    await page.evaluate(() => {
      _game.farmState.storage.egg = 4;
      _game.updateFarmDisplay();
    });
    assert.equal(await building("chicken").getAttribute("data-ready"), "true");
    await action.tap();
    await page.waitForFunction(() => _game.farmOverview.backgroundKey.startsWith("1,"));
    assert.notDeepEqual(await coop(), basic);
    assert.equal(await page.evaluate(() => Math.floor(_game.farmState.storage.egg)), 1);
    assert(!await eggStall.isVisible());
    await page.evaluate(() => {
      _game.farmState.storage.egg = _game.getEffectiveStorageCap("egg");
      _game.updateFarmDisplay();
    });
    assert.equal(await building("chicken").getAttribute("data-full"), "true");
    assert.equal(await building("chicken").getAttribute("data-ready"), "true");
    await capture("pasture-building");
    await action.tap();
    assert.equal(await building("chicken").getAttribute("data-full"), "false");
    assert.equal(await building("chicken").getAttribute("data-ready"), "false");
    const beforeSale = await page.evaluate(() => {
      const f = _game.farmState;
      return { sold: f.stats.totalGoodsSold, surplus: _game.network.available("egg"), xp: f.mastery.xp };
    });
    await capture("pasture-sale");
    await eggStall.tap();
    const sale = await page.evaluate(() => {
      const f = _game.farmState;
      return { sold: f.stats.totalGoodsSold, kept: Math.floor(f.storage.egg), xp: f.mastery.xp };
    });
    assert.equal(sale.sold - beforeSale.sold, beforeSale.surplus);
    assert.equal(sale.kept, 1, "Stall must keep the pinned Egg Glaze stock");
    assert(sale.xp > beforeSale.xp, "Manual stall sales earn collection rewards");
    assert.equal(await eggStall.getAttribute("aria-disabled"), "true");
    assert.equal(await detail.locator("[data-sell]").isDisabled(), true);
    await page.evaluate(() => _game.openPanel("farm"));
    for (const [type, good] of Object.entries({chicken:"egg", cow:"milk", sheep:"wool", bees:"honey", pigs:"truffle"})) {
      await building(type).tap();
      const text = await detail.innerText();
      assert.match(text, new RegExp(good, "i"), type);
      assert.match(text, /\/min/, type);
      assert(await panel.evaluate(el => el.scrollWidth <= el.clientWidth), type + " overflow");
      await detail.locator("[data-manage]").press("Enter");
      const block = page.locator(`.barn-detail[data-type="${type}"]`);
      assert(await block.evaluate(el => el.contains(document.activeElement)), type + " focus");
      assert(await block.locator("#barn-overview").isVisible(), type + " management");
      await page.click('.farm-tab[data-tab="overview"]');
    }
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.evaluate(() => {
      for (let i=0;i<8;i++) _game.buyAnimal("chicken");
      _game.updateFarmDisplay();
    });
    assert.equal(await actors.count(), 13);
    assert.equal(await page.locator("#pasture-pages").count(), 0);
    const counts = () => page.evaluate(() => {
      const view = _game.farmOverview;
      return view.plots.map(p => view.actors.filter(a => a.animal.type === p.type).length);
    });
    await page.evaluate(() => {
      const g = _game;
      g.creditDonuts(1e12);
      for (let i=0; i<11; i++) g.buyAnimal("chicken");
      g.updateFarmDisplay();
    });
    assert.deepEqual(await counts(), [11,1,1,1,1]);
    await page.evaluate(() => {
      const g = _game;
      for (const type of ["cow","sheep","bees","pigs"])
        for (let i=0;i<19;i++) g.buyAnimal(type);
      g.updateFarmDisplay();
    });
    assert.equal(await page.evaluate(() => _game.farmState.animals.length),100);
    assert.deepEqual(await counts(), [3,3,3,3,3]);
    await page.waitForFunction(() => [...document.querySelectorAll("#farm-herd button")].every(b => b.style.left));
    await capture("pasture-herd");
    await page.setViewportSize({width:1366,height:768});
    await capture("pasture-full");
    await actors.first().press("Enter");
    assert(await page.isVisible("#pasture-detail"));
    await page.click('.farm-tab[data-tab="barn"]');
    assert(await page.evaluate(() => !_game.farmOverview.animation));
    const grid = page.locator("#farm-animal-grid");
    assert.equal(await grid.locator(".barn-limit").count(), 5);
    assert.deepEqual(await grid.locator(".barn-limit").allTextContents(), Array(5).fill("MAX"));
    assert.equal(await grid.locator("[data-buy], .farm-feed-btn").count(), 0);
    assert.equal(await grid.locator("[data-stock]").count(), 5);
    for (const width of [1366, 320]) {
      await page.setViewportSize({width, height:768});
      assert(await grid.evaluate(el => el.scrollWidth <= el.clientWidth && el.offsetHeight < 340));
    }
    const summaries = grid.locator(".barn-summary");
    await summaries.first().click();
    assert.equal(await grid.locator(".farm-type-block").count(), 0);
    for (const section of ["feed","habitat","animals","overview"]) {
      await grid.locator(`[data-section="${section}"]`).click();
      assert(await grid.locator("#barn-" + section).isVisible());
      assert.equal(await grid.locator(".barn-page:visible").count(), 1);
      assert(await grid.evaluate(el => el.scrollWidth <= el.clientWidth));
      if (section === "animals") assert.equal(await grid.locator(".farm-roster-row").count(), 20);
      if (section === "feed") {
        await grid.locator(".farm-feed-btn").last().click();
        assert.equal(await page.evaluate(() => _game.farmState.feedPlans.chicken), "premium");
        assert(await grid.locator("#barn-feed").isVisible());
      }
    }
    await page.evaluate(() => {
      // Isolate reserve handling from random Generous refunds and production ticks.
      for (const animal of _game.farmState.animals)
        if (animal.type === "chicken") animal.traits = [];
      _game.network.state.pin = "egg";
      _game.farmState.storage.egg = 6;
      _game.farmState.habitats.chicken.paused = true;
      _game.updateFarmDisplay();
    });
    assert(await grid.locator("[data-surplus]").isEnabled());
    assert.equal(await page.evaluate(() => {
      document.querySelector("#barn-overview [data-surplus]").click();
      return Math.floor(_game.farmState.storage.egg);
    }), 1);
    assert(await grid.locator("[data-surplus]").isDisabled());
    await grid.locator("[data-back]").click();
    assert(await summaries.first().evaluate(el => el === document.activeElement));
    await summaries.nth(1).click();
    assert(await grid.locator('.barn-detail[data-type="cow"]').isVisible());
    await grid.locator("[data-back]").click();
    assert.equal(await grid.locator(".barn-detail").count(), 0);
    await page.evaluate(() => { _game.closePanel(); _game.openPanel("farm"); });
    assert(await page.isVisible("#farm-scene"));
    assert.equal(await actors.count(), 15);
    await page.tap("#close-farm-panel");
    assert(await page.evaluate(() => !_game.farmOverview.animation));
    assert.deepEqual(errors, []);
    console.log("Living farm checks passed");
  } finally { await browser.close(); }
})().catch(error => {console.error(error); process.exitCode = 1;});
