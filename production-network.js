// Definitions use stable IDs. Only the small, mutable state is persisted.
(() => {
  const specials = {
    egg: {
      name: "Egg Glaze",
      cost: { egg: 1 },
      target: "farm",
      farms: 1,
      bonus: 0.15,
      seconds: 120,
    },
    milk: {
      name: "Milk Glaze",
      cost: { milk: 1, Dough: 1 },
      target: "mine",
      farms: 5,
      bonus: 0.15,
      seconds: 180,
    },
    honey: {
      name: "Honey Rush",
      cost: { honey: 2, Sugar: 1 },
      farms: 25,
      bonus: 0.1,
      seconds: 180,
    },
    cream: {
      name: "Cream Batch",
      cost: { Cream: 1, Dough: 1 },
      target: "factory",
      farms: 1,
      bonus: 0.2,
      seconds: 240,
    },
    butter: {
      name: "Butter Brioche",
      cost: { Butter: 1, Dough: 1 },
      target: "farm",
      farms: 1,
      bonus: 0.25,
      seconds: 300,
    },
    royal: { name: "Royal Ring", cost: { Glaze: 1, Dough: 1 }, farms: 1, bonus: 0.3, seconds: 300 },
  };
  const F = window.FactoryRules;
  const { jobs, machines, modes } = F;
  const gear = {
    roller: {
      name: "Precision Roller",
      cost: { Alloy: 1, Copper: 4 },
      effect: "New factory orders take 10% less work.",
    },
    storage: {
      name: "Cold Storage",
      cost: { Alloy: 2, Gold: 2 },
      effect: "+5 capacity each for eggs, milk and honey.",
    },
    scanner: {
      name: "Dispatch Scanner",
      cost: { Alloy: 3, Diamond: 1 },
      effect: "A second dispatch rule. One shipment per minute.",
    },
  };
  const routes = {
    bakery: { cost: { Cream: 1, honey: 2 }, task: "Activate a new special." },
    industry: { cost: { Alloy: 1 }, task: "Order and finish a new factory job." },
  };
  const goods = ["egg", "milk", "honey", "wool", "truffle"];
  const ingredients = ["Dough", "Sugar", "Chocolate"];
  const types = ["rush", "standard", "longhaul"];

  const contractId = (id) => typeof id === "string" && /^contract_\d+(?:\.\d+)?_\d+$/.test(id);
  const has = (table, key) => typeof key === "string" && Object.hasOwn(table, key);
  const object = (v) => !!v && typeof v === "object" && !Array.isArray(v);
  const within = (value, max) => Number.isFinite(value) && value >= 0 && value <= max;
  const remaining = (value, delta) => (value - delta < 1e-6 ? 0 : value - delta);
  const units = (value, max = Number.MAX_SAFE_INTEGER) =>
    Number.isSafeInteger(value) && within(value, max);
  const validRule = (r) =>
    object(r) &&
    ["sell", "contract"].includes(r.mode) &&
    Array.isArray(r.goods) &&
    r.goods.length > 0 &&
    r.goods.length <= goods.length &&
    r.goods.every((k) => goods.includes(k)) &&
    new Set(r.goods).size === r.goods.length &&
    (r.mode !== "sell" || r.goods.length === 1) &&
    types.includes(r.type) &&
    units(r.keep, 10000) &&
    units(r.batch, 10000) &&
    r.batch > 0;

  function fresh(previous) {
    return {
      ...F.fresh(previous),
      equipment: previous?.equipment ?? [],
      badge: previous?.badge ?? false,
      rules: previous?.rules ?? [],
      enabled: false,
      dispatchIn: 60,

      power: null,
      switchAt: 0,
      active: null,
      pin: null,
      event: null,
      refund: null,
      extension: false,
      cooldown: 0,
    };
  }

  class ProductionNetwork {
    constructor(game) {
      this.game = game;
      this.state = fresh();
      this.summary = [];
      this.lastDispatch = "";
      this.finished = {};
      this.finishedOrders = 0;
    }

    get lastFactoryReport() {
      return this.state.lastFactoryReport ?? "";
    }

    static initialState() {
      return fresh();
    }

    reset() {
      this.state = fresh(this.state);
      this.summary = [];
      this.lastDispatch = "";
      this.finished = {};
      this.finishedOrders = 0;
    }

    static valid(s, items, buildings) {
      const owned = (k) =>
        has(buildings, k) && has(items, k) && items[k].count > 0 && k !== "cursor";
      if (
        !object(s) ||
        (s.lastFactoryReport !== undefined &&
          (typeof s.lastFactoryReport !== "string" || s.lastFactoryReport.length > 2048)) ||
        !F.valid(s, items.factory?.count ?? 0) ||
        !Array.isArray(s.equipment) ||
        !s.equipment.every((k) => has(gear, k)) ||
        new Set(s.equipment).size !== s.equipment.length ||
        typeof s.badge !== "boolean" ||
        typeof s.enabled !== "boolean" ||
        !within(s.dispatchIn, 60) ||
        !s.dispatchIn ||
        !Array.isArray(s.rules) ||
        s.rules.length > (s.equipment.includes("scanner") ? 2 : 1) ||
        !s.rules.every(validRule) ||
        (s.enabled && (!owned("logisticCenter") || !s.rules.length)) ||
        !within(s.switchAt, Number.MAX_SAFE_INTEGER) ||
        (s.power !== null &&
          (!owned("powerPlant") ||
            s.power === "powerPlant" ||
            !owned(s.power === "processing" ? "factory" : s.power))) ||
        (s.pin !== null &&
          !has(specials, s.pin) &&
          !has(jobs, s.pin) &&
          !has(gear, s.pin) &&
          !contractId(s.pin)) ||
        !within(s.cooldown, 1800) ||
        typeof s.extension !== "boolean" ||
        ((s.extension || s.cooldown) && (!s.badge || !owned("portal"))) ||
        (s.refund !== null &&
          (!has(routes, s.refund) || !owned("portal") || s.extension || s.cooldown)) ||
        (s.event !== null &&
          (!object(s.event) ||
            !has(routes, s.event.route) ||
            !within(s.event.left, 600) ||
            !s.event.left ||
            !owned("portal") ||
            (s.event.route === "industry"
              ? !owned("factory")
              : !owned("baker") || !owned("farm")) ||
            s.refund ||
            s.cooldown ||
            s.extension))
      )
        return false;
      const a = s.active;
      return (
        a === null ||
        (object(a) &&
          has(specials, a.id) &&
          owned("baker") &&
          owned(a.target) &&
          items.farm?.count >= specials[a.id].farms &&
          (!specials[a.id].target || specials[a.id].target === a.target) &&
          within(a.left, specials[a.id].seconds + 60) &&
          a.left > 0 &&
          Number.isFinite(a.extra) &&
          a.extra >= 0)
      );
    }

    owns(key) {
      return this.game.items[key]?.count > 0;
    }

    // Each unit has exactly one authoritative inventory.
    slot(key) {
      if (goods.includes(key)) return [this.game.farmState.storage, key];
      if (has(jobs, key)) return [this.state.products, key];
      return [(ingredients.includes(key) ? this.game.ingredients : this.game.ores)[key], "count"];
    }
    stock(key) {
      const [store, k] = this.slot(key);
      return store?.[k] ?? 0;
    }
    room(key) {
      if (goods.includes(key)) return this.game.getEffectiveStorageCap(key);
      if (has(jobs, key)) return this.capacity - F.scheduled(this.state, key);
      return Number.MAX_SAFE_INTEGER;
    }
    transfer(cost, returning = false, paidOre = null) {
      const writes = [];
      for (const [key, qty] of Object.entries(cost)) {
        const [store, k] = this.slot(key);
        const old = store?.[k];
        const next = old + (returning ? qty : -qty);
        if (
          !units(qty) ||
          !within(next, returning ? this.room(key) : Number.MAX_SAFE_INTEGER) ||
          !Number.isFinite(old) ||
          (!goods.includes(key) && !units(old))
        )
          return false;
        writes.push({store, k, next, key, qty});
      }
      for (const {store, k, next, key, qty} of writes) {
        // Use mined units first. A cancelled order restores its original cost basis.
        if (store === this.game.ores?.[key]) {
          const bought = store.bought || 0;
          const refund = paidOre?.[key];
          if (!returning && bought > next) {
            if (paidOre) paidOre[key] = { units: bought - next, average: store.average };
            store.bought = next;
            if (!next) store.average = 0;
          } else if (returning && refund && units(refund.units, qty) && refund.units > 0 &&
                     Number.isFinite(refund.average) && refund.average > 0) {
            store.bought = bought + refund.units;
            store.average = ((store.average || 0) * bought + refund.average * refund.units) / store.bought;
          }
        }
        store[k] = next;
      }
      return true;
    }

    specialCost(id, ingredient) {
      return id === "egg" ? { egg: 1, [ingredient]: 1 } : specials[id].cost;
    }
    canBake(id, target, ingredient) {
      const recipe = specials[id];
      return (
        has(specials, id) &&
        this.owns("baker") &&
        this.game.getFarmCount() >= recipe.farms &&
        (id !== "egg" || ingredients.includes(ingredient)) &&
        !this.state.active &&
        this.owns(target) &&
        target !== "cursor" &&
        (!recipe.target || target === recipe.target) &&
        Object.entries(this.specialCost(id, ingredient)).every(([k, n]) => this.stock(k) >= n)
      );
    }
    bake(id, target, ingredient) {
      const s = this.state;
      if (!this.canBake(id, target, ingredient) || !this.transfer(this.specialCost(id, ingredient)))
        return false;
      s.active = { id, target, left: specials[id].seconds + (s.extension ? 60 : 0), extra: 0 };
      s.extension = false;
      if (s.pin === id) s.pin = null;
      this.finishEvent("bakery");
      return true;
    }

    get factoryCount() {
      return this.game.items.factory.count;
    }
    get lineCount() {
      return F.lineCount(this.factoryCount);
    }
    get queueLimit() {
      return F.queueLimit(this.factoryCount);
    }
    get capacity() {
      return F.capacity(this.state.machines.racks);
    }
    get autoLimit() {
      return Math.min(this.capacity, F.autoLimit(this.state.machines.robot));
    }
    get rushShare() {
      return F.rushShare(this.state.machines.drive);
    }
    get rushCount() {
      return this.state.lines.reduce((a, l) => a + Number(!!l.queue[0]?.rush), 0);
    }
    rushedOutputShare(count, rushes = this.rushCount) {
      return count > 0 ? 1 - (this.rushShare * rushes) / count : 1;
    }
    install(id) {
      const s = this.state;
      if (
        !has(machines, id) ||
        !this.owns("factory") ||
        s.machines[id] >= machines[id].max ||
        !this.transfer(F.upgradeCost(id, s.machines[id]))
      )
        return false;
      s.machines[id]++;
      return true;
    }
    installExpress() {
      if (this.state.express || !this.owns("logisticCenter") || !this.transfer({ Parts: 2 }))
        return false;
      this.state.express = true;
      this.state.dispatchIn = Math.min(45, this.state.dispatchIn);
      return true;
    }
    rush(expected) {
      if (
        !expected ||
        !this.state.lines.some((l) => l.queue[0] === expected) ||
        expected.rush ||
        this.duration(expected) < 3
      )
        return false;
      expected.rush = true;
      this.game.invalidateProductionSnapshot();
      return true;
    }
    press(expected) {
      if (!expected?.total || expected.presses >= F.pressLimit) return false;
      const line = this.state.lines.find((l) => l.queue[0] === expected);
      if (!line) return false;
      expected.presses = (expected.presses ?? 0) + 1;
      if (this.applyWork(line, expected.total * F.pressFraction)) this.fillLines();
      return true;
    }
    work(product, mode = "balanced") {
      return (
        (jobs[product].seconds *
          (this.state.equipment.includes("roller") ? 0.9 : 1) *
          F.workFactor(this.state.machines.conveyor) *
          modes[mode].units) /
        modes[mode].speed
      );
    }
    get speed() {
      return this.lineSpeed(false);
    }
    lineSpeed(rushed, powered = this.state.power === "processing") {
      return (
        (powered ? 1.25 + this.state.machines.regulator * 0.05 : 1) *
        (rushed ? 1.5 : 1) *
        (this.factoryCount >= 100 ? 1.2 : 1)
      );
    }
    duration(job, powered, rushed = job.rush) {
      return job.left / this.lineSpeed(rushed, powered);
    }
    queueTime(i) {
      return this.state.lines[i].queue.reduce((t, j) => t + this.duration(j), 0);
    }
    // Manual and automatic orders use the same quote and capacity accounting.
    blocked(product, i, mode, auto = false) {
      if (!has(jobs, product) || !has(modes, mode) || !units(i, this.lineCount - 1))
        return "Locked line";
      if (this.factoryCount < F.unlock(product)) return "Requires 30 Factories";
      if (mode !== "balanced" && this.factoryCount < 25) return "Requires 25 Factories";
      const line = this.state.lines[i],
        qty = modes[mode].units;
      if (line.queue.length >= this.queueLimit) return "Queue full";
      const planned = this.stock(product) + F.scheduled(this.state, product);
      if (auto && (!line.rule?.enabled || line.rule.product !== product || line.rule.mode !== mode))
        return "No matching rule";
      if (auto && planned + qty > line.rule.target)
        return planned >= line.rule.target ? "Target reached" : "Batch exceeds target";
      if (planned + qty > this.capacity) return "Storage full";
      for (const [k, q] of Object.entries(F.inputCost(product, mode))) {
        const keep = auto ? this.reserved(k, product) : 0;
        if (this.stock(k) < q + keep) return F.name(k) + (keep ? " · keep " + keep : " needed");
      }
      return "";
    }
    order(product, i = 0, mode = "balanced", auto = false) {
      const paidOre = {};
      if (this.blocked(product, i, mode, auto) || !this.transfer(F.inputCost(product, mode), false, paidOre))
        return false;
      const s = this.state,
        total = this.work(product, mode);
      s.lines[i].queue.push({
        product,
        mode,
        total,
        left: total,
        ...(Object.keys(paidOre).length && { paidOre }),
        festival: !auto && s.event?.route === "industry",
      });
      if (s.pin === product) s.pin = null;
      return true;
    }
    cancelWaiting(i = 0, expected = this.state.lines[i]?.queue[1]) {
      const q = this.state.lines[i]?.queue;
      if (!expected || !q) return false;
      const pos = q.indexOf(expected);
      if (pos < 1 || !this.transfer(F.inputCost(expected.product, expected.mode), true, expected.paidOre))
        return false;
      q.splice(pos, 1);
      return true;
    }
    configureLine(i, rule) {
      const s = this.state;
      if (
        !units(i, this.lineCount - 1) ||
        this.factoryCount < 10 ||
        !F.validRule(rule, s, this.factoryCount)
      )
        return false;
      s.lines[i].rule = structuredClone(rule);
      this.fillLines();
      return true;
    }
    lineStatus(i) {
      const { queue, rule } = this.state.lines[i];
      if (queue.length) return F.name(queue[0].product) + " · processing";
      if (!rule?.enabled) return rule ? "Paused" : "Manual";
      return this.blocked(rule.product, i, rule.mode, true) || "Ready";
    }
    fillLines() {
      const s = this.state;
      const waiting = s.lines
        .map((l, i) => i)
        .filter((i) => s.lines[i].rule?.enabled && !s.lines[i].queue.length);
      if (s.smart) {
        const ratio = (i) => {
          const r = s.lines[i].rule;
          return (this.stock(r.product) + F.scheduled(s, r.product)) / r.target;
        };
        waiting.sort((a, b) => ratio(a) - ratio(b));
      }
      for (const i of waiting) {
        const r = s.lines[i].rule;
        this.order(r.product, i, r.mode, true);
      }
    }
    // Both elapsed time and presses finish only the current order. Refill after
    // all lines in this simulation step have released their outputs.
    applyWork(line, amount) {
      const job = line.queue[0];
      job.left = remaining(job.left, amount);
      if (job.left) return false;
      this.complete(line.queue.shift());
      return true;
    }
    complete(job) {
      const s = this.state,
        k = job.product,
        amount = modes[job.mode].units;
      s.products[k] += amount;
      if (job.rush) this.game.invalidateProductionSnapshot();
      if (s.machines.recycler) {
        s.scrap += amount;
        const cycle = F.cycle(s.machines.recycler);
        while (s.scrap >= cycle) {
          s.scrap -= cycle;
          this.transfer({ [F.primary(k)]: 1 }, true);
        }
      }
      if (this.game.timeState.inactive) {
        this.finished[k] = (this.finished[k] || 0) + amount;
        this.finishedOrders++;
      } else this.report(amount + " " + F.name(k) + " ready");
      if (job.festival) this.finishEvent("industry");
    }
    flushFactoryReport() {
      if (!this.finishedOrders && !this.state.lines.some((l) => l.rule?.enabled)) return;
      const entries = Object.entries(this.finished).map(([k, q]) => q + " " + F.name(k));
      const stops = this.state.lines.flatMap((l, i) =>
        l.rule?.enabled && !l.queue.length ? ["Line " + (i + 1) + " · " + this.lineStatus(i)] : [],
      );
      const upgrades = Object.keys(machines).filter(
        (k) =>
          this.state.machines[k] < machines[k].max &&
          Object.entries(F.upgradeCost(k, this.state.machines[k])).every(
            ([key, q]) => this.stock(key) >= q,
          ),
      ).length;
      const report = [
        "Factory · " + this.finishedOrders + " " + (this.finishedOrders === 1 ? "order" : "orders"),
        entries.join(" · "),
        ...stops,
        upgrades ? upgrades + " upgrades available" : "",
      ]
        .filter(Boolean)
        .join("\n");
      this.state.lastFactoryReport = report;
      this.summary.push(report);
      this.finished = {};
      this.finishedOrders = 0;
    }
    forge(id) {
      const s = this.state;
      if (
        !has(gear, id) ||
        !this.owns("mine") ||
        s.equipment.includes(id) ||
        !this.transfer(gear[id].cost)
      )
        return false;
      s.equipment.push(id);
      if (s.pin === id) s.pin = null;
      return true;
    }
    connect(target) {
      const s = this.state,
        now = this.game.getGameTime();
      if (
        !this.owns("powerPlant") ||
        s.switchAt > now ||
        target === s.power ||
        (target !== null &&
          (["cursor", "powerPlant"].includes(target) ||
            !this.owns(target === "processing" ? "factory" : target)))
      )
        return false;
      s.power = target;
      s.switchAt = now + 60000;
      return true;
    }
    get pinnedContract() {
      if (!contractId(this.state.pin)) return null;
      return this.game.farmState.contracts.board.find((c) => c?.id === this.state.pin);
    }
    pinContract(index) {
      const g = this.game;
      if (g.saveWritesBlocked || !g.canWriteSave()) return;
      const contract = g.farmState.contracts.board[index];
      g.settleBeforeMutation();
      if (!contractId(contract?.id) || g.farmState.contracts.board[index] !== contract) return;
      this.state.pin = this.state.pin === contract.id ? null : contract.id;
      g.updateFarmDisplay();
      g.networkUI.refresh();
      g.requestSave();
    }
    pin(id) {
      if (!has(jobs, id) && !has(gear, id) && !has(specials, id)) return false;
      this.state.pin = this.state.pin === id ? null : id;
      return true;
    }
    // A configured product follows dispatch rules instead of the legacy
    // 80% auto-collect threshold, including when dispatch sleeps offline.
    manages(key) {
      return this.state.enabled && this.state.rules.some((r) => r.goods.includes(key));
    }
    reserved(key, producing = null) {
      const s = this.state;
      const goal =
        this.pinnedContract?.requirements[key] ||
        (specials[s.pin] || jobs[s.pin] || gear[s.pin])?.cost[key] ||
        0;
      let keep = 0;
      if (s.enabled)
        for (const r of s.rules) if (r.goods.includes(key)) keep = Math.max(keep, r.keep);
      for (const { rule } of s.lines)
        if (rule?.enabled && Object.hasOwn(rule.keep, key)) {
          const needed =
            this.stock(rule.product) + F.scheduled(s, rule.product) + modes[rule.mode].units <=
            rule.target;
          const batch = producing || !needed ? 0 : F.inputCost(rule.product, rule.mode)[key];
          keep = Math.max(keep, rule.keep[key] + batch);
        }
      return keep + (producing && s.pin === producing ? 0 : goal);
    }
    available(key) {
      return Math.max(0, Math.floor(this.stock(key) - this.reserved(key)));
    }

    configure(rules, enabled) {
      const s = this.state;
      if (
        !this.owns("logisticCenter") ||
        !Array.isArray(rules) ||
        !rules.every(validRule) ||
        rules.length > (s.equipment.includes("scanner") ? 2 : 1) ||
        typeof enabled !== "boolean" ||
        (enabled && !rules.length)
      )
        return false;
      s.rules = structuredClone(rules);
      s.enabled = enabled;
      this.lastDispatch = "";
      return true;
    }
    dispatch() {
      const g = this.game,
        fs = g.farmState;
      this.lastDispatch = "Waiting for surplus or an eligible contract.";
      if (!g.canWriteSave()) return;
      for (const rule of this.state.rules) {
        if (rule.mode === "sell") {
          const key = rule.goods[0],
            amount = this.available(key);
          if (amount < rule.batch || !g.sellFarmSurplus(key, amount)) continue;
          this.lastDispatch = "Sold " + amount + " " + key;
        } else {
          if (fs.contracts.active.length >= 2) continue;
          const contract = fs.contracts.board.find(
            (c) =>
              c &&
              c.id !== this.state.pin &&
              c.type === rule.type &&
              c.expiresAt > g.getGameTime() &&
              Object.entries(c.requirements).every(
                ([k, n]) =>
                  rule.goods.includes(k) && units(n, rule.batch) && n > 0 && this.available(k) >= n,
              ),
          );
          if (!contract || !g.acceptContract(contract.id, true)) continue;
          this.lastDispatch = "Sent " + rule.type + " contract";
        }
        this.lastDispatch += " · " + new Date().toLocaleTimeString();
        g.requestSave();
        return;
      }
    }

    canStart(route) {
      const s = this.state;
      return (
        has(routes, route) &&
        this.owns("portal") &&
        !s.event &&
        !s.refund &&
        !s.cooldown &&
        !s.extension &&
        (route === "industry"
          ? this.owns("factory")
          : this.owns("baker") && this.owns("farm") && !s.active) &&
        Object.entries(routes[route].cost).every(([k, n]) => this.stock(k) >= n)
      );
    }
    startEvent(route) {
      const s = this.state;
      if (!this.canStart(route) || !this.transfer(routes[route].cost)) return false;
      s.event = { route, left: 600 };
      return true;
    }
    clearEvent() {
      this.state.event = null;
      for (const line of this.state.lines) for (const job of line.queue) job.festival = false;
    }
    finishEvent(route) {
      const s = this.state;
      if (s.event?.route !== route) return;
      this.clearEvent();
      s.badge = s.extension = true;
      s.cooldown = 1800;
      this.report("Festival complete · +60s on your next special");
    }
    cancelEvent() {
      if (!this.state.event) return false;
      this.state.refund = this.state.event.route;
      this.clearEvent();
      this.claimRefund();
      return true;
    }
    claimRefund() {
      const route = this.state.refund;
      if (!route || !this.transfer(routes[route].cost, true)) return false;
      this.state.refund = null;
      return true;
    }
    report(message) {
      if (this.game.timeState.inactive || !this.game.canPresent()) this.summary.push(message);
      else this.game.showNotification(message);
    }

    // The existing settlement loop owns all clocks. Split on the earliest
    // change of rate so a long offline interval matches small active steps.
    boundaries(now, speed, activeSpeed, boundary) {
      const s = this.state;
      if (s.active) boundary(now + s.active.left * 1000);
      if (speed > 0) {
        for (const line of s.lines) {
          if (line.queue.length) boundary(now + (this.duration(line.queue[0]) * 1000) / speed);
          else if (line.rule?.enabled) boundary(now + (s.autoIn * 1000) / speed);
        }
      }
      if (activeSpeed > 0) {
        if (s.event) boundary(now + (s.event.left * 1000) / activeSpeed);
        if (s.enabled) boundary(now + (s.dispatchIn * 1000) / activeSpeed);
      }
    }
    advance(wall, economic, active, extra) {
      const s = this.state;
      if (
        !s.active &&
        !s.lines.some((l) => l.queue.length || l.rule?.enabled) &&
        !s.event &&
        !s.cooldown &&
        !s.enabled
      )
        return;
      if (s.active) {
        const a = s.active;
        a.extra += extra;
        a.left = remaining(a.left, wall);
        if (!a.left) {
          this.report(
            specials[a.id].name + " · +" + this.game.formatNumber(a.extra) + " extra donuts",
          );
          s.active = null;
          this.game.invalidateProductionSnapshot();
        }
      }
      s.cooldown = remaining(s.cooldown, active);
      let refill = false;
      if (economic > 0 && s.lines.some((l) => l.rule?.enabled && !l.queue.length)) {
        s.autoIn = remaining(s.autoIn, economic);
        if (!s.autoIn) {
          s.autoIn = 30;
          refill = true;
        }
      }
      for (const line of s.lines) {
        const job = line.queue[0];
        if (job && this.applyWork(line, economic * this.lineSpeed(job.rush))) refill = true;
      }
      if (refill) this.fillLines();
      if (s.event) {
        s.event.left = remaining(s.event.left, active);
        if (!s.event.left) {
          this.cancelEvent();
          this.report(
            s.refund
              ? "Festival ended · collect your deposit in Portal"
              : "Festival ended · deposit returned",
          );
        }
      }
      if (s.enabled && active > 0) {
        s.dispatchIn = remaining(s.dispatchIn, active);
        if (!s.dispatchIn) {
          s.dispatchIn = s.express ? 45 : 60;
          this.dispatch();
        }
      }
    }
  }
  window.DonutNetwork = {
    ProductionNetwork,
    specials,
    jobs,
    gear,
    routes,
    goods,
    ingredients,
    types,
    machines,
  };
})();
