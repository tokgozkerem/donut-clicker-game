(() => {
  const { specials, jobs, gear, routes, goods, ingredients, types, cap } = window.DonutNetwork;
  const tabs = {
    specials: ["Specials", "baker"],
    factory: ["Factory", "factory"],
    workshop: ["Workshop", "mine"],
    dispatch: ["Dispatch", "logisticCenter"],
    power: ["Power", "powerPlant"],
    portal: ["Portal", "portal"],
  };
  const images = {
    egg: "eggGlaze",
    milk: "milkGlaze",
    honey: "honeyRush",
    cream: "creamBatch",
    Cream: "cream",
    Alloy: "alloy",
    roller: "precisionRoller",
    storage: "coldStorage",
    scanner: "dispatchScanner",
    bakery: "bakeryFestival",
    industry: "industryFestival",
  };
  const icon = (file) => `<img src="img/production/${file}.webp" width="44" height="44" alt="">`;
  const ruleHeading = (mode, priority) =>
    (mode === "off" ? "" : icon(mode === "sell" ? "autoSell" : "delivery")) +
    "Priority " +
    priority;
  const time = (value) => {
    const n = Math.max(0, Math.ceil(value));
    return Math.floor(n / 60) + ":" + String(n % 60).padStart(2, "0");
  };
  const quantity = (n) => Math.floor(n * 100) / 100;
  const name = (key) => specials[key]?.name || gear[key]?.name || key;
  const button = (action, label, key = "", cls = "") =>
    `<button type="button" class="${cls}" data-action="${action}" data-key="${key}">${label}</button>`;
  const options = (keys, current, label = (k) => k) =>
    keys
      .map((k) => `<option value="${k}" ${current === k ? "selected" : ""}>${label(k)}</option>`)
      .join("");
  const text = (node, value) => {
    if (node.textContent !== value) node.textContent = value;
  };

  class ProductionPanel {
    constructor(game) {
      this.game = game;
      this.net = game.network;
      this.dialog = document.getElementById("production-panel");
      this.nav = this.dialog.querySelector("nav");
      this.body = this.dialog.querySelector(".production-body");
      this.status = this.dialog.querySelector("footer");
      this.launch = document.getElementById("network-open");
      this.launch.onclick = () => {
        if (this.net.pinnedContract) {
          this.game.openPanel("farm");
          document.querySelector('.farm-tab[data-tab="contracts"]').click();
          return;
        }
        this.open(
          this.goalTab() ||
            (this.state.event || this.state.refund
              ? "portal"
              : this.state.active
                ? "specials"
                : this.state.queue.length
                  ? "factory"
                  : this.tab),
        );
      };
      this.dialog.onclick = (e) => {
        const b = e.target.closest("button");
        if (b) this.act(b.dataset.action, b.dataset.key, e.detail);
      };
      this.dialog.onchange = (e) => {
        if (e.target.name === "mode") {
          const heading = e.target.closest(".pn-rule").querySelector("h3");
          heading.innerHTML = ruleHeading(e.target.value, heading.dataset.priority);
        }
        if (this.tab === "specials") {
          this.selectedTarget = this.value("target");
          this.selectedIngredient = this.value("ingredient");
        }
        this.update();
      };
      document.querySelectorAll("[data-production]").forEach((b) => {
        b.onclick = () => this.open(b.dataset.production);
      });
      // Open the related tool without buying a building or changing bulk mode.
      for (const [tab, [label, key]] of Object.entries(tabs)) {
        if (["baker", "mine"].includes(key)) continue;
        const img = game.domCache.get(key + "Image");
        img.addEventListener("click", (e) => {
          if (!this.net.owns(key)) return;
          e.stopPropagation();
          this.open(tab);
        });
        img.title = "Open " + label + " after purchase";
      }
      this.refresh();
    }

    get state() {
      return this.net.state;
    }
    get targets() {
      return Object.keys(this.game.items).filter((k) => k !== "cursor" && this.net.owns(k));
    }
    goalTab() {
      const pin = this.state.pin;
      return !pin ? null : specials[pin] ? "specials" : gear[pin] ? "workshop" : "factory";
    }
    unlocked(tab) {
      return this.net.owns(tabs[tab][1]) && (tab !== "specials" || this.net.owns("farm"));
    }
    statusLabel() {
      const s = this.state;
      if (s.pin) return this.goalLabel(s.pin);
      if (s.event) return "Festival " + time(s.event.left);
      if (s.active) return name(s.active.id) + " " + time(s.active.left);
      if (s.queue.length) return s.queue[0].product + " " + time(s.queue[0].left / this.net.speed);
      if (s.refund) return "Claim deposit";
      return s.extension ? "+60s ready" : "";
    }
    refresh() {
      const visible =
        Boolean(this.net.pinnedContract) || Object.keys(tabs).some((t) => this.unlocked(t));
      if (this.launch.hidden !== !visible) this.launch.hidden = !visible;
      if (!visible) return;
      const info = this.statusLabel();
      text(this.launch, info ? "Production · " + info : "Production");
      if (this.dialog.open) this.update();
    }
    goalLabel(id) {
      const contract = this.net.pinnedContract;
      const cost = contract?.requirements || this.cost(id);
      const need = Object.entries(cost).find(([k, n]) => this.net.stock(k) < n);
      return (
        (contract ? "Contract" : name(id)) +
        (need
          ? " · " + need[0] + " " + Math.floor(this.net.stock(need[0])) + "/" + need[1]
          : " · Ready")
      );
    }
    open(tab) {
      if (!tabs[tab]) tab = Object.keys(tabs).find((t) => this.unlocked(t));
      if (!tab) return;
      this.game._hideItemInfo?.();
      this.tab = tab;
      this.nav.innerHTML = Object.entries(tabs)
        .map(([k, [label]]) => button("tab", label, k))
        .join("");
      this.render();
      this.dialog.showModal();
    }
    field(id) {
      return this.body.querySelector("#pn-" + id);
    }
    value(id) {
      return this.field(id)?.value;
    }
    get ingredient() {
      return (
        this.value("ingredient") ||
        this.selectedIngredient ||
        ingredients.find((k) => this.net.stock(k) >= 1) ||
        "Dough"
      );
    }
    target(id) {
      return specials[id].target || this.value("target");
    }
    cost(id) {
      return specials[id]
        ? this.net.specialCost(id, this.ingredient)
        : (jobs[id] || gear[id] || routes[id]).cost;
    }
    price(id) {
      return Object.entries(this.cost(id))
        .map(([k, n]) => {
          const stock = this.net.stock(k);
          return `${k}  ${quantity(stock)} / ${n} · ${stock >= n ? quantity(stock - n) + " left" : quantity(n - stock) + " short"}`;
        })
        .join("\n");
    }
    card(id, title, description, action, label, controls = "") {
      return `<article data-card="${id}">
        <div class="pn-heading">${icon(images[id])}
          <div><h3>${title}</h3><p>${description}</p></div></div>${controls}
        <div class="pn-price"></div><div class="pn-detail"></div>
        <div class="pn-actions">${button(action, label, id, "pn-main")}
          ${routes[id] ? "" : button("pin", "Pin goal", id)}</div></article>`;
    }
    render() {
      const s = this.state,
        g = this.game;
      const names = (key) => g.items[key].name;
      this.unlockedAtRender = this.unlocked(this.tab);
      for (const b of this.nav.children) {
        b.setAttribute("aria-pressed", String(this.tab === b.dataset.key));
        b.classList.toggle("pn-locked", !this.unlocked(b.dataset.key));
      }
      text(this.status, "");
      let intro, cards;
      if (!this.unlockedAtRender) {
        const key = tabs[this.tab][1];
        const missing = this.net.owns(key) ? "farm" : key;
        intro = "Buy your first " + names(missing) + " to unlock " + tabs[this.tab][0] + ".";
        cards = button("close", "Return to store");
      } else if (this.tab === "specials") {
        intro = "";
        const ingredient = this.ingredient;
        const target = this.targets.includes(this.selectedTarget)
          ? this.selectedTarget
          : this.targets[0];
        cards = Object.entries(specials)
          .map(([id, r]) => {
            let controls = "";
            if (id === "egg")
              controls = `<label>Ingredient <select id="pn-ingredient">${options(ingredients, ingredient)}</select></label>`;
            if (id === "honey")
              controls = `<label>Target <select id="pn-target">${options(this.targets, target, names)}</select></label>`;
            return this.card(
              id,
              r.name,
              `+${Math.round(r.bonus * 100)}% · ${r.target ? names(r.target) : "One building"} · ${time(r.seconds + (s.extension ? 60 : 0))}`,
              "bake",
              "Bake & activate",
              controls,
            );
          })
          .join("");
        cards += `<div class="pn-wide">${button("source", "Visit Farm", "farm")} ${button("source", "Visit Baker", "baker")} ${button("tab", "Process Cream", "factory")}</div>`;
      } else if (this.tab === "factory") {
        intro =
          "One line, one waiting slot. Inputs are paid up front. Only waiting orders can be cancelled.";
        cards = Object.keys(jobs)
          .map((id) =>
            this.card(
              id,
              id,
              id === "Cream"
                ? "For Cream Batch or a festival."
                : "For permanent equipment or a festival.",
              "order",
              "Queue order",
            ),
          )
          .join("");
        cards += `<article class="pn-wide"><h3>Production line</h3><p id="pn-queue"></p>${button("cancelWaiting", "Cancel waiting order")}</article>
          <div class="pn-wide">${button("source", "Visit Farm", "farm")} ${button("source", "Visit Mine", "mine")} ${button("tab", "Workshop", "workshop")}</div>`;
      } else if (this.tab === "workshop") {
        intro =
          "Permanent equipment. Each tool works again when its building returns after prestige.";
        cards =
          Object.entries(gear)
            .map(([id, r]) => this.card(id, r.name, r.effect, "forge", "Forge"))
            .join("") +
          `<div class="pn-wide">${button("tab", "Make Alloy", "factory")} ${button("source", "Visit Mine", "mine")}</div>`;
      } else if (this.tab === "power") {
        intro = `<span class="pn-heading">${icon("energyCore")}<span>One connection. Switch for free every 60 seconds. Disconnecting never stops base production.</span></span>`;
        cards = this.targets
          .filter((k) => k !== "powerPlant")
          .map((k) => this.cardPower(k, names(k), "+8% donut output"))
          .join("");
        if (this.net.owns("factory"))
          cards += this.cardPower("processing", "Factory line", "+25% processing speed");
        cards += this.cardPower("off", "Disconnect", "Release the line");
      } else if (this.tab === "dispatch") {
        intro =
          "One shipment per active minute. Rules replace auto-collect for selected goods. Highest reserve plus pinned stock stays. No sale XP, trait refunds or crates.";
        cards =
          this.rule(0) +
          (s.equipment.includes("scanner") ? this.rule(1) : "") +
          `<div class="pn-wide"><p id="pn-dispatch"></p>${button("enable", "Save & enable", "", "pn-main")} ${button("pause", "Pause dispatch")}</div>`;
      } else {
        intro =
          "Festival Order · 10 active minutes. Finish a route for a permanent badge and +60s on your next special. 30 active minutes between wins.";
        cards = Object.entries(routes)
          .map(([id, r]) =>
            this.card(
              id,
              id === "bakery" ? "Bakery" : "Industry",
              r.task,
              "startEvent",
              "Deposit & start",
            ),
          )
          .join("");
        cards += `<article class="pn-wide"><h3 class="pn-heading" id="pn-badge">${icon("festivalBadge")}Festival desk</h3><p id="pn-event"></p>
          ${button("tab", "Specials", "specials")} ${button("tab", "Factory", "factory")}
          ${button("cancelEvent", "Cancel & return deposit")} ${button("claimRefund", "Collect deposit")}
          <p>Only new actions count. Timeout returns the deposit. Completed crafts are final.</p></article>`;
      }
      this.body.innerHTML = `<p class="pn-intro">${intro}</p><div class="pn-grid">${cards}</div>`;
      this.update();
    }
    cardPower(key, title, detail) {
      return `<article data-power="${key}"><h3 class="pn-heading">${key === "processing" ? icon("processingBoost") : ""}${title}</h3><p>${detail}</p><div class="pn-detail"></div>${button("connect", key === "off" ? "Disconnect" : "Connect", key)}</article>`;
    }
    rule(i) {
      const r = this.state.rules[i] || {
        mode: i ? "off" : "sell",
        goods: ["egg"],
        type: "rush",
        keep: 3,
        batch: 2,
      };
      return `<article class="pn-rule"><h3 class="pn-heading" data-priority="${i + 1}">${ruleHeading(r.mode, i + 1)}</h3>
        <label>Action<select name="mode">${options(["off", "sell", "contract"], r.mode)}</select></label>
        <div>${goods.map((k) => `<label><input type="checkbox" value="${k}" ${r.goods.includes(k) ? "checked" : ""}> ${k}</label>`).join(" ")}</div>
        <label>Contract type<select name="type">${options(types, r.type)}</select></label>
        <label>Keep per good<input name="keep" type="number" min="0" max="10000" value="${r.keep}"></label>
        <label><span>Minimum sale</span><input name="batch" type="number" min="1" max="10000" value="${r.batch}"></label>
        <div class="pn-detail"></div></article>`;
    }
    readRules() {
      return Array.from(this.body.querySelectorAll(".pn-rule"), (node) => ({
        mode: node.querySelector("[name=mode]").value,
        type: node.querySelector("[name=type]").value,
        goods: Array.from(node.querySelectorAll(":checked[type=checkbox]"), (b) => b.value),
        keep: node.querySelector("[name=keep]").valueAsNumber,
        batch: node.querySelector("[name=batch]").valueAsNumber,
      })).filter((r) => r.mode !== "off");
    }
    update() {
      const n = this.net,
        g = this.game,
        s = this.state;
      if (this.unlockedAtRender !== this.unlocked(this.tab)) return this.render();
      if (!this.unlockedAtRender) return;
      const snapshot = g.getProductionBreakdown();
      if (this.tab === "specials") {
        const label = this.body.querySelector(".pn-intro");
        if (s.active) {
          text(
            label,
            name(s.active.id) +
              " · " +
              g.items[s.active.target].name +
              " · " +
              time(s.active.left) +
              " remaining · +" +
              g.formatNumber(s.active.extra) +
              " extra donuts so far",
          );
        } else {
          text(
            label,
            "One special at a time. Timers run offline at normal speed. Only donut output changes.",
          );
        }
      }
      const available = (id) => Object.entries(this.cost(id)).every(([k, v]) => n.stock(k) >= v);
      for (const card of this.body.querySelectorAll("[data-card]")) {
        const id = card.dataset.card,
          r = specials[id];
        const pin = card.querySelector("[data-action=pin]");
        if (pin) {
          text(pin, s.pin === id ? "Unpin" : "Pin goal");
          this.disable(pin, s.equipment.includes(id));
        }
        text(card.querySelector(".pn-price"), this.price(id));
        let ok = available(id),
          detail;
        if (r) {
          const key = this.target(id);
          const building = snapshot.buildings[key];
          const delta = building.standardOutput * r.bonus;
          const missing =
            g.getFarmCount() < r.farms
              ? "Requires " + r.farms + " Farms"
              : !n.owns(key)
                ? "Buy " + g.items[key].name
                : "";
          ok = n.canBake(id, key, this.ingredient);
          const good = Object.keys(r.cost)[0];
          const sale = goods.includes(good)
            ? " · Sell for " + g.formatNumber(g.getSellPrice(good) * r.cost[good])
            : "";
          detail =
            missing ||
            (s.active
              ? "Wait for the current special to finish"
              : `${g.formatNumber(building.effectiveCPS, "perSecond")}/s to ${g.formatNumber(building.effectiveCPS + delta, "perSecond")}/s · +${g.formatNumber(delta * (r.seconds + (s.extension ? 60 : 0)))} estimated${sale}`);
          if (!missing && goods.includes(good)) {
            const animal = Object.keys(g.farmAnimalDefs).find(
              (k) => g.farmAnimalDefs[k].good === good,
            );
            if (n.stock(good) < r.cost[good] && !g.farmState.animals.some((a) => a.type === animal))
              detail += " · Get " + g.farmAnimalDefs[animal].name + " in Barn";
            if (
              n.stock(good) >= r.cost[good] &&
              n.stock(good) - r.cost[good] < n.reserved(good) - (s.pin === id ? r.cost[good] : 0)
            )
              detail += n.pinnedContract
                ? " · Uses pinned contract stock"
                : " · Uses reserved stock";
          }
          if (id === "egg" && this.ingredient === "Chocolate") detail += " · Uses rare Chocolate";
          if (
            !s.active &&
            !missing &&
            !ok &&
            id !== "cream" &&
            Object.keys(this.cost(id)).some((k) => ingredients.includes(k) && n.stock(k) < 1)
          )
            detail +=
              " · Next Baker draw in " +
              time((g.bakerProductionInterval - g.timeState.bakerProgress) / 1000);
        } else if (jobs[id]) {
          const full = n.stock(id) >= n.room(id);
          ok &&= !full && s.queue.length < 2;
          detail = `${s.products[id]}/${cap} stored · ${time(n.work(id) / n.speed)}${full ? " · Full" : s.queue.length === 2 ? " · Queue full" : ""}`;
          if (
            id === "Cream" &&
            n.stock("milk") >= 2 &&
            s.pin !== id &&
            n.stock("milk") - 2 < n.reserved("milk")
          )
            detail += " · Uses reserved milk";
        } else if (gear[id]) {
          ok &&= !s.equipment.includes(id);
          detail = s.equipment.includes(id) ? "Owned" : "Kept after prestige";
        } else {
          const bakery = id === "bakery";
          const need = bakery ? !n.owns("baker") || !n.owns("farm") : !n.owns("factory");
          ok = n.canStart(id);
          detail = need
            ? bakery
              ? "Requires Baker and Farm"
              : "Requires Factory"
            : bakery
              ? s.active
                ? "Wait " + time(s.active.left)
                : "Next step · 1 egg + 1 Baker ingredient, or any special"
              : "Next step · 2 milk for Cream or 6 Copper + 2 Iron for Alloy";
          if (!need && !bakery) {
            const wait = s.queue.reduce((sum, j) => sum + j.left, 0);
            const ready = Object.keys(jobs).filter(
              (k) => available(k) && (k === "Alloy" ? n.stock(k) - 1 : n.stock(k)) < n.room(k),
            );
            const best = Math.min(...ready.map((k) => n.work(k)));
            detail += ready.length
              ? " · Earliest finish " + time((wait + best) / n.speed)
              : " · Prepare inputs and output space first";
          }
          if (!need && bakery && !s.active) {
            const ready = Object.entries(specials).some(([k, r]) => {
              const target = r.target || "farm";
              return ingredients.some(
                (choice) =>
                  n.canBake(k, target, choice) &&
                  Object.entries(n.specialCost(k, choice)).every(
                    ([item, qty]) => n.stock(item) >= qty + (routes.bakery.cost[item] || 0),
                  ),
              );
            });
            detail += ready ? " · Recipe ready" : " · Gather recipe ingredients first";
          }
        }
        text(card.querySelector(".pn-detail"), detail);
        this.disable(card.querySelector(".pn-main"), !ok);
      }

      if (this.tab === "factory") {
        text(
          this.field("queue"),
          s.queue
            .map(
              (j, i) =>
                (i ? "Waiting · " : "Processing · ") +
                j.product +
                " " +
                time(j.left / n.speed) +
                (j.festival ? " · Festival" : ""),
            )
            .join("   /   ") || "Idle",
        );
        this.disable(this.body.querySelector("[data-action=cancelWaiting]"), s.queue.length < 2);
      }
      if (this.tab === "power") {
        const wait = (s.switchAt - g.getGameTime()) / 1000;
        for (const card of this.body.querySelectorAll("[data-power]")) {
          const key = card.dataset.power;
          const current = (s.power || "off") === key;
          const impact =
            key === "processing"
              ? s.queue.length
                ? time(s.queue[0].left / 1.25) + " to finish current job"
                : "Ready for next order"
              : key === "off"
                ? ""
                : "+" +
                  g.formatNumber(snapshot.buildings[key].standardOutput * 0.08, "perSecond") +
                  "/s";
          text(card.querySelector(".pn-detail"), impact);
          const b = card.querySelector("button");
          this.disable(b, current || wait > 0);
          text(
            b,
            current ? "Selected" : wait > 0 ? time(wait) : key === "off" ? "Disconnect" : "Connect",
          );
        }
      }
      if (this.tab === "dispatch") {
        for (const card of this.body.querySelectorAll(".pn-rule")) {
          const mode = card.querySelector("[name=mode]").value;
          text(
            card.querySelector("label span"),
            mode === "contract" ? "Max per good" : "Minimum sale",
          );
          this.disable(card.querySelector("[name=type]"), mode !== "contract");
          text(
            card.querySelector(".pn-detail"),
            mode === "contract" ? "Allow listed goods only." : "Select one good to sell.",
          );
        }
        text(
          this.field("dispatch"),
          (s.enabled ? "Next check " + time(s.dispatchIn) : "Paused") +
            " · " +
            (n.lastDispatch || "No recent shipment") +
            " · Reserved now: " +
            goods.map((k) => k + " " + n.reserved(k)).join(", "),
        );
      }
      if (this.tab === "portal") {
        this.field("badge").classList.toggle("pn-unearned", !s.badge);
        const info = s.event
          ? s.event.route + " · " + time(s.event.left) + " · " + routes[s.event.route].task
          : s.refund
            ? "Free storage for " + s.refund + " deposit."
            : (s.extension ? "Next special +60s. " : "") +
              (s.cooldown ? "Cooldown " + time(s.cooldown) : "Ready");
        text(this.field("event"), (s.badge ? "Festival badge earned · " : "") + info);
        this.disable(this.body.querySelector("[data-action=cancelEvent]"), !s.event);
        this.disable(this.body.querySelector("[data-action=claimRefund]"), !s.refund);
      }
    }
    disable(node, value) {
      if (node.disabled !== value) node.disabled = value;
    }
    act(action, key, clicks) {
      const g = this.game,
        n = this.net;
      if (action === "close") return this.dialog.close();
      if (action === "tab") {
        this.tab = key;
        this.render();
        this.body.scrollTop = 0;
        return;
      }
      if (action === "source") {
        if (!n.owns(key)) return text(this.status, "Buy " + g.items[key].name + " first.");
        this.dialog.close();
        document.querySelector(".book-modal").classList.remove("show");
        g.openPanel(key);
        if (key === "farm") document.querySelector('.farm-tab[data-tab="barn"]').click();
        return;
      }
      if (clicks > 1) return;
      if (g.saveWritesBlocked || !g.canWriteSave())
        return text(this.status, "Saving unavailable. Use the original game tab.");
      g.settleBeforeMutation();
      const actions = {
        bake: () => n.bake(key, this.target(key), this.ingredient),
        pin: () => n.pin(key),
        order: () => n.order(key),
        forge: () => n.forge(key),
        cancelWaiting: () => n.cancelWaiting(),
        connect: () => n.connect(key === "off" ? null : key),
        enable: () => n.configure(this.readRules(), true),
        pause: () => n.configure(this.state.rules, false),
        startEvent: () => n.startEvent(key),
        cancelEvent: () => n.cancelEvent(),
        claimRefund: () => n.claimRefund(),
      };
      if (!actions[action]()) {
        this.update();
        return text(
          this.status,
          action === "enable"
            ? "Check goods, quantity and rule type."
            : "Check requirements and storage. Nothing spent.",
        );
      }
      g.invalidateProductionSnapshot();
      g.updateTotalPerSecond();
      g.updateDisplay();
      g.updateFarmDisplay();
      g.updateIngredientList();
      g.updateOreList();
      g.refreshRecipeAvailability();
      const saved = g.saveGame({ silent: true });
      this.refresh();
      const messages = {
        bake: "Special activated",
        order: "Order queued",
        forge: "Equipment forged",
        pin: this.state.pin ? "Goal pinned" : "Goal removed",
        cancelWaiting: "Waiting order refunded",
        connect: "Power routing updated",
        enable: "Dispatch enabled",
        pause: "Dispatch paused",
        startEvent: "Order started",
        cancelEvent: this.state.refund ? "Make room to collect the deposit" : "Deposit returned",
        claimRefund: "Deposit returned",
      };
      text(
        this.status,
        saved ? messages[action] : "Applied in memory only. Save failed. Keep this tab open.",
      );
    }
    losses() {
      const s = this.state;
      const loss = [
        s.products.Cream + " Cream",
        s.products.Alloy + " Alloy",
        s.queue.length + " factory orders",
      ];
      for (const k of [...goods, ...ingredients, ...this.game.oreTypes.map((o) => o.type)]) {
        const qty = quantity(this.net.stock(k));
        if (qty) loss.push(qty + " " + k);
      }
      if (s.active) loss.push(name(s.active.id));
      if (s.extension) loss.push("unused +60s");
      if (s.event || s.refund) loss.push("festival deposit (" + (s.event?.route || s.refund) + ")");
      return "This run loses " + loss.join(", ") + ".";
    }
  }
  window.ProductionPanel = ProductionPanel;
})();
