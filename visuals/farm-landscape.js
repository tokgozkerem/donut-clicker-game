// Static 480 × 270 backdrop. Keep scenery identical across habitat redraws.
window.FarmLandscape = {
  draw(ctx, { season, rail, path }, wind = 0) {
    const palettes = [
      {},
      { "#65c5ef":"#34b6ed", "#a9d867":"#8dcc4d", "#b3dc66":"#a1d653", "#99d063":"#77bf46",
        "#65af3f":"#429947", "#9bce3d":"#70bf43", "#82bf52":"#67ab32" },
      { "#65c5ef":"#eb9474", "#79d1f6":"#f6af81", "#94defa":"#ffc18d", "#aaebf9":"#ffcc92",
        "#c5f3ed":"#ffdbab", "#a9d867":"#e7b45b", "#b3dc66":"#efbe63", "#99d063":"#dc9c49",
        "#65af3f":"#e96122", "#9bce3d":"#ffac29", "#398848":"#a43929", "#a5d340":"#ffcf50",
        "#63b03d":"#fa802c", "#82bf52":"#b46630", "#d1e972":"#ffdd83", "#72b44e":"#c75e31",
        "#a0cf52":"#ff9b37", "#98c758":"#ca8239", "#509999":"#986064", "#397f79":"#86424a" },
      { "#65c5ef":"#829ede", "#a9d867":"#e6f4ff", "#b3dc66":"#f8fdff", "#99d063":"#c9e6fa",
        "#65af3f":"#a4cedf", "#9bce3d":"#f5fcff", "#398848":"#6894ae", "#a5d340":"#ffffff",
        "#63b03d":"#d4ebff", "#82bf52":"#a9cce9", "#d1e972":"#ffffff", "#72b44e":"#99c1cc",
        "#a0cf52":"#eafaff", "#98c758":"#a2c6e5", "#509999":"#759bb9", "#397f79":"#4d7193",
        "#45bfd5":"#a7dafa", "#69e0dc":"#eafaff", "#72b250":"#aecce5", "#79b451":"#cae5fa" }
    ];
    const palette = palettes[season];
    const road = [["#d7a663","#f6d48b"],["#746877","#c6bdba"],["#914b44","#e7926b"],["#967951","#f6e5c4"]][path];
    if (path) Object.assign(palette, { "#d7a663": road[0], "#dca969": road[0], "#f6d48b": road[1],
      "#e7bb72": road[0], "#e8b972": road[0] });
    let seed = 127;
    const random = n => (seed = seed * 16807 % 2147483647) % n;
    const box = (color, x, y, w, h = 1) => {
      ctx.fillStyle = palette[color] || color;
      ctx.fillRect(Math.round(x), Math.round(y), w, h);
    };
    const oval = (color, x, y, rx, ry) => {
      for (let i = -ry; i <= ry; i++) {
        const half = Math.round(rx * Math.sqrt(1 - (i / (ry + 0.4)) ** 2));
        box(color, x - half, y + i, 2 * half + 1);
      }
    };

    // Distant peaks, sunlit west faces and snowfields.
    ["#65c5ef", "#79d1f6", "#94defa", "#aaebf9", "#c5f3ed", "#fff4cb"].forEach(
      (color, i) => box(color, 0, i * 10, 480, 10)
    );
    for (const [x, y] of [[115, 36], [195, 43], [378, 39], [30, 21], [78, 29], [313, 24], [455, 30]]) {
      for (let i = 0; i < 70 - y; i++) {
        const width = Math.floor(i * 1.33) + random(3);
        const ridge = Math.floor(i * 0.3) + random(4);
        box(i < 12 ? "#dbf4fa" : "#8ab8dc", x - width, y + i, width * 2 + 1);
        box(i < 10 ? "#fffbed" : "#b2daed", x - width, y + i, width + ridge);
        if (i >= 9 && i < 16) box("#e8fafa", x - width + 6, y + i, 16 - i);
      }
    }
    for (let x = -30; x < 520; x += 38) oval("#76b8b8", x, 76 + random(12), 53, 26);
    for (const [base, color] of [[76, "#509999"], [88, "#397f79"]]) {
      for (let x = 0; x < 490; x += 3 + random(6)) {
        const y = base - 14 - random(18) + Math.round(5 * Math.sin(x / 33));
        for (let i = 0; i <= base - y; i++) {
          const width = Math.floor(i / 4) + (i % 7 > 4 ? 1 : 0);
          box(color, x - width, y + i, width * 2 + 1);
        }
      }
    }

    // Pasture, rear hedge and split-rail fence.
    box("#a9d867", 0, 83, 480, 187);
    for (let x = 0; x < 500; x += 8) {
      const y = 81 + random(5);
      oval("#438553", x, y, 13, 9);
      oval("#72b44e", x - 1, y - 3, 11, 6);
      oval("#a0cf52", x - 4, y - 6, 6, 3);
    }
    function fence(start, end, y) {
      if (rail === 3) return;
      if (rail === 1 || rail === 2) {
        const [edge, face, glint] = rail === 1 ? ["#947361","#ffeecb","#ffffff"] : ["#302339","#625874","#c0a3ba"];
        for (const dy of [-12, -5]) {
          box(edge, start, y + dy, end - start, 4);
          box(glint, start, y + dy, end - start, 1);
        }
        for (let x = start; x < end; x += 10) {
          const width = rail === 1 ? 7 : 4;
          box(edge, x, y - 15, width, 16);
          box(face, x + 1, y - 15, width - 2, 14);
          box(glint, x + 1, y - 17, width - 2, 2);
          box(rail === 1 ? glint : "#ffd46a", x + 2, y - 19, 3, 3);
        }
        return;
      }
      for (const dy of [-13, -7]) {
        box("#91553a", start, y + dy, end - start, 4);
        box("#e9a85d", start, y + dy, end - start, 3);
        box("#ffdc89", start, y + dy, end - start);
      }
      for (let x = start; x <= end; x += 20) {
        box("#88523c", x - 2, y - 16, 6, 17);
        box("#cd8048", x - 1, y - 15, 4, 14);
        box("#ffd582", x - 1, y - 16, 2, 14);
        box("#fff1b1", x - 1, y - 17, 4, 2);
        for (const dy of [-12, -6]) box("#90543b", x, y + dy, 2);
      }
    }
    fence(0, 480, 102);

    for (let i = 0; i < 380; i++) {
      const x = random(480), y = 100 + random(172);
      oval(i % 3 ? "#b3dc66" : "#99d063", x, y, 3 + random(13), 1 + random(3));
    }

    // A continuous path links the five doorsteps to the front gate.
    for (let x = 0; x < 480; x++) {
      const y = 134 + Math.round(3 * Math.sin(x / 20)) + random(2);
      box("#98c758", x, y - 7, 1, 17);
      box("#d7a663", x, y - 6, 1, 14);
      box("#f6d48b", x, y - 5, 1, 12);
      if (random(4) === 0) box("#e7bb72", x, y - 4 + random(9), random(4) + 1);
    }
    for (let y = 116; y < 270; y++) {
      const center = 240 + 15 * Math.sin((y - 133) / 21);
      const width = 8 + Math.floor((y - 116) / 14) + random(2);
      if (y < 135) {
        for (let door = 60; door <= 420; door += 90) {
          const half = Math.min(9, y - 112) + random(2);
          box("#d7a663", door - half, y, 2 * half);
          box("#f6d48b", door - half + 1, y, 2 * half - 2);
        }
      } else {
        if (y > 143) box("#dca969", center - width - 2, y, width * 2 + 4);
        box("#f6d48b", center - width, y, width * 2);
        if (random(3) === 0) box("#e8b972", center - width + random(width * 2), y, 3);
      }
    }
    if (path) {
      // Stagger the joints so stones follow the bend in the road.
      for (let x = 0; x < 480; x++) {
        const y = 134 + Math.round(3 * Math.sin(x / 20));
        box(road[0], x, y + 1, 1);
        if (x % 12 === 0) box(road[0], x, y - 5, 1, 6);
        if (x % 12 === 6) box(road[0], x, y + 1, 1, 6);
        if (x % 12 < 10) box("#ffffff70", x, y - 4, 1);
      }
      for (let y = 142; y < 270; y++) {
        const center = 240 + 15 * Math.sin((y - 133) / 21);
        const width = 8 + Math.floor((y - 116) / 14);
        if (y % 7 === 0) box(road[0], center - width, y, width * 2);
        else {
          if (y % 7 === 1) box("#ffffff66", center - width, y, width * 2);
          for (let dx = -width + (y % 14 < 7 ? 3 : 10); dx < width; dx += 14)
            box(road[0], center + dx, y, 1);
        }
      }
    }
    for (let i = 0; i < 520; i++) {
      const x = random(480), y = 146 + random(125);
      if (Math.abs(x - 240 - 15 * Math.sin((y - 133) / 21)) < 22) continue;
      const color = i % 2 ? "#82bf52" : "#d1e972";
      box(color, x, y, 3);
      box(color, x + 1, y - 2, 1, 2);
      box(color, x + 3, y - 1, 1);
    }

    // Orchard edges frame the paddock.
    function tree(x, y) {
      oval("#72b250", x, y, 23, 5);
      box("#6c4739", x - 5, y - 37, 11, 37);
      box("#b96e3e", x - 4, y - 34, 5, 33);
      box("#90553b", x - 2, y - 12, 2, 10);
      for (const [dx, dy] of [[-11, -32], [10, -31], [0, -50]]) {
        const sway = wind * (dy === -50 ? 3 : 1);
        const cx = x + dx + sway, cy = y + dy + (dy === -50 ? 0 : Math.sign(dx) * wind);
        oval("#276555", cx, cy, 19, 16);
        oval("#398848", cx, cy - 3, 18, 14);
        oval("#65af3f", cx - 2, cy - 7, 15, 10);
        oval("#9bce3d", cx - 6, cy - 11, 9, 6);
        for (let i = 0; i < 15; i++) {
          oval(i % 2 ? "#a5d340" : "#63b03d", cx + random(24) - 12, cy - random(14), 3, 1);
        }
        for (const offset of [-8, 6]) {
          const fy = cy + random(10) - 3;
          box("#69472b", cx + offset, fy - 4, 1, 3);
          oval("#a5323c", cx + offset, fy + 1, 3, 3);
          oval("#ff6842", cx + offset, fy, 3, 2);
          box("#ffda8b", cx + offset - 1, fy - 1, 2);
        }
      }
    }
    for (const x of [0, 480]) {
      tree(x, 117);
      tree(x, 218);
    }
    fence(0, 200, 269);
    fence(280, 400, 269);
    for (let i = 0; i < 100; i++) {
      const x = random(480), y = i < 45 ? 248 + random(25) : 146 + random(96);
      if (Math.abs(x - 240) < 40) continue;
      box("#519646", x, y, 1, 5);
      box("#519646", x + 1, y + 2, 2);
      oval(["#fff8d7", "#ff8c77", "#ffe145"][i % 3], x, y, 2, 2);
      box("#f09c39", x, y, 1);
    }

    for (const [color, inset, depth] of [
      ["#79b451", -4, 0], ["#ae8149", -1, 0], ["#3298aa", 0, 0],
      ["#69e0dc", 2, 2], ["#45bfd5", 5, 4]
    ]) {
      oval(color, 447, 266 + depth, 51 - inset, 22 - inset);
      oval(color, 478, 247 + depth, 26 - inset, 23 - inset);
    }
    for (let i = 0; i < 18; i++) box("#bcf6e8", 416 + random(66), 254 + random(16), 3 + random(7));
    for (const [x, y] of [[430, 262], [466, 248], [475, 240]]) {
      oval("#218c7b", x, y + 1, 7, 3);
      oval("#88d557", x, y, 7, 3);
      oval("#ff97ac", x, y - 2, 3, 2);
      box("#ffedf0", x - 1, y - 5, 2, 3);
    }
  }
};
