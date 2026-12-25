// Pixel coordinates are relative to the foot of the building. Art only.
(() => {
  const ink = "#503347", timber = "#995433", plank = "#dc8949";
  const cream = "#fff1bd", honey = "#ffc557", moss = "#387547";
  // Half-width, wall height, pitch, roof (dark to light), siding.
  const buildings = {
    chicken: [16, 21, 17, "#9d3e31", "#eb692f", "#ffae50", "#ffdc86"],
    cow:     [23, 30, 22, "#78324a", "#c63b45", "#ff7551", "#e65944"],
    sheep:   [19, 24, 23, "#225267", "#288992", "#70d7b6", "#fff1c8"],
    bees:    [12, 27, 12, "#a15823", "#ee9226", "#ffdf56", "#ffcc52"],
    pigs:    [21, 21, 15, "#613c68", "#9d5487", "#f696a1", "#ffb78d"],
  };

  function draw(ctx, type, x, y, level, lights, style) {
    const [width, height, pitch, ...original] = buildings[type];
    const [shade, roof, gleam, wall] = [
      original,
      ["#873143","#cf4551","#ff9474","#fff0c1"],
      ["#235668","#23958a","#80e3ac","#ffd295"],
      ["#563065","#9256b5","#eaa6ff","#ffc6db"],
      ["#274570","#4c87d6","#99dafa","#d6ecff"],
      ["#733d23","#dc7b22","#ffc840","#ffe6ad"],
      ["#26293d","#474d69","#938bae","#dee4dc"]
    ][style.paint];
    const rect = (dx, dy, w, h, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(x + dx, y + dy, w, h);
    };
    function hay(left, top) {
      rect(left, top + 2, 14, 8, timber);
      rect(left + 2, top, 10, 9, timber);
      rect(left + 1, top + 3, 12, 5, "#ee9630");
      rect(left + 2, top + 1, 10, 5, honey);
      rect(left + 3, top + 1, 8, 2, cream);
      for (const n of [4, 9]) rect(left + n, top + 1, 1, 8, timber);
    }
    function flowers(left, top) {
      rect(left, top, 16, 4, moss);
      for (let i = 0; i < 3; i++) {
        const a = left + 2 + i * 5, b = top - i % 2 * 3;
        rect(a - 2, b, 5, 2, "#6eaf38");
        rect(a - 1, b - 2, 3, 3, i === 1 ? cream : "#ff7161");
        rect(a, b - 1, 1, 1, honey);
      }
    }
    function pane(left, top) {
      rect(left - 1, top - 1, 11, 11, cream);
      rect(left, top, 9, 9, ink);
      for (const u of [1, 5]) {
        for (const v of [1, 5]) {
          rect(left + u, top + v, 3, 3, "#458395");
          rect(left + u, top + v, 3, 1, "#abe4cd");
          lights.fillStyle = "#ffda77";
          lights.fillRect(x + left + u, y + top + v, 3, 3);
        }
      }
      const cx = x + left + 4, cy = y + top + 4;
      const glow = lights.createRadialGradient(cx, cy, 2, cx, cy, 16);
      glow.addColorStop(0, "#ffbb4466");
      glow.addColorStop(1, "#ffbb4400");
      lights.fillStyle = glow;
      lights.fillRect(cx - 16, cy - 16, 32, 32);
      rect(left - 2, top + 9, 13, 2, timber);
    }

    if (level < 0) {
      rect(-29, -7, 62, 8, "#59874466");
      for (const h of [-18, -12]) {
        rect(-28, h, 56, 4, timber);
        rect(-28, h, 56, 2, "#f5be71");
      }
      for (const post of [-29, -2, 25]) {
        rect(post, -22, 5, 16, timber);
        rect(post, -22, 3, 13, plank);
        rect(post, -22, 5, 2, cream);
      }
      rect(-14, -5, 30, 4, "#ad7039");
      for (let i = 0; i < 3; i++) {
        const sprout = i * 10 - 10;
        const bud = -7 - (pitch + i * height) % 4;
        rect(sprout, bud, 2, -2 - bud, moss);
        rect(sprout - 3, bud, 4, 3, "#5ea136");
        rect(sprout + 2, bud - 2, 4, 4, "#86be3c");
        if (i !== pitch % 3) rect(sprout - 1, bud - 4, 3, 3, roof);
      }
      hay(pitch % 2 ? -29 : 16, -11);
      flowers(pitch % 2 ? 17 : -31, -4);
      return;
    }

    let chimney;
    const center = -9, left = center - width, right = center + width;
    const floor = type === "chicken" ? -8 : -2;
    const eave = floor - height - (level > 0 ? 4 : 0);
    const peak = eave - pitch;
    rect(left - 3, -6, width * 2 + 25, 7, "#31583766");
    rect(left + 2, -9, width * 2 + 26, 7, "#31583755");
    if (type === "cow") {
      // Round silo peeking over the back slope.
      rect(13, -53, 18, 49, ink);
      rect(14, -53, 16, 48, "#8596a7");
      rect(14, -53, 10, 48, "#b6c5c6");
      rect(16, -53, 3, 48, cream);
      for (let i = 0; i < 4; i++) {
        rect(14, i * 6 - 50, 16, 1, "#58627d");
        rect(12 + i * 2, -54 - i * 2, 20 - i * 4, 2, i === 3 ? gleam : roof);
      }
      rect(12, -54, 20, 2, shade);
    }
    if (type === "chicken") {
      for (const post of [left + 1, right - 4, right + 12]) {
        rect(post, floor, 4, 8, ink);
        rect(post + 1, floor, 2, 7, plank);
      }
    }
    // Sunlit front and shaded return wall.
    rect(left, eave, width * 2 + 17, floor - eave, ink);
    rect(left + 2, eave, width * 2 - 3, floor - eave - 2, wall);
    rect(right + 1, eave, 14, floor - eave - 2, timber);
    for (let j = eave + 4; j < floor - 3; j += 5) {
      rect(left + 2, j, width * 2 - 3, 1, "#a449302f");
      rect(right + 1, j, 14, 1, ink);
    }
    rect(right, eave, 17, 5, ink);
    // The market awning hides the side window.
    if (level < 2) pane(right + 4, eave + 7);
    for (const post of [left + 1, right - 3]) {
      rect(post, eave, 3, floor - eave - 2, cream);
    }

    if (type === "chicken" || type === "sheep" || type === "pigs") {
      const top = peak - 7;
      rect(-3, top, 8, 15, ink);
      rect(-2, top + 1, 6, 12, "#ac5946");
      for (let row = 1; row < 12; row += 4) rect(-2, top + row, 6, 1, "#e29c6d");
      rect(-4, top - 2, 10, 4, ink);
      rect(-3, top - 1, 8, 2, cream);
      chimney = {x:x+1, y:y+top-2};
    }

    // Stepped gables, staggered tiles and continuous ridge cap.
    for (let row = 0; row <= pitch; row++) {
      const t = row / pitch;
      const slope = style.roof === 1 ? Math.sqrt(2 * t - t * t) :
        style.roof === 2 ? 0.33 + 0.67 * t :
        type === "cow" ? Math.min(1.45 * t, 0.6 + 0.4 * t) : t;
      const span = Math.round(slope * (width + 3));
      const top = peak + row, edge = center + span;
      rect(center - span - 2, top, span * 2 + 22, 1, ink);
      rect(edge + 1, top, 18, 1, row % 5 === 4 ? shade : roof);
      if (row % 5 !== 4) {
        for (let n = 2 + (Math.floor(row / 5) % 2) * 4; n < 18; n += 8)
          rect(edge + n, top, 2, 1, row % 5 === 0 ? gleam : shade);
      }
      rect(center - span - 1, top, 3, 1, gleam);
      rect(edge - 2, top, 3, 1, cream);
      if (span > 4) {
        rect(center - span + 3, top, span * 2 - 7, 1, wall);
        if ((pitch - row) % 5 === 1)
          rect(center - span + 3, top, span * 2 - 7, 1, "#a449302f");
      }
    }
    rect(center - 2, peak - 2, 22, 3, shade);
    rect(center - 1, peak - 2, 19, 1, gleam);

    if (style.roof === 2) {
      rect(center - 8, peak - 3, 35, 4, shade);
      rect(center - 8, peak - 3, 35, 1, gleam);
      for (let i = left - 2; i < right + 17; i += 5)
        rect(i, eave, 4, 3, i % 2 ? gleam : roof);
    }
    if (type === "bees") {
      for (let j = floor - 9; j > eave; j -= 7) {
        rect(left - 1, j, 26, 2, timber);
        rect(left, j - 1, 24, 1, cream);
      }
      rect(center - 4, floor - 7, 8, 4, ink);
      rect(center - 6, floor - 3, 12, 2, plank);
      // Satellite hive.
      rect(8, -15, 17, 14, ink);
      rect(9, -15, 15, 12, honey);
      rect(6, -17, 21, 4, timber);
      rect(7, -18, 19, 3, cream);
      rect(9, -10, 15, 1, timber);
      rect(14, -7, 5, 3, ink);
    } else {
      const size = type === "cow" ? 9 : 6;
      rect(center - size - 2, floor - size * 2 - 3, size * 2 + 4, size * 2 + 2, cream);
      rect(center - size, floor - size * 2 - 1, size * 2, size * 2, ink);
      if (type === "sheep" || type === "pigs") {
        rect(center - 7, floor - 8, 14, 8, timber);
        for (let i = -6; i <= 4; i += 3) rect(center + i, floor - 8, 2, 7, plank);
        rect(center - 7, floor - 9, 14, 2, honey);
        rect(center - 6, floor - 6, 2, 2, ink);
      }
      if (type === "cow") {
        rect(center - size, floor - 18, 18, 16, shade);
        for (let i = -8; i <= 8; i++) {
          rect(center + i, floor - 11 + i, 1, 2, cream);
          rect(center + i, floor - 11 - i, 1, 2, cream);
        }
      }
      if (type === "chicken") {
        for (let step = 0; step < 5; step++) {
          rect(center - 5 - step, floor + step * 2, 11, 2, timber);
          rect(center - 5 - step, floor + step * 2, 11, 1, honey);
        }
      }
    }
    if (level > 0) {
      pane(center - 4, eave - (type === "bees" ? 3 : 6));
      rect(center + 7, peak - 14, 2, 13, ink);
      rect(center + 6, peak - 15, 4, 3, honey);
      for (let n = 0; n < 7; n++) {
        rect(center + 9, peak - 12 + n, 11 - Math.abs(3 - n), 1, n < 4 ? "#ff5244" : shade);
      }
      flowers(left - 5, -4);
    } else if (type !== "bees") {
      for (let i = 0; i < 3; i++) {
        rect(center - 3, eave - 6 + 2 * i, 7, 1, shade);
      }
    }
    if (level >= 2) {
      if (level === 3) {
        // Discovery keeps the market and adds a gold star to the flag.
        ["    *    ", "   ***   ", "*********", "  *****  ", "  *****  ", " **   ** "]
          .forEach((line, row) => {
            for (let i = 0; i < line.length; i++) {
              if (line[i] === "*") rect(center + 9 + i, peak - 12 + row, 1, 1, "#ffec56");
            }
          });
      }
      // Striped market canopy, counter and produce baskets.
      rect(10, -24, 27, 24, ink);
      rect(13, -17, 21, 10, timber);
      for (let i = 0; i < 7; i++) {
        const stripe = 6 + i * 5;
        rect(stripe, -25, 5, 9, ink);
        rect(stripe, -24, 5, 6, i % 2 ? cream : roof);
        rect(stripe + 1, -18, 3, 3, i % 2 ? honey : shade);
      }
      rect(9, -9, 29, 3, cream);
      rect(11, -6, 25, 4, plank);
      for (let i = 0; i < 5; i++) rect(14 + i * 4, -12 - i % 2, 3, 3, i % 2 ? "#bdef5e" : "#ff7652");
    } else {
      if (type !== "bees" || !level) hay(type === "bees" ? -26 : right + 9, -10);
    }
    return chimney;
  }

  // Draw above the weather layer so the same signals read in rain and at night.
  function indicators(ctx, x, y, { locked, ready, full }) {
    if (!locked && !ready && !full) return;
    const box = (dx, dy, w, h, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(x + dx, y - 89 + dy, w, h);
    };
    if (locked) {
      // Silver shackle and brass lock.
      box(-6, -8, 12, 9, ink);
      box(-4, -10, 8, 2, ink);
      box(-4, -7, 8, 6, "#bed0da");
      box(-3, -8, 6, 2, cream);
      box(-2, -5, 4, 4, ink);
      box(-9, -2, 18, 12, ink);
      box(-7, 0, 14, 8, plank);
      box(-7, 0, 14, 6, honey);
      box(-7, 0, 14, 1, cream);
      box(-2, 1, 4, 3, ink);
      box(-1, 4, 2, 2, ink);
      return;
    }
    if (ready) {
      if (full) x -= 12;
      for (let row = 0; row < 7; row++) {
        const half = Math.min(11, 2 + 2 * row);
        const top = -10 + 2 * row;
        box(-half, top, half * 2, 2, ink);
        if (row > 0 && row < 6) box(2 - half, top, half * 2 - 4, 2, cream);
        if (row > 1 && row < 5) box(4 - half, top, half * 2 - 8, 2, "#80e34a");
      }
      box(-6, 2, 12, 8, ink);
      box(-4, 0, 8, 8, cream);
      box(-3, 0, 6, 7, moss);
      box(-3, 0, 4, 6, "#80e34a");
      if (full) x += 24;
    }
    if (full) {
      // Rounded lid, gilt straps and a dark latch.
      box(-11, -6, 22, 15, ink);
      box(-9, -9, 18, 3, ink);
      box(-9, -5, 18, 12, timber);
      box(-7, -7, 14, 6, plank);
      box(-6, -6, 12, 2, cream);
      for (const strap of [-9, 6]) box(strap, -5, 3, 12, honey);
      box(-10, -1, 20, 2, ink);
      box(-4, -2, 8, 7, ink);
      box(-3, -2, 6, 5, honey);
      box(-1, -1, 2, 3, ink);
    }
  }

  window.FarmHabitats = { draw, indicators };
})();
