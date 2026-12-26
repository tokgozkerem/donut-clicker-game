(() => {
  const byId = id => document.getElementById(id);
  const write = (node, value) => {
    GameText.text(node, value);
  };
  const setPressed = (button, pressed) => {
    const value = String(pressed);
    if (button.getAttribute("aria-pressed") !== value) button.setAttribute("aria-pressed", value);
  };
  const motion = () => !matchMedia("(prefers-reduced-motion: reduce)").matches;
  const percent = value => {
    const n = Math.round(value * 1000) / 10;
    return (n > 0 ? "+" : "") + n.toFixed(1) + "%";
  };
  const price = (g, n) => n >= 1e6 ? g.formatNumber(n) :
    n > 0 && n < 1 ? n.toPrecision(3) : GameText.formats.short.format(n);

  window.MinePanel = class MinePanel {
    constructor(game) {
      this.game = game;
      this.root = byId("mine-panel");
      this.rows = game.oreTypes.map((ore, i) => {
        const stock = document.createElement("div");
        GameText.html(stock, `<img src="img/${ore.type.toLowerCase()}.webp" alt="">
          <span>${ore.type}</span><b></b><small hidden></small>`);
        byId("mine-stock").append(stock);
        const row = document.createElement("button");
        row.className = "market-ore-card";
        row.dataset.oreType = ore.type;
        GameText.html(row, `
          <span class="mine-kind">
            <img src="img/${ore.type.toLowerCase()}.webp" alt="">
            <span><b>${ore.type}</b> <span class="mine-count"></span>
              <small>${["Low","Medium","High","Very high"][i]} risk</small>
            </span>
          </span>
          <span class="mine-chart">
            <span class="mine-axis" aria-hidden="true"><b></b><b></b></span>
            <svg viewBox="0 0 200 48" preserveAspectRatio="none" aria-hidden="true">
              <defs><linearGradient id="ore-fill-${i}" x2="0" y2="1">
                <stop stop-color="currentColor" stop-opacity=".32"/>
                <stop offset="1" stop-color="currentColor" stop-opacity=".02"/>
              </linearGradient></defs>
              <path d="M52 0V48 M100 0V48 M148 0V48" stroke="currentColor" opacity=".12"/>
              <path class="mine-base" stroke="var(--gold)" stroke-dasharray="4 4" opacity=".7"/>
              <g>
                <path fill="url(#ore-fill-${i})"/>
                <path fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>
                <circle r="3" cx="196" fill="currentColor"/>
              </g>
              <path class="mine-cursor" stroke="var(--cream)" opacity=".8"/>
            </svg>
            <span class="mine-tip" hidden></span>
          </span>
          <span class="mine-quote"><span><img src="img/donutMoney.webp" width="15" height="15" alt="Donuts"> <b></b> <em></em></span>
            <small></small></span>`);
        byId("marketList").append(row);
        const chart = row.querySelector(".mine-chart");
        const tip = chart.lastElementChild;
        const cursor = chart.querySelector(".mine-cursor");
        const hide = () => {
          tip.hidden = true;
          cursor.removeAttribute("d");
        };
        const inspect = e => {
          const rect = chart.querySelector("svg").getBoundingClientRect();
          const data = ore.priceHistory;
          if (!data.length) return;
          const x = Math.min(1, Math.max(0, ((e.clientX - rect.left) / rect.width * 200 - 4) / 192));
          const index = Math.round(x * (data.length - 1));
          const ago = data.length - 1 - index;
          const px = data.length === 1 ? 196 : 4 + 192 * index / (data.length - 1);
          cursor.setAttribute("d", "M" + px + " 0V48");
          const when = ago ? ago + (ago === 1 ? " cycle ago" : " cycles ago") : "Now";
          write(tip, when + " · " + price(game, data[index]) + " · " +
            percent(data[index] / game.getOreReferencePrice(ore) - 1));
          tip.hidden = false;
          clearTimeout(chart.timeout);
          chart.timeout = setTimeout(hide, 2500);
        };
        chart.onpointerdown = chart.onpointermove = inspect;
        chart.onpointerleave = e => { if (e.pointerType === "mouse") hide(); };
        row.onclick = () => {
          if (this.selected !== ore) {
            this.selected = ore;
            this.size = 1;
            this.render();
          }
        };
        return { row, ore, chart, stock, hide };
      });
      this.reset();
      for (const b of byId("mine-sizes").children) b.onclick = () => {
        this.size = Number(b.dataset.size) || "max";
        this.render();
      };
      byId("mine-protect").onchange = e => {
        game.settleBeforeMutation();
        game.protectFactory = e.target.checked;
        this.render();
        game.requestSave();
      };
      byId("mine-keep").onchange = e => {
        const keep = e.target.valueAsNumber;
        game.settleBeforeMutation();
        const stock = game.ores[this.selected.type];
        if (Number.isSafeInteger(keep) && keep >= 0) stock.keep = keep;
        e.target.value = stock.keep || 0;
        this.render();
        game.requestSave();
      };
      for (const id of ["buyBtn", "sellBtn", "sellAllBtn"]) {
        byId(id).onclick = () => {
          const order = byId(id).order;
          const sale = game.transactOres(id === "sellAllBtn" ? "all" : order.quantities,
            order.buy, order.quote);
          if (sale) this.receipt(sale, order.buy);
          else {
            this.render();
            this.message("Quote changed. Review the new total.");
          }
        };
      }
      const guide = byId("marketGuidePanel");
      const toggle = () => {
        const closed = guide.classList.toggle("hidden");
        byId("marketGuideBtn").setAttribute("aria-expanded", !closed);
        byId(closed ? "marketGuideBtn" : "closeMarketGuide").focus();
      };
      byId("marketGuideBtn").onclick = byId("closeMarketGuide").onclick = toggle;
    }

    reset() {
      this.selected = this.game.oreTypes[0];
      this.size = 1;
      this.message("");
      this.rows.forEach(item => item.previous = null);
    }

    open() {
      this.rows.forEach(item => item.previous = null);
      this.root.parentElement.scrollTop = 0;
      byId("marketGuidePanel").classList.add("hidden");
      byId("marketGuideBtn").setAttribute("aria-expanded", "false");
      this.render();
    }

    message(text) {
      const node = byId("mine-receipt");
      clearTimeout(this.timeout);
      write(node, text);
      if (text) this.timeout = setTimeout(() => write(node, ""), 3000);
    }

    receipt({ units, value, profit }, buying) {
      this.message((buying ? "Bought " : "Sold ") + units + " ore · " +
        (buying ? "−" : "+") + price(this.game, value) + " donuts" +
        (profit == null ? "" : " · P/L " + (profit < 0 ? "−" : "+") + price(this.game, Math.abs(profit))));
      if (motion()) byId("mine-receipt").animate([
        { opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }
      ], 350);
    }

    render() {
      const g = this.game;
      if (!g.canPresent() || !g.items.mine.count || this.root.classList.contains("hidden")) return;
      const seconds = Math.ceil((g.workerProductionInterval - g.timeState.mineProgress) / 1000);
      const event = g.mineEvent;
      const progress = byId("mine-progress");
      if (progress.value !== 60 - seconds) progress.value = 60 - seconds;
      write(byId("mine-timer"), seconds);
      byId("mine-timer").classList.toggle("almost-ready", seconds <= 5);
      write(byId("mine-yield"), "+" + g.workers.length * (event?.yield ?? 5));
      write(byId("remainingChances"), g.orePurchaseLimit ? g.orePurchaseLimit + "/10 trades" : "Refill in " + seconds + "s");
      byId("mine-event").toggleAttribute("hidden", !event);
      if (event) {
        const left = (event.left - 1) * 60 + seconds;
        write(byId("mine-event"), event.name + " · " + event.text + " · " +
          Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0"));
      }
      let total = 0, value = 0;
      for (const { ore, stock } of this.rows) {
        const count = g.ores[ore.type].count;
        total += count;
        value += count * ore.price;
        write(stock.querySelector("b"), GameText.formats.balance.format(count));
        const held = count - g.availableOre(ore.type);
        const note = stock.querySelector("small");
        note.toggleAttribute("hidden", held === 0);
        if (held) write(note, g.formatNumber(held) + " held");
      }
      write(byId("oreCount"), GameText.formats.balance.format(total));
      write(byId("mine-value"), price(g, value));
      for (const item of this.rows) this.paint(item);
      this.order();
    }

    paint(item) {
      const { row, ore, previous, chart } = item;
      const g = this.game;
      const base = g.getOreReferencePrice(ore);
      const count = g.ores[ore.type].count;
      const data = ore.priceHistory;
      setPressed(row, ore === this.selected);
      if (previous?.count === count && previous.data === data &&
          previous.price === ore.price && previous.base === base) return;
      item.previous = { count, data, price: ore.price, base };
      write(row.querySelector(".mine-count"), "×" + g.formatNumber(count));
      const change = data.length > 1 ? ore.price / data.at(-2) - 1 : 0;
      const direction = Math.sign(Math.round(change * 1000));
      row.dataset.direction = direction;
      write(row.querySelector("em"), data.length < 2 ? "—" :
        (direction > 0 ? "▲ " : direction < 0 ? "▼ " : "") + percent(change));
      write(row.querySelector(".mine-quote small"), "Base " + price(g, base) + " · " + percent(ore.price / base - 1));
      const label = row.querySelector(".mine-quote b");
      const line = chart.querySelector("g");
      if (previous?.data !== data || previous.base !== base) {
        item.hide();
        // Keep base visible and avoid magnifying tiny changes below one percentage point.
        const offsets = data.map(p => p / base - 1);
        const low = Math.floor(Math.min(-0.005, ...offsets) * 200) / 200;
        const high = Math.ceil(Math.max(0.005, ...offsets) * 200) / 200;
        const y = offset => 4 + 40 * (high - offset) / (high - low);
        const points = offsets.map((offset, i) => [
          offsets.length === 1 ? 196 : 4 + 192 * i / (offsets.length - 1), y(offset)
        ]);
        const path = points.length > 1 ? "M" + points.join(" L") : "";
        write(chart.querySelector(".mine-axis b:first-child"), percent(high));
        write(chart.querySelector(".mine-axis b:last-child"), percent(low));
        chart.querySelector(".mine-base").setAttribute("d", "M0 " + y(0) + "H200");
        line.children[0].setAttribute("d", path ? path + " V48 H4 Z" : "");
        line.children[1].setAttribute("d", path);
        line.lastElementChild.setAttribute("cy", points.at(-1)?.[1] ?? y(0));
      }
      cancelAnimationFrame(item.frame);
      if (previous && previous.price !== ore.price && motion() && previous.base === base) {
        row.animate([{ boxShadow: "inset 0 0 16px var(--move)" }, { boxShadow: "none" }], 450);
        line.animate([{ transform: "translateX(6px)" }, { transform: "none" }], 350);
        const start = performance.now(), end = ore.price;
        const step = now => {
          const t = Math.max(0, Math.min(1, (now - start) / 350));
          write(label, price(g, previous.price * (1 - t) + end * t));
          if (t < 1) item.frame = requestAnimationFrame(step);
        };
        item.frame = requestAnimationFrame(step);
      } else write(label, price(g, ore.price));
      if (previous && previous.data !== data && count > previous.count && motion()) {
        const gain = document.createElement("span");
        gain.className = "mine-gain";
        gain.textContent = "+" + (count - previous.count);
        row.append(gain);
        gain.animate([{ opacity: 1 }, { opacity: 0, transform: "translateY(-18px)" }], 1100)
          .onfinish = () => gain.remove();
      }
    }

    order() {
      const g = this.game, ore = this.selected, stock = g.ores[ore.type];
      const available = g.availableOre(ore.type);
      write(byId("mine-selected"), ore.type + " ×" + g.formatNumber(stock.count));
      const protect = byId("mine-protect"), keep = byId("mine-keep");
      if (protect.checked !== g.protectFactory) protect.checked = g.protectFactory;
      if (document.activeElement !== keep && keep.value !== String(stock.keep || 0))
        keep.value = stock.keep || 0;
      write(byId("mine-free"), g.formatNumber(available) + " available");
      const pnl = (ore.price - (stock.average || 0)) * (stock.bought || 0);
      write(byId("mine-position"), stock.bought ?
        stock.bought + " bought · Avg " + price(g, stock.average) + " · Open P/L " +
        (pnl < 0 ? "−" : "+") + price(g, Math.abs(pnl)) : "");
      for (const b of byId("mine-sizes").children)
        setPressed(b, b.dataset.size === String(this.size));
      const max = this.size === "max";
      const buy = max ? Math.min(g.orePurchaseLimit, Math.floor(g.donutCount / ore.price)) : this.size;
      const sell = max ? available : this.size;
      const show = (id, name, quantities, buying = false) => {
        const b = byId(id);
        const quote = g.quoteOres(quantities, buying);
        b.order = { quantities, buy: buying, quote };
        b.toggleAttribute("disabled", !quote);
        const amount = Object.values(quantities).reduce((a, n) => a + n, 0);
        const reason = !g.orePurchaseLimit ? "No trades" :
          buying && g.isOreTransitionQuote(ore) ? "Sell only" :
          buying && amount > g.orePurchaseLimit ? "Need " + amount + " trades" :
          buying ? "Low funds" : "Low stock";
        write(b, name + (max && id !== "sellAllBtn" ? " ×" + amount : "") +
          "\n" + (quote ? price(g, quote.value) : reason));
      };
      show("buyBtn", "Buy", { [ore.type]: buy }, true);
      show("sellBtn", "Sell", { [ore.type]: sell });
      show("sellAllBtn", "Sell All", g.saleInventory());
    }
  };
})();
