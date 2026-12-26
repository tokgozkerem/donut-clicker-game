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
      page.setDefaultTimeout(18000);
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
    const surface = page.locator("#garden-surface");
    const getDesign = () => page.evaluate(() => _game.farmState.decor);
    const choose = (key,n) => page.locator(`[data-field="${key}"][data-value="${n}"]`).click();
    const tool = key => page.locator(`#garden-editor [data-tool="${key}"]`).click();
    const tab = key => page.locator(`#garden-editor [data-panel="${key}"]`).click();
    async function place(id,x,y) {
      await choose("prop",id);
      const box = await surface.boundingBox();
      await surface.tap({position:{x:x*box.width/480,y:y*box.height/270}});
    }
    async function capture(name) {
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      if (process.env.FARM_SCREENSHOTS)
        await panel.screenshot({path:path.join(process.env.FARM_SCREENSHOTS, "garden-"+name+".png")});
    }
    await page.evaluate(() => {
      const g = _game;
      g.items.farm.count = 40;
      g.creditDonuts(1e10);
      for (const type in g.farmAnimalDefs) g.buyAnimal(type);
      g.openPanel("farm");
    });
    await page.click("#decorate-farm");
    await page.waitForFunction(() => _game.farmOverview.decor.atlas.naturalWidth > 0);
    await page.evaluate(() => _game.donutCount = 0);
    await place(0,52,198);
    assert.equal((await getDesign()).items.length,0);
    assert.match(await page.innerText("#garden-tip"), /Not enough donuts/);
    await page.evaluate(() => _game.creditDonuts(1e10));
    await place(14,150,180);
    await place(15,300,190);
    assert.equal((await getDesign()).items.length,0);
    for (const item of [[0,52,198],[2,160,221],[1,246,203],[3,208,184],[3,286,185],
        [4,414,196],[12,386,224],[9,84,203],[10,355,234],[8,105,237],[11,453,200],[9,285,238]])
      await place(...item);
    assert.equal((await getDesign()).items.length,12);
    await place(0,52,198);
    assert.equal((await getDesign()).items.length,12);
    await tool("move");
    const box = await surface.boundingBox();
    const mouse = (x,y) => page.mouse.move(box.x+x*box.width/480,box.y+y*box.height/270);
    await mouse(52,176);
    await page.mouse.down();
    await mouse(65,180);
    await page.mouse.up();
    assert(Math.abs((await getDesign()).items[0].x-65)<2);
    await tool("larger");
    await tool("flip");
    assert((await getDesign()).items[0].flip);
    const spent = await page.evaluate(() => {
      const g = _game;
      g.settleBeforeMutation();
      const before = g.donutCount;
      document.querySelector('#garden-editor [data-tool="copy"]').click();
      return before - g.donutCount;
    });
    assert.equal((await getDesign()).owned[0],2);
    assert(Math.abs(spent - 56250) < 1);
    await tool("remove");
    await tool("undo");
    assert.equal((await getDesign()).items.length,13);
    await tool("redo");
    assert.equal((await getDesign()).items.length,12);
    assert.equal((await getDesign()).owned[0],2);
    await page.evaluate(() => _game.donutCount = 0);
    await choose("prop",0);
    await surface.press("Enter");
    assert.equal((await getDesign()).items.length,13);
    assert.equal((await getDesign()).owned[0],2);
    await tool("undo");
    await page.evaluate(() => _game.creditDonuts(1e10));
    await capture("editor");
    await tab("house");
    await choose("house",1);
    await choose("paint",3);
    await choose("roof",1);
    await choose("house",4);
    await choose("paint",2);
    await choose("roof",2);
    await capture("house");
    await tab("land");
    await choose("rail",1);
    await choose("path",1);
    await choose("season",2);
    await capture("fall");
    await choose("season",3);
    await page.evaluate(() => _game.farmOverview.start = performance.now()-180000);
    await page.waitForFunction(() => document.getElementById("farm-sky").textContent.includes("Night"));
    await capture("winter");
    await page.evaluate(() => _game.farmOverview.start = performance.now());
    await choose("season",0);
    await tab("garden");
    for (const width of [320,390]) {
      await page.setViewportSize({width,height:width===320 ? 568 : 844});
      await capture(String(width));
      assert(await panel.evaluate(el => el.scrollWidth <= el.clientWidth));
    }
    await tool("done");
    assert(await surface.isHidden());
    await page.setViewportSize({width:1440,height:940});
    await capture("play");
    const animal = page.locator("#farm-herd button").first();
    await animal.click();
    assert(await page.isVisible("#pasture-detail"));
    await page.waitForFunction(() => {
      const v = _game.farmOverview;
      return v.decorMasks.get(v.wind) && v.selected === v.actors[0];
    });
    const saved = await getDesign();
    assert(await page.evaluate(() => _game.saveGame()));
    await page.reload();
    await page.waitForFunction(() => window._game?._saveOwner);
    assert.deepEqual(await getDesign(),saved);
    await page.evaluate(() => {
      const g = _game, f = structuredClone(g.farmState);
      const valid = () => g.isValidSaveData({donutCount:0,items:g.items,farmState:f});
      if(!valid()) throw Error("valid decorations rejected");
      f.decor.owned[0] = 0;
      if(valid()) throw Error("unowned decoration accepted");
      delete f.decor.owned;
      if(!valid()) throw Error("legacy layout rejected");
      f.decor.items[0].x = -1;
      if(valid()) throw Error("off screen decoration accepted");
      delete f.decor;
      if(!valid()) throw Error("legacy farm rejected");
      g.totalDonutsEarned = g.nextPrestigeThreshold;
      g.performPrestige();
    });
    assert.deepEqual(await getDesign(),saved);
    assert.equal(await page.evaluate(() => _game.farmState.animals.length),0);
    await page.evaluate(() => {
      const g = _game;
      g.creditDonuts(1e6);
      g.items.farm.count = 1;
      g.farmState.mastery.level = 10;
      for (const habitat of Object.values(g.farmState.habitats))
        Object.assign(habitat, {level:3, produced:40});
      g.openPanel("farm");
    });
    await page.click("#decorate-farm");
    await place(14,86,255);
    await place(15,333,193);
    assert.deepEqual((await getDesign()).items.slice(-2).map(p=>p.id),[14,15]);
    await capture("rare");
    assert(await page.evaluate(() => _game.saveGame()));
    await page.reload();
    await page.waitForFunction(() => window._game?._saveOwner);
    assert.deepEqual((await getDesign()).items.slice(-2).map(p=>p.id),[14,15]);
    assert.deepEqual(errors,[]);
    console.log("Decor placement, editing, unlocks, saves and prestige passed");
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
