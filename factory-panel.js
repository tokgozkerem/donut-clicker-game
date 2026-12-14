(() => {
  const { jobs, gear, machines, specials } = window.DonutNetwork;
  const image = (name, size = 36) =>
    `<img alt="" width="${size}" height="${size}" src="img/${name}.webp">`;
  const icons = {
    Cream: "production/cream",
    Alloy: "production/alloy",
    milk: "farmCow",
    Copper: "copper",
    Iron: "iron",
  };
  const costs = (cost) =>
    Object.entries(cost)
      .map(([k, q]) => q + " " + k)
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
      this.trigger = this.game.domCache.get("factoryImage");
      this.trigger.setAttribute("role", "button");

      this.trigger.addEventListener("keydown", (e) => {
        if (this.net.owns("factory") && ["Enter", " "].includes(e.key)) {
          e.preventDefault();
          this.trigger.click();
        }
      });
      this.root.addEventListener("click", (e) => {
        const b = e.target.closest("button");
        if (b) this.click(b, e.detail);
      });
      this.root.addEventListener("keydown", (e) => {
        if (e.key === "Escape") this.close();
      });
    }
    close() {
      this.game.closePanel();
      this.trigger.focus({ preventScroll: true });
    }
    show() {
      if (!this.root.firstElementChild) this.build();
      this.fields.message.textContent = "";
      this.view("line");
      this.root.scrollTop = 0;
      this.fields.close.focus({ preventScroll: true });
      this.game.footerContainer.scrollTop = 0;
    }
    build() {
      this.root.innerHTML = `
        <header>${image("factory", 50)}<h2>Factory</h2>
          <nav aria-label="Factory sections"><button data-view="line">Production</button><button data-view="machinery">Machinery</button></nav>
          <strong data-field="rate"></strong><button data-field="close" aria-label="Close Factory">×</button></header>
        <div data-field="line" class="fx-line">
          <section>
            <h3>On the line</h3>
            <div class="fx-row fx-job"><img alt="" width="58" height="58" data-field="product"><div><h4 data-field="job"></h4><p data-field="pace"></p></div><strong data-field="time"></strong></div>
            <progress aria-label="Order progress" max="100" data-field="progress"></progress>
            <div class="fx-row">${image("production/processingBoost", 42)}<div><b>Rush this order</b><p data-field="share"></p></div><button data-field="rush"></button></div>
            <p class="fx-estimate" data-field="estimate"></p>
            <div class="fx-row fx-next"><div><b data-field="waiting"></b><p data-field="refund"></p></div><button data-field="cancel">Cancel</button></div>
          </section>
          <section>
            <h3>New order</h3>
            <div class="fx-pick">${["Alloy", "Cream"].map((k) => `<button data-product="${k}">${image(icons[k])} ${k}</button>`).join("")}</div>
            <div class="fx-row"><button data-field="source"></button><span>Stock / needed</span></div>
            ${Object.keys(icons)
              .filter((k) => !jobs[k])
              .map(
                (k) =>
                  `<div class="fx-row" data-material="${k}">${image(icons[k], 28)}${k}<b data-field="${k}"></b></div>`,
              )
              .join("")}
            <p data-field="value"></p><p data-field="stock"></p>
            <button data-field="order"></button>
            <div class="fx-row"><button data-field="pin"></button><small data-field="warning"></small></div>
          </section>
        </div>
        <div data-field="machinery" hidden>
          <p>Permanent installations · Kept after prestige · Stock / cost</p>
          ${Object.entries(machines)
            .map(
              ([id, m], i) =>
                `<div class="fx-row fx-machine">${image("factoryUpgrade-" + (i + 1), 52)}<div><b>${m.name}</b><p>${m.effect}</p><small data-field="cost-${id}"></small></div><button data-install="${id}">Install</button></div>`,
            )
            .join("")}
        </div>
        <div class="fx-foot"><div><b data-field="goal"></b><p data-field="detail"></p></div><button data-field="visit"></button></div>
        <div data-field="message" role="status"></div>`;
      this.fields = Object.fromEntries(
        [...this.root.querySelectorAll("[data-field]")].map((el) => [el.dataset.field, el]),
      );
    }
    view(name) {
      this.fields.line.hidden = name !== "line";
      this.fields.machinery.hidden = name !== "machinery";
      for (const b of this.root.querySelectorAll("[data-view]"))
        b.setAttribute("aria-pressed", b.dataset.view === name);
      this.refresh();
    }
    click(b, clicks) {
      const f = this.fields,
        d = b.dataset;
      if (b === f.close) return this.close();
      if (d.view) return this.view(d.view);
      if (d.product) {
        this.selected = d.product;
        f.message.textContent = "";
        return this.refresh();
      }
      if (b === f.visit) return this.ui.open(this.destination);
      if (b === f.source) {
        this.ui.act("source", this.selected === "Cream" ? "farm" : "mine", clicks, f.message);
        return;
      }
      const act = (action, key) => this.ui.act(action, key, clicks, f.message);
      if (d.install) act("install", d.install);
      if (b === f.pin) act("pin", this.selected);
      if (b === f.order) act("order", this.selected);
      if (b === f.rush) act("rush", this.current);
      if (b === f.cancel) act("cancelWaiting", this.waiting);
    }
    text(key, value) {
      const el = this.fields[key];
      if (el.textContent !== value) el.textContent = value;
    }
    refresh() {
      const n = this.net;
      const owned = n.owns("factory");
      if (this.owned !== owned) {
        this.owned = owned;
        this.trigger.tabIndex = owned ? 0 : -1;
        this.trigger.setAttribute("aria-label", owned ? "Open Factory" : "Buy Factory");
      }
      if (!owned || !this.fields || this.root.classList.contains("hidden")) return;
      const s = n.state,
        f = this.fields,
        g = this.game;
      const building = g.getProductionBreakdown().buildings.factory;
      this.text("rate", g.formatNumber(building.effectiveCPS, "perSecond") + " /s");
      if (!f.line.hidden) {
        this.line(building);
        this.order();
      } else {
        for (const b of this.root.querySelectorAll("[data-install]")) {
          const id = b.dataset.install,
            installed = s.machines.includes(id),
            cost = Object.entries(machines[id].cost);
          this.text(
            "cost-" + id,
            installed ? "" : cost.map(([k, q]) => k + " " + n.stock(k) + "/" + q).join(" · "),
          );
          this.ui.disable(b, installed || cost.some(([k, q]) => n.stock(k) < q));
          const label = installed ? "Installed" : "Install";
          if (b.textContent !== label) b.textContent = label;
        }
      }
      this.goal();
    }
    goal() {
      const { pin, queue } = this.net.state;
      const goal = gear[pin] || jobs[pin] || (pin === "cream" ? specials.cream : null);
      const alloy = goal ? Boolean(gear[pin] || pin === "Alloy") : this.selected === "Alloy";
      this.destination = alloy ? "workshop" : "specials";
      this.text("visit", alloy ? "Workshop" : "Specials");
      if (!goal) {
        this.text("goal", alloy ? "Alloy · Workshop" : "Cream · Baker");
        this.text(
          "detail",
          alloy
            ? "Forge permanent equipment from Alloy."
            : "Use Cream for Cream Batch or a festival.",
        );
        return;
      }
      this.text("goal", "Pinned · " + (goal.name || pin));
      const items = Object.entries(goal.cost).map(([k, q]) => {
        const ordered = queue.filter((j) => j.product === k).length;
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
      const [job, next] = s.queue;
      if (this.current !== job) f.message.textContent = "";
      this.current = job;
      this.waiting = next;
      const time = job ? n.duration(job) : 0;
      f.product.hidden = !job;
      if (job && f.product.dataset.product !== job.product) {
        f.product.dataset.product = job.product;
        f.product.src = "img/" + icons[job.product] + ".webp";
      }
      this.text("job", job?.product || "Line idle");
      const pace = [
        job?.rush ? "Rush" : "Standard",
        s.power === "processing" ? "Powered" : "",
        job?.festival ? "Festival" : "",
      ]
        .filter(Boolean)
        .join(" · ");
      this.text("pace", job ? pace : "Choose an order");
      this.text("time", job ? clock(time) : "");
      f.progress.hidden = Boolean(job && !job.total);
      const pct = job?.total ? Math.floor(100 * (1 - job.left / job.total)) : 0;
      if (f.progress.value !== pct) f.progress.value = pct;
      const fast = job ? n.duration(job, undefined, true) : 0;
      this.text("share", Math.round(n.rushShare * 100) + "% of one Factory’s output");
      this.text(
        "rush",
        job?.rush ? "Active" : time >= 3 ? "Save " + Math.round(time - fast) + "s" : "Rush",
      );
      this.ui.disable(f.rush, !job || job.rush === true || time < 3);
      this.text(
        "estimate",
        !job
          ? "Process 50% faster in exchange for donut output."
          : job.rush
            ? "Normal output resumes after this order."
            : "Finish in " +
              clock(fast) +
              " · Est. " +
              this.game.formatNumber(building.perUnit * n.rushShare * fast) +
              " fewer donuts",
      );
      this.text(
        "waiting",
        next ? "Next · " + next.product + (next.festival ? " · Festival" : "") : "Next in line",
      );
      const cost = next && jobs[next.product].cost;
      const full = next && Object.entries(cost).some(([k, q]) => n.stock(k) + q > n.room(k));
      this.text(
        "refund",
        next ? (full ? "Make room for " : "Cancel returns ") + costs(cost) : "Empty slot",
      );
      f.cancel.hidden = !next;
      this.ui.disable(f.cancel, Boolean(full));
    }
    order() {
      const n = this.net,
        g = this.game,
        f = this.fields,
        s = n.state,
        k = this.selected;
      const cost = jobs[k].cost;
      for (const b of this.root.querySelectorAll("[data-product]")) {
        const pressed = String(b.dataset.product === k);
        if (b.getAttribute("aria-pressed") !== pressed) b.setAttribute("aria-pressed", pressed);
      }
      for (const row of this.root.querySelectorAll("[data-material]")) {
        const key = row.dataset.material;
        if (row.hidden !== !cost[key]) row.hidden = !cost[key];
        if (cost[key]) this.text(key, Math.floor(n.stock(key) * 100) / 100 + " / " + cost[key]);
      }
      const source = k === "Cream" ? "farm" : "mine";
      this.text("source", (n.owns(source) ? "Visit " : "Buy ") + g.items[source].name);
      this.ui.disable(f.source, !n.owns(source));
      const value = Object.entries(cost).reduce(
        (sum, [key, q]) =>
          sum +
          q * (key === "milk" ? g.getSellPrice(key) : g.oreTypes.find((o) => o.type === key).price),
        0,
      );
      this.text("value", "Inputs worth ~" + g.formatNumber(value) + " donuts at sale");
      const duration = n.work(k) / n.speed;
      this.text(
        "stock",
        k + " " + n.stock(k) + "/" + n.capacity + " stored · " + clock(duration) + " processing",
      );
      const block =
        s.queue.length >= 2
          ? "Queue full"
          : n.stock(k) >= n.room(k)
            ? "Storage full"
            : Object.entries(cost).some(([key, q]) => n.stock(key) < q)
              ? "Missing materials"
              : "";
      this.ui.disable(f.order, !!block);
      this.text(
        "order",
        block ||
          (s.queue.length ? "Queue " : "Make ") +
            k +
            " · ready in " +
            clock(n.queueTime + duration),
      );
      this.text("pin", s.pin === k ? "Unpin" : s.pin ? "Replace goal" : "Pin goal");
      const warnings = [];
      if (s.event?.route === "industry") warnings.push("Festival " + clock(s.event.left));
      if (
        cost.milk &&
        s.pin !== k &&
        n.stock("milk") >= cost.milk &&
        n.stock("milk") - cost.milk < n.reserved("milk")
      )
        warnings.push("Uses reserved milk");
      this.text("warning", warnings.join(" · ") || "Inputs paid now");
    }
  }
  window.FactoryPanel = FactoryPanel;
})();
