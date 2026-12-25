// Ambient life in 480 × 270 farm space. No simulation clock, random rolls or save state.
window.FarmWildlife = (() => {
  const { sin, cos, round } = Math;

  function pixel(ctx, color, x, y, w = 1, h = 1) {
    ctx.fillStyle = color;
    ctx.fillRect(round(x), round(y), w, h);
  }

  // A shallow arc between the peaks. Bake stepped bands once, then fade the
  // whole arc with the weather. The lower ends dissolve into the mountain haze.
  let rainbow;
  function makeRainbow() {
    const arc = document.createElement("canvas");
    arc.width = 263;
    arc.height = 53;
    const ctx = arc.getContext("2d");
    const bands = ["#ff736a", "#ffad46", "#fff087", "#73e49b", "#5ebaff", "#ab8bf6"];
    for (let x = -131; x <= 131; x++) {
      const y = round(46 * (1 - Math.sqrt(1 - (x / 132) ** 2)));
      ctx.globalAlpha = Math.min(1, (132 - Math.abs(x)) / 22);
      bands.forEach((color, i) => pixel(ctx, color, 131 + x, y + i * 2, 1, 2));
    }
    return arc;
  }

  function sky(ctx, motion, night, rainbowOpacity) {
    ctx.save();
    if (rainbowOpacity > 0) {
      rainbow ??= makeRainbow();
      ctx.globalAlpha = rainbowOpacity * (0.78 - 0.37 * night);
      ctx.drawImage(rainbow, 196, 4);
    }
    if (night < 1) {
      // Swallows alternate flapping and gliding. Each pass reverses direction.
      ctx.globalAlpha = (1 - night) * 0.91;
      const t = motion + 5;
      const dir = Math.floor(t / 24) % 2 ? -1 : 1;
      const lead = (t % 24) * 33 - 27;
      for (let i = 0; i < 3; i++) {
        const x = lead - i * 21;
        if (x < -10 || x > 490) continue;
        const y = 16 + (i === 1 ? 7 : i === 2 ? -3 : 0) + 4 * sin(t * 0.7 - i);
        const flap = sin(t * 2 + i) > -0.5 ? round(2 * sin(t * 12 - i * 2)) : 0;
        const ink = "#343450";
        ctx.save();
        ctx.translate(round(dir > 0 ? x : 480 - x), round(y));
        ctx.scale(dir, 1);
        pixel(ctx, ink, -5, 0, 9);
        pixel(ctx, ink, 2, -1, 3, 2);
        pixel(ctx, ink, -6, -1, 2);
        pixel(ctx, ink, -6, 1, 2);
        pixel(ctx, "#fff3c9", -1, 1, 4);
        pixel(ctx, "#f19a42", 5, 0, 2);
        for (let k = 0; k < 4; k++)
          pixel(ctx, ink, -1-k, -1 + k * flap / 2, 4-k, 2);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  // Brief elliptical rings, with disconnected highlights along the near edge.
  function ripple(ctx, x, y, t, radius) {
    const phase = t % 1;
    const w = round(2 + phase * radius);
    const h = Math.ceil(w * 0.32);
    const color = "#d5ffff";
    const alpha = ctx.globalAlpha;
    ctx.globalAlpha *= 0.9 * (1 - phase);
    pixel(ctx, color, x-w, y, 2);
    pixel(ctx, color, x+w-1, y, 2);
    pixel(ctx, color, x-(w>>1), y-h, w);
    pixel(ctx, color, x-(w>>1), y+h, w-1);
    ctx.globalAlpha = alpha;
  }

  function koi(ctx, x, y, t, small) {
    ctx.save();
    ctx.translate(round(x), round(y));
    ctx.scale(cos(t) < 0 ? -1 : 1, 1);
    const flick = round(sin(t * 11));
    const red = "#de4d24";
    pixel(ctx, "#21698b77", -3, 1, 7, 2);
    pixel(ctx, red, -3, -1, 7, 3);
    pixel(ctx, "#ffb13e", -2, -2, 5, 3);
    pixel(ctx, "#fffcdb", -1, -2, 2, 3);
    pixel(ctx, "#472c42", 2, -1);
    pixel(ctx, red, -5, flick-1, 2, 2);
    if (!small) {
      pixel(ctx, "#ff992e", -6, flick-2, 2, 2);
      pixel(ctx, "#ff992e", -6, flick+1, 2, 2);
      pixel(ctx, "#ffde8e", 0, 1, 2);
      pixel(ctx, "#fff3cb", 4, -1);
    }
    ctx.restore();
  }

  function water(ctx, motion, design, rain) {
    const t = motion * 0.83;
    const x = 452 + 10 * sin(t);
    const y = 259 + 3 * cos(t);
    koi(ctx, x, y, t, false);
    ripple(ctx, x, y, motion * 0.61, 8);
    ripple(ctx, 420, 257, motion * 0.48 + 0.5, 6);
    if (rain) ripple(ctx, 472, 260, motion * 1.6, 7);

    // Stay in the narrow open water between the lily pads of each pond.
    for (const p of design.items) {
      if (p.id !== 2) continue;
      const h = round(FarmDecor.props[p.id][5] * (0.6 + p.size * 0.2));
      const phase = motion + p.x / 16;
      const fx = p.x + 0.12 * h * sin(phase);
      const fy = p.y - h * 0.39 + 0.025 * h * cos(phase);
      if (h >= 40) koi(ctx, fx, fy, phase, true);
      ripple(ctx, fx, fy, phase * 0.7, h * 0.1);
    }
  }

  function butterfly(ctx, x, y, t, color) {
    x += 9 * sin(t) + 4 * sin(t * 2.5);
    y -= 8 + 5 * cos(t * 1.7) + 2 * cos(t * 3);
    const open = sin(t * 14) > -0.25;
    pixel(ctx, "#49324c", x, y-1, 1, 4);
    for (const side of [-1, 1]) {
      const edge = x + (side < 0 ? -5 : 1);
      const inner = x + (side < 0 ? -4 : 1);
      if (open) {
        pixel(ctx, "#50324d", edge, y-4, 5, 4);
        pixel(ctx, "#50324d", inner, y, 4, 3);
        pixel(ctx, color, inner, y-3, 4, 3);
        pixel(ctx, color, x + (side < 0 ? -3 : 1), y, 3, 2);
        pixel(ctx, "#fff7bd", x + side*3, y-3, 2);
      } else {
        pixel(ctx, "#50324d", x + side, y-5, 1, 6);
        pixel(ctx, color, x + side*2, y-4, 1, 4);
      }
    }
  }

  function ground(ctx, motion, night, design, rain) {
    ctx.save();
    ctx.globalAlpha = 1 - 0.5 * night;
    water(ctx, motion, design, rain);
    if (!rain && night < 1 && design.season !== 3) {
      ctx.globalAlpha = 1 - night;
      // Default meadow flower clusters; prefer player-planted flowers.
      let count = 0;
      for (const p of design.items) {
        if (p.id < 8 || p.id > 10) continue;
        const h = FarmDecor.props[p.id][5] * (0.6 + p.size * 0.2);
        butterfly(ctx, p.x, p.y - h, motion * 1.2 + count * 4, count ? "#ff8c35" : "#62e2ff");
        if (++count === 2) break;
      }
      if (!count) butterfly(ctx, 123, 224, motion * 1.2, "#55caff");
      if (count < 2) butterfly(ctx, 365, 193, motion + 4, "#ff7d46");
    }
    if (night > 0) {
      for (let i = 0; i < 14; i++) {
        const t = motion * (0.6 + 0.07 * (i % 5)) + i * 11;
        const x = 15 + i * 34 + 11 * sin(t);
        const y = 154 + i * 53 % 100 + 7 * cos(1.7 * t);
        const pulse = (0.5 + 0.5 * sin(t * 2.7)) ** 2;
        ctx.globalAlpha = night * pulse * (rain ? 0.6 : 1);
        pixel(ctx, "#c8fe5733", x-4, y-3, 9, 7);
        pixel(ctx, "#fff15477", x-2, y-2, 5, 5);
        pixel(ctx, "#ffffae", x-1, y, 3);
        pixel(ctx, "#fffedf", x, y-1, 1, 3);
      }
    }
    ctx.restore();
  }

  return { sky, ground };
})();
