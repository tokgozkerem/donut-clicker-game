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
      await page.goto("https://game.test/");
      await page.waitForFunction(() => window._game?._saveOwner || document.querySelector("#save-warning")?.hidden === false);
      return page;
    }
    await context.addInitScript(() => localStorage.setItem("feedbackClosed", "true"));
    const page = await open();
    await page.setViewportSize({width:1366,height:850});
    await page.evaluate(() => {
      const g = _game;
      g.creditDonuts(1e9);
      g.buyItem("mine");
      g.openPanel("mine");
      let seed = 43;
      const random = () => ((seed = Math.imul(1664525, seed) + 1013904223) >>> 0) / 2**32;
      for (let i=0; i<32; i++) {
        g.produceMineResources(random);
        g.updateMarketPrices(random);
      }
      g.restoreMineSettings({event:"Gold Rush",left:3});
      g.minePanel.render();
    });
    const checkInventory = async () => {
      const expected = await page.evaluate(() => _game.oreTypes.map(o =>
        _game.ores[o.type].count.toLocaleString("en-US")));
      assert.deepEqual(await page.locator("#mine-stock b").allTextContents(),expected);
    };
    await checkInventory();
    await page.waitForTimeout(600);
    for(const [width,height] of [[1430,707],[1430,550],[1920,1080],[1366,850],[1025,768],[820,1180],[390,844],[320,568]]) {
      await page.setViewportSize({width,height});
      if (width > 1024) {
        const [left, panel, right, guides] = await Promise.all(
          ["#section-left","#footer-container","#section-right","#guides-button"]
            .map(selector => page.locator(selector).boundingBox()));
        assert.equal(panel.x, left.x + left.width);
        assert.equal(panel.x + panel.width, right.x);
        const overlap = guides.y + guides.height - panel.y;
        if (height === 550) assert(overlap > 0);
        if (overlap > 0) {
          assert(await page.evaluate(([x,y]) =>
            !!document.elementFromPoint(x,y)?.closest("#footer-container"),
            [guides.x + guides.width / 2, guides.y + guides.height - 4]));
        }
        if (height === 707) {
          await page.click("#close-mine-panel");
          const closing = await page.locator("#footer-container").boundingBox();
          assert.equal(closing.x, panel.x);
          assert.equal(closing.width, panel.width);
          await page.evaluate(() => _game.openPanel("mine"));
          await page.waitForTimeout(500);
        }
      }
      if(process.env.MINE_SCREENSHOTS)
        await page.screenshot({path:process.env.MINE_SCREENSHOTS + "/mine-"+width+".png"});
      assert(await page.locator("#mine-panel").evaluate(p => p.scrollWidth <= p.clientWidth));
    }
    await page.click("#marketGuideBtn");
    assert(await page.isVisible("#marketGuidePanel"));
    await page.click("#closeMarketGuide");
    assert.equal(await page.locator(".mine-chart g path[d^=M]").count(),8);
    await page.hover('[data-ore-type="Gold"] svg');
    assert(await page.isVisible('[data-ore-type="Gold"] .mine-tip'));
    await page.click('[data-ore-type="Gold"]');
    await page.click('[data-size="5"]');
    await page.click('#buyBtn');
    assert.deepEqual(await page.evaluate(()=>[_game.orePurchaseLimit,_game.ores.Gold.bought]),[5,5]);
    await checkInventory();
    await page.click('[data-size="10"]');
    assert(await page.isDisabled("#buyBtn"));
    await page.fill("#mine-keep","3");
    await page.press("#mine-keep","Tab");
    await page.check("#mine-protect");
    await page.click("#sellAllBtn");
    assert.deepEqual(await page.evaluate(()=>[_game.orePurchaseLimit,_game.ores.Gold.count]),[4,3]);
    await checkInventory();
    assert.equal(await page.locator("#mine-stock small:visible").innerText(),"3 held");
    await page.click('[data-size="max"]');
    await page.click('#buyBtn');
    assert(await page.isDisabled("#sellBtn"));
    assert(await page.evaluate(()=>_game.saveGame()));
    await page.reload();
    await page.waitForFunction(()=>window._game?._saveOwner);
    assert.deepEqual(await page.evaluate(()=>[_game.orePurchaseLimit,_game.ores.Gold.count,
      _game.ores.Gold.keep,_game.protectFactory,_game.mineEvent?.name,
      _game.oreTypes[0].priceHistory.length]),[0,7,3,true,"Gold Rush",30]);
    await page.evaluate(()=>{
      const g=_game;
      const check=(v,name)=>{if(!v) throw Error(name)};
      g.restoreMineSettings({event:"Mining Festival",left:1});
      const before=Object.values(g.ores).reduce((a,s)=>a+s.count,0);
      g.produceMineResources();
      g.updateMarketPrices();
      check(!g.mineEvent && g.orePurchaseLimit===10,"event expiry");
      check(Object.values(g.ores).reduce((a,s)=>a+s.count,0)===before+7,"festival yield");
      const quote=g.quoteOres({Gold:1},true);
      const balance=g.donutCount;
      g.updateMarketPrices(()=>0.99);
      check(!g.transactOres({Gold:1},true,quote) && g.orePurchaseLimit===10,"stale price");
      check(!g.transactOres({Gold:11},true) && g.donutCount>=balance,"limit");
      const bought = g.ores.Gold.bought;
      const cost = g.ores.Gold.average;
      const {profit}=g.transactOres({Gold:1});
      check(g.ores.Gold.bought===bought-1 && profit===g.oreTypes[2].price-cost,"sale profit");
      for (const [i,event] of g.mineEvents.entries()) {
        g.mineQuiet=0;
        const draws=[0,(i+0.5)/g.mineEvents.length];
        g.advanceMineEvent(()=>draws.shift());
        check(g.mineEvent.name===event.name,"event selection");
        for(let j=0;j<event.cycles;j++) g.updateMarketPrices(()=>0.5);
        check(!g.mineEvent,"event duration");
      }
      g.items.factory.count=1;
      const n=g.network;
      Object.assign(g.ores.Copper,{count:12,bought:8,average:42});
      g.ores.Iron.count=4;
      g.protectFactory=true;
      n.pin("Alloy");
      check(g.availableOre("Copper")===6 && !g.transactOres({Copper:7}),"protect pinned recipe");
      check(n.order("Alloy") && n.order("Alloy"),"Factory queue");
      check(!g.ores.Copper.bought && n.cancelWaiting(),"Factory refund");
      check(g.ores.Copper.bought===6 && g.ores.Copper.average===42,"average cost");
    });
    assert.deepEqual(errors,[]);
    console.log("Mine panel, trade limits, save, events and Factory refund passed");
  } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
