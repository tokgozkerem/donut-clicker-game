// Deterministic factory tests. No browser, timers or persistent data.
const assert = require("node:assert/strict");
global.window = {};
require("../factory-rules.js");
require("../production-network.js");
const F = window.FactoryRules;
const { ProductionNetwork } = window.DonutNetwork;
function make(count = 100) {
  const game = {
    items: Object.fromEntries(
      ["factory", "mine", "powerPlant", "portal", "baker", "farm", "logisticCenter"].map((k) => [
        k,
        { count: k === "factory" ? count : 1 },
      ]),
    ),
    farmState: { storage: { milk: 18, honey: 8 } },
    ingredients: { Sugar: { count: 5 }, Dough: { count: 5 } },
    ores: Object.fromEntries(["Iron", "Gold", "Copper", "Diamond"].map((k) => [k, { count: 200 }])),
    getEffectiveStorageCap: () => 18,
    getFarmCount: () => 1,
    getGameTime: () => 0,
    invalidateProductionSnapshot() {},
    timeState: { inactive: true },
    formatNumber: String,
  };
  return new ProductionNetwork(game);
}
const valid = (n) => ProductionNetwork.valid(n.state, n.game.items, n.game.items);
const rule = (product, target, keep = {}, mode = "balanced") => ({
  product,
  target,
  keep: { ...Object.fromEntries(Object.keys(F.jobs[product].cost).map((k) => [k, 0])), ...keep },
  enabled: true,
  mode,
});
function run(n, seconds, slice = Infinity) {
  while (seconds > 1e-7) {
    let delta = Math.min(seconds, slice);
    n.boundaries(0, 1, 0, (t) => (delta = Math.min(delta, t / 1000)));
    assert(delta > 0);
    n.advance(delta, delta, 0, 0);
    seconds -= delta;
  }
  assert(valid(n));
}
for (const [count, lines] of [
  [0, 0],
  [1, 1],
  [14, 1],
  [15, 2],
  [49, 2],
  [50, 3],
]) {
  const n = make(count);
  assert.equal(n.lineCount, lines);
  assert(!n.order("Alloy", lines));
  assert.equal(n.configureLine(0, rule("Cream", 2)), count >= 10);
  assert(valid(n));
}
{
  const n = make(5);
  for (let i = 0; i < 4; i++) assert(n.order("Alloy"));
  assert(!n.order("Cream"));
  assert(!n.order("Cream", 0, "mass"));
  assert(!n.order("Steel"));
  assert(!n.configureLine(0, rule("Alloy", 5)));
  assert(valid(n));
}
{
  const n = make();
  assert(n.order("Cream"));
  assert(n.order("Alloy", 0, "efficient"));
  assert.equal(n.stock("Copper"), 176);
  const old = n.state.lines[0].queue[1];
  assert(n.cancelWaiting(0, old));
  assert(!n.cancelWaiting(0, old));
  assert.equal(n.stock("Copper"), 200);
  assert(n.order("Alloy", 1, "mass"));
  assert(n.order("Alloy", 2, "speed"));
  assert.equal(n.stock("Copper"), 175);
  assert(n.rush(n.state.lines[0].queue[0]));
  assert(n.rush(n.state.lines[1].queue[0]));
  assert.equal(n.rushedOutputShare(100), 0.99);
  run(n, 51);
  assert.equal(n.stock("Cream"), 1);
  assert.equal(n.rushCount, 1);
  run(n, 300);
  assert.equal(n.stock("Alloy"), 4);
  assert.equal(n.rushCount, 0);
}
function parallel(slice) {
  const n = make();
  n.configureLine(0, rule("Alloy", 7, { Copper: 20, Iron: 10 }));
  n.configureLine(1, rule("Alloy", 7));
  n.configureLine(2, rule("Steel", 4));
  run(n, 6000, slice);
  assert.equal(n.stock("Alloy"), 7);
  assert.equal(n.stock("Steel"), 4);
  assert.equal(n.stock("Copper"), 134);
  assert.equal(n.finishedOrders, 15);
  n.flushFactoryReport();
  assert.match(n.lastFactoryReport, /11 Alloy/);
  assert.equal(n.summary.length, 1);
  return n.state;
}
assert.deepEqual(parallel(1), parallel(Infinity));
{
  const n = make(10);
  n.game.ores.Copper.count = 19;
  n.game.ores.Iron.count = 5;
  assert(n.configureLine(0, rule("Alloy", 3, { Copper: 10, Iron: 3 })));
  run(n, 300);
  assert.equal(n.stock("Copper"), 13);
  assert.equal(n.stock("Iron"), 3);
  assert.equal(n.stock("Alloy"), 1);
  n.game.ores.Copper.count += 6;
  n.game.ores.Iron.count += 2;
  run(n, 180);
  assert.equal(n.stock("Alloy"), 2);
  n.reset();
  assert.equal(n.state.lines[0].rule.enabled, false);
  assert.equal(n.state.lines[0].rule.keep.Copper, 10);
  assert(valid(n));
}
{
  const n = make();
  n.state.products.Alloy = 9;
  assert(n.order("Alloy", 0));
  assert(!n.order("Alloy", 1));
  assert.equal(n.room("Alloy"), 9);
  n.state.products.Alloy++;
  assert(!valid(n));
  n.state.products.Alloy--;
  assert(n.install("conveyor"));
  const old = n.state.lines[0].queue[0].total;
  assert(n.install("conveyor"));
  assert.equal(old, 120);
  assert(n.work("Alloy") < 108);
  n.state.lines[2].rule = rule("Alloy", 11);
  assert(!valid(n));
}
{
  const n = make();
  n.state.products.Cream = 4;
  n.state.products.Alloy = 5;
  for (const product of ["Butter", "Glaze", "Steel", "Parts", "Cell"]) {
    assert(n.order(product));
    run(n, 220);
    assert.equal(n.stock(product), 1);
  }
  for (const id of ["robot", "regulator", "recycler"]) assert(n.install(id));
  assert(n.connect("processing"));
  assert.equal(n.speed, 1.56);
  assert(n.bake("butter", "farm"));
  run(n, 310);
  assert(n.bake("royal", "mine"));
  assert(n.order("Parts", 0, "mass"));
  run(n, 320);
  assert(n.installExpress());
  assert(!n.installExpress());
  assert(valid(n));
  n.reset();
  assert(n.state.express);
  assert.equal(n.state.machines.robot, 1);
}
{
  const n = make();
  n.state.smart = true;
  n.state.products.Alloy = 4;
  n.game.ores.Copper.count = 0;
  n.configureLine(0, rule("Alloy", 5));
  n.configureLine(1, rule("Cell", 5));
  n.game.ores.Copper.count = 6;
  run(n, 30);
  assert.equal(n.state.lines[1].queue[0].product, "Cell");
  assert.equal(n.state.lines[0].queue.length, 0);
}
console.log("Factory rules, parallel simulation and automation passed");
{
  const n = make(10);
  n.game.farmState.storage.milk = 4;
  assert(n.pin("Cream"));
  assert(n.configureLine(0, rule("Cream", 1, { milk: 2 })));
  assert.equal(n.stock("milk"), 2);
  assert.equal(n.state.pin, null);
  assert.equal(n.available("milk"), 0);
  run(n, 100);
  assert.equal(n.stock("Cream"), 1);
}
