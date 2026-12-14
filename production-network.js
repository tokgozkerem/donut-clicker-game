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
  };
  const jobs = {
    Cream: { cost: { milk: 2 }, seconds: 90 },
    Alloy: { cost: { Copper: 6, Iron: 2 }, seconds: 120 },
  };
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
  const machines = {
    conveyor: {
      name: "Industrial Conveyor",
      cost: { Alloy: 2 },
      effect: "New orders require 10% less work.",
    },
    racks: {
      name: "Storage Racks",
      cost: { Alloy: 1, Cream: 2 },
      effect: "+5 storage each for Cream and Alloy.",
    },
    drive: {
      name: "Precision Drive",
      cost: { Alloy: 3, Cream: 3 },
      effect: "Rush uses 30% of one Factory instead of 50%.",
    },
  };
  const routes = {
    bakery: { cost: { Cream: 1, honey: 2 }, task: "Activate a new special." },
    industry: { cost: { Alloy: 1 }, task: "Order and finish a new factory job." },
  };
  const goods = ["egg", "milk", "honey", "wool", "truffle"];
  const ingredients = ["Dough", "Sugar", "Chocolate"];
  const types = ["rush", "standard", "longhaul"];
  const capacity = (s) => (s.machines.includes("racks") ? 15 : 10);
  const contractId = (id) => typeof id === "string" && /^contract_\d+(?:\.\d+)?_\d+$/.test(id);
  const has = (table, key) => typeof key === "string" && Object.hasOwn(table, key);
  const object = (v) => !!v && typeof v === "object" && !Array.isArray(v);
  const within = (value, max) => Number.isFinite(value) && value >= 0 && value <= max;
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
      machines: previous?.machines ?? [],
      equipment: previous?.equipment ?? [],
      badge: previous?.badge ?? false,
      rules: previous?.rules ?? [],
      enabled: false,
      dispatchIn: 60,
      products: { Cream: 0, Alloy: 0 },
      queue: [],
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
    }

    static initialState() {
      return fresh();
    }

    reset() {
      this.state = fresh(this.state);
      this.summary = [];
      this.lastDispatch = "";
    }

    static valid(s, items, buildings) {
      const owned = (k) =>
        has(buildings, k) && has(items, k) && items[k].count > 0 && k !== "cursor";
      if (
        !object(s) ||
        !Array.isArray(s.machines) ||
        !s.machines.every((k) => has(machines, k)) ||
        new Set(s.machines).size !== s.machines.length ||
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
        !object(s.products) ||
        Object.keys(s.products).length !== 2 ||
        !Array.isArray(s.queue) ||
        s.queue.length > 2 ||
        !s.queue.every(
          (j, i) =>
            object(j) &&
            has(jobs, j.product) &&
            j.left > 0 &&
            within(j.left, jobs[j.product].seconds) &&
            (j.total === undefined ||
              (within(j.total, jobs[j.product].seconds) && j.total >= j.left)) &&
            (j.rush === undefined || (i === 0 && j.rush === true)) &&
            typeof j.festival === "boolean" &&
            (!j.festival || s.event?.route === "industry"),
        ) ||
        !Object.keys(jobs).every((k) =>
          units(s.products[k], capacity(s) - s.queue.filter((j) => j.product === k).length),
        ) ||
        (s.queue.length && !owned("factory")) ||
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
      if (has(jobs, key))
        return capacity(this.state) - this.state.queue.filter((j) => j.product === key).length;
      return Number.MAX_SAFE_INTEGER;
    }
    transfer(cost, returning = false) {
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
        writes.push([store, k, next]);
      }
      for (const [store, k, value] of writes) store[k] = value;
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

    install(id) {
      const s = this.state;
      if (
        !has(machines, id) ||
        !this.owns("factory") ||
        s.machines.includes(id) ||
        !this.transfer(machines[id].cost)
      )
        return false;
      s.machines.push(id);
      return true;
    }
    get capacity() {
      return capacity(this.state);
    }
    get rushShare() {
      return this.state.machines.includes("drive") ? 0.3 : 0.5;
    }
    rush(expected) {
      if (
        !expected ||
        expected !== this.state.queue[0] ||
        expected.rush ||
        expected.left / this.speed < 3
      )
        return false;
      expected.rush = true;
      this.game.invalidateProductionSnapshot();
      return true;
    }
    work(product) {
      return (
        jobs[product].seconds *
        (this.state.equipment.includes("roller") ? 0.9 : 1) *
        (this.state.machines.includes("conveyor") ? 0.9 : 1)
      );
    }
    get speed() {
      return this.lineSpeed(false);
    }
    lineSpeed(rushed, powered = this.state.power === "processing") {
      return (powered ? 1.25 : 1) * (rushed ? 1.5 : 1);
    }
    duration(job, powered, rushed = job.rush) {
      return job.left / this.lineSpeed(rushed, powered);
    }
    get queueTime() {
      return this.state.queue.reduce((sum, j) => sum + this.duration(j), 0);
    }
    order(product) {
      const s = this.state;
      if (
        !has(jobs, product) ||
        !this.owns("factory") ||
        s.queue.length >= 2 ||
        s.products[product] >= this.room(product) ||
        !this.transfer(jobs[product].cost)
      )
        return false;
      const total = this.work(product);
      s.queue.push({ product, total, left: total, festival: s.event?.route === "industry" });
      if (s.pin === product) s.pin = null;
      return true;
    }
    cancelWaiting() {
      const q = this.state.queue;
      if (q.length !== 2 || !this.transfer(jobs[q[1].product].cost, true)) return false;
      q.pop();
      return true;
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
    reserved(key) {
      const s = this.state;
      const goal =
        this.pinnedContract?.requirements[key] ||
        (specials[s.pin] || jobs[s.pin] || gear[s.pin])?.cost[key] ||
        0;
      let keep = 0;
      if (s.enabled)
        for (const r of s.rules) if (r.goods.includes(key)) keep = Math.max(keep, r.keep);
      return keep + goal;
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
      for (const j of this.state.queue) j.festival = false;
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
      if (s.queue.length && speed > 0) boundary(now + (this.duration(s.queue[0]) * 1000) / speed);
      if (activeSpeed > 0) {
        if (s.event) boundary(now + (s.event.left * 1000) / activeSpeed);
        if (s.enabled) boundary(now + (s.dispatchIn * 1000) / activeSpeed);
      }
    }
    advance(wall, economic, active, extra) {
      const s = this.state;
      if (!s.active && !s.queue.length && !s.event && !s.cooldown && !s.enabled) return;
      const remaining = (value, delta) => (value - delta < 1e-6 ? 0 : value - delta);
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
      const job = s.queue[0];
      if (job) {
        job.left = remaining(job.left, economic * this.lineSpeed(job.rush));
        if (!job.left) {
          s.queue.shift();
          if (job.rush) this.game.invalidateProductionSnapshot();
          s.products[job.product]++;
          this.report(job.product + " ready");
          if (job.festival) this.finishEvent("industry");
        }
      }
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
          s.dispatchIn = 60;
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
