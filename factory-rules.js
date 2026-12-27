// Fixed recipes and save invariants. Work is measured in economic seconds.
(() => {
  const jobs = {
    Cream: {
      cost: { milk: 2 },
      seconds: 90,
      use: "Bake Cream Batch for +20% Factory output, upgrade machines or enter the Bakery Festival.",
    },
    Alloy: {
      cost: { Copper: 6, Iron: 2 },
      seconds: 120,
      use: "Build permanent machines, forge Mine equipment or enter the Industry Festival.",
    },
    Butter: {
      cost: { Cream: 1, milk: 2 },
      seconds: 150,
      use: "Bake Butter Brioche at the Baker for +25% Farm output.",
    },
    Steel: {
      name: "Reinforced Steel",
      cost: { Alloy: 1, Iron: 3 },
      seconds: 180,
      use: "Build Material Recyclers and upgrade high-level machines.",
    },
    Parts: {
      name: "Precision Parts",
      cost: { Alloy: 1, Gold: 1 },
      seconds: 180,
      use: "Build Assembly Robots or fit a faster dispatch system at Logistics.",
    },
    Cell: {
      name: "Energy Cell",
      cost: { Copper: 4, Diamond: 1 },
      seconds: 210,
      use: "Install Power Regulators to make powered lines faster.",
    },
    Glaze: {
      name: "Royal Glaze",
      cost: { honey: 2, Cream: 1, Sugar: 1 },
      seconds: 180,
      use: "Bake a Royal Ring for +30% output on a building of your choice.",
    },
  };
  const machines = {
    conveyor: {
      name: "Industrial Conveyor",
      icon: "factoryUpgrade-1",
      max: 10,
      cost: { Alloy: 2 },
      effect: (l) => Math.round((1 - workFactor(l)) * 100) + "% less work for new orders",
    },
    racks: {
      name: "Storage Racks",
      icon: "factoryUpgrade-2",
      max: 10,
      cost: { Alloy: 1, Cream: 2 },
      effect: (l) => capacity(l) + " slots per product",
    },
    drive: {
      name: "Precision Drive",
      icon: "factoryUpgrade-3",
      max: 5,
      cost: { Alloy: 3, Cream: 3 },
      effect: (l) => Math.round(rushShare(l) * 100) + "% of one Factory per Rush",
    },
    robot: {
      name: "Assembly Robot",
      icon: "production/robot",
      max: 5,
      cost: { Parts: 1 },
      effect: (l) => "Auto target up to " + autoLimit(l) + " per product, within storage",
    },
    recycler: {
      name: "Material Recycler",
      icon: "production/recycler",
      max: 5,
      cost: { Steel: 1 },
      effect: (l) =>
        "Recover 1 primary input every " + cycle(l) + " finished units if space allows",
    },
    regulator: {
      name: "Power Regulator",
      icon: "production/regulator",
      max: 5,
      cost: { Cell: 1 },
      effect: (l) => "Power Plant boosts processing by " + (25 + 5 * l) + "%",
    },
  };
  const milestones = [
    [1, "Processing line"],
    [5, "Four orders per line"],
    [10, "Automatic production"],
    [15, "Second line"],
    [25, "Production modes"],
    [30, "Advanced products"],
    [50, "Third line"],
    [75, "Lowest stock first"],
    [100, "Mega Factory · 20% faster lines"],
  ];
  const modes = {
    balanced: {
      label: "Balanced",
      units: 1,
      inputs: 1,
      speed: 1,
      description: "Standard cost and speed",
    },
    speed: {
      label: "High Speed",
      units: 1,
      inputs: 1,
      speed: 1.35,
      description: "35% faster · 1 extra primary input",
    },
    efficient: {
      label: "Efficiency",
      units: 5,
      inputs: 4,
      speed: 0.75,
      description: "5 for the cost of 4 · 25% slower",
    },
    mass: {
      label: "Mass Production",
      units: 3,
      inputs: 3,
      speed: 1.25,
      description: "3 at once · 25% faster",
    },
  };
  const workFactor = (l) => (l ? 0.9 * 0.96 ** (l - 1) : 1);
  const capacity = (l) => (l ? 15 + 2 * (l - 1) : 10);
  const rushShare = (l) => (l ? (30 - 3 * (l - 1)) / 100 : 0.5);
  const pressLimit = 5;
  const pressFraction = 0.02;
  const autoLimit = (l) => 10 + 5 * l;
  const cycle = (l) => [0, 12, 10, 8, 7, 6][l];
  const lineCount = (count) => (count >= 50 ? 3 : count >= 15 ? 2 : count >= 1 ? 1 : 0);
  const queueLimit = (count) => (count >= 5 ? 4 : 2);
  const unlock = (k) => (k === "Alloy" || k === "Cream" ? 1 : 30);
  const name = (k) => jobs[k]?.name || k;
  const primary = (k) => Object.keys(jobs[k].cost)[0];
  const inputCost = (k, mode) => {
    const cost = {};
    for (const [key, q] of Object.entries(jobs[k].cost)) cost[key] = q * modes[mode].inputs;
    if (mode === "speed") cost[primary(k)]++;
    return cost;
  };
  const upgradeCost = (id, level) => {
    const result = {};
    for (const [k, q] of Object.entries(machines[id].cost)) result[k] = q + level;
    if (level >= 3) result.Steel = (result.Steel || 0) + level - 2;
    return result;
  };
  const keys = Object.keys(jobs);
  const zeros = (table) => Object.fromEntries(Object.keys(table).map((k) => [k, 0]));
  const fresh = (previous) => ({
    machines: previous?.machines ?? zeros(machines),
    products: zeros(jobs),
    lines: Array.from({ length: 3 }, (_, i) => ({
      queue: [],
      rule: previous?.lines[i].rule ? { ...previous.lines[i].rule, enabled: false } : null,
    })),
    autoIn: 30,
    smart: false,
    scrap: 0,
    express: previous?.express ?? false,
  });
  const units = (v, max) => Number.isSafeInteger(v) && v >= 0 && v <= max;
  const object = (v) => !!v && typeof v === "object" && !Array.isArray(v);
  const validSelection = (r) =>
    object(r) &&
    typeof r.product === "string" &&
    Object.hasOwn(jobs, r.product) &&
    typeof r.mode === "string" &&
    Object.hasOwn(modes, r.mode);
  const validRule = (r, s, count) =>
    validSelection(r) &&
    typeof r.enabled === "boolean" &&
    units(r.target, Math.min(capacity(s.machines.racks), autoLimit(s.machines.robot))) &&
    r.target >= modes[r.mode].units &&
    object(r.keep) &&
    Object.keys(r.keep).length === Object.keys(jobs[r.product].cost).length &&
    Object.keys(jobs[r.product].cost).every((k) => units(r.keep[k], 10000)) &&
    (!r.enabled ||
      (count >= Math.max(10, unlock(r.product)) && (r.mode === "balanced" || count >= 25)));
  const scheduled = (s, k) =>
    s.lines.reduce(
      (sum, line) =>
        sum + line.queue.reduce((n, j) => n + (j.product === k ? modes[j.mode].units : 0), 0),
      0,
    );
  function valid(s, count) {
    if (
      !object(s.machines) ||
      Object.keys(s.machines).length !== Object.keys(machines).length ||
      !Object.entries(machines).every(([k, m]) => units(s.machines[k], m.max)) ||
      !object(s.products) ||
      Object.keys(s.products).length !== keys.length ||
      !Array.isArray(s.lines) ||
      s.lines.length !== 3 ||
      !Number.isFinite(s.autoIn) ||
      s.autoIn <= 0 ||
      s.autoIn > 30 ||
      typeof s.smart !== "boolean" ||
      (s.smart && count < 75) ||
      typeof s.express !== "boolean" ||
      !units(s.scrap, 11)
    )
      return false;
    for (const [i, line] of s.lines.entries()) {
      if (
        !object(line) ||
        !Array.isArray(line.queue) ||
        line.queue.length > queueLimit(count) ||
        (line.rule !== null && !validRule(line.rule, s, count)) ||
        (i >= lineCount(count) && (line.queue.length || line.rule?.enabled))
      )
        return false;
      for (const [pos, j] of line.queue.entries()) {
        if (
          !validSelection(j) ||
          count < unlock(j.product) ||
          (j.mode !== "balanced" && count < 25) ||
          typeof j.festival !== "boolean" ||
          (j.festival && s.event?.route !== "industry") ||
          (j.rush !== undefined && (pos !== 0 || j.rush !== true)) ||
          (j.presses !== undefined &&
            (pos !== 0 || j.total === undefined || !units(j.presses, pressLimit) || !j.presses))
        )
          return false;
        const mode = modes[j.mode],
          max = (jobs[j.product].seconds * mode.units) / mode.speed;
        if (
          !Number.isFinite(j.left) ||
          j.left <= 0 ||
          j.left > max ||
          (j.total !== undefined &&
            (!Number.isFinite(j.total) || j.total > max || j.total < j.left))
        )
          return false;
      }
    }
    return keys.every((k) => units(s.products[k], capacity(s.machines.racks) - scheduled(s, k)));
  }
  function migrate(s, version) {
    if (
      !object(s) ||
      !object(s.products) ||
      Object.keys(s.products).length !== 2 ||
      !["Alloy", "Cream"].every((k) => Object.hasOwn(s.products, k)) ||
      !Array.isArray(s.queue) ||
      s.queue.length > 2 ||
      !s.queue.every(
        (j) =>
          object(j) &&
          ["Alloy", "Cream"].includes(j.product) &&
          (version === 3 || (j.rush === undefined && j.total === undefined)),
      )
    )
      return false;
    const installed = version === 2 ? [] : s.machines;
    if (
      !Array.isArray(installed) ||
      new Set(installed).size !== installed.length ||
      !installed.every((k) => ["conveyor", "racks", "drive"].includes(k))
    )
      return false;
    const f = fresh();
    for (const k of installed) f.machines[k] = 1;
    Object.assign(f.products, s.products);
    f.lines[0].queue = s.queue.map((j) => ({ ...j, mode: "balanced" }));
    delete s.queue;
    Object.assign(s, f);
    return true;
  }
  window.FactoryRules = {
    jobs,
    machines,
    milestones,
    modes,
    workFactor,
    capacity,
    rushShare,
    pressLimit,
    pressFraction,
    autoLimit,
    cycle,
    lineCount,
    queueLimit,
    unlock,
    name,
    primary,
    inputCost,
    upgradeCost,
    fresh,
    valid,
    validRule,
    scheduled,
    migrate,
  };
})();
