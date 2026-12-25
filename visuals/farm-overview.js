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
    this.pages = document.getElementById("pasture-pages");
    this.hint = document.getElementById("pasture-hint");
    this.reduced = matchMedia("(prefers-reduced-motion: reduce)");
    this.start = performance.now();
    this.page = 0;
    this.actors = [];
    this.frame = this.frame.bind(this);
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

  stop() {
    cancelAnimationFrame(this.animation);
    this.animation = null;
    this.nextFrame = 0;
    this.page = 0;
    this.selected = null;
    this.actors = [];
  }

  update() {
    const { animals, habitats } = this.game.farmState;
    const types = Object.keys(this.game.farmAnimalDefs);
    // Keep upgraded buildings after prestige, even before repopulation.
    this.levels = types.map(type => habitats[type].level || (animals.some(a => a.type === type) ? 0 : -1));
    const count = Math.ceil(animals.length / 12);
    this.page = Math.max(0, Math.min(this.page, count - 1));
    this.pages.hidden = count < 2;
    this.pages.firstElementChild.disabled = this.page === 0;
    this.pages.lastElementChild.disabled = this.page >= count - 1;
    if (count > 1) GameText.text(this.pages.querySelector("span"), (this.page + 1) + "/" + count);
    GameText.text(this.hint, animals.length ? "Tap an animal for details" : "Buy your first animal in Barn");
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
      this.select(null);
    }
    for (const { animal, button } of this.actors) {
      const species = GameText.t(this.game.farmAnimalDefs[animal.type].name);
      button.setAttribute("aria-label", animal.name + " · " + species);
    }
    if (this.selected) this.showDetails();
    if (!this.animation) this.frame(performance.now());
  }

  select(actor) {
    this.selected = actor;
    for (const item of this.actors)
      item.button.setAttribute("aria-pressed", String(item === actor));
    this.detail.hidden = !actor;
    this.hint.parentElement.hidden = !!actor;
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

    // Independent walking lanes leave space for product bubbles and touch targets.
    const rows = Math.ceil(this.actors.length / 4);
    const perRow = Math.ceil(this.actors.length / rows);
    this.actors.forEach((actor, i) => {
      const row = Math.floor(i / perRow);
      const columns = Math.min(perRow, this.actors.length - row * perRow);
      const width = 412 / columns;
      const phase = motion * (0.32 + (i % 3) * 0.06) + i * 2.4;
      const x = Math.round(34 + (i % perRow + 0.5) * width + Math.sin(phase) * Math.min(74, width * 0.29));
      const y = Math.round(194 + (row - (rows - 1) / 2) * (rows === 2 ? 63 : 48) + (rows === 3 ? 1 : 6) * Math.sin(phase * 1.7 + i));
      const facing = Math.cos(phase) < 0 ? -1 : 1;
      const walking = Math.abs(Math.cos(phase)) > 0.18;
      const { button, animal } = actor;
      button.style.left = (x / 4.8) + "%";
      button.style.top = ((y - 12) / 2.7) + "%";
      FarmAnimals.draw(ctx, animal.type, x, y, facing, walking ? motion * 9 : 0);
      if (actor.until > now)
        FarmAnimals.bubble(ctx, animal.type, x, y - 36 + Math.sin(motion * 5));
    });
  }

  drawSky(seconds, motion) {
    const ctx = this.ctx;
    const angle = seconds * Math.PI / 180;
    const light = Math.cos(angle);
    const night = Math.max(0, Math.min(1, 0.5 - light * 2));
    const weather = Math.floor(seconds / 75) % 4;
    const rain = weather === 2;
    const period = Math.abs(light) < 0.25 ? (Math.sin(angle) > 0 ? "Dusk" : "Dawn") : light > 0 ? "Day" : "Night";
    const label = period + " · " + (rain ? "Showers" : weather ? "Cloudy" : "Clear");
    if (this.sky.dataset.label !== label) {
      GameText.text(this.sky, label);
      this.sky.dataset.label = label;
    }

    const key = this.levels.join(",");
    if (key !== this.backgroundKey) {
      const backdrop = this.landscape.getContext("2d");
      const lights = this.lights.getContext("2d");
      lights.clearRect(0, 0, 480, 270);
      FarmLandscape.draw(backdrop);
      Object.keys(this.game.farmAnimalDefs).forEach((type, i) =>
        FarmHabitats.draw(backdrop, type, 60 + i * 90, 120, this.levels[i], lights));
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
