(() => {
  const byId = id => document.getElementById(id);
  const write = (node, value) => {
    if (node.textContent !== String(value)) node.textContent = value;
  };
  const motion = () => !matchMedia("(prefers-reduced-motion: reduce)").matches;
  const percent = value => {
    const n = Math.round(value * 1000) / 10;
    return (n > 0 ? "+" : "") + n.toFixed(1) + "%";
  };
  const short = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
  const price = (g, n) => n >= 1e6 ? g.formatNumber(n) :
    n > 0 && n < 1 ? n.toPrecision(3) : short.format(n);

  window.MinePanel = class MinePanel {
    constructor(game) {
      this.game = game;
      this.root = byId("mine-panel");
      this.rows = game.oreTypes.map((ore, i) => {
        const row = document.createElement("button");
        row.className = "market-ore-card";
        row.dataset.oreType = ore.type;
        row.innerHTML = `
          <span class="mine-kind">
            <img src="img/${ore.type.toLowerCase()}.webp" alt="">
            <span><b>${ore.type}</b> <span class="mine-count"></span>
              <small>${["Low","Medium","High","Very high"][i]} risk</small>
            </span>
          </span>
          <span class="mine-chart"><svg viewBox="0 0 180 40" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0 20H180" stroke="currentColor" stroke-dasharray="4 4" opacity=".55"/>
            <g><path fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>
            <circle r="3" cx="176" fill="currentColor"/></g>
          </svg><span hidden></span></span>
          <span class="mine-quote"><span><img src="img/donutMoney.webp" width="15" height="15" alt="Donuts"> <b></b> <em></em></span>
            <small></small></span>`;
        byId("marketList").append(row);
        const chart = row.querySelector(".mine-chart");
        const tip = chart.lastElementChild;
        const hide = () => tip.hidden = true;
        const inspect = e => {
          const rect = chart.getBoundingClientRect();
          const data = ore.priceHistory;
          if (!data.length) return;
          const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
          const index = Math.round(x * (data.length - 1));
          const ago = data.length - 1 - index;
          write(tip, (ago ? "−" + ago + " cycles" : "Now") + " · " + price(game, data[index]));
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
        return { row, ore, chart, tip };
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
      byId("mine-progress").value = 60 - seconds;
      write(byId("mine-timer"), seconds);
      byId("mine-timer").classList.toggle("almost-ready", seconds <= 5);
      write(byId("mine-yield"), "+" + g.workers.length * (event?.yield ?? 5));
      write(byId("remainingChances"), g.orePurchaseLimit ? g.orePurchaseLimit + "/10 trades" : "Refill in " + seconds + "s");
      byId("mine-event").hidden = !event;
      if (event) {
        const left = (event.left - 1) * 60 + seconds;
        write(byId("mine-event"), event.name + " · " + event.text + " · " +
          Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0"));
      }
      let total = 0, value = 0, scale = 0.1;
      for (const { ore } of this.rows) {
        const count = g.ores[ore.type].count;
        total += count;
        value += count * ore.price;
        const base = g.getOreReferencePrice(ore);
        for (const p of ore.priceHistory) scale = Math.max(scale, Math.abs(p / base - 1));
      }
      write(byId("oreCount"), g.formatNumber(total));
      write(byId("mine-value"), price(g, value));
      for (const item of this.rows) this.paint(item, scale);
      this.order();
    }

    paint(item, scale) {
      const { row, ore, previous, chart } = item;
      const g = this.game;
      const base = g.getOreReferencePrice(ore);
      const count = g.ores[ore.type].count;
      const data = ore.priceHistory;
      row.setAttribute("aria-pressed", ore === this.selected);
      if (previous?.count === count && previous.data === data && previous.scale === scale &&
          previous.price === ore.price && previous.base === base) return;
      item.previous = { count, data, scale, price: ore.price, base };
      write(row.querySelector(".mine-count"), "×" + g.formatNumber(count));
      const change = data.length > 1 ? ore.price / data.at(-2) - 1 : 0;
      const direction = Math.sign(Math.round(change * 1000));
      row.dataset.direction = direction;
      write(row.querySelector("em"), data.length < 2 ? "—" :
        (direction > 0 ? "▲ " : direction < 0 ? "▼ " : "") + percent(change));
      write(row.querySelector(".mine-quote small"), "Base " + price(g, base) + " · " + percent(ore.price / base - 1));
      const label = row.querySelector(".mine-quote b");
      const points = data.map((p, i) => {
        const x = data.length === 1 ? 176 : 4 + 172 * i / (data.length - 1);
        return [x, 20 - 16 * (p / base - 1) / scale];
      });
      const line = chart.querySelector("g");
      line.firstElementChild.setAttribute("d", points.length ? "M" + points.join(" L") : "");
      line.lastElementChild.setAttribute("cy", points.at(-1)?.[1] ?? 20);
      if (previous?.data !== data) item.tip.hidden = true;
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
      byId("mine-protect").checked = g.protectFactory;
      if (document.activeElement !== byId("mine-keep")) byId("mine-keep").value = stock.keep || 0;
      write(byId("mine-free"), g.formatNumber(available) + " available");
      const pnl = (ore.price - (stock.average || 0)) * (stock.bought || 0);
      write(byId("mine-position"), stock.bought ?
        stock.bought + " bought · Avg " + price(g, stock.average) + " · Open P/L " +
        (pnl < 0 ? "−" : "+") + price(g, Math.abs(pnl)) : "No open purchases");
      for (const b of byId("mine-sizes").children)
        b.setAttribute("aria-pressed", b.dataset.size === String(this.size));
      const max = this.size === "max";
      const buy = max ? Math.min(g.orePurchaseLimit, Math.floor(g.donutCount / ore.price)) : this.size;
      const sell = max ? available : this.size;
      const show = (id, name, quantities, buying = false) => {
        const b = byId(id);
        const quote = g.quoteOres(quantities, buying);
        b.order = { quantities, buy: buying, quote };
        b.disabled = !quote;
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
