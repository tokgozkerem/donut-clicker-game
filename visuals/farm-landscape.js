// Static 480 × 270 backdrop. Keep scenery identical across habitat redraws.
window.FarmLandscape = {
  draw(ctx) {
    let seed = 127;
    const random = n => (seed = seed * 16807 % 2147483647) % n;
    const box = (color, x, y, w, h = 1) => {
      ctx.fillStyle = color;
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
        const cx = x + dx, cy = y + dy;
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
