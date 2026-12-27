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
    assert.ok(await page.isVisible("#bakery-canvas"), "Expected live bakery Canvas at /");
    await page.waitForFunction(() => window._game?._saveOwner);
    await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1000)));
    assert.equal(await page.inputValue("#volume-slider"), "0.5");
    assert.equal(await page.textContent("#volume-level"), "50%");
    const click = () => page.evaluate(() => document.getElementById("donut").click());
    const totals = () => page.evaluate(() => [_game.totalClicks, _game.donutCount]);

    // Sample the browser's actual transforms. The Playwright clock alone
    // doesn't advance compositor animations.
    const flight = await page.evaluate(() => {
      document.getElementById("donut").click();
      const sprite = document.querySelector(".falling-donut");
      const [animation] = sprite.getAnimations();
      animation.pause();
      const duration = animation.effect.getTiming().duration;
      const heights = animation.effect.getKeyframes().map(({ computedOffset }) => {
        animation.currentTime = computedOffset * duration;
        const rect = sprite.getBoundingClientRect();
        return rect.top + rect.height / 2;
      });
      animation.cancel();
      return { duration, heights };
    });
    const floor = Math.max(...flight.heights);
    const contact = flight.heights.indexOf(floor);
    assert.ok(flight.duration < 840, "Flight must finish before pool reuse");
    assert.ok(Math.min(...flight.heights) < flight.heights[0] - 20, "Initial upward launch");
    assert.ok(floor > flight.heights[0] + 60, "Drop below click");
    assert.ok(Math.min(...flight.heights.slice(contact)) < floor - 5, "Bounce after contact");
    await page.clock.runFor(30);
    for (let i = 1; i < 30; i++) {
      await click();
      await page.clock.runFor(i % 2 ? 70 : 30);
    }
    assert.deepEqual(await totals(), [30, 30]);
    assert.equal(await page.locator("#donut-count").textContent(), "30 donuts");
    assert.equal(await page.locator(".plus-one").count(), 7);
    assert.equal(await page.locator(".click-sugar, .click-shadow").count(), 14);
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

    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.evaluate(() => {
      const draw = BakeryRenderer.prototype.draw;
      window.bakeryDraws = 0;
      BakeryRenderer.prototype.draw = function () {
        window.bakeryScene = this;
        window.bakerySurface = this.ctx.canvas;
        window.bakeryDraws++;
        return draw.call(this);
      };
      _game.buyItem("cursor");
    });
    const draws = () => page.evaluate(() => window.bakeryDraws);
    await page.clock.runFor(500);
    assert.ok(await draws() > 5);
    // Exercise cadence changes independently of the test clock's fixed refresh rate.
    const cadence = await page.evaluate(() => {
      const scene = window.bakeryScene;
      let now = 1000;
      scene.last = now;
      function sample(hz, frames) {
        const before = window.bakeryDraws;
        for (let i = 0; i < frames; i++) {
          cancelAnimationFrame(scene.frame);
          now += 1000 / hz;
          scene.tick(now);
        }
        return [window.bakeryDraws - before, Boolean(scene.low)];
      }
      const result = [sample(30, 60), sample(60, 130), sample(120, 30)];
      scene.restart();
      return result;
    });
    assert.deepEqual(cadence, [[60, true], [130, false], [30, false]],
      "Auto should draw every frame and recover detail when refresh rate returns");
    await page.evaluate(() => _game.openPanel("mine"));
    const frozen = await draws();
    const balance = (await totals())[1];
    await page.evaluate(() => _game.activateMultiplier(2, 90000));
    await page.clock.runFor(1100);
    assert.equal(await draws(), frozen);
    assert.ok((await totals())[1] > balance, "Production must continue behind panels");
    await page.evaluate(() => {
      _game.openPanel("baker");
      _game.networkUI.open("workshop");
      _game.closePanel();
    });
    await page.clock.runFor(600);
    assert.equal(await draws(), frozen, "Production dialog still covers the scene");
    await page.evaluate(() => document.querySelector("#production-panel").close());
    await page.clock.runFor(500);
    assert.ok(await draws() > frozen + 5, "Canvas must resume after the last panel closes");
    const surfaceSize = () => page.evaluate(() => [bakerySurface.width, bakerySurface.height]);
    const size = await surfaceSize();
    assert.ok(size[0] > 1 && size[1] > 1);
    const toggleEffects = () => page.evaluate(() => document.getElementById("fx-enabled").click());
    await toggleEffects();
    assert.deepEqual(await surfaceSize(), [1, 1]);
    await toggleEffects();
    assert.deepEqual(await surfaceSize(), size);
    assert.ok(await page.isVisible("#bakery-canvas"));
    await page.evaluate(() => _game.openQuestMenu());
    await page.clock.runFor(500);
    const card = await page.locator(".milestone-quests .milestone").first().elementHandle();
    await page.clock.runFor(1300);
    assert.ok(await card.evaluate(node => node.isConnected), "Stable quests should retain their DOM nodes");
    assert.ok(await page.evaluate(() => {
      const entry = _game.getActiveQuestEntries().find(e => e.kind === "milestone" && !e.quest.completed);
      entry.quest.completed = true;
      _game.updateQuestLiveElements();
      return [...document.querySelectorAll(".ready-quests .milestone")].some(node =>
        node.dataset.questId === entry.id && !node.querySelector(".claim-reward").disabled);
    }), "Newly ready quests should move to the claim section");
    const menuSounds = await page.evaluate(() => {
      const sounds = _game.sounds;
      const played = [];
      const play = sounds.play;
      sounds.play = effect => played.push(effect === "click" ? sounds.click : effect);
      const press = selector => document.querySelector(selector).click();
      press("#close-quests-menu");
      press("#quests");
      press('.quest-tab[data-tab="completed"]');
      press('.quest-tab[data-tab="completed"]');
      press("#close-quests-menu");
      press("#settings-button");
      const select = document.getElementById("click-sound");
      for (const value of ["crisp", "wood", "soft"]) {
        select.value = value;
        select.dispatchEvent(new Event("change", { bubbles: true }));
      }
      press("#fx-sound");
      press("#fx-sound");
      press("#close-settings-menu");
      press("#stats-button");
      press("#close-stats-menu");
      press("#recipe-book-btn");
      press("#recipe-book-modal .close-btn");
      sounds.play = play;
      return played;
    });
    assert.deepEqual(menuSounds, [
      "close", "quests", "tab", "close", "settings", "crisp", "wood", "soft",
      "on", "off", "close", "stats", "close", "recipe", "close",
    ]);
    // A drawer can fit its contents and still overlap the bakery.
    const bakery = await page.locator("#bakery-view").boundingBox();
    for (const key of ["info", "guides", "stats", "settings"]) {
      await page.locator(`#${key}-button`).evaluate(button => button.click());
      const drawer = page.locator(".bakery-panel:visible");
      const bounds = await drawer.boundingBox();
      assert.equal(bounds.x + bounds.width, bakery.x, key);
      assert.ok(await drawer.evaluate(panel => panel.scrollWidth === panel.clientWidth), key);
      await drawer.locator(".panel-heading button").evaluate(button => button.click());
    }
    const effects = await page.evaluate(() => {
      const game = window._game;
      const played = [];
      const play = game.sounds.play.bind(game.sounds);
      game.sounds.play = effect => {
        played.push(effect);
        return play(effect);
      };
      document.getElementById("donut").click();
      game.purchaseAmount = 10;
      game.donutCount = 0;
      game.buyItem("cursor");
      game.buyUpgrade("cursor", 0);
      game.donutCount = 100000;
      game.buyItem("cursor", true);
      game.buyItem("cursor");
      game.buyUpgrade("cursor", 0);
      game.buyUpgrade("cursor", 0);
      game.sounds.play = play;
      return played.filter(effect => effect !== "ready");
    });
    assert.deepEqual(effects, ["click", "building", "upgrade"]);

    // Render through Chrome's audio engine even when headless Chrome is muted.
    const peaks = await page.evaluate(async () => {
      const sounds = _game.sounds;
      const slider = document.getElementById("volume-slider");
      const peaks = [];
      sounds.volume = 1;
      sounds.lastReady = -Infinity;
      for (const effect of [...Object.keys(sounds.constructor.clips), "mute"]) {
        const context = new OfflineAudioContext(1, 48000, 48000);
        sounds.context = context;
        sounds.output = context.createGain();
        sounds.output.gain.value = sounds.gain;
        sounds.output.connect(context.destination);
        if (effect === "mute") {
          slider.value = 0;
          slider.dispatchEvent(new Event("input"));
        }
        await sounds.play(effect === "mute" ? "click" : effect);
        const buffer = await context.startRendering();
        peaks.push(buffer.getChannelData(0).reduce((max, v) => Math.max(max, Math.abs(v)), 0));
      }
      return peaks;
    });
    assert.equal(peaks.length, 20);
    assert.ok(peaks.slice(0, -1).every(peak => peak > 0 && peak < 1), String(peaks));
    assert.ok(Math.max(...peaks) > 0.85);
    assert.equal(peaks.at(-1), 0);
    assert.equal(await page.textContent("#volume-level"), "0%");
    // The test clock is paused. Model both browsers that pause their monotonic
    // clock during sleep and those that continue advancing it.
    const gaps = await page.evaluate(() => {
      const g = _game;
      // Finish the 90-second multiplier from the panel test before sampling a fixed rate.
      g.settleTime(g.timeState.settledAt, 90);
      const hour = 3600000;
      return [[hour, 0], [hour, hour], [24 * hour, 24 * hour], [1000, 1000]].map(
        ([wall, monotonic]) => {
          const end = g.timeState.settledAt + wall;
          g._timeMonotonic = performance.now() - monotonic;
          const rate = g.getProductionBreakdown().effectiveCPS;
          const earned = g.settleTime(end);
          return [earned / rate, g.settleTime(end), g.timeState.inactive, g.timeState.inactiveElapsed];
        },
      );
    });
    for (const [i, expected] of [900, 900, 10800, 1].entries()) {
      assert.ok(Math.abs(gaps[i][0] - expected) < 0.001, JSON.stringify(gaps));
      assert.deepEqual(gaps[i].slice(1), [0, false, 0]);
    }
    for (const [amount, expected] of [[-2812.5, "-2,812.5"], [0, "0"], [10, "+10"]]) {
      await page.evaluate(n => _game.showOfflineModal(90000, n), amount);
      assert.equal(await page.textContent("#offlineEarningsText"), expected + " donuts");
    }
    // Compare settled outer frames, including the native Production dialog.
    await page.addStyleTag({ content: "#footer-container { transition: none !important }" });
    for (const [width, height] of [[1430, 707], [1025, 768], [820, 1180], [390, 844]]) {
      await page.setViewportSize({ width, height });
      const frames = await page.evaluate(() => {
        const bounds = node => {
          const { left, top, right, bottom } = node.getBoundingClientRect();
          return [left, top, right, bottom];
        };
        const result = {};
        for (const type of ["mine", "baker", "farm", "factory"]) {
          _game.openPanel(type);
          result[type] = bounds(document.getElementById("footer-container"));
        }
        _game.networkUI.open("dispatch");
        const dialog = document.getElementById("production-panel");
        result.dispatch = bounds(dialog);
        dialog.close();
        return result;
      });
      assert.equal(frames.mine[3], height);
      for (const [type, frame] of Object.entries(frames)) {
        assert.deepEqual(frame, frames.mine, type + " frame at " + width);
      }
    }
    assert.deepEqual(errors, []);
    console.log("Game sounds, click timing, economy, combo cleanup, panel pause and Canvas restore passed");
  } finally {
    await browser.close();
  }
})();
