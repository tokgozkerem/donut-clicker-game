// Run with Node, Playwright and Chrome. No live site or persistent profile.
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const root = path.resolve(__dirname, "..");

(async () => {
  const browser = await chromium.launch({
    channel: "chrome",
    args: ["--disable-background-networking"],
  });
  try {
    const context = await browser.newContext();
    const errors = [];
    await context.addInitScript(() => localStorage.setItem("feedbackClosed", "true"));
    let reference = process.env.REFERENCE_DIR;
    await context.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.hostname !== "game.test") return route.abort();
      const base =
        reference && (url.pathname === "/" || /\.(js|css)$/.test(url.pathname))
          ? path.resolve(reference)
          : root;
      const file = path.resolve(base, "." + (url.pathname === "/" ? "/index.html" : url.pathname));
      if (!file.startsWith(base + path.sep) || !fs.existsSync(file)) return route.abort();
      return route.fulfill({ path: file });
    });
    async function open() {
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (msg) => {
        if (msg.type() === "error" && !msg.text().includes("Failed to load resource"))
          errors.push(msg.text());
      });
      await page.goto("https://game.test/");
      await page.waitForFunction(
        () => window._game?._saveOwner || document.querySelector("#save-warning")?.hidden === false,
      );
      return page;
    }
    if (process.env.REFERENCE_JS)
      await context.route("**/script.js*", (r) => r.fulfill({ path: process.env.REFERENCE_JS }));
    const p = await open();
    await p.setViewportSize({ width: 1440, height: 900 });
    const reload = async () => {
      await p.reload();
      await p.waitForFunction(() => window._game?._saveOwner);
    };
    const click = (selector) => p.locator(selector).click();
    const tab = (key) => click('#production-panel nav [data-key="' + key + '"]');

    const checkIcons = async (...names) => {
      const icons = await p.locator("#production-panel img:visible").evaluateAll((nodes) =>
        Promise.all(
          nodes.map(async (img) => {
            await img.decode();
            return [
              img.getAttribute("src"),
              img.naturalWidth,
              img.naturalHeight,
              img.width,
              img.height,
            ];
          }),
        ),
      );
      assert.deepEqual(
        icons,
        names.map((name) => [`img/production/${name}.webp`, 500, 500, 44, 44]),
      );
    };

    const before = await p.evaluate(() => {
      const g = _game;
      g.creditDonuts(1e14);
      for (const key of Object.keys(g.items)) g.buyItem(key);
      g.setPurchaseAmount(10);
      for (let i = 0; i < 3; i++) g.buyItem("farm");
      g.setPurchaseAmount(1);
      Object.assign(g.farmState.storage, { egg: 1.25, milk: 12, honey: 8 });
      for (const key of ["Copper", "Iron", "Gold", "Diamond"]) g.ores[key].count = 40;
      g.ingredients.Dough = { count: 5 };
      g.ingredients.Sugar = { count: 3 };
      if (g.saveVersion === 3) {
        g.network.state.products.Alloy = 2;
        if (
          !g.network.install("conveyor") ||
          !g.network.order("Alloy") ||
          !g.network.rush(g.network.state.queue[0])
        )
          throw Error("old queue setup");
        g.updateTotalPerSecond();
      }
      if (!g.saveGame()) throw Error("fixture save");
      return g.totalPerSecond;
    });
    const previousVersion = await p.evaluate(() => _game.saveVersion);
    reference = null;
    if (process.env.REFERENCE_JS) await context.unroute("**/script.js*");
    await reload();
    assert.ok(await p.isVisible("#bakery-canvas"), "Expected live bakery Canvas at /");
    assert.equal(await p.evaluate(() => _game.totalPerSecond), before);
    if (previousVersion === 3)
      await p.evaluate(() => {
        const g = _game,
          n = g.network,
          job = n.state.lines[0].queue[0];
        if (n.state.machines.conveyor !== 1 || !job.rush || job.total !== 108 || job.left <= 0)
          throw Error("legacy machine and rush");
        // Restore fixture stock for the common gameplay sequence.
        n.reset();
        n.state.machines.conveyor = 0;
        g.ores.Copper.count = 40;
        g.ores.Iron.count = 40;
        g.invalidateProductionSnapshot();
        g.updateTotalPerSecond();
        if (!g.saveGame()) throw Error("v3 to v4 save");
      });
    await click('.store-item[data-item="portal"] .item-img img');
    await tab("specials");
    await checkIcons("eggGlaze", "milkGlaze", "honeyRush", "creamBatch");
    await p.evaluate(() => {
      const g = _game;
      const snapshot = g.decodeSave(localStorage.getItem("gameState"));
      const n = g.network;
      const legacy = structuredClone(snapshot);
      legacy.saveVersion = 2;
      legacy.network = structuredClone(n.state);
      delete legacy.network.machines;
      legacy.network.products = { Cream: 0, Alloy: 0 };
      legacy.network.queue = [{ product: "Cream", left: 25, festival: false }];
      const migrated = g.decodeSave(g.encryptSave(legacy));
      if (migrated?.network.lines[0].queue[0].left !== 25 || migrated.network.machines.drive !== 0)
        throw Error("v2 queue");
      legacy.saveVersion = 3;
      legacy.network.machines = ["conveyor", "racks", "drive"];
      legacy.network.queue[0].rush = true;
      const previous = g.decodeSave(g.encryptSave(legacy))?.network;
      if (previous?.machines.racks !== 1 || !previous.lines[0].queue[0].rush)
        throw Error("v3 migration");
      for (const change of [
        (s) => { s.lastFactoryReport = {}; },
        (s) => { s.lastFactoryReport = "x".repeat(2049); },
        (s) => {
          s.machines = ["drive", "drive"];
        },
        (s) => {
          s.lines[0].queue = [
            { product: "Cream", mode: "balanced", left: 10, total: 5, festival: false },
          ];
        },
        (s) => {
          s.lines[0].queue = [
            { product: "Cream", mode: "balanced", left: 10, festival: false },
            { product: "Cream", mode: "balanced", left: 10, rush: true, festival: false },
          ];
        },
        (s) => {
          s.active = { id: "egg", target: "portal", extra: 0, left: 1 };
        },
        (s) => {
          s.products.Cream = 11;
        },
        (s) => {
          s.power = "cursor";
        },
        (s) => {
          s.equipment = ["roller", "roller"];
        },
        (s) => {
          s.rules = [{ mode: "sell", type: "rush", goods: ["egg"], batch: -1, keep: 0 }];
        },
        (s) => {
          s.event = { route: "industry", left: 100 };
          s.refund = "industry";
        },
        (s) => {
          s.lines[0].queue = [{ product: "Alloy", mode: "balanced", left: 1, festival: true }];
        },
      ]) {
        const bad = structuredClone(snapshot);
        bad.saveVersion = 4;
        bad.network = structuredClone(n.state);
        change(bad.network);
        if (g.decodeSave(g.encryptSave(bad))) throw Error("unsafe network state");
      }
    });
    const secondary = await open();
    await secondary.evaluate(() => {
      const g = _game;
      g.networkUI.open("specials");
      const stock = g.network.stock("egg");
      document.querySelector('[data-action="bake"][data-key="egg"]').click();
      if (g.network.state.active || g.network.stock("egg") !== stock)
        throw Error("secondary writer");
      document.getElementById("production-panel").close();
      g.openPanel("factory");
      const clicks = g.totalClicks;
      document.querySelector('#factory-panel [data-field="press"]').click();
      if (g.totalClicks !== clicks) throw Error("secondary press");
    });
    await secondary.close();
    await p.bringToFront();
    if (process.env.PREVIEW) await p.screenshot({ path: process.env.PREVIEW });
    await click('[data-action="bake"][data-key="egg"]');
    assert.equal(await p.evaluate(() => _game.network.state.active.id), "egg");
    await p.keyboard.press("Escape");
    const factory = '.store-item[data-item="factory"] .item-img img';
    const fx = (key) => click('#factory-panel [data-field="' + key + '"]');
    const field = (key) => p.locator('#factory-panel [data-field="' + key + '"]');
    const expand = (key) => field(key).locator("summary").click();
    await p.locator(factory).hover();
    await p.waitForFunction(
      (selector) =>
        getComputedStyle(document.querySelector(selector)).transform.startsWith("matrix(1.1,"),
      factory,
    );
    await click(factory);
    assert.equal(await p.locator("#network-open").count(), 0);
    assert.equal(await p.evaluate(() => _game.items.factory.count), 1);
    await expand("recipe");
    await fx("visit");
    await tab("factory");
    assert.equal(await p.locator("#production-panel").isVisible(), false);
    await fx("source");
    assert.equal(await p.locator("#mine-panel").isVisible(), true);
    // Repainting unchanged panel state should not mutate the DOM.
    const checkStablePanel = async (id) => {
      const changes = await p.evaluate((id) => {
        const panel = document.getElementById(id);
        const refresh = () => id === "mine-panel"
          ? _game.minePanel.render() : _game.networkUI.factory.refresh();
        refresh();
        const observer = new MutationObserver(() => {});
        observer.observe(panel, { attributes: true, childList: true, subtree: true });
        refresh();
        const records = observer.takeRecords();
        observer.disconnect();
        return records.map((r) => [r.target.id || r.target.tagName, r.attributeName]);
      }, id);
      assert.deepEqual(changes, [], id + " redundant mutations: " + JSON.stringify(changes));
    };
    await checkStablePanel("mine-panel");
    await p.locator(factory).evaluate((img) => {
      img.addEventListener("click", () => window.factoryClicks++);
      window.factoryClicks = 0;
    });
    await p.locator(factory).press("Enter");
    assert.equal(await p.evaluate(() => window.factoryClicks), 1);
    assert.equal(await p.locator("#factory-panel").isVisible(), true);
    await checkStablePanel("factory-panel");
    assert.equal(await p.evaluate(() => _game.items.factory.count), 1);
    assert.equal(await field("lines").isVisible(), false);
    assert.equal(await field("visit").isVisible(), false);
    const beforePress = await p.evaluate(() => _game.totalClicks);
    await field("press").press("Space");
    assert.equal(await p.evaluate(() => _game.totalClicks), beforePress + 1);
    await p.keyboard.down("Enter");
    await p.keyboard.down("Enter");
    await p.keyboard.up("Enter");
    assert.equal(await p.evaluate(() => _game.totalClicks), beforePress + 2);
    assert.equal(await p.evaluate(() => _game.network.state.lines[0].queue.length), 0);
    await expand("recipe");
    await click('[data-product="Cream"]');
    assert.match(await field("use").innerText(), /Cream Batch/);
    await fx("order");
    await click('[data-product="Alloy"]');
    assert.match(await field("use").innerText(), /Mine equipment/);
    await expand("recipe");
    await field("press").click({ clickCount: 3, delay: 55 });
    assert.equal(await field("pressCount").innerText(), "3/5");
    assert.equal(await p.evaluate(() => _game.totalClicks), beforePress + 5);
    assert.equal(await field("rush").isVisible(), false);
    await expand("rushBox");
    assert.equal(await field("normalRate").innerText(), "255,0");
    assert.equal(await field("rushRate").innerText(), "127,5");
    await expand("rushBox");
    assert.equal(await p.locator("[data-material=milk]").isVisible(), false);
    assert.equal(
      await p.locator("#factory-panel img:visible").evaluateAll(async (nodes) => {
        await Promise.all(nodes.map((img) => img.decode()));
        return nodes.every((img) => img.naturalWidth > 0);
      }),
      true,
    );
    if (process.env.FACTORY_PREVIEW) await p.screenshot({ path: process.env.FACTORY_PREVIEW });
    await p.setViewportSize({ width: 390, height: 844 });
    assert.equal(
      await p.locator("#factory-panel").evaluate((el) => {
        el.scrollTop = 0;
        const bottom = el.getBoundingClientRect().bottom;
        return el.scrollWidth <= el.clientWidth && ["order", "press"].every(key =>
          el.querySelector('[data-field="' + key + '"]').getBoundingClientRect().bottom <= bottom);
      }),
      true,
    );
    await p.setViewportSize({ width: 1440, height: 900 });
    await fx("order");
    await fx("cancel");
    await fx("order");
    await reload();
    await p.evaluate(() => {
      const g = _game,
        n = g.network,
        s = n.state,
        f = g.farmState;
      function check(value, label) {
        if (!value) throw Error(label);
      }
      const pass = (seconds) => g.settleTime(g.timeState.settledAt, seconds);
      check(
        g.decodeSave(localStorage.getItem("gameStateBackup")).saveVersion === 4,
        "previous snapshot upgrade",
      );
      check(
        s.lines[0].queue.length === 2 && s.lines[0].queue[0].presses === 3 &&
          n.stock("milk") === 10 && n.stock("egg") === 0.25,
        "reload",
      );
      check(!n.bake("egg", "farm", "Dough") && !n.order("Cream"), "double spend");
      const remaining = s.lines[0].queue[0].left;
      g.timeState.inactive = true;
      pass(600);
      g.timeState.inactive = false;
      check(
        s.products.Cream === 1 &&
          s.lines[0].queue.length === 1 &&
          Math.abs(s.lines[0].queue[0].left - (remaining - 30)) < 0.001,
        "offline queue",
      );
      check(!s.active, "glaze expiry");
      check(!n.bake("egg", "farm", "Dough"), "fractional stock");
      pass(61);
      check(n.forge("roller") && !n.forge("roller"), "unique gear");
      check(n.work("Cream") === 81, "roller");
      check(n.connect("processing") && !n.connect("farm"), "switch cooldown");
      check(n.order("Alloy") && n.order("Cream"), "new jobs");
      const milk = n.stock("milk");
      check(n.cancelWaiting() && n.stock("milk") === milk + 2 && !n.cancelWaiting(), "refund");
      pass(86.39);
      check(s.lines[0].queue.length === 1, "not early");
      pass(0.02);
      check(s.products.Alloy === 1 && !s.lines[0].queue.length, "speed");
      check(n.startEvent("industry") && n.order("Cream"), "industry");
      pass(65);
      check(s.badge && s.extension && !s.event && !n.startEvent("industry"), "reward");
      check(n.bake("cream", "factory") && s.active.left === 300 && !s.extension, "consume reward");
      check(n.connect("factory"), "energy");
      const b = g.getProductionBreakdown().buildings.factory;
      check(Math.abs(b.effectiveCPS / b.standardOutput - 1.28) < 1e-8, "additive");
      check(g.saveGame(), "network save");
      const data = g.decodeSave(localStorage.getItem("gameState"));
      check(data.saveVersion === 4 && data.network.active.id === "cream", "schema");
      data.network.products.Alloy = -1;
      check(!g.decodeSave(g.encryptSave(data)), "bad stock");
      check(n.pin("Cream"), "pin");
      check(
        n.configure([{ mode: "sell", type: "rush", goods: ["milk"], keep: 3, batch: 2 }], true),
        "configure",
      );
      f.storage.milk = 8.6;
      pass(60);
      check(Math.abs(n.stock("milk") - 5.6) < 1e-6, "reserved");
      pass(60);
      check(Math.abs(n.stock("milk") - 5.6) < 1e-6, "minimum");
      check(g.saveGame(), "save settings");
    });
    await reload();
    await click('.store-item[data-item="portal"] .item-img img');
    for (const k of ["workshop", "dispatch", "power", "portal"]) {
      await tab(k);
      if (k === "workshop") await checkIcons("precisionRoller", "coldStorage", "dispatchScanner");
      if (k === "power") await checkIcons("energyCore", "processingBoost");
      if (k === "portal") await checkIcons("bakeryFestival", "industryFestival", "festivalBadge");
      if (k === "dispatch") {
        const mode = p.locator(".pn-rule [name=mode]").first();
        await checkIcons("autoSell");
        await mode.selectOption("contract");
        await checkIcons("delivery");
        await mode.selectOption("off");
        await checkIcons();
        await mode.selectOption("sell");
        await checkIcons("autoSell");
        await click('[data-action="pause"]');
        assert.equal(await p.evaluate(() => _game.network.state.enabled), false);
        await click('[data-action="enable"]');
        assert.equal(await p.evaluate(() => _game.network.state.enabled), true);
      }
    }
    await p.keyboard.press("Escape");
    await p.evaluate(() => {
      _game.openPanel("baker");
    });
    await click("#recipe-book-btn");
    await click('[data-production="specials"]');
    await p.keyboard.press("Escape");
    await p.evaluate(() => {
      document.querySelector(".book-modal").classList.remove("show");
      _game.openPanel("mine");
    });
    await click('[data-production="workshop"]');
    await p.keyboard.press("Escape");
    await p.evaluate(() => _game.closePanel());
    await p.evaluate(() => {
      const g = _game,
        n = g.network,
        s = n.state;
      const check = (v, k) => {
        if (!v) throw Error(k);
      };
      check(s.enabled && s.equipment.includes("roller") && s.active, "restore");
      const pass = (seconds) => g.settleTime(g.timeState.settledAt, seconds);
      const left = s.cooldown;
      g.timeState.inactive = true;
      pass(3600);
      g.timeState.inactive = false;
      check(s.cooldown === left && !s.active, "active vs offline");
      pass(left + 1);
      check(n.startEvent("bakery"), "bakery deposit");
      const count = n.stock("honey");
      g.farmState.storage.honey = g.getEffectiveStorageCap("honey");
      pass(600);
      check(s.refund === "bakery" && !n.claimRefund(), "overflow hold");
      g.farmState.storage.honey = count;
      check(n.claimRefund() && !n.claimRefund(), "single return");
      check(n.startEvent("bakery") && n.bake("milk", "mine"), "bakery goal");
      check(s.extension && !s.event, "reward banked");
      const f = g.farmState;
      const sale = s.rules[0];
      const rule = { mode: "contract", type: "rush", goods: ["milk"], keep: 2, batch: 3 };
      check(!n.configure([rule, sale], true), "second rule locked");
      s.products.Alloy = 5;
      const oldCap = g.getEffectiveStorageCap("egg");
      check(n.forge("storage") && g.getEffectiveStorageCap("egg") === oldCap + 5, "capacity");
      check(n.forge("scanner") && n.configure([rule, sale], true), "second rule");
      const contract = g.generateContract("rush", 31, f.mastery.level);
      contract.requirements = { milk: 3 };
      contract.duration = 120;
      f.contracts.lastRefresh = g.getGameTime();
      f.contracts.board = [contract];
      f.storage.milk = 9;
      n.pinContract(0);
      check(n.pinnedContract === contract && n.reserved("milk") === 6, "contract reserve");
      check(g.saveGame(), "contract pin save");
      n.pinContract(0);
      check(!n.pinnedContract, "unpin contract");
      const sold = f.stats.totalGoodsSold;
      g.applyFarmBuff({ category: "QOL", strength: 1, duration: 300 });
      pass(60);
      check(
        f.contracts.active.length === 1 && f.storage.milk === 6 && sold === f.stats.totalGoodsSold,
        "one contract only",
      );
      check(n.configure([sale], true), "restore rule");
      s.products.Alloy = 6;
      s.products.Cream = 5;
      g.ores.Copper.count = 30;
      g.ores.Iron.count = 10;
      check(n.order("Alloy") && n.order("Alloy"), "rush fixture");
      g.networkUI.refresh();
    });
    await click(factory);
    await expand("rushBox");
    const preview = await field("rushRate").innerText();
    await fx("rush");
    assert.equal(await field("rate").innerText(), preview + " donuts/s");
    assert.equal(await field("rushLabel").innerText(), "Rush active");
    await p.evaluate(() => {
      const g = _game,
        n = g.network;
      if (!n.state.lines[0].queue[0]?.rush) throw Error("rush action");
      const data = g.decodeSave(localStorage.getItem("gameState"));
      if (!data.network.lines[0].queue[0].rush) throw Error("rush persistence");
    });
    await reload();
    await p.evaluate(() => {
      const g = _game,
        n = g.network,
        s = n.state;
      const check = (v, k) => {
        if (!v) throw Error(k);
      };
      const job = s.lines[0].queue[0];
      check(job.rush && !n.rush(job) && !n.rush(s.lines[0].queue[1]), "rush lock and reload");
      const b = g.getProductionBreakdown().buildings.factory;
      const remaining = n.duration(job);
      g.timeState.inactive = true;
      g.timeState.inactiveElapsed = 0;
      g.settleTime(g.timeState.settledAt, (remaining + 5) / g.OFFLINE_EFFICIENCY);
      g.timeState.inactive = false;
      check(
        s.lines[0].queue.length === 1 &&
          !s.lines[0].queue[0].rush &&
          Math.abs(s.lines[0].queue[0].left - 103) < 0.001,
        "offline rush boundary",
      );
      check(!n.rush(job), "stale rush");
      check(
        Math.abs(g.getProductionBreakdown().buildings.factory.effectiveCPS / b.effectiveCPS - 2) <
          1e-6,
        "factory restored",
      );
    });
    await click(factory);
    await click('#factory-panel [data-view="machinery"]');
    assert.equal(await p.locator("#factory-panel .fx-line").isVisible(), false);
    if (process.env.FACTORY_PREVIEW)
      await p.screenshot({ path: process.env.FACTORY_PREVIEW + ".machines.png" });
    for (const id of ["conveyor", "racks", "drive"]) await click('[data-install="' + id + '"]');
    await p.keyboard.press("Escape");
    assert.equal(
      await p.locator("#factory-panel").evaluate((el) => el.classList.contains("hidden")),
      true,
    );
    await p.evaluate(() => {
      const g = _game,
        n = g.network;
      const check = (v, k) => {
        if (!v) throw Error(k);
      };
      check(
        n.capacity === 15 && n.rushShare === 0.3 && n.work("Alloy") === 97.2 && !n.install("drive"),
        "machine effects",
      );
      check(n.stock("Cream") === 0 && n.stock("Alloy") === 1, "install cost");
      check(g.saveGame(), "pre prestige");
      g.totalDonutsEarned = g.nextPrestigeThreshold;
      g.performPrestige();
    });
    await reload();
    assert.deepEqual(
      await p.evaluate(() => {
        const s = _game.network.state;
        return [
          s.machines,
          s.badge,
          s.equipment,
          s.rules.length,
          s.enabled,
          s.active,
          s.extension,
          s.power,
          s.lines[0].queue.length,
          s.products.Cream,
        ];
      }),
      [
        { conveyor: 1, racks: 1, drive: 1, robot: 0, recycler: 0, regulator: 0 },
        true,
        ["roller", "storage", "scanner"],
        1,
        false,
        null,
        false,
        null,
        0,
        0,
      ],
    );
    await p.evaluate(() => {
      const g = _game,
        n = g.network;
      const check = (v, k) => {
        if (!v) throw Error(k);
      };
      const pass = (seconds) => g.settleTime(g.timeState.settledAt, seconds);
      g.creditDonuts(1e9);
      g.buyItem("farm");
      g.buyItem("baker");
      g.buyAnimal("chicken");
      // One Baker draw always provides a viable starter recipe.
      for (let i = 1; i <= 30; i++) {
        g.timeState.randomState = i * 7919;
        g.ingredients = {};
        g.farmState.storage.egg = 0;
        pass(300);
        const choice = window.DonutNetwork.ingredients.find((k) => n.stock(k) >= 1);
        check(choice && n.bake("egg", "farm", choice), "first draw " + i);
        const active = n.state.active;
        const expected = g.getProductionBreakdown().specialCPS * 120;
        pass(120);
        check(!n.state.active && Math.abs(active.extra - expected) < 1e-4, "contribution");
      }
      g.timeState.inactive = true;
      g.timeState.inactiveElapsed = 0;
      pass(43200);
      const balance = g.donutCount;
      pass(43200);
      check(g.donutCount === balance, "offline cap");
      g.timeState.inactive = false;
      g.timeState.inactiveElapsed = 0;
      g.buyItem("mine");
      g.setPurchaseAmount(10);
      g.buyItem("factory");
      g.setPurchaseAmount(1);
      g.farmState.storage.milk = 3;
      g.updateDisplay();
    });
    const hint = p.locator('[data-item="factory"] .new-feature-label');
    assert.equal(await hint.innerText(), "Click!");
    // Target the stationary wrapper at the badge, while the image itself pulses.
    const factoryIcon = p.locator('[data-item="factory"] .item-img');
    await p.hover('.store-item[data-item="cursor"] .item-name');
    const output = await p.locator('#item-info-panel [data-role="total-output"]').elementHandle();
    assert.match(await output.innerText(), /Cursor/);
    await factoryIcon.hover();
    assert.match(await output.innerText(), /Factories/);
    const panelBox = await p.locator("#item-info-panel").boundingBox();
    const rowBox = await p.locator('.store-item[data-item="factory"]').boundingBox();
    assert.equal(panelBox.x + panelBox.width, rowBox.x - 10);
    assert.ok(panelBox.y >= 0 && panelBox.y + panelBox.height <= p.viewportSize().height);
    await p.waitForFunction(() =>
      document.querySelector("#item-info-panel").innerText.includes("Factories"),
    );
    if (process.env.FACTORY_PREVIEW) {
      await p.evaluate(() =>
        Promise.all(
          document
            .getAnimations()
            .filter((a) => a instanceof CSSTransition)
            .map((a) => a.finished.catch(() => {})),
        ),
      );
      await p.screenshot({ path: process.env.FACTORY_PREVIEW + ".hint.png" });
    }
    await factoryIcon.click({ position: { x: 45, y: 10 } });
    assert.equal(await p.locator("#item-info-panel").isVisible(), false);
    assert.equal(await hint.count(), 0);
    assert.equal(await p.evaluate(() => _game.items.factory.count), 10);
    await click('[data-product="Cream"]');
    await fx("order");
    await expand("rushBox");
    assert.match(await field("share").innerText(), /30% of one Factory/);
    const expected = await p.evaluate(() => {
      const g = _game;
      return g.formatNumber(
        g.getProductionBreakdown().buildings.factory.effectiveCPS * 0.97,
        "perSecond",
      );
    });
    assert.equal(await field("rushRate").innerText(), expected);
    await fx("rush");
    assert.equal(await field("rate").innerText(), expected + " donuts/s");
    await p.evaluate(() => {
      const g = _game;
      g.creditDonuts(1e17);
      g.setPurchaseAmount(100);
      g.buyItem("factory");
      g.setPurchaseAmount(1);
      g.ores.Copper.count = 200;
      g.ores.Iron.count = 80;
      g.ores.Gold.count = 10;
      g.ores.Diamond.count = 10;
      g.farmState.storage.milk = 15;
      g.farmState.storage.honey = 6;
      g.ingredients.Sugar = { count: 5 };
      g.ingredients.Dough = { count: 5 };
      g.networkUI.refresh();
    });
    const view = (key) => click('#factory-panel [data-view="' + key + '"]');
    const line = (index) => click('#factory-panel [data-line="' + index + '"]');
    const capture = async (name) => {
      if (process.env.FACTORY_PREVIEW)
        await p.screenshot({ path: process.env.FACTORY_PREVIEW + "." + name + ".png" });
    };
    // Missing intermediate goods link to their recipe without placing an order.
    await click('[data-product="Steel"]');
    assert.equal(await field("source").innerText(), "Select Alloy");
    await fx("source");
    assert.equal(await p.locator('[data-product="Alloy"]').getAttribute("aria-pressed"), "true");
    assert.equal(await p.evaluate(() => _game.network.stock("Copper")), 200);
    await view("auto");
    await field("autoProduct").selectOption("Alloy");
    await field("target").fill("8");
    await p.locator('#factory-panel input[name="Copper"]').fill("20");
    await p.locator('#factory-panel input[name="Iron"]').fill("10");
    await fx("enable");
    await line(1);
    await field("autoProduct").selectOption("Cream");
    await field("target").fill("6");
    await fx("enable");
    await line(2);
    await field("autoProduct").selectOption("Steel");
    await field("target").fill("2");
    await fx("enable");
    await fx("smart");
    await line(0);
    await capture("auto");
    await view("line");
    await field("mode").selectOption("efficient");
    await click('[data-product="Glaze"]');
    await expand("recipe");
    assert.match(await field("use").innerText(), /Royal Ring/);
    await expand("recipe");
    await capture("advanced");
    await view("machinery");
    await capture("machines");
    await view("progression");
    assert.equal(await p.locator(".fx-stages .reached").count(), 9);
    await reload();
    await p.evaluate(() => {
      const g = _game,
        n = g.network,
        s = n.state;
      if (!s.smart || s.lines.some((l) => !l.rule.enabled) || s.lines[0].rule.keep.Copper !== 20)
        throw Error("saved automation");
      g.timeState.inactive = true;
      g.timeState.inactiveElapsed = 0;
      const income = g.settleTime(g.timeState.settledAt, 8 * 3600);
      g.timeState.inactive = false;
      g.timeState.inactiveElapsed = 0;
      if (s.products.Alloy !== 8 || s.products.Cream !== 6 || s.products.Steel !== 2)
        throw Error("offline targets " + JSON.stringify(s.products));
      n.flushFactoryReport();
      if (!n.lastFactoryReport.includes("Target reached")) throw Error("factory report");
      if (!g.saveGame()) throw Error("industrial save");
      g.showOfflineModal(8 * 3600000, income);
    });
    await p.locator("#offlineModal").evaluate((el) =>
      Promise.all(
        el
          .getAnimations({ subtree: true })
          .filter((a) => a.effect.getTiming().iterations === 1)
          .map((a) => a.finished),
      ),
    );
    await capture("report");
    await click("#closeOfflineModal");
    const report = await p.evaluate(() => _game.network.lastFactoryReport);
    await reload();
    assert.equal(await p.evaluate(() => _game.network.lastFactoryReport), report);
    await click(factory);
    await view("progression");
    await capture("growth");
    await view("auto");
    await fx("pause");
    assert.equal(await p.evaluate(() => _game.network.state.lines[0].rule.enabled), false);
    await view("line");
    await click('[data-product="Glaze"]');
    await fx("order");
    await p.evaluate(() => {
      const g = _game;
      g.settleTime(g.timeState.settledAt, 200);
      if (!g.network.stock("Glaze")) throw Error("glaze job");
      g.networkUI.refresh();
    });
    await expand("recipe");
    await fx("visit");
    await p.locator("#pn-target-royal").selectOption("factory");
    await click('[data-action="bake"][data-key="royal"]');
    assert.equal(await p.evaluate(() => _game.network.state.active.id), "royal");
    await p.keyboard.press("Escape");
    await p.evaluate(() => {
      const g = _game;
      if (!g.saveGame()) throw Error("long session save");
      const data = g.decodeSave(localStorage.getItem("gameState"));
      data.saveVersion = 5;
      localStorage.setItem("gameState", g.encryptSave(data));
    });
    await reload();
    assert.equal(await p.evaluate(() => _game.saveWritesBlocked && !_game.saveGame()), true);
    assert.deepEqual(errors, []);
    console.log("Production integration checks passed");
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
