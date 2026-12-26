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
    const wagon = page.locator("#merchant-wagon");
    async function capture(name) {
      if (process.env.FARM_SCREENSHOTS)
        await panel.screenshot({path: path.join(process.env.FARM_SCREENSHOTS, "living-" + name + ".png")});
    }
    await page.evaluate(() => {
      const g = _game;
      g.items.farm.count = 1;
      g.updateTotalPerSecond();
      g.openPanel("farm");
    });
    await page.waitForFunction(() => _game.farmOverview.merchant.sprite);
    assert(await page.isVisible(".farm-header-icon"));
    assert.equal(await page.locator("#merchant-card, #merchant-button").count(),0);
    assert(await wagon.isHidden());
    await capture("normal");
    assert.equal(await page.locator("#merchant-odds li").count(), 10);
    const distribution = await page.evaluate(() => {
      const counts = {};
      for (let i=0; i<100; i++) {
        const {kind,type,amount} = _game.rollMerchantReward((i+0.5)/100);
        const key = type || (kind === "donuts" ? "donuts"+amount : kind);
        counts[key] = (counts[key] || 0)+1;
      }
      return counts;
    });
    assert.deepEqual(distribution, {donuts10:27,goods:18,xp:15,donuts30:12,Copper:10,
      Iron:7,Gold:5,donuts90:3,boost:2,silver:1});
    await page.evaluate(() => {
      const g = _game;
      g.farmState.merchantWait = 0;
      g.updateFarmDisplay();
      g.merchantUntil -= 10000;
      if (!(g.farmState.merchantWait >= 360 && g.farmState.merchantWait <= 720))
        throw Error("Unexpected interval");
    });
    await wagon.waitFor({state:"visible"});
    await capture("encounter");
    const base = await page.evaluate(() => [_game.totalPerSecond, _game.calculateClickValue()]);
    await page.evaluate(() => {
      const g = _game, roll = g.rollMerchantReward;
      g.rollMerchantReward = () => roll.call(g,0.975);
    });
    await wagon.tap();
    await wagon.waitFor({state:"hidden"});
    assert(await page.evaluate(() => !_game.claimMerchant()));
    assert.deepEqual(await page.evaluate(() => [_game.totalPerSecond, _game.calculateClickValue()]),[base[0]*3,base[1]]);
    await capture("boost");
    await page.evaluate(() => {
      const g = _game;
      g.closePanel();
      if (!g.saveGame()) throw Error("Cannot save merchant boost");
    });
    await page.reload();
    await page.waitForFunction(() => window._game?._saveOwner);
    assert.equal(await page.evaluate(() => _game.totalPerSecond),base[0]*3);
    await page.evaluate(() => {
      const g = _game, left = g.farmState.buffs.MERCHANT.remaining;
      const base = g.totalPerSecond/3, before = g.donutCount;
      g.settleTime(g.getGameTime(),left+2);
      if (g.hasFarmBuff("MERCHANT") || g.totalPerSecond !== base) throw Error("Boost did not expire");
      if (Math.abs(g.donutCount-before-base*(3*left+2)) > 0.1) throw Error("Incorrect boost payout");
      g.openPanel("farm");
    });
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.setViewportSize({width:320,height:568});
    await page.waitForFunction(() => _game.farmOverview.merchant.sprite);
    await page.click("#decorate-farm");
    await page.evaluate(() => {
      const g = _game;
      g.farmState.merchantWait = 0;
      g.updateFarmDisplay();
      if (g.merchantProgress() !== null) throw Error("Encounter started in editor");
    });
    await page.click('[data-tool="done"]');
    await wagon.waitFor({state:"visible"});
    await capture("mobile");
    await page.evaluate(() => {
      const g = _game;
      g.merchantUntil = g.getGameTime()-1;
      if (g.claimMerchant()) throw Error("Expired visit claimed");
      g.closePanel();
      g.openPanel("farm");
      if (g.merchantProgress() !== null) throw Error("Rerolled missed visit");
      const f = structuredClone(g.farmState);
      const valid = () => g.isValidSaveData({donutCount:0,items:g.items,farmState:f});
      if(!valid()) throw Error("Valid save rejected");
      delete f.merchantWait;
      f.merchantSeconds = 5400;
      if (!valid()) throw Error("Legacy save rejected");
      f.merchantWait = -1;
      if (valid()) throw Error("Invalid delay accepted");
    });
    await wagon.waitFor({state:"hidden"});
    await page.evaluate(() => {
      const g = _game, f = g.farmState;
      const draw = ticket => g.grantMerchantReward(g.rollMerchantReward((ticket+0.5)/100));
      const check = (ok, message) => {if (!ok) throw Error(message);};
      const rate = g.totalPerSecond;
      g.activeMultipliers.push({amount:5,duration:60000,endTime:g.getGameTime()+60000});
      g.invalidateProductionSnapshot();
      check(g.totalPerSecond === rate*5, "Test multiplier missing");
      for (const [ticket,seconds] of [[0,10],[60,30],[94,90],[72,10]]) {
        const before = g.donutCount;
        draw(ticket);
        check(Math.abs(g.donutCount-before-Math.floor(rate*seconds)) < 1e-6, "Incorrect donut payout "+JSON.stringify({ticket,rate,before,after:g.donutCount}));
      }
      const eggs = f.storage.egg;
      draw(27);
      check(f.storage.egg === eggs+2, "Unowned or locked goods");
      f.storage.egg = g.getEffectiveStorageCap("egg");
      const before = g.donutCount;
      draw(27);
      check(Math.abs(g.donutCount-before-Math.floor(rate*10)) < 1e-6, "Storage fallback");
      const xp = f.mastery.xp;
      draw(45);
      check(f.mastery.xp === xp+10, "Mastery reward");
      f.mastery.level = 20;
      const max = g.donutCount;
      draw(45);
      check(g.donutCount > max && f.mastery.xp === xp+10, "Mastery fallback");
      g.items.mine.count = 1;
      for (const [ticket,key,units] of [[72,"Copper",5],[82,"Iron",3],[89,"Gold",2]]) {
        const before = g.ores[key].count;
        draw(ticket);
        check(g.ores[key].count === before+units, key);
      }
      draw(99);
      check(f.crates.at(-1)?.tier === "silver", "Rare crate");
    });
    assert.deepEqual(errors,[]);
    console.log("Merchant odds, all rewards, encounter, bonus, expiry, editor, save and mobile checks passed");
  } finally { await browser.close(); }
})().catch(error => {console.error(error); process.exitCode = 1;});
