// The automaton that lexer.cpp implements by hand, and a view that builds it
// one character at a time from the source on the page.

const dfaStates = {
  start: { name: "Start", x: 70, y: 196, width: 84 },
  word: { name: "Word", x: 440, y: 52, accepts: true },
  integer: { name: "Integer", x: 440, y: 122, accepts: true },
  point: { name: "Point", x: 680, y: 122 },
  decimal: { name: "Decimal", x: 920, y: 122, accepts: true },
  slash: { name: "Slash", x: 440, y: 192, accepts: true },
  comment: { name: "Comment", x: 680, y: 192, accepts: true },
  symbol: { name: "Symbol", x: 440, y: 256, accepts: true },
  open: { name: "In string", x: 440, y: 344 },
  escape: { name: "Escape", x: 680, y: 344 },
  string: { name: "String", x: 680, y: 270, accepts: true },
  error: { name: "Error", x: 920, y: 420 },
};

const isLetter = (c) => /^[A-Za-z_]$/.test(c);
const isDigit = (c) => /^[0-9]$/.test(c);
const isSymbol = (c) => c !== "" && "+-*%(){};,".includes(c);
const isSpace = (c) => c !== "" && " \t\r\n".includes(c);
const endsLine = (c) => c === "\n" || c === "";

const fanOut = (y) => `M112 196 C240 196 240 ${y} 386 ${y}`;
const loop = (x, y) =>
  `M${x - 16} ${y - 20} C${x - 42} ${y - 53} ${x + 42} ${y - 53} ${x + 16} ${y - 20}`;

// Each transition: from, to, which characters take it, label, path, and the
// label's x, y, and text anchor. The first match wins. "" is the end of input.
const dfaEdges = [
  ["start", "start", isSpace, "space", loop(70, 196), 102, 164, "start"],
  ["start", "word", isLetter, "letter or _", fanOut(52), 374, 44, "end"],
  ["start", "integer", isDigit, "digit", fanOut(122), 374, 114, "end"],
  ["start", "slash", (c) => c === "/", "/", fanOut(192), 374, 184, "end"],
  ["start", "symbol", isSymbol, "", fanOut(256), 374, 248, "end"],
  ["start", "open", (c) => c === '"', '"', fanOut(344), 374, 338, "end"],
  ["start", "error", (c) => c !== "", "any other character", "M70 216 C80 480 500 456 866 430", 270, 448, "middle"],
  ["word", "word", (c) => isLetter(c) || isDigit(c), "letter, digit or _", loop(440, 52), 474, 22, "start"],
  ["integer", "integer", isDigit, "digit", loop(440, 122), 474, 92, "start"],
  ["integer", "point", (c) => c === ".", ".", "M494 122 L626 122", 560, 112, "middle"],
  ["point", "decimal", isDigit, "digit", "M734 122 L866 122", 800, 114, "middle"],
  ["decimal", "decimal", isDigit, "digit", loop(920, 122), 954, 92, "start"],
  ["slash", "comment", (c) => c === "/", "/", "M494 192 L626 192", 560, 184, "middle"],
  ["comment", "comment", (c) => !endsLine(c), "until the line ends", loop(680, 192), 714, 162, "start"],
  ["open", "string", (c) => c === '"', '"', "M484 324 C510 282 560 270 626 270", 570, 266, "middle"],
  ["open", "escape", (c) => c === "\\", "\\", "M494 338 C540 324 580 324 626 338", 560, 320, "middle"],
  ["open", "error", endsLine, "line ends", "M440 364 C440 416 560 416 866 416", 640, 407, "middle"],
  ["open", "open", () => true, "any other", loop(440, 344), 408, 314, "end"],
  ["escape", "error", endsLine, "line ends", "M734 344 C820 344 916 352 920 400", 884, 354, "start"],
  ["escape", "open", () => true, "any", "M626 350 C580 364 540 364 494 350", 560, 378, "middle"],
].map(([from, to, takes, label, path, x, y, anchor]) => ({
  from, to, takes, label, path, x, y, anchor,
}));

/**
 * Runs the automaton over the source, always taking the longest match.
 * A step is one character read. `edge` is null when the lexer steps back out
 * of "3." or reaches the end. A step that completes a token has its start in
 * `emits`; comments complete without emitting.
 */
function traceDfa(source) {
  const steps = [];
  const follow = (state, character) =>
    dfaEdges.findIndex((edge) => edge.from === state && edge.takes(character));
  const characterAt = (index) =>
    index < source.length ? String.fromCodePoint(source.codePointAt(index)) : "";

  let index = 0;
  while (index < source.length) {
    const start = index;
    let state = "start";
    for (;;) {
      const character = characterAt(index);
      const found = follow(state, character);
      if (found === -1) {
        if (state === "point") {
          index -= 1;
          steps.push({ start, end: index, edge: null, state: "integer" });
        }
        break;
      }
      const { from, to } = dfaEdges[found];
      state = to;
      // A line ending inside a string is reported but left for the next read.
      const consumed = !(from === "open" && to === "error");
      if (consumed) index += character.length;
      steps.push({ start, end: index, edge: found, state, character });
      if (state === "start" || state === "error") break;
    }
    if (state !== "start" && state !== "comment") steps.at(-1).emits = start;
  }
  steps.push({ start: index, end: index, edge: null, state: "start", emits: index });
  return steps;
}

function createDfaView({ onToken, onPlaying }) {
  const find = (id) => document.getElementById(id);
  const svgNode = (tag, attributes, parent) => {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    parent?.append(node);
    return node;
  };
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const board = find("dfa-board");
  const tape = find("dfa-tape");
  const playButton = find("dfa-play");

  const edgeNodes = dfaEdges.map((edge) => {
    const group = svgNode("g", { class: "edge" }, board);
    const line = svgNode("path", { class: "edge-line", d: edge.path, pathLength: 1 }, group);
    const numbers = edge.path.match(/-?[\d.]+/g).map(Number);
    const [fromX, fromY, x, y] = numbers.slice(-4);
    const angle = (Math.atan2(y - fromY, x - fromX) * 180) / Math.PI;
    svgNode("path", {
      class: "edge-head",
      d: "M-9 -4.5 L0 0 L-9 4.5",
      transform: `translate(${x} ${y}) rotate(${angle})`,
    }, group);
    const label = svgNode("text", { x: edge.x, y: edge.y, "text-anchor": edge.anchor }, group);
    label.textContent = edge.label;
    return { group, line, label };
  });

  const stateNodes = {};
  for (const [id, { name, x, y, accepts, width = 108 }] of Object.entries(dfaStates)) {
    const place = svgNode("g", { transform: `translate(${x} ${y})` }, board);
    const group = svgNode("g", { class: "state" }, place);
    svgNode("rect", { x: -width / 2, y: -20, width, height: 40, rx: 20 }, group);
    if (accepts) {
      svgNode("rect", { class: "accept", x: 4 - width / 2, y: -16, width: width - 8, height: 32, rx: 16 }, group);
    }
    svgNode("text", { y: 5, "text-anchor": "middle" }, group).textContent = name;
    stateNodes[id] = group;
  }
  // The dot of ف carries each new character along its arrow.
  const dot = svgNode("rect", { class: "dot", x: -6, y: -6, width: 12, height: 12, visibility: "hidden" }, board);

  let source = "";
  let steps = [];
  let position = 0; // how many steps have been taken
  let builtEdges = new Set();
  let builtStates = new Set(["start"]);
  let seenSymbols = new Set();
  let indexByStart = new Map();
  let playing = false;
  let fresh = true;
  let timer = 0;
  let frame = 0;
  let tapeLine = -1;

  function record({ edge, state, character }) {
    builtStates.add(state);
    if (edge === null) return;
    builtEdges.add(edge);
    if (state === "symbol") seenSymbols.add(character);
  }

  function draw() {
    const step = steps[position - 1];
    const path = new Set();
    for (let i = position - 1; i >= 0 && steps[i].start === step.start; i -= 1) {
      if (steps[i].edge !== null) path.add(steps[i].edge);
    }
    edgeNodes.forEach(({ group, label }, index) => {
      group.classList.toggle("is-built", builtEdges.has(index));
      group.classList.toggle("is-path", path.has(index));
      if (dfaEdges[index].to === "symbol") label.textContent = [...seenSymbols].join("\u00a0");
    });
    const current = step?.state ?? "start";
    for (const [id, group] of Object.entries(stateNodes)) {
      group.classList.toggle("is-built", builtStates.has(id));
      group.classList.toggle("is-current", id === current);
    }
    find("dfa-progress").textContent =
      `${builtStates.size} of ${Object.keys(dfaStates).length} states and ` +
      `${builtEdges.size} of ${dfaEdges.length} transitions built`;
    find("dfa-step").disabled = position >= steps.length;
    find("dfa-finish").disabled = position >= steps.length;
    playButton.textContent = playing ? "Pause" : position >= steps.length ? "Replay" : "Play";
    drawTape(step);
  }

  function drawTape(step) {
    const start = step?.start ?? 0;
    const end = step?.end ?? 0;
    const lineStart = source.lastIndexOf("\n", start - 1) + 1;
    if (tapeLine !== lineStart) {
      tapeLine = lineStart;
      const newline = source.indexOf("\n", lineStart);
      const line = source.slice(lineStart, newline === -1 ? source.length : newline);
      tape.replaceChildren(
        ...["is-read", "is-reading", ""].map((className) => {
          const span = document.createElement("span");
          span.className = className;
          return span;
        }),
      );
      tape.dataset.line = line;
    }
    const line = tape.dataset.line;
    const from = start - lineStart;
    const to = Math.min(end - lineStart, line.length);
    tape.children[0].textContent = line.slice(0, from);
    tape.children[1].textContent = line.slice(from, to);
    tape.children[2].textContent = line.slice(to) || " ";
    const reading = tape.children[1];
    tape.scrollLeft = reading.offsetLeft + reading.offsetWidth - tape.clientWidth * 0.6;
  }

  function take() {
    const step = steps[position];
    record(step);
    position += 1;
    if (step.emits !== undefined && indexByStart.has(step.emits)) {
      onToken(indexByStart.get(step.emits));
    }
    return step;
  }

  function travel(edge, duration) {
    cancelAnimationFrame(frame);
    // On a narrow screen, keep the state being entered in view.
    const scroller = board.parentElement;
    const target = dfaStates[dfaEdges[edge].to];
    scroller.scrollTo({
      left: (target.x / 1000) * scroller.scrollWidth - scroller.clientWidth * 0.6,
      behavior: reducedMotion.matches ? "auto" : "smooth",
    });
    if (reducedMotion.matches) return;
    const { line } = edgeNodes[edge];
    const length = line.getTotalLength();
    const began = performance.now();
    const move = (now) => {
      const progress = Math.min(1, Math.max(0, (now - began) / duration));
      const eased = progress * progress * (3 - 2 * progress);
      const { x, y } = line.getPointAtLength(length * eased);
      dot.setAttribute("transform", `translate(${x} ${y}) rotate(45)`);
      dot.setAttribute("visibility", progress < 1 ? "visible" : "hidden");
      if (progress < 1) frame = requestAnimationFrame(move);
    };
    frame = requestAnimationFrame(move);
  }

  // New transitions get time to draw themselves. Familiar ones hurry by, and
  // long files hurry more.
  function tick() {
    const pace = Math.min(24, 9000 / steps.length);
    let budget = Math.max(1, Math.round(16 / pace));
    let wait = Math.max(16, pace);
    while (budget > 0 && position < steps.length) {
      const { edge } = steps[position];
      const isNew = edge !== null && !builtEdges.has(edge);
      const step = take();
      if (isNew) {
        travel(edge, 480);
        wait = 680;
        break;
      }
      if (step.edge !== null && dfaEdges[step.edge].from !== step.state) wait = Math.max(wait, pace * 4);
      budget -= 1;
    }
    if (position >= steps.length) setPlaying(false);
    else timer = setTimeout(tick, wait);
    draw();
  }

  function setPlaying(value) {
    clearTimeout(timer);
    playing = value;
    onPlaying(value);
  }

  function seek(target) {
    builtEdges = new Set();
    builtStates = new Set(["start"]);
    seenSymbols = new Set();
    position = target;
    steps.slice(0, target).forEach(record);
    cancelAnimationFrame(frame);
    dot.setAttribute("visibility", "hidden");
    draw();
  }

  function play() {
    if (position >= steps.length) seek(0);
    setPlaying(true);
    draw();
    timer = setTimeout(tick, 350);
  }

  function pause() {
    setPlaying(false);
    draw();
  }

  function finish() {
    setPlaying(false);
    seek(steps.length);
    const last = steps.at(-1);
    if (indexByStart.has(last.emits)) onToken(indexByStart.get(last.emits));
  }

  playButton.addEventListener("click", () => (playing ? pause() : play()));
  find("dfa-finish").addEventListener("click", finish);
  find("dfa-step").addEventListener("click", () => {
    setPlaying(false);
    const step = take();
    if (step.edge !== null) travel(step.edge, 380);
    draw();
  });

  return {
    load(text, pieces) {
      setPlaying(false);
      source = text;
      steps = traceDfa(text);
      indexByStart = new Map(pieces.map((piece, index) => [piece.start, index]));
      fresh = true;
      tapeLine = -1;
      seek(0);
    },
    // Plays by itself the first time new code is shown.
    open() {
      tapeLine = -1;
      draw();
      if (!fresh) return;
      fresh = false;
      if (reducedMotion.matches) finish();
      else play();
    },
    pause,
    showToken(piece) {
      setPlaying(false);
      const index = steps.findIndex((step) => step.emits === piece.start);
      if (index !== -1) seek(index + 1);
      // Stay clear of the sticky header and the reader bar.
      const { top } = tape.getBoundingClientRect();
      if (top < 70 || top > window.innerHeight / 2) find("view-dfa").scrollIntoView();
    },
  };
}
