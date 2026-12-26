// Stable sprite order in the save. Source bounds follow the transparent gutters.
class FarmDecor {
  static props = [
    ["Windmill", 22, 10, 274, 302, 65], ["Fountain", 321, 27, 298, 282, 46],
    ["Pond", 624, 42, 312, 259, 52], ["Street lamp", 1005, 3, 181, 309, 44],
    ["Cherry tree", 9, 318, 304, 313, 56], ["Apple tree", 319, 320, 301, 310, 54],
    ["Maple", 625, 318, 309, 313, 58], ["Snow pine", 957, 318, 274, 313, 58],
    ["Sunflowers", 9, 639, 300, 269, 26], ["Tulips", 319, 649, 299, 256, 21],
    ["Lavender", 637, 645, 282, 261, 24], ["Mushrooms", 945, 651, 283, 254, 19],
    ["Bench", 6, 972, 311, 255, 31], ["Scarecrow", 319, 926, 300, 319, 41],
    ["Golden hen", 626, 930, 293, 314, 38], ["Crystal well", 944, 914, 294, 333, 49]
  ];

  // Donuts, in sprite order. Each additional copy costs another 25% of base.
  static prices = [45000, 18000, 12000, 2400, 6000, 4500, 5500, 5000,
    800, 400, 600, 300, 1800, 3200, 75000, 125000];

  static counts(items) {
    const counts = FarmDecor.props.map(() => 0);
    for (const p of items) counts[p.id]++;
    return counts;
  }

  static defaults() {
    return { season: 0, rail: 0, path: 0, houses: Array.from({length: 5}, () => ({paint: 0, roof: 0})), items: [], owned: FarmDecor.counts([]) };
  }

  static lock(id, farm) {
    if (id === 14 && !(farm.mastery?.level >= 10)) return "Reach Farm Mastery 10";
    if (id === 15 && Object.values(farm.habitats || {}).filter(h => h?.level === 3).length < 5)
      return "Discover all five companions";
    return "";
  }

  static valid(d, farm) {
    const range = (n, max, min = 0) => Number.isInteger(n) && n >= min && n <= max;
    return !!d && [d.season, d.rail, d.path].every(n => range(n, 3)) &&
      Array.isArray(d.houses) && d.houses.length === 5 &&
      d.houses.every(h => h && range(h.paint, 6) && range(h.roof, 2)) &&
      Array.isArray(d.items) && d.items.length <= 60 &&
      d.items.every(p => p && range(p.id, FarmDecor.props.length - 1) &&
        range(p.x, 479) && range(p.y, 269, 124) && range(p.size, 4) &&
        typeof p.flip === "boolean" && !FarmDecor.lock(p.id, farm)) &&
      (d.owned === undefined || (Array.isArray(d.owned) && d.owned.length === FarmDecor.props.length &&
        FarmDecor.counts(d.items).every((placed, id) => range(d.owned[id], 60, placed))));
  }

  constructor(view) {
    this.view = view;
    this.game = view.game;
    this.revision = 0;
    this.root = document.getElementById("farm-overview");
    this.editor = document.getElementById("garden-editor");
    this.surface = document.getElementById("garden-surface");
    this.options = document.getElementById("garden-options");
    this.balance = document.getElementById("garden-balance");
    this.tip = document.getElementById("garden-tip");
    this.launch = document.getElementById("decorate-farm");
    this.launch.onclick = () => this.open();
    this.atlas = new Image();
    this.atlas.onload = () => {
      this.revision++;
      if (this.active) this.renderOptions();
    };
    this.atlas.onerror = () => {
      if (this.active) this.refresh();
    };
    this.atlas.src = "img/farm-decor.png";
    this.editor.onclick = event => {
      const button = event.target.closest("button");
      if (!button) return;
      if (this.dragging) this.cancel();
      const {panel, tool, field, value} = button.dataset;
      if (panel) {
        this.panel = panel;
        this.selected = this.brush = null;
        this.renderOptions();
      } else if (tool) this.tool(tool);
      else if (field) this.choose(field, Number(value));
    };
    this.surface.onpointerdown = e => this.start(e);
    this.surface.onpointermove = e => this.drag(e);
    this.surface.onpointerup = e => this.end(e);
    this.surface.onpointercancel = () => this.cancel();
    this.surface.onkeydown = e => this.keyboard(e);
  }

  get data() { return this.game.farmState.decor; }
  get active() { return !this.editor.hidden; }
  get item() { return this.data.items[this.selected]; }

  open() {
    this.view.select(null);
    this.editor.hidden = this.surface.hidden = false;
    this.view.herd.inert = true;
    document.getElementById("farm-buildings").inert = true;
    this.root.classList.add("decorating");
    this.undo = [];
    this.redo = [];
    this.selected = this.brush = null;
    this.cursor = { x: 240, y: 198 };
    this.house = Math.max(0, this.view.levels.findIndex(level => level >= 0));
    this.panel = "garden";
    this.renderOptions();
    this.editor.querySelector("[data-panel]").focus({preventScroll:true});
  }

  close() {
    if (!this.active) return;
    this.cancel();
    this.editor.hidden = this.surface.hidden = true;
    this.view.herd.inert = false;
    document.getElementById("farm-buildings").inert = false;
    this.root.classList.remove("decorating");
    this.undo = this.redo = null;
    this.view.backgroundKey = null;
  }

  change(edit) {
    this.undo.push(structuredClone(this.data));
    if (this.undo.length > 60) this.undo.shift();
    this.redo.length = 0;
    edit();
    this.changed();
  }

  changed() {
    this.revision++;
    this.view.nextFrame = 0;
    this.game.requestSave();
    this.refresh();
  }

  tool(tool) {
    if (tool === "done") {
      this.close();
      this.launch.focus({preventScroll:true});
      return;
    }
    if (tool === "undo" || tool === "redo") {
      const from = this[tool];
      if (!from.length) return;
      this[tool === "undo" ? "redo" : "undo"].push(this.data);
      // History changes the layout only. Purchases stay in inventory.
      this.game.farmState.decor = {...from.pop(), owned:this.data.owned};
      this.selected = null;
      this.changed();
    } else if (tool === "move") {
      this.brush = null;
      this.refresh();
    } else if (tool === "copy" && this.item) {
      const item = this.item;
      for (const [dx,dy] of [[32,8],[-32,8],[0,24],[0,-24]]) {
        const copy = {...item, x:item.x+dx, y:item.y+dy};
        this.constrain(copy);
        if (!this.occupied(copy)) return this.place(copy, true);
      }
      GameText.text(this.tip, "Choose an open spot");
    } else if (this.item) {
      this.change(() => {
        const item = this.item;
        if (tool === "remove") {
          this.data.items.splice(this.selected, 1);
          this.selected = null;
        } else if (tool === "flip") item.flip = !item.flip;
        else item.size += tool === "larger" ? 1 : -1;
        if (this.item) this.constrain(this.item);
      });
    }
  }

  occupied(p, except = null) {
    return this.data.items.some(q => q !== except && Math.hypot(q.x-p.x, q.y-p.y) < 14);
  }

  offer(id, placed) {
    const owned = this.data.owned[id];
    const stored = owned - placed;
    const cost = stored ? 0 : FarmDecor.prices[id] * (1 + owned / 4);
    return {stored, cost};
  }

  place(p, copy = false) {
    const {items, owned} = this.data;
    if (items.length >= 60 || FarmDecor.lock(p.id, this.game.farmState) || !this.atlas.naturalWidth) return;
    if (this.occupied(p)) return GameText.text(this.tip, "Choose an open spot");
    const {cost} = this.offer(p.id, FarmDecor.counts(items)[p.id]);
    if (cost) {
      this.game.settleBeforeMutation();
      if (this.game.donutCount < cost) return this.refresh();
      this.game.donutCount -= cost;
      owned[p.id]++;
    }
    this.change(() => {
      items.push(p);
      if (copy) this.selected = items.length - 1;
      this.brush = null;
    });
    if (cost) this.game.updateDisplay(!this.game._settlingTime);
  }

  choose(field, value) {
    if (field === "prop") {
      this.selected = null;
      this.brush = value;
      this.refresh();
    } else if (field === "house") {
      this.house = value;
      this.refresh();
    } else {
      this.change(() => {
        const target = this.panel === "house" ? this.data.houses[this.house] : this.data;
        target[field] = value;
      });
    }
  }

  renderOptions() {
    this.revision++;
    this.options.replaceChildren();
    const group = (field, label, values) => {
      const row = document.createElement("div");
      if (label) {
        const title = document.createElement("span");
        GameText.text(title, label);
        row.append(title);
      }
      values.forEach((name, value) => {
        const button = document.createElement("button");
        button.dataset.field = field;
        button.dataset.value = value;
        GameText.attr(button, "title", name);
        GameText.attr(button, "aria-label", name);
        if (field === "prop") {
          const icon = document.createElement("canvas");
          icon.width = icon.height = 64;
          this.sprite(icon.getContext("2d"), {id:value,x:32,y:61}, 56);
          button.append(icon, document.createElement("small"));
          if (FarmDecor.lock(value, this.game.farmState)) button.className = "garden-locked";
        } else if (field === "paint" && value) {
          button.style.setProperty("--paint", ["","#cf4551","#23958a","#9256b5","#4c87d6","#dc7b22","#474d69"][value]);
        } else GameText.text(button, name);
        row.append(button);
      });
      this.options.append(row);
    };
    if (this.panel === "garden") {
      group("prop", "", FarmDecor.props.map(p => p[0]));
    } else if (this.panel === "land") {
      group("season", "Season", ["Spring", "Summer", "Autumn", "Winter"]);
      group("rail", "Fence", ["Timber", "Picket", "Iron", "None"]);
      group("path", "Path", ["Dirt", "Stone", "Brick", "Marble"]);
    } else {
      group("house", "", this.view.plots.map(p => p.def.name));
      group("paint", "Color", ["Original", "Red", "Teal", "Purple", "Blue", "Amber", "Slate"]);
      group("roof", "Roof", ["Classic", "Round", "Terrace"]);
    }
    this.refresh();
  }

  updateBalance() {
    this.balance.hidden = this.panel !== "garden";
    if (this.balance.hidden) return;
    const amount = this.game.donutCount;
    GameText.text(this.balance, this.game.formatNumber(Math.floor(amount)) + " donuts");
    if (amount < this.lastBalance || amount >= this.nextCost) this.updatePrices();
    this.lastBalance = amount;
  }

  updatePrices() {
    if (this.panel !== "garden") return;
    const placed = FarmDecor.counts(this.data.items);
    const balance = this.game.donutCount;
    this.nextCost = Infinity;
    this.options.querySelectorAll("[data-field=prop]").forEach(b => {
      const id = Number(b.dataset.value);
      const {stored,cost} = this.offer(id, placed[id]);
      const locked = FarmDecor.lock(id, this.game.farmState);
      const label = locked || (stored ? "In storage ×" + stored : cost + " donuts");
      const price = b.querySelector("small");
      if (cost > balance) this.nextCost = Math.min(this.nextCost, cost);
      const short = cost < 10000 ? cost : cost < 1e6 ? Number((cost / 1000).toFixed(1)) + "K" : Number((cost / 1e6).toFixed(1)) + "M";
      price.textContent = locked ? "—" : stored ? "×" + stored : short;
      b.classList.toggle("stored", !!stored);
      b.classList.toggle("unaffordable", cost > balance);
      GameText.attr(b, "title", FarmDecor.props[id][0] + " · " + label);
      GameText.attr(b, "aria-label", FarmDecor.props[id][0] + " · " + label);
    });
    const id = this.item?.id ?? this.brush;
    const {stored,cost} = id == null ? {} : this.offer(id, placed[id]);
    const full = this.data.items.length >= 60;
    const copy = this.editor.querySelector('[data-tool="copy"]');
    copy.disabled = !this.item || full || cost > balance;
    const price = stored ? "In storage ×" + stored : cost + " donuts";
    const hint = !this.atlas.naturalWidth ? "Decor unavailable" :
      FarmDecor.lock(id, this.game.farmState) || (full && !this.item ? "Garden full" :
      this.item ? "Drag to move" + (full ? "" : " · Copy · " + price) :
      this.brush !== null ? (cost > balance ? "Not enough donuts" : stored ? "Tap the pasture to place" :
        "Tap to buy and place") + " · " + price : "Choose a decoration or drag one to move");
    GameText.text(this.tip, [id != null && FarmDecor.props[id][0], hint, this.data.items.length + "/60"].filter(Boolean).join(" · "));
    this.lastBalance = balance;
  }

  refresh() {
    const item = this.item;
    const full = this.data.items.length >= 60;
    const current = {...this.data, ...this.data.houses[this.house], prop:this.brush, house:this.house};
    this.editor.querySelectorAll("[data-field]").forEach(b =>
      b.setAttribute("aria-pressed", String(current[b.dataset.field] === Number(b.dataset.value))));
    this.editor.querySelectorAll("[data-panel]").forEach(b =>
      b.setAttribute("aria-pressed", String(this.panel === b.dataset.panel)));
    document.getElementById("garden-item").hidden = this.panel !== "garden";
    const disabled = {undo: !this.undo.length, redo: !this.redo.length, smaller: !item || item.size === 0,
      larger: !item || item.size === 4, flip: !item, remove: !item, copy: !item || full};
    this.editor.querySelectorAll("[data-tool]").forEach(b => b.disabled = !!disabled[b.dataset.tool]);
    if (this.panel === "garden") this.updatePrices();
    else GameText.text(this.tip, this.panel === "house" ? "Select a building to preview its style" :
      "Landscape changes are cosmetic");
    this.updateBalance();
    this.view.nextFrame = 0;
  }

  bounds(p) {
    const [, , , w, h, height] = FarmDecor.props[p.id];
    const dh = Math.round(height * (0.6 + p.size * 0.2));
    return { w: Math.round(dh * w / h), h: dh };
  }

  constrain(p) {
    const {w,h} = this.bounds(p);
    const half = Math.ceil(w / 2);
    p.x = Math.max(half, Math.min(480 - half, Math.round(p.x)));
    p.y = Math.max(123 + h, Math.min(269, Math.round(p.y)));
  }

  point(e) {
    const rect = this.surface.getBoundingClientRect();
    return { x:Math.round((e.clientX-rect.left)*480/rect.width), y:Math.round((e.clientY-rect.top)*270/rect.height) };
  }

  hit({x,y}) {
    const order = this.data.items.map((p,i) => i).sort((a,b) => this.data.items[b].y - this.data.items[a].y || b-a);
    return order.find(i => {
      const p = this.data.items[i], {w,h} = this.bounds(p);
      return Math.abs(x-p.x) <= w/2 + 3 && y >= p.y-h-3 && y <= p.y+3;
    }) ?? null;
  }

  start(e) {
    if (!e.isPrimary || e.button !== 0 || this.dragging) return;
    const pos = this.point(e);
    if (this.panel === "house") {
      this.choose("house", Math.max(0, Math.min(4, Math.floor((pos.x-15)/90))));
      return;
    }
    if (this.panel !== "garden" || pos.y < 121) return;
    this.surface.setPointerCapture(e.pointerId);
    this.cursor = pos;
    if (this.brush === null) this.selected = this.hit(pos);
    if (this.item || this.brush !== null) {
      this.dragging = { pointer:e.pointerId, pos, original:this.item };
      if (this.item) this.revision++;
      this.drag(e);
    }
    this.refresh();
  }

  drag(e) {
    const d = this.dragging;
    if (!d || d.pointer !== e.pointerId) return;
    const {x,y} = this.point(e);
    if (d.original) {
      this.preview = {...d.original, x:d.original.x+x-d.pos.x, y:d.original.y+y-d.pos.y};
    } else if (this.data.items.length < 60 && !FarmDecor.lock(this.brush, this.game.farmState)) {
      this.preview = {id:this.brush, x, y, size:2, flip:false};
    }
    if (this.preview) {
      this.constrain(this.preview);
      this.view.nextFrame = 0;
    }
  }

  end(e) {
    if (this.dragging?.pointer !== e.pointerId) return;
    const p = this.preview;
    this.cancel();
    if (!p || (this.item && p.x === this.item.x && p.y === this.item.y)) return;
    if (!this.item) return this.place(p);
    if (this.occupied(p, this.item)) return GameText.text(this.tip, "Choose an open spot");
    this.change(() => this.data.items[this.selected] = p);
  }

  cancel() {
    this.preview = this.dragging = null;
    this.revision++;
  }

  keyboard(e) {
    if (this.dragging || this.panel !== "garden") return;
    const step = e.shiftKey ? 10 : 2;
    const delta = {ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]}[e.key];
    if (delta) {
      const [dx,dy] = delta;
      if (this.item) {
        const p = {...this.item, x:this.item.x+dx, y:this.item.y+dy};
        this.constrain(p);
        if (!this.occupied(p, this.item)) this.change(() => this.data.items[this.selected] = p);
      }
      else {
        this.cursor.x = Math.max(0,Math.min(479,this.cursor.x+dx));
        this.cursor.y = Math.max(125,Math.min(269,this.cursor.y+dy));
      }
    } else if (e.key === "Enter" || e.key === " ") {
      if (this.brush === null) {
        this.selected = this.item ? null : this.hit(this.cursor);
        this.refresh();
      } else if (this.data.items.length < 60 && !FarmDecor.lock(this.brush,this.game.farmState)) {
        const p = {...this.cursor,id:this.brush,size:2,flip:false};
        this.constrain(p);
        this.place(p);
      }
    } else return;
    e.preventDefault();
    e.stopPropagation();
  }

  sprite(ctx, p, height = this.bounds(p).h) {
    if (!this.atlas.naturalWidth) return;
    const [,sx,sy,sw,sh] = FarmDecor.props[p.id];
    const width = Math.round(height*sw/sh);
    ctx.save();
    ctx.translate(p.x,p.y);
    if (p.flip) ctx.scale(-1,1);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(this.atlas, sx,sy,sw,sh, -Math.round(width/2),-height,width,height);
    ctx.restore();
  }

  draw(ctx, lights, wind = 0) {
    const items = this.data.items.slice();
    // Keep scenery cached during a drag. The moving sprite is drawn over it.
    if (this.dragging && this.item) items.splice(this.selected, 1);
    for (const p of items.sort((a,b) => a.y-b.y)) {
      const {w,h} = this.bounds(p);
      ctx.fillStyle = "#39253940";
      ctx.beginPath();
      ctx.ellipse(p.x,p.y-2,w*0.45,3,0,0,Math.PI*2);
      ctx.fill();
      if (wind && p.id >= 4 && p.id <= 7) {
        ctx.save();
        ctx.translate(p.x,p.y);
        ctx.rotate(wind * 0.035);
        ctx.translate(-p.x,-p.y);
        this.sprite(ctx,p,h);
        ctx.restore();
      } else this.sprite(ctx,p,h);
      if (p.id === 3 || p.id === 15) {
        const y = Math.round(p.y - h * (p.id === 3 ? 0.72 : 0.25));
        const glow = lights.createRadialGradient(p.x,y,0,p.x,y,h*0.74);
        glow.addColorStop(0,p.id === 3 ? "#fffac1" : "#f5c2ff");
        glow.addColorStop(0.25,p.id === 3 ? "#ffb431aa" : "#bd54ff99");
        glow.addColorStop(1,"#ffcf6500");
        lights.fillStyle = glow;
        lights.fillRect(p.x-h,y-h,h*2,h*2);
      }
    }
  }

  drawSelection(ctx) {
    if (this.preview) this.sprite(ctx, this.preview);
    const p = this.preview || this.item;
    if (this.panel === "land") return;
    ctx.strokeStyle = this.preview && this.occupied(p, this.item) ? "#ff5647" : "#fff4a8";
    ctx.lineWidth = 2;
    if (this.panel === "house") ctx.strokeRect(this.view.plots[this.house].x-40,45,80,78);
    else if (p) {
      const {w,h} = this.bounds(p);
      ctx.strokeRect(p.x-Math.round(w/2)-2,p.y-h-2,w+4,h+4);
    } else if (this.surface.matches(":focus-visible")) ctx.strokeRect(this.cursor.x-4,this.cursor.y-4,8,8);
  }
}
