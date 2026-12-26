// Run with Node, Playwright and Chrome. No live site or persistent profile.
const {chromium} = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const root = path.resolve(__dirname, "..");

(async () => {
  const browser = await chromium.launch({channel: "chrome", args: ["--disable-background-networking"]});
  try {
    const context = await browser.newContext();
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
    await page.evaluate(() => {
      const g = _game, f = g.farmState, c = f.contracts;
      const check = (ok, reason) => { if (!ok) throw Error(reason); };
      g.items.farm.count = 1;
      g.creditDonuts(1e10);
      g.updateTotalPerSecond();
      g.openPanel("farm");
      document.querySelector('.farm-tab[data-tab="contracts"]').click();
      check(document.querySelector("#contract-reroll-btn").disabled, "locked reroll UI");
      const balance = g.donutCount;
      g.rerollContracts();
      g.rerollContracts();
      check(!c.rerollsUsed && !c.board.length && g.donutCount >= balance, "locked reroll debit");
      check(g.setFeedPlan("chicken", "premium") === false, "locked feed");

      g.items.farm.count = 5;
      g.tickContractRefresh(g.getGameTime());
      g.rerollContracts();
      f.storage.egg = 30;
      f.storage.milk = 18;
      const ids = c.board.map(x => x.id);
      for (const id of ids) check(g.acceptContract(id), "accept rush");
      g.tickContractRefresh(g.getGameTime());
      check(!c.board.length && c.rerollsUsed === 1, "exhausted board replenished");
      const [first, second] = c.active;
      first.affixes = second.affixes = [];
      first.duration = 200;
      second.duration = 260;
      second.id = first.id; // A real legacy save could contain this collision.
      g.items.farm.count = 40;
      g.updateTotalPerSecond();
      g.buyAnimal("chicken");
      f.animals[0].traits = [];
      g._boardRandomState = 1215;
      for (let i = 0; i < 1000; i++) {
        g.generateContractBoard();
        check(c.board.length === 7 && new Set(c.board.map(x => x.id)).size === 7, "duplicate offer");
        check(Object.keys(c.board[0].requirements).join() === "egg", "no producible offer");
        for (const offer of c.board) {
          for (const [good, qty] of Object.entries(offer.requirements))
            check(qty <= g.getEffectiveStorageCap(good), "unfulfillable " + good);
          check(!offer.affixes.includes("vip"), "locked VIP");
          check(offer.reward.buff || !offer.affixes.includes("focused"), "empty focused buff");
        }
      }
      g._boardRandomState = undefined;
      c.board[0].id = first.id;
      c.board[0].requirements = { truffle: 12 };
      c.board[0].progress = { truffle: 0 };
      g.network.state.pin = first.id;
      check(g.saveGame(), "save legacy farm");
    });
    await page.reload();
    await page.waitForFunction(() => window._game?._saveOwner);
    await page.evaluate(() => {
      const g = _game, f = g.farmState, c = f.contracts;
      const check = (ok, reason) => { if (!ok) throw Error(reason); };
      check(g.network.pinnedContract === c.board[0] && c.board[0].requirements.truffle === 8, "legacy pin");
      check(new Set([...c.active, ...c.board].map(x => x.id)).size === 9, "legacy duplicate IDs");
      g.tickActiveContracts(201);
      check(c.active.length === 1 && f.stats.totalContractsCompleted === 1, "lost active contract");
      g.tickActiveContracts(60);
      check(!c.active.length && f.stats.totalContractsCompleted === 2, "second reward");
      g.network.state.pin = null;

      const order = c.board[0];
      order.requirements = {egg: 2};
      f.storage.egg = 30;
      g.acceptContract(order.id);
      f.storage.egg = 36;
      g.cancelContract(order.id);
      check(f.storage.egg === 36, "refund destroyed excess stock");
      f.storage.egg = 30;
      g.openPanel("farm");
      g.updateFarmDisplay();
      check(document.querySelector("#farm-kpi-output").textContent === "0.0/min", "full barn output");
      check(document.querySelector("#farm-kpi-storage").textContent === "1/1 full", "full barn count");
      f.storage.egg = 0;
      const extra = (g.farmRate("chicken", "premium") - g.farmRate("chicken", "standard")) * g.getSellPrice("egg");
      check(g.getFeedCostPerSecond("chicken", "premium") <= extra * 0.8 + 1e-8, "loss-making premium");
      const random = g.timeRandom;
      for (const [roll, rarity] of [[0.0049, "epic"], [0.005, "rare"], [0.0199, "rare"], [0.02, "common"]]) {
        g.timeRandom = () => roll;
        const id = g.rollNewTrait(0);
        check(g.farmTraitDefs.find(t => t.id === id).rarity === rarity, "trait boundary " + roll);
      }
      g.timeRandom = random;
      const rollCrate = g.rollFarmCrate;
      let rolls = 0;
      g.rollFarmCrate = () => rolls++;
      const xp = f.mastery.xp;
      f.storage.egg = 10;
      g.sellGoods("egg");
      check(f.mastery.xp === xp + 6 && rolls === 2, "batch sale");
      for (let i = 0; i < 10; i++) {
        f.storage.egg = 1;
        g.sellGoods("egg");
      }
      check(f.mastery.xp === xp + 12 && rolls === 4, "split sale");
      g.rollFarmCrate = rollCrate;
      g.timeRandom = () => 0;
      g.rollFarmCrate();
      g.rollFarmCrate();
      g.timeRandom = random;
      check(f.crates.at(-1).id !== f.crates.at(-2).id, "duplicate crates");
      f.storage.egg = 10;
      c.board[0].requirements = {egg: 3};
      g.network.state.pin = c.board[0].id;
      document.querySelector('.farm-tab[data-tab="collection"]').click();
      check(document.querySelector("button.farm-crate-item"), "crate keyboard access");
      const sell = document.querySelector(".farm-btn-sell");
      sell.focus();
      g.updateFarmDisplay();
      check(document.activeElement === sell && sell.isConnected, "lost collection focus");
      document.querySelector(".farm-btn-surplus").click();
      check(Math.floor(f.storage.egg) === 3, "sold pinned stock");
      g.network.state.pin = null;

      g.items.farm.count = 60;
      for (let i = 1; i < 19; i++) g.buyAnimal("chicken");
      for (const animal of f.animals) animal.traits = [];
      const [a,b,d,e] = f.animals;
      f.storage.egg = g.getEffectiveStorageCap("egg");
      g.setFeedPlan("chicken", "ration");
      check(g.breedingQuote("chicken", "quick").fee > 0, "free ration");
      check(g.startBreeding(0,a.id,b.id,"quick"), "reserve slot");
      g.buyAnimal("chicken");
      check(f.animals.length === 19 && !g.startBreeding(1,d.id,e.id,"quick"), "overbooked barn");
      g.setFeedPlan("chicken", "standard");
      g.settleTime(Date.now(),1800);
      check(f.animals.length === 20 && Math.abs(a.breedCooldown - 2700) < 0.1, "feed lock");
      f.animals.at(-1).traits = []; // A random Calm mutation raises the care multiplier.
      Object.assign(f.careWindow, {active:true, expiresAt:g.getGameTime()-1000});
      g.tickCareWindow(g.getGameTime());
      check(document.querySelector("#care-pet-btn").getClientRects().length, "late care hidden");
      document.querySelector("#care-pet-btn").click();
      check(f.careBonus.modifier === 1.1 && !f.careWindow.lateUntil, "late care action " + JSON.stringify([f.careBonus, f.careWindow]));
      Object.assign(f.careWindow, {active:true, expiresAt:g.getGameTime()+90000});
      g.tickCareWindow(g.getGameTime());
    });
    for (const width of [320, 390, 1366]) {
      await page.setViewportSize({width, height:width === 320 ? 568 : 768});
      for (const tab of ["barn", "breeding", "contracts", "collection"]) {
        await page.click(`.farm-tab[data-tab="${tab}"]`);
        const overflow = await page.locator("#farm-panel, .farm-content").evaluateAll(
          nodes => nodes.map(n => n.scrollWidth - n.clientWidth));
        assert(Math.max(...overflow) <= 1, `${tab} overflow at ${width}: ${overflow}`);
      }
    }
    await page.evaluate(() => {
      const g = _game;
      g.totalDonutsEarned = g.nextPrestigeThreshold;
      g.performPrestige();
      g.creditDonuts(2000);
      g.buyItem("farm");
      g.openPanel("farm");
    });
    assert(await page.locator("#farm-care-overlay").isHidden());
    assert.equal(await page.evaluate(() => _game.getFarmCount()), 1);
    page.once("dialog", dialog => dialog.accept());
    await page.evaluate(() => {
      const g = _game, f = g.farmState;
      g.items.farm.count = 60;
      g.creditDonuts(1e8);
      Object.assign(f.careWindow, {active:true, expiresAt:g.getGameTime()+90000});
      g.tickCareWindow(g.getGameTime());
      const xp = f.mastery.xp, balance = g.donutCount;
      if (g.performCareAction("pet") || g.performCareAction("treat") ||
          f.mastery.xp !== xp || g.donutCount < balance ||
          !document.querySelector("#farm-care-overlay").classList.contains("hidden"))
        throw Error("empty barn care");
      for (let i=0; i<3; i++) g.buyAnimal("chicken");
      g.releaseAnimal(f.animals[1].id);
      g.buyAnimal("chicken");
      if (new Set(f.animals.map(a => a.name)).size !== 3) throw Error("duplicate purchase name");
      for (const animal of f.animals) animal.traits = [];
      g.generateContractBoard();
      f.contracts.board[0].requirements = {egg:5};
      f.storage.egg = 4.95;
      g.updateFarmContractsTab();
      const hint = document.querySelector("#contract-board [data-good]").textContent;
      if (!hint.includes("~1s")) throw Error("fractional ETA " + hint);
      g.buyAnimal("chicken");
      g.buyAnimal("chicken");
      f.animals[4].name = f.animals[3].name;
      if (!g.saveGame()) throw Error("save duplicate names");
    });
    await page.reload();
    await page.waitForFunction(() => window._game?._saveOwner);
    await page.evaluate(() => {
      const g = _game, f = g.farmState;
      if (new Set(f.animals.map(a => a.name)).size !== 5) throw Error("legacy names");
      g.openPanel("farm");
    });
    await page.click('.farm-tab[data-tab="breeding"]');
    const breeder = page.locator("#farm-breeding-slots");
    const parents = await page.evaluate(() => _game.farmState.animals.slice(0, 4).map(animal => animal.id));
    for (const [i, program] of ["quick", "long"].entries()) {
      await breeder.locator(`[data-new="${i}"]`).press("Enter");
      await breeder.locator('[data-species="chicken"]').press("Enter");
      const option = breeder.locator(`[data-program="${program}"]`);
      await option.press("Space");
      assert.equal(await option.getAttribute("aria-pressed"), "true");
      await breeder.locator('[data-goal="manual"]').press("Enter");
      for (const [offset, key] of ["Enter", "Space"].entries()) {
        const parent = breeder.locator(`[data-parent="${parents[i * 2 + offset]}"]`);
        await parent.press(key);
        assert.equal(await parent.getAttribute("aria-pressed"), "true");
      }
      await breeder.locator("[data-start]").press("Enter");
    }
    assert.deepEqual(await page.evaluate(() => _game.farmState.breeding.slots.map(s => [s.active,s.program,s.duration])),
      [[true,"quick",1800],[true,"long",14400]]);
    await page.evaluate(() => {
      const g = _game, f = g.farmState;
      f.animals[4].name = "Chicken #6";
      g.settleTime(Date.now(),1800);
      if (new Set(f.animals.map(a => a.name)).size !== 6) throw Error("duplicate offspring name");
    });
    // New run, one hen, no mastery speed bonuses. Walk the player-facing upgrade path.
    await page.evaluate(() => {
      const g = _game;
      g.totalDonutsEarned = g.nextPrestigeThreshold;
      g.performPrestige();
      g.creditDonuts(1e6);
      g.buyItem("farm");
      g.openPanel("farm");
    });
    await page.click('.farm-tab[data-tab="barn"]');
    await page.click('[data-buy="chicken"]');
    const summary = page.locator('[data-animal="chicken"] .barn-summary');
    assert(await summary.isEnabled());
    assert.equal(await page.locator(".farm-feed-btn").count(), 0);
    await summary.click();
    assert(await page.isHidden("#farm-sanctuary"));
    assert(await page.isVisible("#barn-overview"));
    await page.click('[data-section="habitat"]');
    const hen = page.locator('[data-habitat="chicken"]');
    const action = hen.locator("[data-action]");
    assert(await action.isDisabled());
    await page.evaluate(() => {
      const g = _game, f = g.farmState;
      f.animals[0].traits = [];
      g.settleTime(Date.now(), 136);
      g.network.state.pin = "egg";
      if (g.habitatAction("chicken","upgrade")) throw Error("spent reserved egg");
      g.network.state.pin = null;
      g.updateFarmDisplay();
    });
    await action.click();
    await page.evaluate(() => {
      const g = _game, f = g.farmState;
      if (f.storage.egg >= 1 || g.getProductionModifier("chicken") !== 1.25)
        throw Error("habitat price or output");
      g.settleTime(Date.now(), 217);
      g.updateFarmDisplay();
    });
    await action.click();
    await hen.locator("[data-stall]").click();
    await page.evaluate(() => {
      const g = _game, f = g.farmState;
      const cap = g.getEffectiveStorageCap("egg");
      f.storage.egg = cap;
      g.settleTime(Date.now(), 100);
      if (f.storage.egg !== cap || f.habitats.chicken.produced >= 1 ||
          g.habitatAction("chicken","discover")) throw Error("full storage advanced discovery");
      g.network.state.pin = "egg";
    });
    await hen.locator("[data-stall]").click();
    await page.evaluate(() => {
      const g = _game, f = g.farmState;
      const xp = f.mastery.xp, crates = f.crates.length;
      g.tickAutoCollect();
      if (Math.floor(f.storage.egg) !== 1 || f.mastery.xp !== xp || f.crates.length !== crates)
        throw Error("stall reserve or manual rewards");
      g.network.state.pin = null;
      g.timeState.inactive = true;
      g.settleTime(Date.now(), 36 * 41 / g.OFFLINE_EFFICIENCY);
      g.timeState.inactive = false;
      if (f.habitats.chicken.produced !== 40 || f.storage.egg >= g.getEffectiveStorageCap("egg"))
        throw Error("offline stall or discovery");
      g.updateFarmDisplay();
    });
    const baseCps = await page.evaluate(() => _game.totalPerSecond);
    await action.click();
    await page.evaluate(base => {
      const g = _game, f = g.farmState;
      if (Math.abs(g.totalPerSecond / base - 1.02) > 1e-8 ||
          g.getProductionModifier("chicken") !== 1.875 ||
          g.habitatAction("chicken","discover")) throw Error("companion bonus");
      g.items.farm.count = 5;
      g.buyAnimal("cow");
      f.animals.at(-1).traits = [];
      f.storage.milk = 9;
      g.habitatAction("cow","upgrade");
      g.habitatAction("cow","stall");
      g.settleTime(Date.now(), 72 * 41);
      if (!g.habitatAction("cow","discover") || f.companion !== "chicken")
        throw Error("second discovery replaced leader");
      g.updateFarmDisplay();
    }, baseCps);
    const cow = page.locator('.farm-companions [data-type="cow"]');
    const preview = page.locator("#leader-preview");
    const cps = await page.evaluate(() => _game.totalPerSecond);
    assert(await action.isHidden());
    await page.click(".barn-detail [data-back]");
    assert.match(await page.innerText(".sanctuary-summary"), /\+4% permanent building CpS/);
    await cow.click();
    assert(await preview.isVisible());
    assert.equal(await page.evaluate(() => _game.farmState.companion), "chicken");
    assert.match(await preview.innerText(), /egg\/min · 2.5 → 1.7/);
    assert.match(await preview.innerText(), /milk\/min · 0.8 → 1.3/);
    await preview.locator("[data-cancel]").click();
    assert(await preview.isHidden());
    assert.equal(await page.evaluate(() => _game.farmState.companion), "chicken");
    await cow.click();
    await preview.locator("[data-confirm]").click();
    assert(await preview.isHidden());
    assert.equal(await cow.getAttribute("aria-pressed"), "true");
    assert.equal(await page.evaluate(() => _game.totalPerSecond), cps);
    await page.evaluate(() => {
      const g = _game;
      if (g.getProductionModifier("cow") !== 1.875 || g.getProductionModifier("chicken") !== 1.25)
        throw Error("leader effects stacked");
      g.totalDonutsEarned = g.nextPrestigeThreshold;
      g.performPrestige();
    });
    await page.reload();
    await page.waitForFunction(() => window._game?._saveOwner);
    await page.evaluate(() => {
      const g = _game, f = g.farmState;
      if (f.companion !== "cow" || f.animals.length || f.habitats.chicken.level !== 3 ||
          g.getProductionModifiers().companionMultiplier !== 1.04) throw Error("sanctuary reset");
      if (g.habitatAction("chicken", "lead")) throw Error("leader without herd");
      const data = {donutCount:0,items:g.items,farmState:structuredClone(f)};
      if (!g.isValidSaveData(data)) throw Error("valid habitat save rejected");
      data.farmState.habitats.chicken.level = 4;
      if (g.isValidSaveData(data)) throw Error("invalid habitat level");
      delete data.farmState.habitats;
      delete data.farmState.companion;
      if (!g.isValidSaveData(data)) throw Error("legacy farm rejected");
    });
    assert.deepEqual(errors, []);
    console.log("Farm regression checks passed");
  } finally { await browser.close(); }
})().catch(error => {console.error(error); process.exitCode = 1;});
