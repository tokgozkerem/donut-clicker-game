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
      page.setDefaultTimeout(15000);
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
    const merchant = page.locator("#merchant-button");
    const wagon = page.locator("#merchant-wagon");
    const card = page.locator("#merchant-card");
    const xp = card.locator('[data-reward="xp"]');
    const crate = card.locator('[data-reward="crate"]');
    const status = () => page.evaluate(() => _game.merchantStatus());
    async function capture(name) {
      if (process.env.FARM_SCREENSHOTS)
        await panel.screenshot({path: path.join(process.env.FARM_SCREENSHOTS, "living-" + name + ".png")});
    }
    async function scene(offset, name) {
      // Only advance the visual clock. No visits should come from this.
      await page.evaluate(ms => {
        const view = _game.farmOverview;
        view.start = performance.now() - ms;
        view.nextFrame = 0;
      }, offset);
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await capture(name);
    }

    assert.deepEqual(await status(), {ready:0, seconds:120});
    await page.evaluate(() => {
      const g = _game;
      g.settleTime(Date.now(), 3600);
      if (g.merchantStatus().seconds !== 120) throw Error("Time accrued without a Farm");
      g.items.farm.count = 1;
      g.tickFarm(119);
      if (g.merchantStatus().seconds !== 1 || g.merchantStatus().ready) throw Error("Early visit");
      g.tickFarm(1);
      if (g.merchantStatus().ready !== 1 || g.merchantStatus().seconds !== 1800) throw Error("First visit");
      if (g.claimMerchant("other")) throw Error("Invalid reward");
      g.items.farm.count = 40;
      g.creditDonuts(1e10);
      for (const [i,type] of Object.keys(g.farmAnimalDefs).entries()) {
        g.buyAnimal(type);
        g.farmState.habitats[type].level = i % 3;
      }
      g.openPanel("farm");
    });
    await page.waitForSelector("#farm-scene");
    await wagon.waitFor({state:"visible"});
    await scene(180000,"night");
    await scene(280000,"rainbow");
    await scene(0,"day");
    assert.equal((await status()).ready,1);
    await page.evaluate(() => { _game.farmOverview.merchant.arrival = performance.now() - 7000; });
    await page.waitForFunction(() => _game.farmOverview.merchant.cartX === 240);
    await wagon.tap();
    await card.waitFor({state:"visible"});
    await capture("merchant");
    await page.click("#merchant-close");
    assert(await card.isHidden());
    assert.equal((await status()).ready,1);
    await page.evaluate(() => { _game.farmOverview.merchant.arrival = performance.now() - 24000; });
    await wagon.waitFor({state:"hidden"});
    await page.click('.farm-tab[data-tab="barn"]');
    await page.click('.farm-tab[data-tab="overview"]');
    assert(await wagon.isHidden(), "Do not replay an old visit");
    await merchant.press("Enter");
    await xp.click();
    assert.equal(await page.evaluate(() => _game.farmState.mastery.xp),25);
    assert.equal((await status()).ready,0);
    assert.equal(await page.evaluate(() => _game.claimMerchant("crate")),false);

    await page.evaluate(() => {
      const g = _game;
      g.closePanel();
      g.timeState.inactive = true;
      g.settleTime(Date.now(),1800);
      if (g.merchantStatus().ready !== 1) throw Error("Offline visit not at wall time");
      g.settleTime(Date.now(),7200);
      g.timeState.inactive = false;
      if (!g.saveGame()) throw Error("Saving accrued visits failed");
    });
    assert.deepEqual(await status(), {ready:3,seconds:0});
    await page.reload();
    await page.waitForFunction(() => window._game?._saveOwner);
    assert.deepEqual(await status(), {ready:3,seconds:0});
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.setViewportSize({width:390,height:844});
    await page.evaluate(() => _game.openPanel("farm"));
    await merchant.tap();
    assert(await card.isVisible());
    assert(await wagon.isHidden());
    await capture("mobile");
    for (const width of [320,390]) {
      await page.setViewportSize({width,height:width===320 ? 568 : 844});
      assert(await panel.evaluate(el => el.scrollWidth <= el.clientWidth), "Merchant overflow at " + width);
    }
    const before = await page.evaluate(() => _game.farmState.mastery.xp);
    await crate.tap();
    assert.equal((await status()).ready,2);
    assert.equal(await page.evaluate(() => _game.farmState.mastery.xp),before+10);
    assert.equal(await page.evaluate(() => _game.farmState.crates.length),0);
    await page.evaluate(() => {
      const g = _game;
      g.farmState.mastery.level = 20;
      if (g.claimMerchant("xp") || g.merchantStatus().ready !== 2) throw Error("XP at maximum mastery");
      g.closePanel();
      g.openPanel("farm");
    });
    await merchant.tap();
    assert(await xp.isHidden() || await xp.isDisabled());
    await page.evaluate(() => {
      const g = _game, f = structuredClone(g.farmState);
      const valid = () => g.isValidSaveData({donutCount:0,items:g.items,farmState:f});
      if (!valid()) throw Error("Valid visits rejected");
      for (const bad of [-1,5401,"1800"]) {
        f.merchantSeconds = bad;
        if (valid()) throw Error("Invalid merchant time accepted");
      }
      delete f.merchantSeconds;
      if (!valid()) throw Error("Legacy save rejected");
      g.totalDonutsEarned = g.nextPrestigeThreshold;
      g.performPrestige();
      if (g.getFarmCount() || g.claimMerchant("crate")) throw Error("Claim without Farm");
      g.settleTime(Date.now(),1800);
      if (g.merchantStatus().ready !== 2) throw Error("Visits changed across prestige");
      g.items.farm.count = 1;
      if (!g.claimMerchant("crate") || !g.claimMerchant("crate") || g.claimMerchant("crate"))
        throw Error("Retained visits not claimable exactly once");
    });
    assert.deepEqual(errors,[]);
    console.log("Merchant timing, rewards, UI, offline visits, saves and prestige passed");
  } finally { await browser.close(); }
})().catch(error => {console.error(error); process.exitCode = 1;});
