// Run with Node, Playwright and Chrome against the live game entry point.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const languages = {
  es: ["Ajustes", "Tienda", "donas", "Granja", "100 M"],
  "zh-CN": ["设置", "商店", "甜甜圈", "农场", "1亿"],
  ko: ["설정", "상점", "도넛", "농장", "1억"],
  ja: ["設定", "ショップ", "ドーナツ", "牧場", "1億"],
  en: ["Settings", "Store", "donuts", "Farm", "100 million"],
};

(async () => {
  const catalogs = {};
  for (const lang of Object.keys(languages).filter(l => l !== "en")) {
    const data = catalogs[lang] = JSON.parse(fs.readFileSync(path.join(root, "locales", lang + ".json")));
    assert.deepEqual(Object.keys(data).sort(), Object.keys(catalogs.es).sort());
    const placeholders = s => (s.match(/\{\d+\}/g) || []).sort();
    for (const [source, value] of Object.entries(data)) {
      assert(value.trim() && !value.includes("<unk>"), lang + " " + source);
      assert.deepEqual(placeholders(value), placeholders(source), source);
    }
  }

  const browser = await chromium.launch({ channel: "chrome", args: ["--disable-background-networking"] });
  try {
    const errors = [];
    const page = await browser.newPage({ locale: "tr-TR", viewport: { width: 1360, height: 820 } });
    page.on("pageerror", e => errors.push(e.message));
    await page.route("**/*", route => {
      const url = new URL(route.request().url());
      const file = path.resolve(root, "." + (url.pathname === "/" ? "/index.html" : url.pathname));
      if (url.hostname !== "game.test" || !file.startsWith(root + path.sep)) return route.abort();
      return route.fulfill({ path: file });
    });
    await page.addInitScript(() => localStorage.setItem("feedbackClosed", "true"));
    await page.goto("https://game.test/");
    await page.waitForFunction(() => window._game?._saveOwner);
    assert(await page.isVisible("#bakery-canvas"));
    assert.equal(await page.inputValue("#game-language"), "en");
    const options = await page.locator("#game-language option").evaluateAll(nodes =>
      nodes.map(option => option.value).sort()
    );
    assert.deepEqual(options, Object.keys(languages).sort());
    const metadata = await page.locator('script[type="application/ld+json"]').allTextContents();
    for (const type of ["WebSite", "VideoGame"]) {
      const entry = metadata.map(text => JSON.parse(text)).find(item =>
        [item["@type"]].flat().includes(type)
      );
      assert.deepEqual(entry.inLanguage.slice().sort(), options, type + " language metadata");
    }
    const missing = await page.evaluate(keys => {
      const source = new Set(keys);
      const unknown = new Set();
      for (const { name, description } of Object.values(_game.upgrades).flat()) {
        if (!source.has(name)) unknown.add(name);
        if (!source.has(description)) unknown.add(description);
      }
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        if (node.parentElement.closest("script, style, #game-language, #bakery-name, .logo-wrapper, #quests-menu, #nextPrestigeThreshold, .auto-buyer-items")) continue;
        const key = node.data.trim().replace(/\s+/g," ");
        if (/^[A-Za-z][A-Za-z ]+$/.test(key) && !source.has(key) && !["DonutCoin", "Donut Clicker"].includes(key)) unknown.add(key);
      }
      return [...unknown];
    }, Object.keys(catalogs.es));
    assert.deepEqual(missing, []);
    await page.click("#donut");
    await page.click("#settings-button");
    const select = async lang => {
      await page.selectOption("#game-language", lang);
      await page.waitForFunction(l => document.documentElement.lang === l, lang);
    };
    const gameState = () => page.evaluate(() => [
      _game.totalClicks, _game.donutCount, _game.items.farm.name, _game.upgrades.cursor[0].name,
      _game.currentBakeryName, Object.values(_game.dynamicSlots).map(s => s.currentQuest?.title),
    ]);
    const before = await gameState();
    for (const [lang, [settings, store, donuts, farm, number]] of Object.entries(languages)) {
      await select(lang);
      assert.equal(await page.getAttribute("#settings-button", "aria-label"), settings);
      assert.equal(await page.textContent("#store-title"), store);
      assert.equal(await page.textContent("#donut-count"), "1 " + donuts);
      assert.equal(await page.textContent('[data-item="farm"] .item-name'), farm);
      assert.equal(await page.evaluate(() => _game.formatNumber(1e8).replace(/\s/g," ")), number);
      assert.deepEqual(await gameState(), before);
      const sample = await page.evaluate(() => {
        const upgrade = _game.upgrades.cursor[0];
        _game.showInfoPanel(upgrade, "cursor");
        const description = document.querySelector("#info-panel .description").textContent;
        _game.hideInfoPanel();
        return [upgrade.description, description];
      });
      assert.equal(sample[1], '"' + (catalogs[lang]?.[sample[0]] ?? sample[0]) + '"');
      assert.equal(await page.evaluate(() => GameText.t("UntranslatedExample")), "UntranslatedExample");
      assert(await page.isVisible("#bakery-canvas"));
    }
    await select("ja");
    await page.evaluate(() => {
      const g = _game;
      g.creditDonuts(1e10);
      g.buyItem("farm");
      g.buyAnimal("chicken");
      g.farmState.animals[0].name = "Store";
      g.restoreMineSettings({event:"Gold Rush", left:3});
      g.openPanel("farm");
      g.selectFarmTab("barn");
      g.showBarnDetail("chicken","animals");
      g.updateFarmDisplay();
      if (!g.saveGame()) throw Error("save failed");
    });
    assert.equal(await page.textContent(".farm-roster-name"), "Store");
    assert((await page.textContent(".farm-animal-name")).includes("ニワトリ"));
    await page.reload();
    await page.waitForFunction(() => window._game?._saveOwner && document.documentElement.lang === "ja");
    assert.deepEqual(await page.evaluate(() => [
      _game.farmState.animals[0].name, _game.items.farm.count, _game.mineEvent?.name, _game.totalClicks
    ]), ["Store", 1, "Gold Rush", 1]);
    await page.setViewportSize({width:390,height:844});
    await page.reload();
    await page.waitForFunction(() => window._game?._saveOwner && document.documentElement.lang === "ja");
    assert(await page.isVisible("#bakery-canvas"));
    await page.click("#settings-btn");
    await select("es");
    const box = await page.locator("#game-language").boundingBox();
    assert(box && box.x >= 0 && box.x + box.width <= 390);
    await page.route("**/locales/ko.json*", route => route.abort());
    await page.selectOption("#game-language","ko");
    await page.waitForSelector("#language-error");
    assert.equal(await page.inputValue("#game-language"), "es");
    await page.addInitScript(() => {
      localStorage.removeItem("donut-clicker:language");
      Object.defineProperty(navigator, "language", { value: "zh-Hans" });
    });
    await page.reload();
    await page.waitForFunction(() => window._game?._saveOwner && document.documentElement.lang === "zh-CN");
    assert.equal(await page.inputValue("#game-language"), "zh-CN");
    assert.deepEqual(errors, []);
    console.log("Language switching, catalogs, save compatibility and mobile fallback passed");
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
