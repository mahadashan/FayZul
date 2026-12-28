// Drawing for the Syntax Analyzer: scrollable canvases, trees that grow from
// their leaves, and the diagram of item sets.

const svgTag = (tag, attributes, parent) => {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  parent?.append(node);
  return node;
};

const measureText = (() => {
  const context = document.createElement("canvas").getContext("2d");
  return (text, font) => {
    context.font = font;
    return context.measureText(text).width;
  };
})();

const canvasFonts = {
  node: '500 15px "Spline Sans"',
  small: '400 12px "Spline Sans Mono"',
  item: '400 13px "Spline Sans Mono"',
};

// An SVG inside a scrolling box. It can be shown whole or at its real size,
// and dragged around with a mouse.
function createCanvas(scroller, fitButton) {
  const svg = scroller.querySelector("svg");
  let width = 1;
  let height = 1;
  let whole = false;

  const wholeScale = () =>
    Math.min(
      1,
      scroller.clientWidth / width,
      (parseFloat(getComputedStyle(scroller).maxHeight) || Infinity) / height,
    );

  function apply() {
    const scale = whole ? wholeScale() : 1;
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.style.width = `${width * scale}px`;
    svg.style.height = `${height * scale}px`;
    fitButton.hidden = !scroller.clientWidth || wholeScale() > 0.97;
    fitButton.textContent = whole ? "Actual size" : "See it whole";
  }

  let drag = null;
  scroller.addEventListener("pointerdown", (event) => {
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    drag = { x: event.clientX, y: event.clientY, left: scroller.scrollLeft, top: scroller.scrollTop };
  });
  addEventListener("pointermove", (event) => {
    if (!drag) return;
    scroller.scrollLeft = drag.left + drag.x - event.clientX;
    scroller.scrollTop = drag.top + drag.y - event.clientY;
  });
  addEventListener("pointerup", () => {
    drag = null;
  });
  addEventListener("resize", apply);
  fitButton.addEventListener("click", () => {
    whole = !whole;
    apply();
  });

  return {
    svg,
    resize(newWidth, newHeight) {
      width = newWidth;
      height = newHeight;
      // Start with everything in view, if it stays readable.
      whole = wholeScale() > 0.6;
      apply();
      scroller.scrollTo(0, 0);
    },
    // Scrolls only when the spot is near or past an edge.
    reveal(x, y, smooth) {
      const scale = svg.clientWidth / width || 1;
      const place = (spot, start, size) =>
        spot < start + size * 0.12 || spot > start + size * 0.88
          ? Math.max(0, spot - size / 2)
          : start;
      const left = place(x * scale, scroller.scrollLeft, scroller.clientWidth);
      const top = place(y * scale, scroller.scrollTop, scroller.clientHeight);
      if (left === scroller.scrollLeft && top === scroller.scrollTop) return;
      scroller.scrollTo({ left, top, behavior: smooth ? "smooth" : "auto" });
    },
  };
}

// Gives every node a `place` along one axis, so that no two subtrees overlap
// and each parent sits in the middle of its children. Returns the total length.
function spreadOut(roots, gap) {
  const order = [];
  const pending = [...roots];
  while (pending.length) {
    const node = pending.pop();
    order.push(node);
    pending.push(...node.children);
  }
  const lengthOf = (nodes) =>
    nodes.reduce((sum, node) => sum + node.span, 0) + gap * Math.max(0, nodes.length - 1);
  for (const node of [...order].reverse()) node.span = Math.max(node.size, lengthOf(node.children));

  const layOut = (nodes, start) => {
    for (const node of nodes) {
      node.start = start;
      start += node.span + gap;
    }
  };
  layOut(roots, 0);
  for (const node of order) {
    layOut(node.children, node.start + (node.span - lengthOf(node.children)) / 2);
  }
  for (const node of [...order].reverse()) {
    const { children, start, span, size } = node;
    const middle = children.length
      ? (children[0].place + children.at(-1).place) / 2
      : start + span / 2;
    node.place = Math.min(Math.max(middle, start + size / 2), start + span - size / 2);
  }
  return lengthOf(roots);
}

// Packs a large tree of boxes into columns: each box goes as high as its column
// allows, but never above its parent, so arrows only run down and never cross.
function packColumns(root, gap) {
  const filled = [];
  const pending = [[root, 0]];
  while (pending.length) {
    const [node, top] = pending.pop();
    const start = Math.max(top, filled[node.depth] ?? 0);
    node.place = start + node.size / 2;
    filled[node.depth] = start + node.size + gap;
    for (const child of [...node.children].reverse()) pending.push([child, start]);
  }
  return Math.max(...filled) - gap;
}

/**
 * Draws trees of { label, note, kind, step, children }. A node appears at its
 * `step`, together with the lines down to its children. With `fromLeaves`,
 * every leaf stands on the bottom row, as in a parse tree.
 */
function drawTree(svg, roots, { fromLeaves = false, rowHeight = 60 } = {}) {
  const nodes = [];
  const pending = roots.map((node) => [node, 0]);
  while (pending.length) {
    const [node, depth] = pending.pop();
    node.depth = depth;
    node.size =
      Math.max(
        measureText(node.label, canvasFonts.node),
        node.note ? measureText(node.note, canvasFonts.small) : 0,
      ) + (node.isLeaf ? 8 : 26);
    nodes.push(node);
    for (const child of node.children) pending.push([child, depth + 1]);
  }
  for (const node of [...nodes].reverse()) {
    node.level = Math.max(0, ...node.children.map(({ level }) => level + 1));
  }
  const margin = 12;
  const width = spreadOut(roots, 16) + margin * 2;
  const rows = Math.max(0, ...nodes.map((node) => (fromLeaves ? node.level : node.depth)));
  const hasNotes = nodes.some(({ note }) => note);
  const height = rows * rowHeight + 40 + (hasNotes ? 18 : 0) + margin;
  for (const node of nodes) {
    node.x = node.place + margin;
    node.y = 20 + margin / 2 + (fromLeaves ? rows - node.level : node.depth) * rowHeight;
  }

  svg.replaceChildren();
  const lines = svgTag("g", {}, svg);
  for (const node of nodes) {
    node.parts = [];
    const bottom = node.y + 14;
    // Lines run up from each child to a bar under the parent.
    const bar = bottom + (rowHeight - 28) / 2;
    for (const child of node.children) {
      const top = child.y - (child.isLeaf ? 12 : 14);
      const side = Math.sign(node.x - child.x);
      const bend = Math.min(8, Math.abs(node.x - child.x) / 2);
      const d =
        Math.abs(node.x - child.x) < 1
          ? `M${child.x} ${top} V${bottom}`
          : `M${child.x} ${top} V${bar + bend} Q${child.x} ${bar} ${child.x + side * bend} ${bar}` +
            ` H${node.x - side * bend} Q${node.x} ${bar} ${node.x} ${bar - bend} V${bottom}`;
      node.parts.push(svgTag("path", { class: "branch", d, pathLength: 1 }, lines));
    }
    const place = svgTag("g", { transform: `translate(${node.x} ${node.y})` }, svg);
    const group = svgTag("g", { class: node.isLeaf ? "tree-node is-leaf" : "tree-node" }, place);
    if (node.kind) group.dataset.kind = node.kind;
    if (!node.isLeaf) {
      svgTag("rect", { x: -node.size / 2, y: -14, width: node.size, height: 28, rx: 14 }, group);
    }
    svgTag("text", { y: 5, "text-anchor": "middle" }, group).textContent = node.label;
    if (node.note) {
      svgTag("text", { class: "note", y: 22, "text-anchor": "middle" }, group).textContent =
        node.note;
    }
    node.parts.push(group);
  }

  const byStep = new Map();
  for (const node of nodes) {
    if (!byStep.has(node.step)) byStep.set(node.step, []);
    byStep.get(node.step).push(node);
  }
  let shown = 0;
  let latest = [];
  const setBuilt = (step, value) => {
    for (const node of byStep.get(step) ?? []) {
      for (const part of node.parts) part.classList.toggle("is-built", value);
    }
  };
  return {
    width,
    height,
    // Shows the tree as it is after `step` moves. Returns the node built last.
    setStep(step) {
      while (shown < step) setBuilt((shown += 1), true);
      while (shown > step) setBuilt(shown--, false);
      for (const node of latest) node.parts.at(-1).classList.remove("is-new");
      latest = byStep.get(step) ?? [];
      for (const node of latest) node.parts.at(-1).classList.add("is-new");
      let last = step;
      while (last > 0 && !byStep.has(last)) last -= 1;
      return byStep.get(last)?.at(-1);
    },
  };
}

/**
 * Draws item sets as boxes joined by arrows. `boxes` are
 * { id, title, lines: [[text, className], ...][] } and `arrows` are
 * { from, to, label }. An arrow back to a box that is already placed is drawn
 * as a curve, or listed inside its box when `listReturns` is set.
 */
function drawItemSets(svg, boxes, arrows, { listReturns, onSelect }) {
  const byId = new Map(boxes.map((box) => [box.id, box]));
  const start = boxes[0];
  start.depth = 0;
  const queue = [start];
  const returns = [];
  for (const box of boxes) {
    box.children = [];
    box.lines = [...box.lines];
  }
  const placed = new Set([start.id]);
  for (const box of queue) {
    for (const arrow of arrows.filter(({ from }) => from === box.id)) {
      const target = byId.get(arrow.to);
      if (placed.has(target.id)) {
        returns.push(arrow);
        if (listReturns) {
          box.lines.push([[`${arrow.label} → ${target.title}`, "return"]]);
        }
        continue;
      }
      placed.add(target.id);
      target.depth = box.depth + 1;
      target.incoming = arrow.label;
      box.children.push(target);
      queue.push(target);
    }
  }

  const lineHeight = 21;
  const columns = [];
  for (const box of queue) {
    box.width =
      Math.max(
        ...box.lines.map((line) =>
          measureText(line.map(([text]) => text).join(""), canvasFonts.item),
        ),
      ) + 24;
    box.height = box.lines.length * lineHeight + 12;
    box.size = box.height + 24; // room for the title above
    const column = (columns[box.depth] ??= { width: 0, label: 0 });
    column.width = Math.max(column.width, box.width);
    column.label = Math.max(column.label, measureText(box.incoming ?? "", canvasFonts.node));
  }
  let left = 8;
  for (const column of columns) {
    if (column !== columns[0]) left += Math.max(64, column.label + 40);
    column.left = left;
    left += column.width;
  }
  const height = (listReturns ? packColumns(start, 14) : spreadOut([start], 14)) + 48;
  const width = left + 64;

  svg.replaceChildren();
  const arrowLayer = svgTag("g", {}, svg);
  for (const box of queue) {
    box.left = columns[box.depth].left;
    box.top = box.place - box.size / 2 + 24 + 16;
    box.middle = box.top + box.height / 2;
  }
  const drawArrow = (d, label, x, y, anchor, angle, order) => {
    const group = svgTag("g", { class: "arrow" }, arrowLayer);
    group.style.setProperty("--order", order);
    svgTag("path", { class: "arrow-line", d, pathLength: 1 }, group);
    const [endX, endY] = d.match(/-?[\d.]+/g).slice(-2);
    svgTag(
      "path",
      { class: "arrow-head", d: "M-8 -4 L0 0 L-8 4", transform: `translate(${endX} ${endY}) rotate(${angle})` },
      group,
    );
    svgTag("text", { x, y, "text-anchor": anchor }, group).textContent = label;
    return group;
  };

  queue.forEach((box, order) => {
    for (const child of box.children) {
      const x1 = box.left + box.width;
      const x2 = child.left - 3;
      // Boxes in a column differ in width, so go straight until the gap.
      const gap = columns[child.depth].left - columns[child.depth].label - 34;
      const bend = Math.max(x1, gap - 4);
      const turn = (x2 - bend) * 0.5;
      drawArrow(
        `M${x1} ${box.middle} H${bend} C${bend + turn} ${box.middle} ${bend + turn} ${child.middle} ${x2} ${child.middle}`,
        child.incoming, x2 - 10, child.middle - 7, "end", 0, queue.indexOf(child),
      );
    }
    const place = svgTag("g", { transform: `translate(${box.left} ${box.top})` }, svg);
    const group = svgTag("g", { class: "item-box", tabindex: onSelect ? 0 : -1 }, place);
    group.style.setProperty("--order", order);
    if (onSelect) {
      group.setAttribute("role", "button");
      group.setAttribute("aria-label", box.title);
      group.addEventListener("click", () => onSelect(box.id));
      group.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        onSelect(box.id);
      });
    }
    svgTag("text", { class: "box-title", y: -7 }, group).textContent = box.title;
    svgTag("rect", { width: box.width, height: box.height, rx: 4 }, group);
    box.lines.forEach((line, row) => {
      const text = svgTag("text", { x: 12, y: 21 + row * lineHeight }, group);
      for (const [content, className] of line) {
        svgTag("tspan", { class: className }, text).textContent = content;
      }
    });
    box.group = group;
  });

  if (!listReturns) {
    const used = {};
    for (const { from, to, label } of returns) {
      const [source, target] = [byId.get(from), byId.get(to)];
      const right = source.left + source.width;
      const nth = (used[from] = (used[from] ?? 0) + 1);
      if (source === target) {
        // A loop on the top edge.
        const x = right - 26 * nth;
        drawArrow(
          `M${x} ${source.top} C${x - 4} ${source.top - 30} ${x + 24} ${source.top - 30} ${x + 18} ${source.top - 2}`,
          label, x + 26, source.top - 14, "start", 100, queue.length,
        );
      } else {
        // Out of the right side, round, and back into the right side.
        const y1 = source.top + source.height - 10;
        const reach = Math.max(right, target.left + target.width) + 34;
        const end = target.left + target.width + 3;
        drawArrow(
          `M${right} ${y1} C${reach} ${y1} ${reach} ${target.middle} ${end} ${target.middle}`,
          label, reach - 6, (y1 + target.middle) / 2 + 4, "start", 180, queue.length,
        );
      }
    }
  }
  return {
    width,
    height,
    select(id) {
      for (const box of queue) box.group.classList.toggle("is-selected", box.id === id);
      return byId.get(id);
    },
  };
}
