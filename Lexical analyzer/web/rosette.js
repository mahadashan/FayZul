// The rosette behind the page: a centre medallion and six rings, one for each
// phase of the compiler. Each ring is a different motif from Islamic geometric
// art, and all share one sixteenfold symmetry, so they line up wherever they
// come to rest.

function createRosette(container) {
  const point = (radius, turn) => {
    const angle = (turn - 0.25) * 2 * Math.PI;
    return `${(radius * Math.cos(angle)).toFixed(2)} ${(radius * Math.sin(angle)).toFixed(2)}`;
  };
  const shape = (...points) => `M${points.join(" L")}Z`;
  const repeat = (count, draw) => Array.from({ length: count }, (_, index) => draw(index / count));
  const circle = (radius) =>
    `M0 ${-radius} A${radius} ${radius} 0 1 1 0 ${radius} A${radius} ${radius} 0 1 1 0 ${-radius}Z`;
  // A closed line that runs between two radii: a star with `count` points.
  const burst = (count, outer, inner, offset = 0) =>
    shape(
      ...repeat(count, (turn) => [
        point(outer, turn + offset),
        point(inner, turn + offset + 0.5 / count),
      ]).flat(),
    );
  const diamond = (radius, turn, height, width) =>
    shape(
      point(radius - height, turn),
      point(radius, turn + width),
      point(radius + height, turn),
      point(radius, turn - width),
    );
  const petal = (inner, outer, turn, half) => {
    const length = outer - inner;
    return shape(
      point(inner, turn),
      point(inner + length * 0.24, turn + half * 0.86),
      point(inner + length * 0.7, turn + half),
      point(outer, turn),
      point(inner + length * 0.7, turn - half),
      point(inner + length * 0.24, turn - half * 0.86),
    );
  };
  // A pointed arch, springing from `inner` and meeting at `outer`.
  const arch = (inner, outer, turn, half) => {
    const shoulder = inner + (outer - inner) * 0.72;
    return (
      `M${point(inner, turn - half)} C${point(shoulder, turn - half)}` +
      ` ${point(shoulder, turn - half * 0.35)} ${point(outer, turn)}` +
      ` C${point(shoulder, turn + half * 0.35)} ${point(shoulder, turn + half)}` +
      ` ${point(inner, turn + half)}`
    );
  };
  // The khatam, an eight-pointed star made of two squares, centred on a ring.
  const khatam = (radius, turn, size) => {
    const [x, y] = point(radius, turn).split(" ").map(Number);
    return shape(
      ...Array.from({ length: 16 }, (_, index) => {
        const reach = index % 2 ? size * 0.765 : size;
        const angle = (turn + index / 16) * 2 * Math.PI;
        return `${(x + reach * Math.sin(angle)).toFixed(2)} ${(y - reach * Math.cos(angle)).toFixed(2)}`;
      }),
    );
  };

  // [radius, line paths, filled paths]
  const parts = [
    [
      188,
      [
        burst(16, 186, 132),
        burst(16, 168, 124),
        shape(...repeat(4, (turn) => point(118, turn))),
        shape(...repeat(4, (turn) => point(118, turn + 1 / 8))),
        burst(8, 74, 48, 1 / 16),
      ],
      [burst(8, 40, 23), ...repeat(8, (turn) => diamond(96, turn, 9, 0.014))],
    ],
    [
      292,
      [
        ...repeat(16, (turn) => petal(192, 290, turn, 0.0275)),
        ...repeat(16, (turn) => petal(212, 274, turn, 0.0165)),
      ],
      repeat(16, (turn) => diamond(278, turn + 1 / 32, 11, 0.0058)),
    ],
    [
      352,
      [circle(296), circle(351), burst(16, 349, 298), burst(16, 349, 298, 1 / 32)],
      repeat(32, (turn) => diamond(323.5, turn, 10, 0.0046)),
    ],
    [
      424,
      [
        circle(357),
        ...repeat(16, (turn) => arch(357, 423, turn, 1 / 32)),
        ...repeat(16, (turn) => arch(357, 404, turn, 1 / 52)),
      ],
      repeat(16, (turn) => diamond(374, turn, 9, 0.0036)),
    ],
    [
      516,
      repeat(32, (turn) => khatam(470, turn, 45.5)),
      repeat(32, (turn) => khatam(470, turn, 11)),
    ],
    [
      580,
      [
        circle(520),
        circle(526),
        ...repeat(32, (turn) => arch(526, 578, turn, 1 / 64)),
        ...repeat(32, (turn) => arch(526, 560, turn, 1 / 108)),
      ],
      [],
    ],
    [
      664,
      [
        shape(
          ...repeat(16, (turn) => [
            point(650, turn), point(588, turn + 1 / 64),
            point(622, turn + 1 / 32), point(588, turn + 3 / 64),
          ]).flat(),
        ),
        ...repeat(16, (turn) => petal(588, 630, turn, 0.0065)),
      ],
      [
        ...repeat(16, (turn) => diamond(656, turn, 8, 0.0019)),
        ...repeat(16, (turn) => diamond(632, turn + 1 / 32, 6, 0.0015)),
      ],
    ],
  ];

  const svgNode = (tag, attributes, parent) => {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    parent.append(node);
    return node;
  };

  const wheel = document.createElement("div");
  wheel.className = "wheel";
  container.prepend(wheel);

  const rings = parts.map(([radius, lines, fills], index) => {
    const ring = svgNode(
      "svg",
      { class: "ring", viewBox: `${-radius} ${-radius} ${radius * 2} ${radius * 2}` },
      wheel,
    );
    ring.style.setProperty("--radius", radius);
    ring.style.setProperty("--order", index);
    lines.forEach((d) => svgNode("path", { class: "ring-line", d, pathLength: 1 }, ring));
    if (fills.length) svgNode("path", { class: "ring-fill", d: fills.join("") }, ring);
    return ring;
  });

  const petalAngle = 360 / 16;
  const angles = rings.map(() => 0);
  const turn = (index, degrees) => {
    angles[index] += degrees;
    rings[index].style.rotate = `${angles[index]}deg`;
  };

  return {
    // Rings turn against each other, like the dials of a lock, and always by
    // whole petals, so the pattern clicks back together.
    dial(direction) {
      rings.forEach((_, index) =>
        turn(index, direction * (index % 2 ? -1 : 1) * petalAngle * (1 + (index % 3))),
      );
    },
    // One petal per token.
    tick(direction) {
      turn(1, direction * petalAngle);
    },
    // The centre belongs to the lexer while it has errors. After that, the
    // ring of the phase that stopped turns red.
    light(complete, stopped) {
      const blocked = stopped > 0 ? stopped + 1 : stopped;
      rings.forEach((ring, index) => {
        ring.classList.toggle("is-lit", index > 0 && index <= complete);
        ring.classList.toggle("is-blocked", index === blocked);
      });
    },
  };
}
