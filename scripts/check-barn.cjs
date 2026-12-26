// Run with Node, Playwright and Chrome against an isolated copy of the live game.
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");

const root = path.resolve(__dirname, "..");
const url = "https://game.test/";

(async () => {
  const browser = await chromium.launch({ channel: "chrome", args: ["--disable-background-networking"] });
  try {
    const context = await browser.newContext({ hasTouch: true, locale: "en-US" });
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
    await page.goto(url, { timeout: 45000 });
    const ready = async () => {
      await page.waitForFunction(() => window._game?._saveOwner);
      await page.locator("#bakery-canvas").waitFor({ state: "visible" });
    };
    await ready();

    const grid = page.locator("#farm-animal-grid");
    const chicken = grid.locator('.farm-type-block[data-type="chicken"]');
    const cow = grid.locator('.farm-type-block[data-type="cow"]');
    const detail = grid.locator('.barn-detail[data-type="chicken"]');
    const section = name => detail.locator(`[data-section="${name}"]`);
    const rows = detail.locator(".farm-roster-row:visible");
    const row = id => rows.and(detail.locator(`[data-animal-id="${id}"]`));
    const flag = (id, name) => row(id).locator(`[data-animal-flag="${name}"]`);
    const release = id => row(id).locator("[data-animal-release]");
    const filter = name => detail.locator(`[data-roster-filter="${name}"]`);
    const sort = detail.locator("[data-roster-sort]");
    const rarity = detail.locator("[data-roster-rarity]");
    const search = detail.locator("[data-roster-search]");
    const rowIds = () => rows.evaluateAll(elements => elements.map(element => element.dataset.animalId));
    const openBarn = async () => {
      await page.evaluate(() => _game.openPanel("farm"));
      await page.locator("#pasture-barn").click();
      await chicken.waitFor({ state: "visible" });
    };

    const fixture = await page.evaluate(() => {
      const game = _game;
      game.items.farm.count = 40;
      game.creditDonuts(1e12);
      for (let i = 0; i < 19; i++) game.buyAnimal("chicken");
      const chickens = game.farmState.animals;
      for (const animal of chickens) animal.traits = [];
      const [best, rare, legacy] = chickens;
      Object.assign(best, {
        name: "Omega",
        traits: ["well_fed", "social", "legendary_producer"],
        variant: "Silkie",
        passport: "pioneer",
      });
      Object.assign(rare, { name: "Alpha", traits: ["prolific"] });
      const bonuses = [
        game.animalProductionBonus(best, 19),
        game.animalProductionBonus(best, 2),
        game.animalProductionBonus(rare, 19),
        game.animalProductionBonus(legacy, 19),
        game.herdProductionBonus("chicken"),
      ];
      return { ids: chickens.map(animal => animal.id), bonuses };
    });
    const [best, rare, legacy, parentA, parentB] = fixture.ids;
    const expectedBonuses = [0.78, 0.66, 0.12, 0, (0.78 + 0.12) / 19];
    for (const [index, expected] of expectedBonuses.entries()) {
      assert(Math.abs(fixture.bonuses[index] - expected) < 1e-10, "Animal and herd production bonuses");
    }

    await openBarn();
    assert.equal(await grid.locator(".farm-type-block").count(), 5);
    assert.equal(await grid.locator(".farm-roster-row, .farm-feed-btn, .barn-detail").count(), 0);
    assert.match(await chicken.locator(".farm-animal-count").innerText(), /19\/20/);
    assert(await chicken.locator("[data-buy]").isEnabled());

    const reservation = await page.evaluate(({ parentA, parentB }) => {
      const game = _game;
      const started = game.startBreeding(0, parentA, parentB, "quick");
      game.buyAnimal("chicken");
      return {
        started,
        occupied: game.barnOccupancy("chicken"),
        owned: game.farmState.animals.length,
      };
    }, { parentA, parentB });
    assert.deepEqual(reservation, { started: true, occupied: 20, owned: 19 });
    assert.match(await chicken.locator(".farm-animal-count").innerText(), /19 \(\+1\)\/20/);
    assert.equal(await chicken.locator("[data-buy]").count(), 0);
    assert(await cow.locator("[data-buy]").isEnabled(), "Reservation applies to its species");

    await chicken.locator(".barn-summary").click();
    assert(await detail.isVisible());
    assert.equal(await grid.locator(".farm-type-block, .farm-feed-btn, .farm-roster-row").count(), 0);
    assert.equal(await detail.locator("[data-buy]").count(), 0);
    await section("feed").click();
    await detail.locator(".farm-feed-btn").filter({ hasText: "Premium" }).click();
    assert.equal(await page.evaluate(() => _game.farmState.feedPlans.chicken), "premium");
    assert(await detail.locator("#barn-feed").isVisible());
    await section("animals").click();
    assert.deepEqual(await rowIds(), fixture.ids);
    assert.match(await detail.locator(".farm-herd-production").innerText(), /4\.74%/);
    await detail.locator(".farm-herd-production").click();
    assert.match(await detail.locator(".farm-herd-traits").innerText(), /Herd production \+0\.79%/);
    await detail.locator(".farm-herd-production").click();
    assert.match(await row(best).innerText(), /Herd share \+4\.11%/);
    assert.equal(await detail.locator(".farm-feed-btn:visible").count(), 0);
    assert(await release(parentA).isDisabled(), "Breeding animal release must be disabled");

    await flag(best, "favorite").click();
    assert.equal(await flag(best, "favorite").getAttribute("aria-pressed"), "true");
    assert(await release(best).isEnabled(), "Favorite alone permits release");
    await flag(rare, "locked").click();
    assert.equal(await flag(rare, "locked").getAttribute("aria-pressed"), "true");
    assert(await release(rare).isDisabled());
    const guarded = await page.evaluate(id => {
      let prompts = 0;
      const confirm = window.confirm;
      window.confirm = () => { prompts++; return true; };
      try {
        const released = _game.releaseAnimal(id);
        const exists = _game.farmState.animals.some(animal => animal.id === id);
        return { released, exists, prompts };
      } finally {
        window.confirm = confirm;
      }
    }, rare);
    assert.deepEqual(guarded, { released: false, exists: true, prompts: 0 });

    await sort.selectOption("name");
    assert.equal((await rowIds())[0], rare);
    for (const order of ["rarity", "production"]) {
      await sort.selectOption(order);
      assert.equal((await rowIds())[0], best);
    }
    await rarity.selectOption("rare");
    assert.deepEqual(await rowIds(), [rare]);
    await rarity.selectOption("all");
    await filter("favorite").click();
    assert.deepEqual(await rowIds(), [best]);
    await filter("favorite").click();
    await filter("locked").click();
    assert.deepEqual(await rowIds(), [rare]);
    await filter("locked").click();

    await search.fill("missing poultry");
    assert.equal(await rows.count(), 0);
    assert(await detail.locator("[data-roster-empty]").isVisible());
    await detail.locator("[data-roster-reset]").click();
    await search.fill("omega");
    assert.deepEqual(await rowIds(), [best]);
    await search.focus();
    const updateTime = await search.evaluate(element => {
      window.barnTestNodes = { search: element, row: document.querySelector(".farm-roster-row:not([hidden])") };
      return _game.lastFarmUiUpdateTime;
    });
    await page.waitForFunction(previous => _game.lastFarmUiUpdateTime > previous + 500, updateTime);
    assert(await search.evaluate(element =>
      element === window.barnTestNodes.search &&
      element === document.activeElement &&
      document.querySelector(".farm-roster-row:not([hidden])") === window.barnTestNodes.row
    ), "Barn ticks must preserve search focus and roster nodes");
    await detail.locator("[data-roster-reset]").click();

    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 640 });
      assert(await detail.evaluate(element => {
        const panel = element.closest("#farm-panel");
        return [element, panel, document.documentElement].every(node => node.scrollWidth <= node.clientWidth);
      }), `Barn roster overflows at ${width}px`);
    }

    const delivered = await page.evaluate(() => {
      const game = _game;
      game.tickBreeding(game.farmState.breeding.slots[0].duration);
      return {
        occupied: game.barnOccupancy("chicken"),
        owned: game.farmState.animals.length,
        active: game.farmState.breeding.slots[0].active,
      };
    });
    assert.deepEqual(delivered, { occupied: 20, owned: 20, active: false });
    assert.equal(await detail.locator(".barn-limit").innerText(), "MAX");
    await detail.locator("[data-back]").click();
    assert.equal((await chicken.locator(".barn-limit").innerText()).trim(), "MAX");
    assert.equal(await chicken.locator("[data-buy]").count(), 0);

    assert(await page.evaluate(id => {
      const game = _game;
      const legacy = game.farmState.animals.find(animal => animal.id === id);
      delete legacy.favorite;
      delete legacy.locked;
      return game.saveGame();
    }, legacy));
    await page.reload();
    await ready();
    assert.deepEqual(await page.evaluate(ids => ids.map(id => {
      const animal = _game.farmState.animals.find(animal => animal.id === id);
      return { favorite: Boolean(animal.favorite), locked: Boolean(animal.locked) };
    }), [best, rare, legacy]), [
      { favorite: true, locked: false },
      { favorite: false, locked: true },
      { favorite: false, locked: false },
    ]);
    await openBarn();
    await chicken.locator(".barn-summary").click();
    await section("animals").click();
    assert.equal(await flag(best, "favorite").getAttribute("aria-pressed"), "true");
    assert.equal(await flag(rare, "locked").getAttribute("aria-pressed"), "true");
    assert(await release(rare).isDisabled());
    assert(await release(legacy).isEnabled());
    await flag(rare, "locked").click();
    assert(await release(rare).isEnabled());
    assert(await page.evaluate(() => {
      const game = _game;
      const state = structuredClone(game.farmState);
      state.animals[0].locked = "false";
      return !game.isValidSaveData({donutCount:0,items:game.items,farmState:state});
    }));
    assert.deepEqual(errors, []);
    console.log("Barn checks passed");
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
