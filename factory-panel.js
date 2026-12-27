(() => {
  const { jobs, gear, machines, specials } = window.DonutNetwork;
  const F = window.FactoryRules;
  const { modes, milestones } = F;
  const products = ["Alloy", "Cream", "Butter", "Steel", "Parts", "Cell", "Glaze"];
  const modeOptions = Object.entries(modes)
    .map(([id, m]) => `<option value="${id}">${m.label}</option>`)
    .join("");
  const image = (name, size = 36) =>
    `<img alt="" width="${size}" height="${size}" src="img/${name}.webp">`;
  const icons = {
    Cream: "production/cream",
    Alloy: "production/alloy",
    ...Object.fromEntries(products.slice(2).map((k) => [k, "production/" + k.toLowerCase()])),
    milk: "farmCow",
    honey: "farmBees",
    Sugar: "sugar",
    Gold: "gold",
    Diamond: "diamond",
    Copper: "copper",
    Iron: "iron",
  };
  const costs = (cost) =>
    Object.entries(cost)
      .map(([k, q]) => q + " " + F.name(k))
      .join(" + ");
  const clock = (seconds) => {
    const n = Math.ceil(seconds);
    return Math.floor(n / 60) + ":" + String(n % 60).padStart(2, "0");
  };
  class FactoryPanel {
    constructor(ui) {
      this.ui = ui;
      this.game = ui.game;
      this.net = ui.net;
      this.root = document.getElementById("factory-panel");
      this.selected = "Alloy";
      this.index = 0;
      this.mode = "balanced";
      this.root.addEventListener("change", (e) => {
        if (e.target === this.fields.mode) {
          this.mode = e.target.value;
          this.refresh();
        }
        if (e.target === this.fields.autoProduct) this.reserveInputs();
        if (!this.fields.auto.hidden) this.automation();
      });
      this.trigger = this.game.domCache.get("factoryImage");
      // The game's shared keyboard handler activates role="button" controls.
      this.trigger.setAttribute("role", "button");
      this.root.addEventListener("click", (e) => {
        const b = e.target.closest("button");
        if (b) this.click(b, e.detail);
      });
      this.root.addEventListener("keydown", (e) => {
        if (e.key === "Escape") this.close();
        if (e.target === this.fields.press && e.key === "Enter" && e.repeat) e.preventDefault();
      });
    }
    close() {
      this.game.closePanel();
      this.trigger.focus({ preventScroll: true });
    }
    show() {
      if (!this.root.firstElementChild) this.build();
      this.index = Math.max(0, Math.min(this.index, this.net.lineCount - 1));
      if (this.net.factoryCount < F.unlock(this.selected)) this.selected = "Alloy";
      if (this.net.factoryCount < 25) this.mode = "balanced";
      this.fields.mode.value = this.mode;
      this.fields.message.textContent = "";
      this.fields.recipe.open = this.fields.rushBox.open = false;
      this.view("line");
      this.root.scrollTop = 0;
      this.fields.close.focus({ preventScroll: true });
      this.game.footerContainer.scrollTop = 0;
    }
    build() {
      GameText.html(this.root, `
        <header><img data-field="plant" width="46" height="46" alt=""><h2>Factory</h2>
          <nav aria-label="Factory sections"><button data-view="line">Production</button><button data-view="auto">Automation</button><button data-view="machinery">Machinery</button><button data-view="progression">Growth</button></nav>
          <div class="fx-output"><small>Factory output</small><strong data-field="rate"></strong></div><button data-field="close" aria-label="Close Factory">×</button></header>
        <div class="fx-lines" data-field="lines">${[0, 1, 2].map((i) => `<button data-line="${i}"><b>Line 0${i + 1}</b><small data-field="status${i}"></small></button>`).join("")}</div>
        <div class="fx-line" data-field="line">
          <section class="fx-station" aria-label="Current order">
            <div class="fx-job">
              <img alt="" width="50" height="50" data-field="product">
              <div><h4 data-field="job"></h4><p data-field="pace"></p></div>
              <strong data-field="time"></strong>
            </div>
            <progress aria-label="Order progress" max="100" value="0" data-field="progress"></progress>
            <button type="button" class="fx-press" data-field="press" aria-describedby="fx-bonus">
              <span class="fx-floor" aria-hidden="true">
                <span class="fx-piston" data-field="piston"></span>
                <span class="fx-belt"></span>
                <img class="fx-donut" data-field="donut" src="img/donut-128.webp" alt="">
                <span class="fx-gain" data-field="gain"></span>
              </span>
              <span class="fx-grip"><b>Press donut</b><span data-field="yield"></span></span>
            </button>
            <div class="fx-bonus" id="fx-bonus">
              <span data-field="bonus"></span>
              <span data-field="lamps" aria-hidden="true">${"<i></i>".repeat(F.pressLimit)}</span>
              <b data-field="pressCount"></b>
            </div>
            <details data-field="rushBox" class="fx-rush">
              <summary>${image("production/processingBoost", 26)}<span data-field="rushTitle"></span><b data-field="saving"></b></summary>
              <table id="fx-comparison" aria-label="Rush comparison">
                <thead><tr><th></th><th data-field="regularLabel"></th><th data-field="rushLabel"></th></tr></thead>
                <tbody>
                  <tr><th>Factory donuts/s</th><td data-field="normalRate"></td><td data-field="rushRate"></td></tr>
                  <tr><th>Time left</th><td data-field="normalTime"></td><td data-field="rushTime"></td></tr>
                </tbody>
              </table>
              <p data-field="share"></p><p data-field="estimate"></p>
              <button data-field="rush" aria-describedby="fx-comparison">Rush this order</button>
            </details>
            <div class="fx-next" data-field="queue">
              <h3 data-field="waiting"></h3>
              ${[1, 2, 3].map((i) => `<div class="fx-row" data-field="slot${i}"><div><b data-field="next${i}"></b><p data-field="refund${i}"></p></div><button data-cancel="${i}" data-field="${i === 1 ? "cancel" : "cancel" + i}">Cancel</button></div>`).join("")}
            </div>
          </section>
          <section class="fx-recipe">
            <div class="fx-row"><h3>New order</h3><select data-field="mode" aria-label="Production mode">${modeOptions}</select></div>
            <p data-field="modeNote"></p>
            <div class="fx-pick" data-field="picker">${products.map((k) => `<button data-product="${k}" title="${F.name(k)}" aria-label="${F.name(k)}">${image(icons[k], 42)}<span>${k}</span></button>`).join("")}</div>
            <div class="fx-row fx-stock"><b data-field="productName"></b><span data-field="stock"></span></div>
            <div class="fx-row fx-materials"><h3>Inputs</h3><span>Stock / needed</span></div>
            <div class="fx-costs">${Object.keys(icons)
              .filter((k) => !jobs[k] || k === "Cream" || k === "Alloy")
              .map((k) => `<div data-material="${k}">${image(icons[k], 30)}${k}<b data-field="${k}" data-short="short"></b></div>`)
              .join("")}</div>
            <div class="fx-row fx-tools"><button data-field="source"></button><small data-field="warning"></small></div>
            <button data-field="order"></button>
            <details data-field="recipe">
              <summary>Recipe details</summary>
              <p data-field="use"></p>
              <p data-field="value"></p>
              <div class="fx-row"><button data-field="pin"></button><button data-field="visit"></button></div>
            </details>
          </section>
        </div>
        <div class="fx-settings" data-field="auto" hidden>
          <div class="fx-row">${image("production/robot", 48)}<div><h4 data-field="autoTitle"></h4><p data-field="rule"></p></div></div>
          <p data-field="locked">Buy 10 Factories to start automatic production. Set a stock target and protect ingredients while you are away.</p>
          <div data-field="settings">
            <div class="fx-inputs">
              <label>Product<select data-field="autoProduct">${products.map((k) => `<option value="${k}">${F.name(k)}</option>`).join("")}</select></label>
              <label>Target stock<input type="number" min="1" data-field="target"></label>
              <label>Mode<select data-field="autoMode">${modeOptions}</select></label>
            </div>
            <p data-field="autoNote"></p>
            <div class="fx-inputs" data-field="reserves"></div>
            <p>Idle lines retry every 30 production seconds. Highest active reserves and pinned stock stay protected. Queued orders finish before the next automatic order. Rush and festival orders stay manual.</p>
            <div class="fx-actions"><button data-field="enable">Save &amp; enable</button><button data-field="pause">Pause</button><button data-field="smart"></button></div>
          </div>
        </div>
        <div data-field="machinery" hidden>
          <p>Permanent installations · Kept after prestige · Stock / cost</p>
          ${Object.entries(machines)
            .map(
              ([id, m]) =>
                `<div class="fx-row fx-machine">${image(m.icon, 48)}<div><b>${m.name}</b> <small data-field="level-${id}"></small><p data-field="effect-${id}"></p><small data-field="cost-${id}"></small></div><button data-install="${id}">Install</button></div>`,
            )
            .join("")}
        </div>
        <div class="fx-settings" data-field="progression" hidden>
          <div class="fx-row">${image("production/megaFactory", 66)}<div><h4 data-field="stage"></h4><p data-field="nextStage"></p></div></div>
          <div class="fx-stages">${milestones.map(([count, title]) => `<div data-stage="${count}"><b>${count}</b> ${title}</div>`).join("")}</div>
          <h3>Warehouse</h3><div class="fx-warehouse">${products.map((k) => `<div>${image(icons[k], 30)}${F.name(k)} <b data-field="store-${k}"></b></div>`).join("")}</div>
          <p data-field="report"></p>
        </div>
        <div class="fx-foot" data-field="pinned" hidden><b data-field="goal"></b><p data-field="detail"></p></div>
        <div data-field="message" role="status"></div>`);
      this.fields = Object.fromEntries(
        [...this.root.querySelectorAll("[data-field]")].map((el) => [el.dataset.field, el]),
      );
    }
    view(name) {
      for (const tab of ["line", "machinery", "auto", "progression"])
        this.fields[tab].hidden = tab !== name;
      this.fields.message.textContent = "";
      this.root.scrollTop = 0;
      if (name === "auto") this.loadRule();
      for (const b of this.root.querySelectorAll("[data-view]"))
        b.setAttribute("aria-pressed", b.dataset.view === name);
      this.refresh();
    }
    click(b, clicks) {
      const f = this.fields,
        d = b.dataset;
      if (b === f.close) return this.close();
      if (d.view) return this.view(d.view);
      if (d.line !== undefined) {
        this.index = Number(d.line);
        if (!f.auto.hidden) this.loadRule();
        f.message.textContent = "";
        return this.refresh();
      }
      if (d.product || (b === f.source && jobs[this.source])) {
        this.selected = d.product || this.source;
        f.message.textContent = "";
        return this.refresh();
      }
      if (b === f.press) {
        if (f.line.hidden || this.root.classList.contains("hidden") || !this.net.owns("factory"))
          return;
        const gain = this.ui.act("press", this.current, clicks, f.message);
        if (gain !== undefined) this.strike(gain);
        return;
      }
      if (b === f.visit)
        return this.visit === "machinery" ? this.view("machinery") : this.ui.open(this.visit);
      if (b === f.source) {
        this.ui.act("source", this.source, clicks, f.message);
        return;
      }
      const act = (action, key) => {
        this.ui.act(action, key, clicks, f.message);
        // Keep keyboard navigation inside the panel when an action disables its button.
        if (b.disabled || b.closest("[hidden]"))
          this.root.querySelector('nav [aria-pressed="true"]').focus({ preventScroll: true });
      };
      if (d.install) act("install", d.install);
      if (b === f.pin) act("pin", this.selected);
      if (b === f.enable) {
        const keep = Object.fromEntries(
          [...f.reserves.querySelectorAll("input")].map((el) => [el.name, el.valueAsNumber]),
        );
        act("automate", {
          line: this.index,
          rule: {
            product: f.autoProduct.value,
            target: f.target.valueAsNumber,
            mode: f.autoMode.value,
            keep,
            enabled: true,
          },
        });
      }
      if (b === f.pause)
        act("automate", {
          line: this.index,
          rule: { ...this.net.state.lines[this.index].rule, enabled: false },
        });
      if (b === f.smart) act("smart");
      if (b === f.order)
        act("order", { product: this.selected, line: this.index, mode: this.mode });
      if (b === f.rush) act("rush", this.current);
      if (d.cancel)
        act("cancelWaiting", { line: this.index, job: this.waiting[Number(d.cancel) - 1] });
    }
    strike(value) {
      const f = this.fields;
      if (this.game.reducedMotion.matches || document.getElementById("fx-motion").checked ||
          !document.getElementById("fx-enabled").checked) return;
      this.text("gain", "+" + this.clickAmount(value));
      // Reuse the same three elements even on sustained or keyboard input.
      for (const el of [f.piston, f.donut, f.gain])
        for (const animation of el.getAnimations()) animation.cancel();
      f.piston.animate({ translate: ["0 0", "0 64%", "0 0"] }, 210);
      f.donut.animate({ scale: ["1", "1", "1.18 .65", "1", "1"] }, 210);
      f.gain.animate({ translate: ["0 14px", "0 -18px"], opacity: [1, 1, 0] }, 600);
    }
    text(key, value) {
      const el = this.fields[key];
      GameText.text(el, value);
    }
    refresh() {
      const n = this.net;
      const owned = n.owns("factory");
      if (this.owned !== owned) {
        this.owned = owned;
        this.trigger.tabIndex = owned ? 0 : -1;
        GameText.attr(this.trigger, "aria-label", owned ? "Open Factory" : "Buy Factory");
      }
      const mega = n.factoryCount >= 100;
      if (mega !== this.mega) {
        this.mega = mega;
        this.trigger.src = mega ? "img/production/megaFactory.webp" : "img/factory.webp";
      }
      if (!owned || !this.fields || this.root.classList.contains("hidden")) return;
      const s = n.state,
        f = this.fields,
        g = this.game;
      const building = g.getProductionBreakdown().buildings.factory;
      this.text("rate", g.formatNumber(building.effectiveCPS, "perSecond") + " donuts/s");
      const stage = mega
        ? "production/megaFactory"
        : n.factoryCount >= 30
          ? "production/industryFestival"
          : "factory";
      if (f.plant.dataset.stage !== stage) {
        f.plant.dataset.stage = stage;
        f.plant.src = "img/" + stage + ".webp";
      }
      f.lines.toggleAttribute("hidden", n.lineCount < 2 || (f.line.hidden && f.auto.hidden));
      if (!f.lines.hidden)
        for (const b of f.lines.children) {
          const i = Number(b.dataset.line);
          b.toggleAttribute("hidden", i >= n.lineCount);
          if (b.hidden) continue;
          const pressed = String(i === this.index);
          if (b.getAttribute("aria-pressed") !== pressed) b.setAttribute("aria-pressed", pressed);
          const l = s.lines[i],
            job = l.queue[0];
          this.text(
            "status" + i,
            (l.rule?.enabled ? "Auto · " : "") +
              (job ? F.name(job.product) + " " + clock(n.duration(job)) : n.lineStatus(i)),
          );
        }
      if (!f.line.hidden) {
        this.line(building);
        this.order();
      } else if (!f.machinery.hidden) this.machinery();
      else if (!f.auto.hidden) this.automation();
      else this.growth();
      this.goal();
    }
    loadRule() {
      const f = this.fields,
        r = this.net.state.lines[this.index].rule;
      f.autoProduct.value = r?.product || this.selected;
      f.autoMode.value = r?.mode || this.mode;
      f.target.value = r?.target || Math.min(10, this.net.autoLimit);
      this.reserveInputs();
    }
    reserveInputs() {
      const f = this.fields,
        r = this.net.state.lines[this.index].rule;
      GameText.html(f.reserves, Object.keys(jobs[f.autoProduct.value].cost)
        .map(
          (k) =>
            `<label>Keep ${k}<input type="number" min="0" max="10000" name="${k}" value="${r?.keep[k] ?? 0}"></label>`,
        )
        .join(""));
    }
    automation() {
      const n = this.net,
        f = this.fields,
        r = n.state.lines[this.index].rule;
      this.text(
        "autoTitle",
        "Line 0" + (this.index + 1) + " · " + (r?.enabled ? "Automatic" : "Manual"),
      );
      this.text(
        "rule",
        r
          ? (r.enabled ? "Target" : "Paused") +
              " · " +
              F.name(r.product) +
              " " +
              n.stock(r.product) +
              "/" +
              r.target +
              " · " +
              modes[r.mode].label +
              " · " +
              n.lineStatus(this.index)
          : "No saved rule",
      );
      f.locked.toggleAttribute("hidden", n.factoryCount >= 10);
      f.settings.toggleAttribute("hidden", !f.locked.hidden);
      if (f.target.max !== String(n.autoLimit)) f.target.max = n.autoLimit;
      for (const option of f.autoProduct.options)
        this.ui.disable(option, n.factoryCount < F.unlock(option.value));
      for (const option of f.autoMode.options)
        this.ui.disable(option, n.factoryCount < 25 && option.value !== "balanced");
      const mode = modes[f.autoMode.value];
      if (f.target.min !== String(mode.units)) f.target.min = mode.units;
      this.text(
        "autoNote",
        "Target " +
          mode.units +
          "–" +
          n.autoLimit +
          " · " +
          mode.description +
          " · " +
          costs(F.inputCost(f.autoProduct.value, f.autoMode.value)) +
          (mode.units > 1 ? " · Full batches only" : ""),
      );
      this.ui.disable(
        f.enable,
        n.factoryCount < F.unlock(f.autoProduct.value) ||
          (f.autoMode.value !== "balanced" && n.factoryCount < 25),
      );
      this.ui.disable(f.pause, !r?.enabled);
      this.ui.disable(f.smart, n.factoryCount < 75);
      this.text(
        "smart",
        n.factoryCount < 75
          ? "Smart priority at 75"
          : n.state.smart
            ? "Priority · Lowest fill first"
            : "Priority · Line order",
      );
    }
    machinery() {
      const n = this.net;
      for (const b of this.root.querySelectorAll("[data-install]")) {
        const id = b.dataset.install,
          m = machines[id],
          level = n.state.machines[id],
          max = level === m.max;
        const cost = Object.entries(F.upgradeCost(id, level));
        this.text("level-" + id, "Lv " + level + "/" + m.max);
        this.text("effect-" + id, (max ? "" : "Next · ") + m.effect(max ? level : level + 1));
        this.text(
          "cost-" + id,
          max ? "" : cost.map(([k, q]) => F.name(k) + " " + n.stock(k) + "/" + q).join(" · "),
        );
        this.ui.disable(b, max || cost.some(([k, q]) => n.stock(k) < q));
        const label = max ? "Max" : level ? "Upgrade" : "Install";
        GameText.text(b, label);
      }
    }
    growth() {
      const n = this.net,
        count = n.factoryCount,
        next = milestones.find(([q]) => q > count);
      this.text("stage", count + " " + (count === 1 ? "Factory" : "Factories"));
      this.text(
        "nextStage",
        next ? next[0] - count + " more for " + next[1] : "Mega Factory · all milestones reached",
      );
      for (const el of this.root.querySelectorAll("[data-stage]:not(img)"))
        el.classList.toggle("reached", Number(el.dataset.stage) <= count);
      for (const k of products) this.text("store-" + k, n.stock(k) + "/" + n.capacity);
      this.text("report", n.lastFactoryReport || "Your next offline report will appear here.");
    }
    goal() {
      const { pin } = this.net.state;
      const goal =
        gear[pin] ||
        jobs[pin] ||
        (["cream", "butter", "royal"].includes(pin) ? specials[pin] : null);
      this.fields.pinned.toggleAttribute("hidden", !goal);
      if (!goal) return;
      this.text("goal", "Pinned · " + (goal.name || pin));
      const items = Object.entries(goal.cost).map(([k, q]) => {
        const ordered = F.scheduled(this.net.state, k);
        return (
          k +
          " " +
          Math.floor(this.net.stock(k)) +
          "/" +
          q +
          (ordered ? " (+" + ordered + " ordered)" : "")
        );
      });
      this.text("detail", items.join(" · "));
    }
    line(building) {
      const n = this.net,
        s = n.state,
        f = this.fields;
      const { queue, rule } = s.lines[this.index];
      const [job] = queue;
      if (this.current !== job) {
        f.message.textContent = "";
        f.rushBox.open = false;
      }
      this.current = job;
      this.waiting = queue.slice(1);
      const time = job ? n.duration(job) : 0;
      const artwork = job ? icons[job.product] : "production/robot";
      if (f.product.dataset.artwork !== artwork) {
        f.product.dataset.artwork = artwork;
        f.product.src = "img/" + artwork + ".webp";
      }
      this.text("job", job ? F.name(job.product) + " ×" + modes[job.mode].units : "Line idle");
      const pace = [
        job?.rush ? "Rush" : job ? modes[job.mode].label : "",
        s.power === "processing" ? "Powered" : "",
        job?.festival ? "Festival" : "",
      ]
        .filter(Boolean)
        .join(" · ");
      this.text("pace", job ? pace : rule?.enabled
        ? "Auto · " + n.lineStatus(this.index)
        : "Pick a product to get started");
      this.text("time", job ? clock(time) : "");
      f.progress.toggleAttribute("hidden", !job?.total);
      const pct = job?.total ? Math.floor(100 * (1 - job.left / job.total)) : 0;
      if (f.progress.value !== pct) f.progress.value = pct;
      this.pressDisplay(job);
      f.rushBox.toggleAttribute("hidden", !job);
      if (job) this.rushPreview(job, building);
      this.queueDisplay(queue);
    }
    clickAmount(value) {
      return value < 1000 ? GameText.formats.short.format(value) : this.game.formatNumber(value);
    }
    pressDisplay(job) {
      const f = this.fields;
      const hits = job?.presses || 0;
      const value = this.game.calculateClickValue();
      this.text("yield", "+" + this.clickAmount(value) + (value === 1 ? " donut" : " donuts"));
      let bonus = "";
      if (!job) bonus = GameText.message("First {0} presses boost each order.", F.pressLimit);
      else if (job.total) bonus = hits === F.pressLimit
        ? "Order boost complete"
        : GameText.message("+{0}% progress per press", F.pressFraction * 100);
      this.text("bonus", bonus);
      f.lamps.toggleAttribute("hidden", !job?.total);
      for (let i = 0; i < F.pressLimit; i++) f.lamps.children[i].classList.toggle("lit", i < hits);
      this.text("pressCount", job?.total ? hits + "/" + F.pressLimit : "");
    }
    queueDisplay(queue) {
      const n = this.net, f = this.fields;
      f.queue.toggleAttribute("hidden", !this.waiting.length);
      this.text("waiting", "Queue · " + this.waiting.length + "/" + (n.queueLimit - 1));
      for (const i of [1, 2, 3]) {
        const next = queue[i];
        f["slot" + i].toggleAttribute("hidden", !next);
        if (!next) continue;
        this.text(
          "next" + i,
          F.name(next.product) +
            " ×" +
            modes[next.mode].units +
            (next.festival ? " · Festival" : ""),
        );
        const cost = F.inputCost(next.product, next.mode);
        const full = Object.entries(cost).some(([k, q]) => n.stock(k) + q > n.room(k));
        this.text("refund" + i, (full ? "Make room for " : "Cancel returns ") + costs(cost));
        this.ui.disable(f[i === 1 ? "cancel" : "cancel" + i], full);
      }
    }
    rushPreview(job, building) {
      const n = this.net;
      const normal = n.duration(job, undefined, false);
      const fast = n.duration(job, undefined, true);
      const base = building.effectiveCPS / n.rushedOutputShare(building.count);
      const other = n.rushCount - Number(!!job.rush);
      const full = base * n.rushedOutputShare(building.count, other);
      const reduced = base * n.rushedOutputShare(building.count, other + 1);
      const rate = (value) => this.game.formatNumber(value, "perSecond");
      this.text("regularLabel", job.rush ? "Normal" : "Now");
      this.text("rushLabel", job.rush ? "Rush active" : "With Rush");
      this.text("normalRate", rate(full));
      this.text("rushRate", rate(reduced));
      this.text("normalTime", clock(normal));
      this.text("rushTime", clock(fast));
      this.text("rushTitle", job.rush ? "Rush active" : "Rush options");
      this.text("saving", normal >= 3 ? "−" + clock(Math.round(normal - fast)) : "");
      this.fields.rush.toggleAttribute("hidden", !!job.rush);
      this.ui.disable(this.fields.rush, normal < 3);
      const loss = (base / building.count) * n.rushShare;
      this.text(
        "share",
        "Uses " + Math.round(n.rushShare * 100) + "% of one Factory · −" + rate(loss) + " donuts/s",
      );
      this.text(
        "estimate",
        job.rush
          ? "This Rush ends when the order finishes."
          : "Est. " + this.game.formatNumber(loss * fast) + " fewer donuts this order.",
      );
    }
    order() {
      const n = this.net,
        g = this.game,
        f = this.fields,
        s = n.state,
        k = this.selected;
      const cost = F.inputCost(k, this.mode);
      f.mode.toggleAttribute("hidden", n.factoryCount < 25);
      this.text("modeNote", f.mode.hidden ? "" : modes[this.mode].description);
      this.text("productName", F.name(k) + " ×" + modes[this.mode].units);
      this.text("use", jobs[k].use);
      this.visit =
        {
          Alloy: "workshop",
          Cream: "specials",
          Glaze: "specials",
          Butter: "specials",
          Parts: "dispatch",
        }[k] || "machinery";
      this.text("visit", this.visit[0].toUpperCase() + this.visit.slice(1));
      f.picker.classList.toggle("expanded", n.factoryCount >= F.unlock(products[2]));
      for (const b of f.picker.children) {
        b.toggleAttribute("hidden", n.factoryCount < F.unlock(b.dataset.product));
        const pressed = String(b.dataset.product === k);
        if (b.getAttribute("aria-pressed") !== pressed) b.setAttribute("aria-pressed", pressed);
      }
      for (const row of this.root.querySelectorAll("[data-material]")) {
        const key = row.dataset.material;
        row.toggleAttribute("hidden", !cost[key]);
        row.classList.toggle("short", Boolean(cost[key] && n.stock(key) < cost[key]));
        if (cost[key]) this.text(key, Math.floor(n.stock(key) * 100) / 100 + " / " + cost[key]);
      }
      const missing = Object.keys(cost).find((key) => n.stock(key) < cost[key]);
      if (jobs[missing]) {
        this.source = missing;
        this.text("source", GameText.message("Select {0}", GameText.t(F.name(missing))));
        this.ui.disable(f.source, false);
      } else {
        this.source = missing === "Sugar" ? "baker" : cost.milk || cost.honey ? "farm" : "mine";
        const owned = n.owns(this.source);
        this.text("source", (owned ? "Visit " : "Buy ") + g.items[this.source].name);
        this.ui.disable(f.source, !owned);
      }
      const raw = Object.entries(cost).filter(([key]) => !jobs[key] && key !== "Sugar");
      const value = raw.reduce(
        (sum, [key, q]) =>
          sum +
          q *
            (["milk", "honey"].includes(key)
              ? g.getSellPrice(key)
              : g.oreTypes.find((o) => o.type === key).price),
        0,
      );
      this.text(
        "value",
        (raw.length === Object.keys(cost).length ? "Sale value ~" : "Raw inputs ~") +
          g.formatNumber(value) +
          " donuts",
      );
      const duration = n.work(k, this.mode) / n.speed;
      this.text("stock", n.stock(k) + "/" + n.capacity + " stored · " + clock(duration));
      const block = n.blocked(k, this.index, this.mode);
      this.ui.disable(f.order, !!block);
      this.text(
        "order",
        block || GameText.message(s.lines[this.index].queue.length ? "Queue {0}" : "Make {0}",
          GameText.t(k)) + " · " + GameText.message("Ready in {0}", clock(n.queueTime(this.index) + duration)),
      );
      this.text("pin", s.pin === k ? "Unpin" : s.pin ? "Replace goal" : "Pin goal");
      const warnings = [];
      if (s.event?.route === "industry") warnings.push("Festival " + clock(s.event.left));
      for (const [key, q] of Object.entries(cost)) {
        if (n.stock(key) >= q && n.stock(key) - q < n.reserved(key, k))
          warnings.push("Uses reserved " + F.name(key));
      }
      this.text("warning", warnings.join(" · ") || (block ? "" : "Inputs paid now"));
    }
  }
  window.FactoryPanel = FactoryPanel;
})();
