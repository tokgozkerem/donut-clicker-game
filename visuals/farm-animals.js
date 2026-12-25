// Original pixel sprites. All walk frames share the same ground anchor.
window.FarmAnimals = (() => {
  const colors = {
    k: "#422537", d: "#654353", b: "#946052", t: "#cd895a",
    w: "#fffefd", c: "#fff3cc", s: "#efce9f", m: "#c79276",
    r: "#d33942", a: "#ff6651", y: "#ffcf3d", l: "#ffef83", o: "#ef871e",
    p: "#ffa3a1", h: "#ffd1b8", f: "#e76c76", j: "#ae495b",
    u: "#c1f3fc", v: "#6cafcc", g: "#94cf60", n: "#488968",
  };

  const animals = {
    chicken: {
      feet: [8, 15],
      body: [
        ".............kk.kk",
        "............kaakaak",
        "...........kaaraarrk",
        "...........krrrkkrrk",
        "............kkwwwkkk",
        "..........kkwwwwwwwck",
        "..kk.....kwwwwwwwwwcck",
        ".kwwk...kwwwwwwwkwkcck",
        "kwcccskkwwwwwwwwkkkckkk",
        "kwcccswwwwwwwwwwkkkyyyok",
        ".ksccwwwwwwwwwpppcckook",
        "kwwwcwwcccccwwwwcccrkk",
        "kccscwcwwwwccwwwccraark",
        ".kssccwwwwwwcccccckrrk",
        "..kcccccwcccsccccskkk",
        "..kscccsccssccccssk",
        "...ksscssscccssssk",
        "....kkssssssssskk",
        "......kkkkkkkkk",
      ],
    },
    cow: {
      feet: [6, 16],
      body: [
        "...............kk..........kk",
        "..............kck.........kck",
        "..............ksck..kkk..kssk",
        "...............kskkkkcckkksk",
        "............kkkkdwwwccwwwwwkk",
        "......kkkkkkdddkdwwwwwwwwwwddkkk",
        "....kkwwwddkdpkkddwwwcwwwwdddkpk",
        "...kwwwwddddkkkdddwwwwwcwwdddkk",
        "..kwwwwwdddddkddddwwwwwwwwdddk",
        ".kddwwwwdddddkddwkwwwwwwwwkwdk",
        "kkddwwwwwdddwkddkkkwwwwwwkkkck",
        "kkddwwwwwwwwwkddkkkwwwwwwkkkck",
        "kkdwwwwwwwddwkcchhkkkkkkkchhck",
        "kkcwwwwwwdddwckckhpppppphkcck",
        "dkccwwwwwdddcckkppjppppjppkk",
        "kksscccccddccsrkppjppppjpfk",
        ".kssscccccccssrrkffffffffk",
        "..kkssssssssskkyykkkkkkkk",
        "....kkkkkkkkkkylyk",
        "..............kkk",
      ],
    },
    sheep: {
      feet: [7, 17],
      body: [
        ".........kkkk....kkkk",
        ".....kkkkwwwwkkkkwwwwkk",
        "....kwwwwwwwwwwwwwwwwwwk",
        "....kwwwwwcccwwwccwwwwwwkk",
        "..kkwwwccccwwwwwwwwwwwwwwwk",
        ".kwwwccwwwwwwwwwwccccwwccck",
        ".kwwwwwwwwwccwwccddddccdddkkk",
        ".kcwwwwccwwwwcckddbbddddddkpbk",
        "..kwwccwwwwwwkdpkkdddddddddkk",
        ".kwwwwwwwwwwckbkkddddddddddk",
        "kwwwccwwwwwccckdbwkbbbbbbwkk",
        "kwwwwwwwwccwwwkdbkkbbbbbbkkk",
        "kccwwccwwwwwwwkdbkkbbbbbbkkk",
        ".ksccwwwwwwccckdpppbbhhbbppk",
        "..kccccwcccccskdbbbbpkpbbdk",
        "..kscccccscscsskkdddddddkk",
        "...kksssssscssssskkkkkkk",
        ".....kssskksssssk",
        "......kkk..kkkkk",
      ],
    },
    pigs: {
      feet: [8, 17],
      body: [
        "............kkk.........kkk",
        "...........khhhkk.....kkphk",
        "...........khfffpkkkkkpffpk",
        "..........kphffphhhhhhhpfpk",
        "......kkkkkppfphhhhhhhhhhpk",
        "....kkhhhhhppppppppppppppppk",
        "...khhhhhhhpppppppppppppppppk",
        "kkkhhhppppppppppppppppppppppk",
        "kpkppppppppppppppwkpppppppwkk",
        "kkkppppppppppppppkkpppppppkkk",
        "..kppppppppppppppkkphhhhhpkkk",
        "..kpppppppppppfffphfffffffhpk",
        "..kfppppppppppppppfkffkffkffk",
        "...kfpppppppppppppfkffkffkffk",
        "...kfffpppppppfppppjffffffjk",
        "....kkffffffffffffffjjjjjjk",
        "......kkkkkkkkkkkkkkkkkkkk",
      ],
    },
    bees: {
      body: [
        "..............kk...kk",
        "..............kk...kk",
        "................k.k",
        ".......kkkkkkkkkkkkk",
        ".....kkllkklllkklllyk",
        "....kyllddlllddlyyyyyk",
        "...kyyyddlyyyddyyyyyyyk",
        "..koyyydkyyyydkyykwkyyk",
        "kkkoyyydkyyyydkyykkkyyk",
        ".kkoyyydkyyyydkyykkkyyk",
        "..kkoookkyyyykkypppyyok",
        "...koookkoookkoyyyyyok",
        "....kkookkoookkooookk",
        "......kkkkkkkkkkkkk",
        ".........kk....kk",
      ],
    },
  };

  const wings = [
    ["...kkkk.kkk", "..kwwwukwwuk", "..kwuuukuuuk", "...kuuuuvuk", "....kvvvvk", "......kkk"],
    ["....kkk", "...kwwwk", "...kwuukkk", "...kwuukwuk", "....kuuuuvk", ".....kvuvk", "......kvvk", ".......kk"],
    ["kkkkkk", "kwwwwwkkk", ".kuuuuuuvkk", "..kkkkkkkkk"],
  ];

  const products = {
    chicken: [
      "...kkk", "..kwwwk", ".kwwwwwk", ".kwwwwwk", "kwwwwccck",
      "kwwwwccck", "kwccccssk", "kcccssssk", ".kssssmk", "..kkkkk",
    ],
    cow: [
      "..kkkkk", "..kaaak", "..krrrk", "..kwuvk", ".kwwuuvk", "kwwwwwwvk",
      "kwwvvvwwk", "kwwwvwwwk", "kwwwwwwwk", "kuuuuuuvk", ".kkkkkkk",
    ],
    sheep: [
      "..kkk.kk", ".kwwwkwwk", "kwwwcwwwck", "kwccwwccck", ".kwwccwck",
      "kwwcwwwcck", "kcwwccwcck", ".kccsccsk", "..kkkskk", ".....k",
    ],
    bees: [
      ".kkkkkkkk", ".kttttttk", ".kbbbbbbk", "..kyyyyk", ".kyyyyyyk",
      "kwyyyyoyyk", "kwoyyooyok", "koyyooooak", "kaoooooaak", ".kkkkkkkk",
    ],
    pigs: [
      "....kk.kkk", "....kgkggk", "....knknk", "..kkkkkkk", ".kbttbdbbk",
      "kbtbbdbdddk", "kbbdbbdbddk", "kdbbdddddk", ".kddddddk", "..kkkkkk",
    ],
  };

  function pixels(ctx, rows, x, y) {
    rows.forEach((row, i) => {
      for (let j = 0; j < row.length; j++) {
        if (row[j] === ".") continue;
        ctx.fillStyle = colors[row[j]];
        ctx.fillRect(x + j, y + i, 1, 1);
      }
    });
  }

  function sprite(size, paint) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    paint(canvas.getContext("2d"));
    return canvas;
  }

  function sleepingFrame(type) {
    const { body } = animals[type];
    const x = 16 - Math.floor(Math.max(...body.map(row => row.length)) / 2);
    return sprite(32, ctx => {
      ctx.fillStyle = "#39243a55";
      ctx.fillRect(4,29,24,3);
      const y = 31 - body.length;
      pixels(ctx, body, x, y);
      if (type === "bees") pixels(ctx, wings[2], x + 3, y + 1);
      const [eyes, top, fill] = {
        chicken: [[16],7,"w"], cow: [[16,26],9,"d"], sheep: [[17,25],10,"d"],
        bees: [[16],6,"y"], pigs: [[17,26],8,"p"]
      }[type];
      for (const eye of eyes) {
        const color = colors[fill];
        ctx.fillStyle = color;
        ctx.fillRect(x+eye,y+top,3,3);
        pixels(ctx, ["k..k",".kk."], x+eye-1,y+top+1);
      }
    });
  }

  function frame(type, step) {
    const { body, feet } = animals[type];
    const x = 16 - Math.floor(Math.max(...body.map(row => row.length)) / 2);
    return sprite(32, ctx => {
      ctx.fillStyle = "rgba(60,40,52,0.25)";
      ctx.fillRect(7, 31, 18, 1);
      ctx.fillRect(5, 29, 22, 2);
      if (type === "bees") {
        const y = step === 1 ? 11 : 12;
        pixels(ctx, body, x, y);
        pixels(ctx, wings[step], x + 3, y + 5 - wings[step].length);
        return;
      }

      const stride = [0, 1, -1][step];
      feet.forEach((foot, index) => {
        const offset = index ? stride : -stride;
        if (type === "chicken") {
          pixels(ctx, ["kk", "ko", "ko", "ko", "kook"], x + foot + offset, 27);
        } else {
          const leg = type === "pigs" ? "pf" : type === "cow" ? "cs" : "bd";
          pixels(ctx, ["kdk", "kdk", "kkk"], x + foot + 3 - offset, 28);
          pixels(ctx, ["kkkk", "k" + leg + "k", "k" + leg + "k", "kddk", "kkkk"], x + foot - 1 + offset, 27);
        }
      });
      pixels(ctx, body, x, 29 - body.length - Math.abs(stride));
    });
  }

  const sprites = new Map();
  function get(type) {
    if (!sprites.has(type)) {
      const icon = products[type];
      const bubble = sprite(18, ctx => {
        pixels(ctx, [
          "....kkkkkkkkkk", "..kkwwwwwwwwwwkk", ".kwwwwwwwwwwwwwwk",
          ".kwwwwwwwwwwwwwwk", ...Array(8).fill("kwwwwwwwwwwwwwwwwk"),
          ".kcwwwwwwwwwwwwck", ".kkcccccccccccckk", "...kkkkccckkkkk",
          ".......kck", "........k",
        ], 0, 0);
        pixels(ctx, icon, 9 - Math.ceil(Math.max(...icon.map(row => row.length)) / 2), 7 - Math.floor(icon.length / 2));
      });
      sprites.set(type, { sleeping: sleepingFrame(type), frames: [0, 1, 2].map(step => frame(type, step)), bubble });
    }
    return sprites.get(type);
  }

  return {
    draw(ctx, type, x, y, facing, phase) {
      const stride = Math.sin(phase);
      const step = stride > 0.4 ? 1 : stride < -0.4 ? 2 : 0;
      ctx.save();
      ctx.translate(Math.round(x), Math.round(y));
      ctx.scale(facing, 1);
      ctx.drawImage(get(type).frames[step], -16, -32);
      ctx.restore();
    },
    sleep(ctx, type, x, y, facing, motion, showDream) {
      ctx.save();
      ctx.translate(x,y);
      ctx.scale(facing,1);
      ctx.drawImage(get(type).sleeping,-16,-32);
      ctx.restore();
      if (!showDream) return;
      for (let i=0; i<3; i++) {
        const t = (motion * 0.38 + i / 3) % 1;
        const left = x + facing * (9 + Math.round(9*t)) - 2;
        const top = y - 25 - Math.round(16*t);
        pixels(ctx, ["uuuuu","...u.","..u..",".u...","uuuuu"],left,top);
      }
    },
    bubble(ctx, type, x, y) {
      ctx.drawImage(get(type).bubble, Math.round(x) - 9, Math.round(y) - 9);
    },
  };
})();
