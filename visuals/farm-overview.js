// The pasture reads the existing herd and stock. Its visual clock never advances game time.
class FarmOverview {
  constructor(game) {
    this.game = game;
    this.ctx = document.getElementById("farm-scene").getContext("2d");
    this.landscape = document.createElement("canvas");
    this.landscape.width = 480;
    this.landscape.height = 270;
    this.lights = this.landscape.cloneNode();
    this.herd = document.getElementById("farm-herd");
    this.sky = document.getElementById("farm-sky");
    this.detail = document.getElementById("pasture-detail");
    this.buildingDetail = document.getElementById("building-detail");
    this.plots = this.createBuildings();
    this.pages = document.getElementById("pasture-pages");
    this.hint = document.getElementById("pasture-hint");
    this.reduced = matchMedia("(prefers-reduced-motion: reduce)");
    this.start = performance.now();
    this.page = 0;
    this.actors = [];
    this.frame = this.frame.bind(this);
    this.decor = new FarmDecor(this);
    this.pages.querySelectorAll("button").forEach((button, i) => {
      button.onclick = () => {
        this.page += i ? 1 : -1;
        this.update();
      };
    });
    this.detail.querySelector("button").onclick = () => {
      this.selected?.button.focus({ preventScroll: true });
      this.select(null);
    };
    document.getElementById("pasture-barn").onclick = () => {
      const barn = document.querySelector('.farm-tab[data-tab="barn"]');
      barn.click();
      barn.focus();
    };
  }

  createBuildings() {
    const layer = document.getElementById("farm-buildings");
    const detail = this.buildingDetail;
    detail.querySelector("[data-close]").onclick = () => {
      this.building.button.focus({ preventScroll: true });
      this.select(null);
    };
    detail.querySelector("[data-manage]").onclick = () => {
      const type = this.building.type;
      document.querySelector('.farm-tab[data-tab="barn"]').click();
      const block = document.querySelector(`.farm-type-block[data-type="${type}"]`);
      block.tabIndex = -1;
      block.focus({ preventScroll: true });
      block.scrollIntoView({ block: "start" });
    };
    detail.querySelector("[data-action]").onclick = event =>
      this.game.habitatAction(this.building.type, event.currentTarget.dataset.action);
    detail.querySelector("[data-stall]").onclick = () =>
      this.game.habitatAction(this.building.type, "pause");
    detail.querySelector("[data-sell]").onclick = () => this.sell(this.building);

    return Object.entries(this.game.farmAnimalDefs).map(([type, def], i) => {
      const x = 60 + i * 90;
      const button = document.createElement("button");
      const market = document.createElement("button");
      const plot = { type, def, x, button, market };
      button.dataset.building = type;
      button.setAttribute("aria-controls", detail.id);
      market.dataset.market = type;
      for (const target of [button, market]) {
        target.type = "button";
        target.style.left = (x / 4.8) + "%";
        layer.append(target);
      }
      button.onclick = () => this.select(null, this.building === plot ? null : plot);
      market.onclick = () => this.sell(plot);
      return plot;
    });
  }

  sell(plot) {
    const { level, locked, free } = this.game.habitatStatus(plot.type);
    if (locked || level < 2) return;
    if (free) this.game.sellGoods(plot.def.good, true);
    else this.game.showFarmNotification("No surplus to sell");
  }

  updateBuilding(plot) {
    const { type, def, button, market } = plot;
    const game = this.game;
    const status = game.habitatStatus(type);
    const { level, owned, locked, free } = status;
    const cap = game.getEffectiveStorageCap(def.good);
    const stock = game.farmState.storage[def.good];
    const full = stock >= cap;
    const ready = level < 3 && status.ready;
    plot.signals = { locked, ready, full };
    if (button.dataset.ready !== String(ready)) button.dataset.ready = ready;
    if (button.dataset.full !== String(full)) button.dataset.full = full;
    const name = [def.name, locked ? "Need " + def.unlockFC + " farms" : def.good,
      ready && (level === 2 ? "Discover" : "Upgrade"), full && "Storage full"].filter(Boolean).join(" · ");
    GameText.attr(button, "aria-label", name);
    GameText.attr(button, "title", name);
    const hideMarket = locked || level < 2;
    if (market.hidden !== hideMarket) market.hidden = hideMarket;
    let quote;
    if (!market.hidden) {
      quote = free ? "Sell surplus · " + free + " " + def.good + " · " +
        game.formatNumber(free * game.getSellPrice(def.good)) + " donuts" : "No surplus to sell";
      GameText.attr(market, "aria-label", def.name + " · " + quote);
      GameText.attr(market, "title", quote);
      market.setAttribute("aria-disabled", String(!free));
    }

    if (this.building === plot) {
      const detail = this.buildingDetail;
      const manage = detail.querySelector("[data-manage]");
      manage.hidden = manage.disabled = locked;
      GameText.text(manage, owned ? "Manage" : "Barn");
      GameText.text(detail.querySelector("strong"), def.name + (owned ? " ×" + owned : ""));
      const info = locked ? "Need " + def.unlockFC + " farms · " + game.getFarmCount() + "/" + def.unlockFC :
        Math.floor(stock) + "/" + cap + " " + def.good + " · " +
        (game.farmRate(type) * 60).toFixed(1) + "/min" + (full ? " · Storage full" : "");
      GameText.text(detail.querySelector(".building-stock"), info);
      const panel = detail.querySelector(".farm-habitat");
      panel.hidden = locked || !owned;
      if (panel.hidden) panel.querySelector("[data-action]").disabled = true;
      else {
        game.updateHabitatPanel(panel, type, status);
        const sell = panel.querySelector("[data-sell]");
        sell.hidden = market.hidden;
        sell.disabled = !free;
        if (!sell.hidden) GameText.text(sell, quote);
      }
    }
    return level || (owned ? 0 : -1);
  }

  stop() {
    this.decor.close();
    cancelAnimationFrame(this.animation);
    this.animation = null;
    this.nextFrame = 0;
    this.page = 0;
    this.selected = null;
    this.building = null;
    this.actors = [];
  }

  update() {
    const { animals } = this.game.farmState;
    this.levels = this.plots.map(plot => this.updateBuilding(plot));
    const count = Math.ceil(animals.length / 12);
    this.page = Math.max(0, Math.min(this.page, count - 1));
    this.pages.hidden = count < 2;
    this.pages.firstElementChild.disabled = this.page === 0;
    this.pages.lastElementChild.disabled = this.page >= count - 1;
    if (count > 1) GameText.text(this.pages.querySelector("span"), (this.page + 1) + "/" + count);
    GameText.text(this.hint, this.plots.some(plot => !plot.market.hidden)
      ? "Tap a building to manage. Tap a stall to sell surplus."
      : animals.length ? "Tap a building or animal for details" : "Buy your first animal in Barn");
    const visible = animals.slice(this.page * 12, this.page * 12 + 12);
    if (!this.animation || visible.length !== this.actors.length ||
        visible.some((animal, i) => this.actors[i].animal !== animal)) {
      this.herd.replaceChildren();
      this.actors = visible.map(animal => {
        const button = document.createElement("button");
        button.type = "button";
        button.translate = false;
        this.herd.append(button);
        const actor = { animal, button, until: 0 };
        button.onclick = () => this.select(this.selected === actor ? null : actor);
        return actor;
      });
      if (!this.building) this.select(null);
    }
    for (const { animal, button } of this.actors) {
      const species = GameText.t(this.game.farmAnimalDefs[animal.type].name);
      button.setAttribute("aria-label", animal.name + " · " + species);
    }
    if (this.selected) this.showDetails();
    if (!this.animation) this.frame(performance.now());
  }

  select(actor, building = null) {
    this.building = building;
    for (const plot of this.plots)
      plot.button.setAttribute("aria-expanded", String(plot === building));
    this.buildingDetail.hidden = !building;
    if (building) {
      const ctx = this.buildingDetail.querySelector("canvas").getContext("2d");
      ctx.clearRect(0, 0, 40, 34);
      FarmAnimals.draw(ctx, building.type, 20, 30, 1, 0);
      this.updateBuilding(building);
    }
    this.selected = actor;
    for (const item of this.actors)
      item.button.setAttribute("aria-pressed", String(item === actor));
    this.detail.hidden = !actor;
    this.hint.parentElement.hidden = !!actor || !!building;
    if (!actor) return;
    const ctx = this.detail.querySelector("canvas").getContext("2d");
    ctx.clearRect(0, 0, 40, 34);
    FarmAnimals.draw(ctx, actor.animal.type, 20, 30, 1, 0);
    this.showDetails();
  }

  showDetails() {
    const game = this.game;
    const { name, type, variant, traits } = this.selected.animal;
    const { good, name: species } = game.farmAnimalDefs[type];
    const stock = game.farmState.storage[good];
    const cap = game.getEffectiveStorageCap(good);
    const rate = game.farmRate(type);
    const feed = game.farmState.feedPlans[type] || "standard";
    const title = this.detail.querySelector("strong");
    if (title.textContent !== name) title.textContent = name;
    GameText.text(this.detail.querySelector(".pasture-species"),
      [species, variant, feed[0].toUpperCase() + feed.slice(1)].filter(Boolean).join(" · "));
    const labels = traits.map(id => game.farmTraitDefs.find(t => t.id === id)?.name).filter(Boolean);
    GameText.text(this.detail.querySelector(".pasture-traits"), labels.join(" · ") || "No traits");
    GameText.text(this.detail.querySelector("b"), good[0].toUpperCase() + good.slice(1) + " " + Math.floor(stock) + "/" + cap);
    GameText.text(this.detail.querySelector(".pasture-stock div"),
      rate ? "Herd · " + (rate * 60).toFixed(1) + "/min" : "Full · paused");
    const progress = this.detail.querySelector("progress");
    progress.max = cap;
    progress.value = stock;
    GameText.attr(progress, "aria-label", "Storage");
  }

  // Production is pooled by species. Rotate the marker among visible herd members.
  produced(type) {
    if (!this.animation) return;
    const herd = this.actors.filter(a => a.animal.type === type);
    if (!herd.length) return;
    const next = herd.reduce((a, b) => a.until <= b.until ? a : b);
    next.until = performance.now() + 5000;
  }

  frame(now) {
    this.animation = requestAnimationFrame(this.frame);
    if (now < this.nextFrame) return;
    this.nextFrame = now + (this.reduced.matches ? 500 : 50);
    const seconds = (now - this.start) / 1000;
    const motion = this.reduced.matches ? 0 : seconds;
    const ctx = this.ctx;
    this.drawSky(seconds, motion);


    if (this.decor.active) {
      this.decor.drawSelection(ctx);
      return;
    }

    for (const plot of this.plots) FarmHabitats.indicators(ctx, plot.x, 120, plot.signals);

    // Independent walking lanes leave space for product bubbles and touch targets.
    const rows = Math.ceil(this.actors.length / 4);
    const perRow = Math.ceil(this.actors.length / (rows || 1));
    this.actors.forEach((actor, i) => {
      const row = Math.floor(i / perRow);
      const columns = Math.min(perRow, this.actors.length - row * perRow);
      const width = 412 / columns;
      const phase = motion * (0.32 + (i % 3) * 0.06) + i * 2.4;
      const x = Math.round(34 + (i % perRow + 0.5) * width + Math.sin(phase) * Math.min(74, width * 0.29));
      const lane = rows === 3 ? 150 + row * 46 : rows === 2 ? 176 + row * 57 : 194;
      const y = Math.round(lane + (rows === 3 ? 1 : 6) * Math.sin(phase * 1.7 + i));
      const facing = Math.cos(phase) < 0 ? -1 : 1;
      const walking = Math.abs(Math.cos(phase)) > 0.18;
      const { button, animal } = actor;
      button.style.left = (x / 4.8) + "%";
      button.style.top = ((y - 12) / 2.7) + "%";
      FarmAnimals.draw(ctx, animal.type, x, y, facing, walking ? motion * 9 : 0);
      if (actor.until > now) {
        // In a packed pasture the top lane sits right below the tappable stalls.
        const beside = rows === 3 && row === 0;
        FarmAnimals.bubble(ctx, animal.type, x + (beside ? 24 : 0),
          y - (beside ? 16 : 36) + Math.sin(motion * 5));
      }
    });
  }

  drawSky(seconds, motion) {
    const ctx = this.ctx;
    const angle = seconds * Math.PI / 180;
    const light = Math.cos(angle);
    const night = Math.max(0, Math.min(1, 0.5 - light * 2));
    const weather = Math.floor(seconds / 75) % 4;
    const design = this.game.farmState.decor;
    const snow = weather === 2 && design.season === 3;
    const rain = weather === 2 && !snow;
    const period = Math.abs(light) < 0.25 ? (Math.sin(angle) > 0 ? "Dusk" : "Dawn") : light > 0 ? "Day" : "Night";
    const label = period + " · " + (snow ? "Snow" : rain ? "Showers" : weather ? "Cloudy" : "Clear");
    if (this.sky.dataset.label !== label) {
      GameText.text(this.sky, label);
      this.sky.dataset.label = label;
    }

    const key = this.levels.join(",") + ":" + this.decor.revision;
    if (key !== this.backgroundKey) {
      const backdrop = this.landscape.getContext("2d");
      const lights = this.lights.getContext("2d");
      lights.clearRect(0, 0, 480, 270);
      FarmLandscape.draw(backdrop, design);
      this.plots.forEach(({ type, x }, i) =>
        FarmHabitats.draw(backdrop, type, x, 120, this.decor.active && this.decor.panel === "house" ? Math.max(this.levels[i], 0) : this.levels[i], lights, design.houses[i]));
      this.decor.draw(backdrop, lights);
      this.backgroundKey = key;
    }
    ctx.drawImage(this.landscape, 0, 0);
    ctx.fillStyle = "rgba(255,118,54," + (0.36 * (1 - Math.abs(light)) ** 4) + ")";
    ctx.fillRect(0, 0, 480, 270);
    ctx.fillStyle = "rgba(17,21,80," + night * 0.59 + ")";
    ctx.fillRect(0, 0, 480, 270);
    if (night) {
      ctx.globalAlpha = night;
      ctx.drawImage(this.lights, 0, 0);
      ctx.fillStyle = "#fffde6";
      for (let i = 0; i < 44; i++) {
        ctx.globalAlpha = night * (0.7 + Math.sin(i + motion * 2) * 0.3);
        ctx.fillRect(i * 83 % 480, i * 19 % 28, 1, 1);
      }
      ctx.globalAlpha = 1;
    }
    const x = Math.round(240 + Math.sin(angle) * 100);
    const y = Math.round(14 + (1 - Math.abs(light)) * 11);
    ctx.fillStyle = light > 0 ? "#ffed89" : "#c0dbff";
    ctx.fillRect(x - 9, y - 5, 18, 10);
    ctx.fillRect(x - 6, y - 8, 12, 16);
    ctx.fillStyle = light > 0 ? "#fffacb" : "#f4ffff";
    ctx.fillRect(x - 6, y - 4, 12, 8);
    ctx.fillRect(x - 4, y - 6, 8, 12);

    for (let i = 0; i < (weather ? 9 : 3); i++) {
      const left = Math.floor((motion * (rain ? 12 : 4) + i * 191 + 100) % 548) - 68;
      const top = 7 + i * 7 % 17;
      ctx.fillStyle = night > 0.5 ? "#576392" : rain ? "#92aecb" : "#edfcff";
      ctx.fillRect(left, top + 6, 55, 4);
      ctx.fillRect(left + 8, top + 3, 37, 5);
      ctx.fillRect(left + 16, top, 19, 4);
    }
    if (snow || design.season === 2 && !rain) {
      ctx.fillStyle = snow ? "#ffffffdb" : "#c95522cb";
      for (let i = 0; i < (snow ? 78 : 12); i++) {
        const y = (i * 43 + motion * (snow ? 18 : 12)) % 270;
        const x = (i * 103 + 480 + 9 * Math.sin(i + y / 16) - y / 3) % 480;
        ctx.fillRect(Math.floor(x), Math.floor(y), snow ? 1 + i % 2 : 3, 2);
      }
    }
    if (rain) {
      ctx.fillStyle = "#293e6938";
      ctx.fillRect(0, 0, 480, 270);
      ctx.fillStyle = "#d1f6ff99";
      for (let i = 0; i < 100; i++) {
        const drop = Math.floor((i * 43 + motion * 120) % 270);
        ctx.fillRect((i * 113 + 480 - (drop >> 2)) % 480, drop, 1, 5);
      }
    }
  }
}
