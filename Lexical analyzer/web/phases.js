// The compiler's phases: the progress line at the top of the page, and the
// placeholder shown for every phase that is not built yet.

// Nine dots stand for the program. Each phase rearranges the same nine.
const tree = [
  [240, 30], [130, 100], [350, 100], [70, 170], [190, 170],
  [290, 170], [410, 170], [145, 240], [235, 240],
];
const treeLines = [[0, 1], [0, 2], [1, 3], [1, 4], [2, 5], [2, 6], [4, 7], [4, 8]];
const row = (count, gap) =>
  Array.from({ length: 9 }, (_, index) => [
    240 + (Math.floor((index * count) / 9) - (count - 1) / 2) * gap,
    135,
  ]);
const chain = [0, 1, 2, 3, 4, 5, 6, 7].map((index) => [index, index + 1]);
const tokenRow = row(9, 50);

const phases = [
  { id: "lexical", name: "Lexical Analyzer" },
  // Its page is shown unless the code has lexical errors.
  {
    id: "syntax",
    name: "Syntax Analyzer",
    dots: tree,
    lines: treeLines,
  },
  {
    id: "semantic",
    name: "Semantic Analyzer",
    about: "This is where the tree will be checked for meaning: declared names, scopes and types.",
    dots: tree,
    lines: treeLines,
    // Each use of a name is tied back to where it was declared.
    links: ["M70 170 C60 225 95 252 145 240", "M235 240 C300 262 400 246 410 170"],
  },
  {
    id: "intermediate",
    name: "Intermediate Code Generator",
    about: "This is where the checked tree will become simple three-address code.",
    dots: tree.map((_, index) => [130 + (index % 3) * 110, 55 + Math.floor(index / 3) * 80]),
    lines: [[0, 1], [1, 2], [3, 4], [4, 5], [6, 7], [7, 8]],
  },
  {
    id: "target",
    name: "Target Code Generator",
    about: "This is where the intermediate code will become C++.",
    dots: tokenRow,
    lines: chain,
  },
  {
    id: "optimization",
    name: "Code Optimization",
    about: "This is where the code will get smaller and faster, and still do the same thing.",
    dots: row(5, 50),
    lines: chain,
  },
];

const builtPhases = 2;

function createPhases({ rosette, onOpen }) {
  const find = (id) => document.getElementById(id);
  const steps = [...document.querySelectorAll(".phase")];
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const figure = find("phase-figure");
  const svgNode = (tag, attributes) => {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    return node;
  };

  const lineLayer = svgNode("g", {});
  const dots = tokenRow.map(([x, y], index) => {
    const dot = svgNode("rect", { class: "figure-dot", x: -9, y: -9, width: 18, height: 18 });
    dot.style.transform = `translate(${x}px, ${y}px) rotate(45deg)`;
    dot.style.transitionDelay = `${index * 30}ms`;
    return dot;
  });
  figure.append(lineLayer, ...dots);

  let current = 0;
  let reached = 0; // the furthest phase opened for this version of the code
  let finished = false;
  let lexed = false;
  let parsed = false;
  let errorCounts = [0, 0]; // for each built phase
  let filled = 0;

  // The phase whose errors stop the compiler, or -1.
  const stoppedAt = () =>
    errorCounts.findIndex((count, index) => count > 0 && index <= reached);

  function countComplete() {
    if (stoppedAt() !== -1) return stoppedAt();
    if (!lexed) return 0;
    if (finished) return phases.length;
    if (reached > 0 && !parsed) return 1;
    // A built phase completes by itself; the others when the next one opens.
    return reached < builtPhases ? reached + 1 : reached;
  }

  function drawProgress() {
    const stopped = stoppedAt();
    const complete = countComplete();
    steps.forEach((step, index) => {
      const link = step.querySelector("a");
      const isComplete = index < complete;
      // When several phases complete at once, the line runs through them in turn.
      step.style.setProperty("--turn", index <= complete ? Math.max(0, index - filled) : 0);
      step.classList.toggle("is-complete", isComplete);
      step.classList.toggle("is-current", index === current);
      step.classList.toggle("is-blocked", index === stopped);
      if (index === current) link.setAttribute("aria-current", "step");
      else link.removeAttribute("aria-current");
      step.querySelector(".phase-state").textContent =
        index === stopped ? ", has errors" : isComplete ? ", complete" : "";
    });
    filled = complete;
    rosette.light(complete, stopped);
  }

  function drawFigure({ dots: places, lines, links = [] }) {
    places.forEach(([x, y], index) => {
      dots[index].style.transform = `translate(${x}px, ${y}px) rotate(45deg)`;
    });
    lineLayer.replaceChildren(
      ...lines
        .filter(([from, to]) => String(places[from]) !== String(places[to]))
        .map(([from, to]) =>
          svgNode("path", {
            class: "figure-line",
            pathLength: 1,
            d: `M${places[from]} L${places[to]}`,
          }),
        ),
      ...links.map((d) => svgNode("path", { class: "figure-line is-link", pathLength: 1, d })),
    );
  }

  function drawPlaceholder() {
    const phase = phases[current];
    const stopped = stoppedAt();
    const blocked = stopped !== -1;
    const next = phases[current + 1];
    // Each word rises from behind its own edge.
    find("phase-title").replaceChildren(
      ...phase.name.split(" ").flatMap((word, index) => {
        const slot = document.createElement("span");
        const text = document.createElement("span");
        text.textContent = word;
        slot.append(text);
        return index ? [" ", slot] : [slot];
      }),
    );
    find("phase-about").textContent = blocked
      ? `The compiler can’t get here yet. It stopped at the ${phases[stopped].name}.`
      : phase.about;
    find("phase-status").textContent = blocked ? "" : "This phase isn’t built yet.";
    const action = find("phase-next");
    if (blocked) {
      const count = errorCounts[stopped];
      action.textContent = `Fix ${count} ${count === 1 ? "error" : "errors"}`;
      action.onclick = () => go(stopped);
    } else if (next) {
      action.textContent = `Continue to ${next.name}`;
      action.onclick = () => go(current + 1);
    } else if (!finished) {
      action.textContent = "Finish";
      action.onclick = () => {
        finished = true;
        draw();
      };
    } else {
      action.textContent = "Back to Lexical Analyzer";
      action.onclick = () => go(0);
    }
  }

  // The page to show: a built phase has its own, unless an earlier one failed.
  function shownPage() {
    const stopped = stoppedAt();
    const reachable = stopped === -1 || stopped >= current;
    return current < builtPhases && reachable ? phases[current].id : "placeholder";
  }

  function draw() {
    const page = shownPage();
    for (const id of ["lexical", "syntax", "placeholder"]) {
      find(`phase-${id}`).hidden = id !== page;
    }
    document.body.classList.toggle("in-lexical", page === "lexical");
    document.body.classList.toggle("in-syntax", page === "syntax");
    document.body.classList.toggle("at-work", page !== "placeholder");
    drawProgress();
    if (page === "placeholder") drawPlaceholder();
    return page;
  }

  function go(index) {
    location.hash = phases[index].id;
  }

  function open(index) {
    const previous = current;
    current = index;
    if (index !== previous) rosette.dial(index > previous ? 1 : -1);
    reached = Math.max(reached, index);
    document.title = `${phases[index].name} | FayZul Compiler`;
    const wasAtWork = document.body.classList.contains("at-work");
    const page = draw();
    onOpen(phases[index].id);
    if (page === "placeholder") {
      if (wasAtWork) {
        // Leave the code as a row of tokens, then take the new shape.
        drawFigure({ dots: tokenRow, lines: [] });
        figure.getBoundingClientRect();
      }
      drawFigure(phases[index]);
      if (!reducedMotion.matches && previous !== index) {
        const rise = (node, order, from) =>
          node.animate([from, { opacity: 1, transform: "none" }], {
            duration: 900,
            delay: order * 80,
            easing: "cubic-bezier(0.16, 1, 0.3, 1)",
            fill: "backwards",
          });
        const words = [...find("phase-title").querySelectorAll("span > span")];
        words.forEach((word, order) =>
          rise(word, order, { opacity: 1, transform: "translateY(115%) rotate(4deg)" }),
        );
        [find("phase-about"), find("phase-status"), find("phase-next")].forEach((node, order) =>
          rise(node, words.length + order, { opacity: 0, transform: "translateY(28px)" }),
        );
      }
    }
    window.scrollTo(0, 0);
    const list = find("phase-list");
    list.scrollTo({
      left: steps[index].offsetLeft - list.clientWidth * 0.2,
      behavior: reducedMotion.matches ? "auto" : "smooth",
    });
  }

  const fromHash = () =>
    Math.max(0, phases.findIndex(({ id }) => `#${id}` === location.hash));
  addEventListener("hashchange", () => open(fromHash()));
  
  return {
    start: () => open(fromHash()),
    shown: shownPage,
    // New code starts the compiler over from the first phase.
    lexed(errors) {
      lexed = true;
      parsed = false;
      errorCounts = [errors, 0];
      reached = current;
      finished = false;
      const page = draw();
      if (page === "placeholder") drawFigure(phases[current]);
    },
    parsed(errors) {
      parsed = true;
      errorCounts[1] = errors;
      draw();
    },
  };
}
