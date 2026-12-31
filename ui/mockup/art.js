// Self-contained fictional screen recordings. The canvas uses a 960 × 540 stage.
function drawScreen(canvas, project, t = 0, zoom = false) {
  const c = canvas.getContext("2d"),
    art = project.art;
  const { sin, cos, PI } = Math;
  const ink = (h, s, l, a = 1) =>
    "hsla(" + h + "," + s + "%," + l + "%," + a + ")";
  const grey = (l) => ink(225, 14, l),
    paper = grey(100),
    black = grey(4);
  const hue = [226, 18, 159, 292, 41, 252][art],
    color = (l, s = 84, a = 1) => ink(hue, s, l, a);
  function grad(x, y, w, h, ...colors) {
    const g = c.createLinearGradient(x, y, w, h);
    colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
    return g;
  }
  function box(x, y, w, h, fill, r = 0) {
    c.fillStyle = fill;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  }
  function circle(x, y, r, fill) {
    c.beginPath();
    c.arc(x, y, r, 0, PI * 2);
    c.fillStyle = fill;
    c.fill();
  }
  function txt(str, x, y, size, fill, weight = 500, face = "Poppins") {
    c.font = weight + " " + size + "px " + face + ",Pretendard,sans-serif";
    c.fillStyle = fill;
    c.fillText(str, x, y);
  }
  function line(points, stroke, w = 1, fill) {
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = w;
      c.stroke();
    }
  }
  let seed = 45;
  function rnd() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  c.setTransform(canvas.width / 960, 0, 0, canvas.height / 540, 0, 0);
  const phase = t / project.length;
  const dark = art === 0 || art === 3;
  const text = dark ? paper : grey(12),
    sub = dark ? grey(65) : grey(50),
    bg = dark ? grey(9) : paper;
  // Folded wallpaper behind each application window.
  const start = [206, 40, 176, 338, 43, 225][art];
  const shade = dark ? 24 : 58;
  box(
    0,
    0,
    960,
    540,
    grad(
      150,
      0,
      720,
      560,
      ink(start, 95, dark ? 68 : 85),
      color(shade + 20),
      ink(hue + 16, 80, shade),
    ),
  );
  for (let i = 0; i < 4; i++) {
    c.beginPath();
    c.moveTo(-20, 470 - i * 82);
    c.bezierCurveTo(380, 470 - i * 135, 360, 75 + i * 82, 980, -100 + i * 108);
    c.lineTo(970, 550);
    c.lineTo(-20, 550);
    c.fillStyle = grad(
      420,
      0,
      645,
      590,
      ink(start, 94, 90, 0.48),
      color(shade + 1, 94, 0.76),
      ink(hue + 24, 100, 78, 0.75),
    );
    c.fill();
  }
  c.save();
  if (zoom) {
    const f = 1 + 0.11 * sin(phase * PI) ** 2;
    c.translate(480, 270);
    c.scale(f, f);
    c.translate(-480, -270);
  }
  c.translate(78, 52);
  c.shadowColor = ink(hue, 60, 8, 0.36);
  c.shadowBlur = canvas.width / 22;
  c.shadowOffsetY = canvas.width / 56;
  box(0, 0, 804, 436, bg, 15);
  c.shadowBlur = 0;
  c.shadowOffsetY = 0;
  c.clip();
  box(0, 0, 804, 30, dark ? grey(17) : grey(97));
  [6, 41, 143].forEach((h, i) => circle(17 + i * 13, 15, 4, ink(h, 85, 61)));
  box(242, 6, 320, 18, dark ? grey(24) : paper, 6);
  c.textAlign = "center";
  txt(project.host, 402, 19, 10, sub);
  c.textAlign = "start";
  c.translate(0, 30);
  function rail(brand, items) {
    box(0, 0, 147, 406, dark ? grey(12) : grey(98));
    box(16, 18, 20, 20, art === 0 ? color(59) : ink(250, 70, 60), 6);
    line(
      [
        [20, 32],
        [24, 27],
        [28, 30],
        [32, 24],
      ],
      paper,
      2,
    );
    txt(brand, 43, 34, 17, text, 600);
    items.forEach((label, i) => {
      const y = 66 + i * 34;
      if (i === 0)
        box(10, y - 8, 126, 28, dark ? color(34, 46) : ink(245, 75, 95), 6);
      box(20, y, 11, 11, i ? sub : dark ? paper : ink(240, 65, 65), 3);
      box(22, y + 2, 7, 7, i ? bg : color(65), 1);
      txt(label, 43, y + 10, 12, i ? sub : text);
    });
    circle(25, 378, 11, color(71));
    txt("Studio", 44, 382, 12, text);
  }
  if (art === 0) {
    rail("Orbitly", [
      "Overview",
      "Analytics",
      "Visitors",
      "Campaigns",
      "Reports",
      "Settings",
    ]);
    txt("Overview", 171, 41, 23, text, 600);
    box(666, 18, 112, 30, grey(19), 6);
    txt("Last 30 days", 681, 38, 12, text);
    ["Total visits", "Unique visitors", "Conversion"].forEach((s, i) => {
      let x = 171 + 206 * i;
      box(x, 64, 193, 88, grey(14), 8);
      txt(s, x + 14, 90, 12, sub);
      txt(["84,216", "36,029", "8.42%"][i], x + 14, 129, 25, text, 600);
      txt(["+24.8%", "+14.2%", "+5.1%"][i], x + 120, 127, 12, ink(159, 82, 64));
    });
    box(171, 168, 605, 215, grey(14), 9);
    txt("Visitor trends", 190, 198, 15, text, 600);
    for (let i = 0; i < 5; i++) {
      let y = 226 + i * 31;
      line(
        [
          [223, y],
          [756, y],
        ],
        grey(23),
      );
      txt((4 - i) * 5 + "k", 190, y + 4, 10, sub);
      txt("Nov " + (i * 7 + 1), 223 + 124 * i, 371, 10, sub);
    }
    const curve = Array.from({ length: 96 }, (_, i) => [
      224 + 5.55 * i,
      331 -
        i * 1.02 +
        9 * sin(i * 0.51) +
        12 * sin(i * 0.19) +
        13 * rnd() -
        8 * sin(i * 0.07 + phase * 4),
    ]);
    line(
      [[224, 350], ...curve, [752, 350]],
      null,
      0,
      grad(0, 218, 0, 350, color(58, 99, 0.86), color(56, 95, 0.04)),
    );
    line(curve, ink(221, 98, 68), 3);
    line(
      curve.map(([x, y], i) => [
        x,
        343 - i * 0.53 + 8 * sin(i * 0.34) + 4 * rnd(),
      ]),
      ink(268, 94, 71),
      2,
    );
    let [x, y] = curve[Math.floor(63 + sin(phase * 9) * 25)];
    line(
      [
        [x, 220],
        [x, 350],
      ],
      grey(60),
    );
    circle(x, y, 5, paper);
    circle(x, y, 3, color(64));
  } else if (art === 1) {
    txt("Daywave", 22, 36, 19, text, 600);
    txt("October 2026", 200, 37, 22, text, 600);
    box(677, 14, 104, 32, ink(243, 66, 58), 7);
    txt("+  New event", 692, 35, 12, paper);
    for (let i = 0; i < 7; i++) {
      let x = 62 + i * 106;
      line(
        [
          [x, 58],
          [x, 406],
        ],
        grey(90),
      );
      if (i === 2) circle(x + 65, 83, 16, ink(244, 70, 60));
      txt(
        ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"][i],
        x + 13,
        88,
        10,
        sub,
      );
      txt(String(i + 5), x + 56, 89, 15, i === 2 ? paper : text, 600);
      let y = 117 + (i % 3) * 24;
      for (let k = 0; k < (i > 4 ? 1 : 3); k++) {
        const h = [248, 19, 163, 340, 208][(i + k * 3) % 5],
          hh = 39 + Math.floor(rnd() * 41);
        box(x + 4, y, 98, hh, ink(h, 88, 93), 5);
        box(x + 4, y, 3, hh, ink(h, 75, 62), 2);
        txt(
          [
            "Planning",
            "Design sync",
            "Review",
            "Studio",
            "Workshop",
            "Coffee",
            "Team call",
          ][(i + 2 * k) % 7],
          x + 12,
          y + 17,
          11,
          ink(h, 58, 35),
          600,
        );
        txt(9 + k * 2 + ":00", x + 12, y + 33, 10, ink(h, 48, 45));
        y += hh + 20;
      }
    }
    for (let i = 0; i < 7; i++) {
      let y = 108 + 45 * i;
      line(
        [
          [0, y],
          [804, y],
        ],
        ink(230, 10, 40, 0.12),
      );
      txt(i + 9 + ":00", 13, y + 12, 10, sub);
    }
    line(
      [
        [276, 246],
        [379, 246],
      ],
      ink(0, 85, 60),
      2,
    );
    circle(276, 246, 4, ink(0, 85, 60));
  } else if (art === 2) {
    box(
      0,
      0,
      804,
      406,
      grad(0, 0, 0, 320, ink(182, 49, 56), ink(52, 84, 83), ink(173, 52, 60)),
    );
    circle(608, 113, 55, ink(47, 100, 91));
    for (let j = 0; j < 6; j++) {
      const points = [];
      for (let i = 0; i <= 804; i += 3) {
        const y =
          230 +
          j * 36 -
          (110 * Math.abs(i - 400)) / 400 +
          25 * sin(i * 0.017 + j * 3) +
          14 * sin(i * 0.033 + j) +
          8 * rnd();
        points.push([i, y]);
        if (j >= 3)
          line(
            [
              [i, y],
              [i, y - rnd() * 21],
            ],
            ink(169, 44, 45 - j * 7),
            3,
          );
      }
      line(
        [[0, 406], ...points, [804, 406]],
        null,
        0,
        ink(171, 30 + j * 5, 66 - j * 11),
      );
    }
    txt("Roamly", 30, 40, 20, paper, 600);
    txt("Discover        Trips        Collections", 300, 38, 13, paper);
    c.textAlign = "center";
    txt("Into the wild", 402, 190, 64, paper, 600);
    box(228, 222, 348, 48, paper, 24);
    txt("Where to?", 306, 252, 14, sub);
    txt("Any dates", 437, 252, 14, text);
    circle(550, 246, 19, ink(168, 59, 22));
    circle(549, 245, 7, paper);
    circle(549, 245, 5, ink(168, 59, 22));
    line(
      [
        [553, 249],
        [558, 254],
      ],
      paper,
      2,
    );
    c.textAlign = "start";
  } else if (art === 3) {
    box(0, 0, 804, 406, grey(10));
    box(0, 0, 804, 43, grey(15));
    txt("Forma", 21, 29, 20, paper, 600);
    txt("Untitled  /  Sculpture", 331, 26, 12, sub);
    for (let i = 0; i < 29; i++)
      line(
        [
          [i * 20 + 50, 43],
          [i * 20 + 50, 406],
        ],
        grey(14),
      );
    for (let i = 0; i < 19; i++)
      line(
        [
          [50, i * 20 + 43],
          [610, i * 20 + 43],
        ],
        grey(14),
      );
    for (let i = 0; i < 7; i++) {
      box(16, 65 + i * 36, 18, 18, grey(46), 5);
      box(19, 68 + i * 36, 12, 12, bg, 3);
    }
    box(610, 43, 194, 363, grey(14));
    txt("Material", 631, 78, 16, paper, 600);
    for (let i = 0; i < 5; i++) {
      circle(642 + 30 * i, 111, 11, ink(265 + i * 24, 90, 71));
    }
    ["Color", "Roughness", "Metallic", "Reflection"].forEach((s, i) => {
      let y = 159 + i * 54;
      txt(s, 631, y, 12, sub);
      box(631, y + 13, 150, 4, grey(26));
      box(631, y + 13, 90 - i * 10, 4, color(70));
      circle(721 - i * 10, y + 15, 5, paper);
    });
    const knots = Array.from({ length: 620 }, (_, i) => {
      const a = (i / 620) * PI * 2;
      return {
        x: 327 + 55 * (sin(a + phase * 2) + 2 * sin(2 * a)),
        y: 222 + 43 * (cos(a) - 2 * cos(2 * a)),
        z: -sin(3 * a),
        a,
      };
    });
    knots
      .sort((a, b) => a.z - b.z)
      .forEach(({ x, y, z, a }) => {
        let g = c.createRadialGradient(x - 12, y - 19, 1, x, y, 47);
        const h = 302 + 32 * cos(a * 3 + phase * 6);
        [86, 68, 49, 24].forEach((l, i) =>
          g.addColorStop([0, 0.34, 0.78, 1][i], ink(h + i * 7, 95, l + z * 7)),
        );
        circle(x, y, 47, g);
      });
  } else if (art === 4) {
    rail("Leafnote", [
      "My notes",
      "Favorites",
      "Workspace",
      "Journal",
      "Archive",
    ]);
    txt("Workspace    /    Design notes", 174, 25, 12, sub);
    box(209, 48, 535, 119, ink(43, 90, 82), 6);
    circle(602, 108, 42, ink(18, 91, 66));
    for (let k = 0; k < 3; k++)
      line(
        [
          [209, 167],
          ...Array.from({ length: 536 }, (_, x) => [
            209 + x,
            123 + k * 12 + 16 * sin(x * 0.013 + k * 2),
          ]),
          [744, 167],
        ],
        null,
        0,
        ink(25 + k * 5, 65, 70 - k * 14),
      );
    txt("Design principles", 209, 213, 30, text, 600);
    txt("01    Start with the essentials", 209, 255, 17, text, 600);
    for (let i = 0; i < 4; i++)
      box(210, 273 + i * 15, i === 3 ? 289 : 527 - 14 * i, 6, grey(83), 3);
    txt("02    Keep it simple", 209, 370, 17, text, 600);
  } else {
    rail("Stackit", ["Projects", "My tasks", "Inbox", "Calendar", "Team"]);
    txt("Product launch", 171, 41, 22, text, 600);
    ["Backlog", "In progress", "Done"].forEach((name, i) => {
      let x = 168 + 207 * i;
      box(x, 66, 196, 327, grey(96), 8);
      circle(x + 16, 88, 5, ink([242, 30, 160][i], 70, 60));
      txt(name, x + 30, 92, 13, text, 600);
      for (let k = 0; k < 3; k++) {
        const y = 108 + k * 98,
          h = [226, 285, 32, 155][(k + i * 2) % 4];
        box(x + 8, y, 180, 88, paper, 6);
        box(x + 18, y + 10, 49, 14, ink(h, 88, 91), 3);
        txt(
          ["Design", "Mobile", "Web", "Review"][(k + i * 2) % 4],
          x + 23,
          y + 20,
          9,
          ink(h, 64, 36),
        );
        txt(
          [
            "User interviews",
            "Brand guidelines",
            "Research",
            "Landing page",
            "Prototype",
            "Product tour",
            "Release notes",
            "Design system",
            "Analytics",
          ][i * 3 + k],
          x + 18,
          y + 46,
          13,
          text,
          600,
        );
        for (let n = 0; n < 2; n++)
          circle(x + 28 + n * 16, y + 68, 10, ink(h + 80 * n, 64, 70));
        txt("Oct " + (9 + i * 5 + k), x + 130, y + 72, 10, sub);
      }
    });
  }
  c.restore();
  const step = Math.min(phase, 0.999999) * project.scenes.length;
  const part = step % 1,
    ease = (1 - cos(PI * part)) / 2;
  const nx = [0.61, 0.77, 0.36, 0.55, 0.72],
    ny = [0.62, 0.33, 0.47, 0.61, 0.46],
    j = Math.floor(step) % 4;
  c.save();
  c.translate(
    960 * (nx[j] + (nx[j + 1] - nx[j]) * ease),
    540 * (ny[j] + (ny[j + 1] - ny[j]) * ease),
  );
  if (t > 0 && part < 0.18)
    circle(0, 0, 8 + 110 * part, ink(221, 97, 60, 0.46 - part * 2));
  line(
    [
      [0, 0],
      [2, 33],
      [11, 25],
      [18, 39],
      [25, 35],
      [17, 22],
      [30, 20],
      [0, 0],
    ],
    paper,
    2.5,
    black,
  );
  c.restore();
}
function poster(canvas, p) {
  canvas.width = 960;
  canvas.height = 540;
  drawScreen(canvas, p);
}
