// Run with Node, Playwright and Chrome against the live entry point.
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");

const root = path.resolve(__dirname, "..");
const url = "https://game.test/";

(async () => {
  const browser = await chromium.launch({ channel: "chrome", args: ["--disable-background-networking"] });
  try {
    const context = await browser.newContext({ viewport: { width: 320, height: 568 }, hasTouch: true, locale: "en-US" });
    await context.route("**/*", route => {
      const request = new URL(route.request().url());
      if (request.origin !== new URL(url).origin) return route.abort();
      const file = path.resolve(root, "." + (request.pathname === "/" ? "/index.html" : request.pathname));
      if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) return route.abort();
      return route.fulfill({ path: file });
    });
    await context.addInitScript(() => localStorage.setItem("feedbackClosed", "true"));
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("console", message => {
      if (message.type() === "error" && !message.text().includes("Failed to load resource")) {
        errors.push(message.text());
      }
    });
    const ready = async () => {
      await page.waitForFunction(() => window._game?._saveOwner);
      await page.locator("#bakery-canvas").waitFor({ state: "visible" });
    };
    await page.goto(url, { timeout: 45000 });
    await ready();

    const breeder = page.locator("#farm-breeding-slots");
    const enabled = locator => locator.and(page.locator(":enabled"));
    const slot = index => breeder.locator(`[data-breed-slot="${index}"]`);
    const plan = index => breeder.locator(`[data-new="${index}"]`);
    const species = type => breeder.locator(`[data-species="${type}"]`);
    const goal = key => breeder.locator(`[data-goal="${key}"]`);
    const program = key => breeder.locator(`[data-program="${key}"]`);
    const parent = id => breeder.locator(`[data-parent="${id}"]`);
    const start = breeder.locator("[data-start]");
    const back = breeder.locator("[data-back]");
    const selection = () => page.evaluate(() => _game._breedSelection[0]);
    const overflow = async stage => {
      const widths = await page.locator("#farm-panel, .farm-content, #farm-breeding-slots").evaluateAll(
        nodes => nodes.map(node => node.scrollWidth - node.clientWidth),
      );
      assert(widths.every(width => width <= 1), `${stage} overflows at 320px: ${widths}`);
    };
    const prepareFarms = count => page.evaluate(count => {
      _game.items.farm.count = count;
      _game.updateFarmDisplay();
    }, count);
    const openBreeding = async () => {
      await page.evaluate(() => _game.openPanel("farm"));
      await page.locator('.farm-tab[data-tab="breeding"]').click();
    };

    const ids = await page.evaluate(() => {
      const game = _game;
      game.items.farm.count = 14;
      game.creditDonuts(1e9);
      for (let i = 0; i < 5; i++) game.buyAnimal("chicken");
      game.buyAnimal("cow");
      const [a, b, c, d, restedLater, cow] = game.farmState.animals;
      for (const animal of game.farmState.animals) {
        Object.assign(animal, { traits: [], variant: null, passport: null });
      }
      Object.assign(a, { variant: "Silkie", traits: ["well_fed"] });
      Object.assign(b, { variant: "Silkie", traits: ["prolific"] });
      c.traits = ["legendary_producer"];
      d.traits = ["social", "early_riser"];
      restedLater.breedCooldown = 900;
      return { a: a.id, b: b.id, c: c.id, d: d.id, restedLater: restedLater.id, cow: cow.id };
    });
    await openBreeding();
    await overflow("Locked nursery");
    assert.equal(await enabled(plan(0)).count(), 0, "Nursery unlocks at 15 farms");

    await prepareFarms(15);
    assert.equal(await enabled(plan(1)).count(), 0, "Slot 2 unlocks at 60 farms");
    await plan(0).press("Enter");
    await overflow("Species picker");
    assert(await species("chicken").isEnabled());
    assert(await species("cow").isDisabled(), "One animal cannot form a pair");
    await species("chicken").press("Space");
    assert(await start.isEnabled(), "Recommendation starts ready");
    assert(await program("long").isDisabled(), "Long unlocks at 25 farms");
    await overflow("Recommended pair");
    await prepareFarms(25);
    assert(await program("long").isEnabled());
    await prepareFarms(60);

    const goals = ["production", "rare", "variant", "recommended"];
    for (const key of goals) {
      await goal(key).press("Space");
      assert.equal(await goal(key).getAttribute("aria-pressed"), "true");
      assert(await goal(key).evaluate(button => document.activeElement === button), "Goal retains keyboard focus");
      const chosen = await selection();
      assert.notEqual(chosen.a, chosen.b);
      assert([chosen.a, chosen.b].every(id => [ids.a, ids.b, ids.c, ids.d].includes(id)));
      if (key === "rare" || key === "production") {
        assert([chosen.a, chosen.b].includes(ids.c), "Prefer the epic production trait for " + key);
      }
      assert(await start.isEnabled());
    }

    await goal("variant").click();
    const variantPair = await selection();
    assert.deepEqual([variantPair.a, variantPair.b].sort(), [ids.a, ids.b].sort(), "Matching Silkie parents guarantee variant");
    assert.match(await breeder.innerText(), /Silkie/);

    await goal("manual").press("Enter");
    assert(await start.isDisabled(), "Manual starts with no selected parents");
    assert.equal(await parent(ids.cow).count(), 0, "Manual list stays within species");
    assert.equal(await enabled(parent(ids.restedLater)).count(), 0, "Cooldown animal is unavailable");
    await parent(ids.a).press("Space");
    assert.equal(await parent(ids.a).getAttribute("aria-pressed"), "true");
    assert(await start.isDisabled(), "One selected parent cannot start");
    await parent(ids.a).press("Enter");
    assert.equal(await parent(ids.a).getAttribute("aria-pressed"), "false");
    await parent(ids.a).click();
    await parent(ids.b).click();
    await overflow("Manual pair");
    assert(await start.isEnabled());

    await program("standard").press("Enter");
    assert.equal((await selection()).program, "standard");
    await program("long").press("Space");
    assert.equal((await selection()).program, "long");
    await breeder.locator("summary").click();
    await overflow("Special details");
    await breeder.locator("summary").click();
    const validation = await page.evaluate(ids => {
      const game = _game;
      const invalid = [
        [-1, ids.a, ids.b, "quick"],
        [0, ids.a, ids.a, "quick"],
        [0, ids.a, ids.cow, "quick"],
        [0, ids.a, ids.restedLater, "quick"],
        [0, ids.a, "missing", "quick"],
        [0, ids.a, ids.b, "missing"],
      ];
      const before = game.donutCount;
      const results = invalid.map(args => ({
        blocker: game.breedingBlocker(...args),
        started: game.startBreeding(...args),
      }));
      return { results, lostDonuts: game.donutCount < before };
    }, ids);
    assert(validation.results.every(({ blocker, started }) => blocker && started === false), "Invalid pair or program starts no breeding");
    assert.equal(validation.lostDonuts, false, "Rejected breeding does not charge donuts");
    assert.equal(await page.evaluate(() => _game.farmState.breeding.slots.some(slot => slot.active)), false);

    await back.click();
    assert(await species("chicken").isVisible());
    await back.click();
    assert(await plan(0).isVisible());
    assert(await plan(1).isEnabled());

    await page.evaluate(() => {
      const game = _game;
      for (let i = 5; i < 19; i++) {
        game.buyAnimal("chicken");
        game.farmState.animals.at(-1).variant = null;
      }
      game.setFeedPlan("chicken", "premium");
      game.donutCount = 0;
      game.updateFarmDisplay();
    });
    await plan(0).click();
    await species("chicken").click();
    await goal("variant").click();
    await program("quick").click();
    assert(await start.isDisabled(), "Insufficient balance disables start");
    const quote = await page.evaluate(() => {
      const game = _game;
      const quick = game.breedingQuote("chicken", "quick");
      const standard = game.breedingQuote("chicken", "standard");
      const long = game.breedingQuote("chicken", "long");
      return { quick, standard, long };
    });
    assert.equal(quote.quick.feed, "standard");
    assert.equal(quote.standard.feed, "premium");
    assert.equal(quote.long.feed, "premium");
    assert(quote.quick.cost < quote.standard.cost && quote.standard.cost < quote.long.cost);
    const paid = await page.evaluate(({ a, b, cost }) => {
      const game = _game;
      const now = Date.now;
      const fixed = now();
      Date.now = () => fixed;
      const monotonic = performance.now();
      performance.now = () => monotonic;
      game.settleBeforeMutation();
      game.donutCount = cost;
      game.updateFarmDisplay();
      const blocker = game.breedingBlocker(0, a, b, "quick");
      document.querySelector("#farm-breeding-slots [data-start]").click();
      Date.now = now;
      delete performance.now;
      const slot = game.farmState.breeding.slots[0];
      return {
        blocker,
        active: slot.active,
        feed: slot.feed,
        balance: game.donutCount,
        occupancy: game.barnOccupancy("chicken"),
      };
    }, { a: ids.a, b: ids.b, cost: quote.quick.cost });
    assert.deepEqual(paid, { blocker: "", active: true, feed: "standard", balance: 0, occupancy: 20 });
    assert(await slot(0).isVisible());
    await overflow("Active nursery");
    await plan(1).click();
    assert(await species("chicken").isDisabled(), "Expected offspring reserve the last barn space");
    assert(await species("cow").isDisabled());
    await back.click();

    const savedAt = await page.evaluate(() => _game.saveGame() && _game.timeState.settledAt);
    assert(savedAt, "Active breeding saves");
    await context.addInitScript(now => { Date.now = () => now; }, Math.ceil(savedAt + 600000));
    await page.reload({ timeout: 45000 });
    await ready();
    await page.locator("#closeOfflineModal").click();
    const progress = await page.evaluate(() => _game.farmState.breeding.slots[0]);
    assert(progress.active && progress.progress >= 599 && progress.progress < 602, "Breeding progresses while offline");
    const delivered = await page.evaluate(() => {
      const game = _game;
      game.settleTime(Date.now(), 1200);
      const chickens = game.farmState.animals.filter(animal => animal.type === "chicken");
      return {
        active: game.farmState.breeding.slots[0].active,
        owned: chickens.length,
        variant: chickens.at(-1).variant,
        parentsCooling: chickens.slice(0, 2).every(animal => animal.breedCooldown > 0),
      };
    });
    assert.deepEqual(delivered, { active: false, owned: 20, variant: "Silkie", parentsCooling: true });
    await page.evaluate(() => {
      const game = _game;
      game.creditDonuts(1e15);
      for (const type in game.farmAnimalDefs) {
        for (let i = game.barnOccupancy(type); i < 20; i++) game.buyAnimal(type);
      }
    });
    await openBreeding();
    await plan(0).click();
    assert.equal(await breeder.locator("[data-species]:disabled").count(), 5);
    assert.equal(await breeder.locator("[data-parent], [data-start]").count(), 0);
    assert.equal(await page.evaluate(() => _game.farmState.animals.length), 100);
    await overflow("Full barn");
    assert.deepEqual(errors, [], "No uncaught errors");
    console.log("Breeding checks passed");
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
