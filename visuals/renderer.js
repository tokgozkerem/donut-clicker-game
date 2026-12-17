// The renderer only receives visual parameters. No economy, input or save access.
class BakeryRenderer {
  constructor(canvas, anchor) {
    this.canvas = canvas;
    // Keep layout on the DOM canvas. A transferred surface can present frames
    // without committing the page's layer tree for every animation tick.
    const surface = typeof OffscreenCanvasRenderingContext2D !== "undefined" &&
      canvas.transferControlToOffscreen ? canvas.transferControlToOffscreen() : canvas;
    this.ctx = surface.getContext("2d");
    this.anchor = anchor;
    this.paused = false;
    this.time = this.frame = this.slow = 0;
    this.last = this.deadline = 0;
    this.tick = this.tick.bind(this);
    this.impact = this.fill = 0;
    this.toppings = [];
    // Recycle each sprinkle over its entire fall and subsequent purchase bursts.
    this.particles = Array.from({length: 124}, (_, i) => ({
      offset: Math.random(), drift: Math.random() - .5,
      speed: .12 + Math.random() * .21, size: 1 + Math.random() ** 2 * 2.4,
      color: ["#ffe88b", "#ff9476", "#ffe4b2", "#fc728b", "#92d9d4"][i % 5],
    }));
    if (!this.ctx) return;
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    this.observer.observe(anchor);
    document.addEventListener("visibilitychange", () => this.restart());
    surface.addEventListener("contextrestored", () => this.resize());
  }

  set(state) {
    const previous = this.state;
    this.state = state;
    if (!state.enabled || state.still || !previous?.enabled || previous.still || !state.stage) {
      this.fill = state.fill;
      this.impact = 0;
    }
    if (state.enabled && state.stage >= 2 && !this.toppings.length && this.ctx) {
      this.toppings = ["donut5","donut6","donut7","chocoDonut","donut"].map(name => {
        const image = new Image();
        image.onload = () => { if (!this.frame) this.restart(); };
        image.src = "img/" + name + "-128.webp";
        return image;
      });
    }
    // ResizeObserver supplies initial geometry after layout, before paint.
    if (!previous && state.enabled) return;
    if (previous?.enabled !== state.enabled || previous?.quality !== state.quality) {
      this.resize();
    } else if (!this.paused && (previous.still !== state.still || !this.frame || !state.stage)) {
      this.restart();
    }
  }

  resize() {
    const s = this.state;
    if (!s || !this.ctx) return;
    const surface = this.ctx.canvas;
    this.canvas.hidden = !s.enabled;
    if (!s.enabled) {
      surface.width = surface.height = 1;
      this.restart();
      return;
    }
    const rect = this.canvas.getBoundingClientRect();
    const target = this.anchor.getBoundingClientRect();
    this.w = rect.width;
    this.h = rect.height;
    this.x = target.left + target.width / 2 - rect.left;
    this.y = target.top + target.height / 2 - rect.top;
    this.radius = target.width / 2;
    const mobile = innerWidth <= 768;
    this.low = s.quality === "low" || (s.quality === "auto" && this.overloaded);
    this.fps = this.low ? 24 : mobile ? 30 : 60;
    const scale = Math.min(devicePixelRatio, this.low ? 1 : 2,
      Math.sqrt((this.low ? 480000 : 1800000) / Math.max(1, this.w * this.h)));
    const width = Math.round(this.w * scale);
    const height = Math.round(this.h * scale);
    if (surface.width !== width) surface.width = width;
    if (surface.height !== height) surface.height = height;
    this.ctx.setTransform(scale, 0, 0, scale, 0, 0);
    // Cache geometry and ink at resize, keeping the original stroke order.
    const sugarScale = Math.min(1, this.radius / 115);
    let previousInk;
    for (const p of this.particles) {
      p.start = this.x + p.drift * this.w;
      p.width = p.size * sugarScale;
      p.burstWidth = p.size * (sugarScale * 1.24);
      // Both the fall and the purchase burst start at particle zero.
      const ink = p.size < 1.7 ? "#ffdfa7" : p.color;
      p.inkChange = ink === previousInk ? null : ink;
      previousInk = ink;
    }
    // Cache the light falloff; the only per-frame work is placement and opacity.
    this.light ??= this.makeLight();
    this.sheen = this.ctx.createLinearGradient(0, 0, this.w, 0);
    this.sheen.addColorStop(0, "#7a351c");
    this.sheen.addColorStop(.24, "#a24a24");
    this.sheen.addColorStop(.5, "#6b2917");
    this.sheen.addColorStop(.84, "#a34622");
    this.sheen.addColorStop(1, "#642214");
    this.shade = this.ctx.createLinearGradient(0, this.h * .78, 0, this.h);
    this.shade.addColorStop(0, "#210b0600");
    this.shade.addColorStop(.52, "#1f0b09ad");
    this.shade.addColorStop(1, "#180d0cdf");
    this.restart();
  }

  setPaused(paused) {
    if (paused === this.paused) return;
    this.paused = paused;
    if (paused) {
      // Keep the last frame under the panel, including partially visible areas.
      cancelAnimationFrame(this.frame);
      this.frame = 0;
    } else {
      this.restart();
    }
  }

  restart() {
    if (document.hidden || !this.w || !this.h) this.impact = 0;
    cancelAnimationFrame(this.frame);
    this.frame = this.deadline = this.last = 0;
    if (!this.ctx || !this.state?.enabled || document.hidden || !this.w || !this.h) return;
    this.draw();
    if (!this.paused && !this.state.still && this.state.stage) this.frame = requestAnimationFrame(this.tick);
  }

  tick(now) {
    if (now >= this.deadline - 1) {
      const elapsed = this.last ? now - this.last : 0;
      this.last = now;
      const interval = 1000 / this.fps;
      this.deadline = now - this.deadline >= interval ? now + interval : this.deadline + interval;
      const s = this.state;
      // Sustained missed frames, not a single GC pause, trigger the cheaper path.
      if (s.quality === "auto" && !this.low) {
        this.slow = Math.max(0, this.slow + (elapsed > 1800 / this.fps ? 1 : -.25));
        if (this.slow >= 30) {
          this.overloaded = true;
          this.resize();
          return;
        }
      }
      const dt = Math.min(64, elapsed) / 1000;
      this.time += dt * (.55 + s.power * .84) * (s.boost ? 1.65 : 1);
      this.impact = Math.max(0, this.impact - dt / 1.15);
      this.fill += (s.fill - this.fill) * (1 - Math.exp(-5 * dt));
      this.draw();
    }
    this.frame = requestAnimationFrame(this.tick);
  }

  purchase() {
    if (this.state.enabled && !this.state.still && this.frame) this.impact = 1;
  }

  makeLight() {
    const texture = document.createElement("canvas");
    texture.width = texture.height = 640;
    const c = texture.getContext("2d");
    c.translate(320, 320);
    const light = c.createRadialGradient(0, 0, 42, 0, 0, 320);
    light.addColorStop(0, "#fff8a8");
    light.addColorStop(.34, "#ffb644dd");
    light.addColorStop(.65, "#ff781c54");
    light.addColorStop(1, "#ff640000");
    c.fillStyle = light;
    c.globalAlpha = .68;
    c.fillRect(-320, -320, 640, 640);
    c.globalAlpha = .27;
    for (let i = 0; i < 22; i++) {
      c.rotate(Math.PI / 11);
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(320, -19);
      c.lineTo(320, i % 2 ? 26 : 8);
      c.fill();
    }
    return texture;
  }

  draw() {
    const c = this.ctx, s = this.state;
    c.clearRect(0, 0, this.w, this.h);
    if (!s.stage) return;
    const power = Math.min(1, s.power + (s.boost ? .25 : 0));
    const r = this.radius * (1.72 + power * .72 + this.impact * .38);
    c.globalAlpha = Math.min(1, .19 + power * .76 + this.impact * .45);
    c.drawImage(this.light, this.x - r, this.y - r * .88, r * 2, r * 1.76);
    c.globalAlpha = 1;
    if (s.particles) this.sugar(c, power);
    this.chocolate(c);
  }

  sugar(c, power) {
    const limit = this.low ? 36 : this.w < 480 ? 66 : 124;
    const count = Math.ceil(limit * power);
    const opacity = .46 + power * .54;
    c.lineCap = "round";
    for (let i = 0; i < count; i++) {
      const p = this.particles[i];
      const travel = this.time * p.speed;
      const life = (p.offset + travel) % 1;
      const y = this.h * (.17 + life * .75);
      const x = p.start + Math.sin(life * 7 + i) * 12;
      // Leave space around the HUD until the sugar reaches the hero.
      const clear = y < this.y - this.radius ? Math.min(1, Math.abs(x - this.x) / this.radius) ** 4 : 1;
      c.globalAlpha = Math.sin(life * Math.PI) * clear * opacity;
      this.sprinkle(c, p, x, y, i + travel * 8, p.width);
    }
    if (this.impact > 0) {
      const t = 1 - this.impact;
      c.globalAlpha = Math.min(1, this.impact * 3);
      // Ballistic spray from behind the donut. Repeated buys reuse the same pool.
      for (let i = 0; i < (this.low ? 18 : 42); i++) {
        const p = this.particles[i];
        const x = this.x + (i % 2 ? 1 : -1) * this.radius * (.56 + (1 + p.speed * 4) * t);
        const y = this.y + this.radius * (5.8 * t * t - (2.1 + p.offset * 3.3) * t - .27);
        this.sprinkle(c, p, x, y, i + t * 9, p.burstWidth);
      }
    }
    c.globalAlpha = 1;
  }

  sprinkle(c, p, x, y, angle, d) {
    const length = p.size < 1.7 ? .1 : d * 2;
    if (p.inkChange) c.strokeStyle = p.inkChange;
    c.lineWidth = d;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + length * Math.cos(angle), y + length * Math.sin(angle));
    c.stroke();
  }

  // Each ribbon and the donuts dipped into it use the same moving surface.
  surface(u, layer) {
    const wave = this.time * .86 + layer * 1.65;
    const surge = this.impact * Math.sin((1 - this.impact) * 9 - u * 4);
    return this.h * (1 - this.fill + .027 * layer +
      .016 * Math.sin(u * 8 + wave) + .008 * Math.cos(u * 15 - wave)
      - .064 * (2 * u - 1) ** 4 * this.state.power - .04 * surge);
  }

  chocolate(c) {
    const s = this.state;
    // A continuous surface through the view, with a second layer of dark glaze.
    const spacing = this.low ? 22 : 12;
    const steps = Math.ceil(this.w / spacing);
    c.lineJoin = "round";
    for (let layer = 0; layer < 2; layer++) {
      if (layer === 1 && s.stage >= 2) this.batches(c);
      c.beginPath();
      for (let i = 0; i <= steps; i++) {
        c.lineTo(this.w * i / steps, this.surface(i / steps, layer));
      }
      c.lineTo(this.w, this.h + 12);
      c.lineTo(0, this.h + 12);
      c.closePath();
      c.fillStyle = layer ? this.sheen : "#af4718";
      c.fill();
      c.lineWidth = layer ? 8 : 5;
      c.strokeStyle = layer ? "#6d2a14" : "#c8621d";
      c.stroke();
      c.lineWidth = 2;
      c.strokeStyle = layer ? "#d07540" : "#ffa453";
      c.stroke();
      // Narrow specular highlights break up the surface without a canvas blur.
      c.setLineDash([12, 4, 3, 18, 30, 95]);
      c.lineDashOffset = -this.time * 14;
      c.strokeStyle = layer ? "#ffc58a" : "#ffeab5";
      c.stroke();
      c.setLineDash([]);
    }
    c.fillStyle = this.shade;
    c.fillRect(0, this.h * .78, this.w, this.h * .22);
  }

  batches(c) {
    const size = Math.min(52, this.h * .061, this.w * .084);
    const stride = size * (1.32 + 4.2 * (1 - this.state.power) ** 2);
    const travel = this.time * 34;
    const first = Math.floor(travel / stride);
    const count = this.toppings.length;
    for (let i = -1; i < this.w / stride + 1; i++) {
      const index = i - first;
      const image = this.toppings[(index % count + count) % count];
      if (!image?.naturalWidth) continue;
      const x = i * stride + travel % stride;
      const phase = this.time * 1.35 + index * 2.4;
      const d = size * (.84 + .15 * Math.cos(index * 3.67));
      const y = this.surface(x / this.w, 1) - d * (.22 + .17 * Math.sin(phase));
      c.save();
      c.translate(x, y);
      c.rotate(Math.sin(phase) * .43);
      c.drawImage(image, -d / 2, -d / 2, d, d);
      c.restore();
    }
  }
}
