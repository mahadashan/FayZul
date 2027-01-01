// The Syntax Analyzer: an LALR(1) parser, shown in the seven steps used to
// work one out by hand. The C++ parser builds the tables and decides every
// move; this file replays its moves and draws them.

const syntaxSteps = [
  ["ambiguity", "Ambiguity", "Check the grammar for ambiguity", "Every piece of code must have only one possible tree"],
  ["grammar", "Grammar", "Write the augmented grammar", "A new rule 0 is added on top, so the parser knows when it has finished"],
  ["sets", "Item sets", "Build the item sets with lookaheads", "The dot shows how much of a rule has been read, and the lookaheads show what may follow it"],
  ["clr", "CLR(1)", "Fill in the CLR(1) table", "S shifts and goes to a state, R reduces by a rule, and a plain number is the state to go to"],
  ["merge", "Merge", "Merge the matching states", "States with the same items but different lookaheads become one"],
  ["lalr", "LALR(1)", "Fill in the LALR(1) table", "The same table with the merged states, so it has fewer rows"],
  ["stack", "Stack", "Run the code through the stack", "The table decides each move from the state on top and the next token"],
];

const nonterminalNames = {
  P: "Program",
  L: "List of definitions",
  D: "Definition: a statement or a function",
  Q: "Parameters",
  S: "Statement",
  B: "Block",
  K: "Statements in a block",
  A: "Values to print",
  I: "One value to print",
  H: "Two or more arguments",
  G: "Arguments",
  E: "Expression, joined by or",
  T1: "Joined by and",
  N: "With or without not",
  C: "Comparison",
  X: "Sum",
  T: "Product",
  F: "Single value",
};

// The words of FayZul that each terminal stands for.
const terminalWords = {
  func: ["kafaam"],
  id: ["any name"],
  store: ["rafkkhafo"],
  assign: ["kefeBafarrafabafar"],
  print: ["difikhkhafa"],
  if: ["afagafar"],
  else: ["wafarnafa"],
  while: ["jafabTafak"],
  break: ["Rufukufo"],
  continue: ["chafalnayDafo"],
  ret: ["Wafapafas"],
  endl: ["bafas"],
  or: ["Yafa"],
  and: ["Afaur"],
  not: ["Nafain"],
  relop: [
    "bafaraHafai", "chofotafaHafai", "bafarrafabafarHafai", "mufukhtafalafifHafai",
    "bafarafaYafaBafarrafabafarHafai", "chofotafaYafaBafarrafabafarHafai",
  ],
  addop: ["+", "-"],
  mulop: ["*", "/", "%"],
  num: ["any number"],
  str: ["any text in quotes"],
  true: ["Safach"],
  false: ["Jhufoot"],
  null: ["Khafalafi"],
};

const terminalKinds = {
  id: "identifier",
  num: "literal", str: "literal", true: "literal", false: "literal", null: "literal",
  or: "operator", and: "operator", not: "operator",
  relop: "operator", addop: "operator", mulop: "operator",
  a: "identifier", b: "literal",
};

const maxTreeNodes = 3000;
const maxListedMoves = 1000;

function createSyntaxView({ onShift, onShowToken }) {
  const find = (id) => document.getElementById(id);
  const names = syntaxSteps.map(([name]) => name);
  const setsCanvas = createCanvas(find("sets-canvas"), find("sets-fit"));
  const treeCanvas = createCanvas(find("tree-canvas"), find("tree-fit"));

  let step = "ambiguity";
  let example = false; // showing the class example instead of the code
  let showAll = false;
  let code = null; // models: see createModel
  let lesson = null;
  let chosenState = 0;
  let model = null;
  let drawn = {}; // what each step was last drawn from
  let itemSets = null;
  let tree = null;
  let treeStyle = "";
  let position = 0;
  let fresh = true;
  let playing = false;
  let timer = 0;

  /* ---------- Tables and moves ---------- */

  function createTable(name, { states, conflicts }) {
    const isMerged = ({ members }) => members.length > 1;
    // Small states join their numbers, as in 3 and 6 make 36. Others would be
    // unreadable, so they keep the first number and a plus.
    const joinable = states.length <= 10;
    return {
      name,
      conflicts,
      states: states.map((state, index) => ({
        ...state,
        index,
        merged: isMerged(state),
        next: new Map(state.next),
        reduce: new Map(state.reduce),
        name: !state.members.length
          ? String(index)
          : joinable
            ? state.members.join("")
            : `${state.members[0]}${isMerged(state) ? "+" : ""}`,
      })),
    };
  }

  /**
   * Replays the parser's moves through both tables. `moves[n]` holds what the
   * nth move did, and the stack after it, as a linked list so that every move
   * can be revisited.
   */
  function createModel(tables, parse, tokens) {
    const { symbols, terminalCount, productions } = tables;
    const clr = createTable("clr", tables.clr);
    const lalr = createTable("lalr", tables.lalr);
    const used = {
      rules: new Set(),
      clr: { states: new Set([0]), cells: new Set(), arrows: new Map() },
      lalr: { states: new Set([0]), cells: new Set() },
    };
    const moves = [];
    let pushed = 0;
    const bottom = { symbol: null, state: 0, clrState: 0, below: null, order: pushed };
    let top = bottom;
    let read = 0;

    const push = (symbol, node) => {
      const state = lalr.states[top.state].next.get(symbol);
      const from = clr.states[top.clrState];
      // Merged states can reduce a little further than CLR(1) would before
      // they notice an error, so this path may end early.
      const clrState = from?.next.get(symbol);
      used.lalr.cells.add(`${top.state}:${symbol}`);
      used.lalr.states.add(state);
      if (clrState !== undefined) {
        used.clr.cells.add(`${top.clrState}:${symbol}`);
        used.clr.states.add(clrState);
        used.clr.arrows.set(`${top.clrState}:${symbol}`, {
          from: top.clrState, to: clrState, label: symbols[symbol],
        });
      }
      top = { symbol, state, clrState, below: top, node, order: (pushed += 1) };
    };

    for (const rule of parse?.steps ?? []) {
      const terminal = parse.terminals[read];
      const move = { rule, terminal, read, from: top.state, popped: [] };
      if (rule === 0) {
        push(terminal, { symbol: terminal, token: read, children: [], step: moves.length + 1 });
        read += 1;
      } else {
        used.rules.add(rule);
        used.lalr.cells.add(`${top.state}:${terminal}`);
        if (clr.states[top.clrState]?.reduce.has(terminal)) {
          used.clr.cells.add(`${top.clrState}:${terminal}`);
        }
        const { left, right } = productions[rule];
        for (let i = 0; i < right.length; i += 1) {
          move.popped.unshift(top);
          top = top.below;
        }
        move.uncovered = top.state;
        push(left, {
          symbol: left,
          children: move.popped.map(({ node }) => node),
          step: moves.length + 1,
        });
      }
      move.top = top;
      move.readAfter = read;
      moves.push(move);
    }
    if (parse) {
      // The last move accepts, or finds that the table has no entry.
      moves.push({
        rule: parse.error ? "error" : "accept",
        terminal: parse.terminals[read],
        read, readAfter: read, from: top.state, popped: [], top,
      });
      if (parse.error) used.lalr.error = `${top.state}:${parse.terminals[read]}`;
      else {
        used.rules.add(0);
        used.lalr.cells.add(`${top.state}:${parse.terminals[read]}`);
        used.clr.cells.add(`${top.clrState}:${parse.terminals[read]}`);
      }
    }
    return { symbols, terminalCount, productions, clr, lalr, used, moves, bottom, parse, tokens };
  }

  const nameOf = (symbol) => model.symbols[symbol];
  const isTerminal = (symbol) => symbol < model.terminalCount;
  const kindOfTerminal = (name) =>
    terminalKinds[name] ?? (/^[a-z]/.test(name) ? "keyword" : "punctuation");
  const ruleText = ({ left, right }) =>
    `${nameOf(left)} → ${right.map(nameOf).join(" ")}`;
  const hasCode = () => Boolean(model.parse);
  const onlyUsed = () => hasCode() && !showAll && !example;

  /** One table cell, written the way it is in class. */
  function cellText(table, state, symbol) {
    if (state.next.has(symbol)) {
      const target = table.states[state.next.get(symbol)].name;
      return isTerminal(symbol) ? `S${target}` : target;
    }
    const rule = state.reduce.get(symbol);
    if (rule === undefined) return "";
    return rule === 0 ? "Accept" : `R${rule}`;
  }

  /* ---------- Small pieces ---------- */

  function symbolNode(symbol, tag = "span") {
    const node = element(tag, "symbol", nameOf(symbol));
    if (isTerminal(symbol)) node.dataset.kind = kindOfTerminal(nameOf(symbol));
    return node;
  }

  function ruleNode({ left, right }, dot = -1) {
    const node = element("span", "rule");
    node.append(symbolNode(left), " → ");
    right.forEach((symbol, index) => {
      if (index === dot) node.append(element("span", "rule-dot", "•"), " ");
      node.append(symbolNode(symbol), index < right.length - 1 ? " " : "");
    });
    if (dot === right.length) node.append(" ", element("span", "rule-dot", "•"));
    return node;
  }

  const lookaheadText = (lookaheads) => lookaheads.map(nameOf).join(" | ");

  function headRow(cells) {
    const head = element("thead");
    const row = element("tr");
    row.append(
      ...cells.map((content) => {
        const cell = element("th");
        cell.scope = "col";
        cell.append(content);
        return cell;
      }),
    );
    head.append(row);
    return head;
  }

  function bodyRow(cells) {
    const row = element("tr");
    row.append(
      ...cells.map((content) => {
        const cell = element("td");
        cell.append(content);
        return cell;
      }),
    );
    return row;
  }

  /* ---------- 1. Ambiguity ---------- */

  // A small finished tree, from nested [label, ...children].
  function treeFigure(title, note, shape) {
    const build = (part) =>
      Array.isArray(part)
        ? { label: part[0], step: 1, children: part.slice(1).map(build) }
        : {
            label: part, step: 1, children: [], isLeaf: true,
            kind: /\d/.test(part) ? "literal" : part === "b" ? "literal" : part === "a" ? "identifier" : "operator",
          };
    const figure = element("figure", "tree-figure");
    const svg = svgTag("svg", { "aria-hidden": "true" }, figure);
    const drawing = drawTree(svg, [build(shape)], { rowHeight: 50 });
    drawing.setStep(2); // everything built, and nothing new
    svg.setAttribute("viewBox", `0 0 ${drawing.width} ${drawing.height}`);
    svg.style.width = `${drawing.width}px`;
    const caption = element("figcaption");
    caption.append(element("strong", "", title), element("span", "", note));
    figure.append(caption);
    return figure;
  }

  function drawAmbiguity() {
    const figures = element("div", "tree-figures");
    let question;
    let answer;
    if (example) {
      question = "Each A is any number of a’s and then exactly one b. So aabb can only be cut one way: aab, then b.";
      figures.append(
        treeFigure("The only tree for aabb", "S → A A,  A → a A | b",
          ["S", ["A", "a", ["A", "a", ["A", "b"]]], ["A", "b"]]),
      );
      answer = "";
    } else {
      question = "A grammar is ambiguous when one piece of code can have two trees. The usual trap is operators, so take 2 + 3 * 4.";
      const short = "E → E + E | E * E | num";
      figures.append(
        treeFigure("A careless grammar allows this", short, ["E", ["E", "2"], "+", ["E", ["E", "3"], "*", ["E", "4"]]]),
        treeFigure("and also this", short, ["E", ["E", ["E", "2"], "+", ["E", "3"]], "*", ["E", "4"]]),
        treeFigure("FayZul’s grammar allows only one", "X → X + T,  T → T * F", ["X", ["X", "2"], "+", ["T", ["T", "3"], "*", ["F", "4"]]]),
      );
      answer = "Each kind of operator has its own level in the grammar, so * always joins before +. An else can’t attach to the wrong if either, because every block needs braces.";
    }
    const cells = model.clr.states.length * model.terminalCount;
    const conflicts = model.clr.conflicts.length + model.lalr.conflicts.length;
    find("ambiguity-body").replaceChildren(
      element("h2", "", conflicts ? "Ambiguity not ruled out" : "Not ambiguous"),
      element("p", "lead", question),
      figures,
      ...(answer ? [element("p", "lead", answer)] : []),
      element(
        "p",
        "lead",
        conflicts
          ? `The tables have ${plural(conflicts, "conflict")}, so some moves are not decided.`
          : `The tables prove it. None of the ${cells.toLocaleString("en")} ACTION cells in the CLR(1) table holds two moves, so the parser never has a choice to make.`,
      ),
    );
  }

  /* ---------- 2. Grammar ---------- */

  function drawGrammar() {
    const dim = hasCode() && !example;
    const list = element("ol", "rules");
    model.productions.forEach((production, index) => {
      const item = element("li", dim && !model.used.rules.has(index) ? "is-unused" : "");
      item.append(element("span", "rule-number", index), ruleNode(production));
      list.append(item);
    });
    const count = model.productions.length - 1;
    const parts = [
      element(
        "p",
        "summary",
        `${count} rules, and rule 0 on top. ` +
          (dim ? `Your code uses ${model.used.rules.size} of them, shown darker.` : ""),
      ),
      list,
    ];
    if (!example) {
      const terminals = element("table", "legend");
      const terminalRows = element("tbody");
      Object.entries(terminalWords).forEach(([name, meanings]) => {
        const words = element("div", "words");
        words.append(...meanings.map((word) => element("span", "", word)));
        terminalRows.append(bodyRow([symbolNode(model.symbols.indexOf(name)), words]));
      });
      terminals.append(headRow(["Terminal", "In your code"]), terminalRows);
      const nonterminals = element("table", "legend");
      const nonterminalRows = element("tbody");
      for (const [name, meaning] of Object.entries(nonterminalNames)) {
        nonterminalRows.append(bodyRow([symbolNode(model.symbols.indexOf(name)), meaning]));
      }
      nonterminals.append(headRow(["Nonterminal", "Stands for"]), nonterminalRows);
      const legends = element("div", "legends");
      legends.append(nonterminals, terminals);
      parts.push(element("h2", "legends-title", "What the symbols mean"), legends);
    }
    find("grammar-body").replaceChildren(...parts);
  }

  /* ---------- 3. Item sets ---------- */

  function itemLine([rule, dot, lookaheads], limit) {
    const { left, right } = model.productions[rule];
    const before = [nameOf(left), "→", ...right.slice(0, dot).map(nameOf)].join(" ");
    const after = right.slice(dot).map(nameOf).join(" ");
    const shown = lookaheads.slice(0, limit).map(nameOf).join(" | ");
    const more = lookaheads.length > limit ? ` +${lookaheads.length - limit}` : "";
    return [
      [`${before} `, ""],
      ["•", "item-dot"],
      [`${after ? ` ${after}` : ""} , `, ""],
      [shown + more, "lookaheads"],
    ];
  }

  function drawSets() {
    const { clr, used } = model;
    const all = example || !hasCode();
    const shown = example
      ? clr.states
      : hasCode()
        ? clr.states.filter(({ index }) => used.clr.states.has(index))
        : clr.states.slice(0, 1);
    const boxes = shown.map((state) => {
      const count = example ? state.items.length : state.kernel;
      const lines = state.items.slice(0, count).map((item) => itemLine(item, example ? 9 : 3));
      const rest = state.items.length - count;
      if (rest) lines.push([[`+ ${plural(rest, "more item")}`, "more"]]);
      return { id: state.index, title: `I${state.index}`, lines };
    });
    const arrows = example
      ? clr.states.flatMap((state) =>
          // Nonterminals first, as they come first in the items.
          [...state.next]
            .sort(([a], [b]) => isTerminal(a) - isTerminal(b) || a - b)
            .map(([symbol, to]) => ({ from: state.index, to, label: nameOf(symbol) })),
        )
      : hasCode()
        ? [...used.clr.arrows.values()]
        : [];
    find("sets-layout").classList.toggle("is-alone", example);
    find("state-detail").hidden = example;
    itemSets = drawItemSets(setsCanvas.svg, boxes, arrows, {
      listReturns: !example,
      onSelect: example ? null : showState,
    });
    setsCanvas.resize(itemSets.width, itemSets.height);
    find("sets-summary").textContent = example
      ? `${plural(clr.states.length, "item set")}, I0 to I${clr.states.length - 1}.`
      : !hasCode()
        ? `The grammar has ${clr.states.length} item sets. Write some code to see the ones it goes through.`
        : `The grammar has ${clr.states.length} item sets. These are the ${used.clr.states.size} your code goes through. Choose one to see all its items.`;
    if (!example) showState(chosenState);
  }

  function showState(index) {
    chosenState = index;
    const state = model.clr.states[index];
    const box = itemSets.select(index);
    if (box) setsCanvas.reveal(box.left + box.width / 2, box.middle, !reducedMotion.matches);

    const items = element("ul", "items");
    state.items.forEach(([rule, dot, lookaheads], order) => {
      const item = element("li", order === state.kernel ? "starts-closure" : "");
      item.append(
        ruleNode(model.productions[rule], dot),
        element("span", "lookaheads", lookaheadText(lookaheads)),
      );
      items.append(item);
    });
    const arrows = element("div", "arrows");
    for (const [symbol, to] of state.next) {
      const button = element("button", "");
      button.type = "button";
      button.append(symbolNode(symbol), ` → I${to}`);
      button.addEventListener("click", () => showState(to));
      arrows.append(button);
    }
    find("state-detail").replaceChildren(
      element("h2", "", `I${index}`),
      items,
      ...(state.next.size ? [element("h3", "", "Goes to"), arrows] : []),
    );
    find("state-detail").scrollTop = 0;
  }

  /* ---------- 4 and 6. The tables ---------- */

  function drawTable(name) {
    const table = model[name];
    const used = model.used[name];
    const filtered = onlyUsed();
    const states = filtered
      ? table.states.filter(({ index }) => used.states.has(index))
      : table.states;
    const filled = new Set();
    for (const { next, reduce } of states) {
      for (const symbol of [...next.keys(), ...reduce.keys()]) filled.add(symbol);
    }
    const errorSymbol = used.error && Number(used.error.split(":")[1]);
    const columns = model.symbols
      .map((_, symbol) => symbol)
      .filter((symbol) => symbol !== model.productions[0].left)
      .filter((symbol) => filled.has(symbol) || symbol === errorSymbol || !filtered);
    const firstGoto = columns.find((symbol) => !isTerminal(symbol));

    const head = element("thead");
    const groups = element("tr", "groups");
    const corner = element("th", "", "State");
    corner.rowSpan = 2;
    corner.scope = "col";
    const action = element("th", "", "ACTION");
    action.colSpan = columns.filter(isTerminal).length;
    const goTo = element("th", "starts-goto", "GOTO");
    goTo.colSpan = Math.max(1, columns.length - action.colSpan);
    groups.append(corner, action, goTo);
    const row = element("tr");
    for (const symbol of columns) {
      const cell = symbolNode(symbol, "th");
      cell.scope = "col";
      if (symbol === firstGoto) cell.classList.add("starts-goto");
      row.append(cell);
    }
    head.append(groups, row);

    const body = element("tbody");
    for (const state of states) {
      const line = element("tr", state.merged ? "is-merged" : "");
      const label = element("th");
      label.scope = "row";
      const button = element("button", "", state.name);
      button.type = "button";
      button.title = state.merged
        ? `Made from states ${state.members.join(", ")}`
        : "Show the items of this state";
      button.dataset.state = state.index;
      label.append(button);
      line.append(label);
      for (const symbol of columns) {
        const text = cellText(table, state, symbol);
        const key = `${state.index}:${symbol}`;
        const cell = element("td", "", text);
        if (symbol === firstGoto) cell.classList.add("starts-goto");
        if (text) cell.dataset.move = isTerminal(symbol) ? text[0] : "G";
        if (!example && used.cells.has(key)) cell.classList.add("is-used");
        if (used.error === key) {
          cell.textContent = "Error";
          cell.classList.add("is-error");
        }
        line.append(cell);
      }
      body.append(line);
    }
    find(`${name}-table`).replaceChildren(head, body);
    const total = table.states.length;
    const saved = model.clr.states.length - total;
    find(`${name}-summary`).textContent =
      (name === "clr"
        ? `${total} states.`
        : `${total} states, ${saved} fewer than CLR(1).`) +
      (hasCode() && !example
        ? ` Your code uses ${used.states.size}, and the coloured cells are the moves it makes.`
        : "") +
      (name === "lalr" && !example ? " A plus marks a merged state." : "");
  }

  /* ---------- 5. Merge ---------- */

  let mergeScene = null;
  let mergeShown = null; // the table whose states are in the scene

  const mergeText = ({ members, name }) =>
    members.length > 1
      ? `${members.map((member) => `I${member}`).join(" + ")} become I${name}.`
      : `I${name} has no match, so it stays as it is.`;

  // A pile leads to the lookaheads of the states in it.
  function openGroup({ index, merged }) {
    if (!merged) return;
    if (!find(`merge-${index}`)) {
      showAll = true;
      draw();
    }
    find(`merge-${index}`).scrollIntoView({
      block: "center",
      behavior: reducedMotion.matches ? "auto" : "smooth",
    });
  }

  async function drawMergeScene() {
    const scenes = await loadScenes();
    if (step !== "merge") return;
    if (!scenes) return;
    find("merge-stage").hidden = false;
    const { clr, lalr } = model;
    const hint = "Each tile is a state, and each marigold pile is a group that matched. Choose a pile to see what is in it.";
    try {
      mergeScene ??= scenes.createMergeScene(find("merge-scene"), {
        onHover(pile) {
          find("merge-caption").textContent = pile ? mergeText(pile) : hint;
        },
        onPick: openGroup,
      });
    } catch {
      // The groups are all listed below as well.
      find("merge-stage").hidden = true;
      return;
    }
    if (mergeShown === lalr) return;
    mergeShown = lalr;
    find("merge-caption").textContent = hint;
    find("merge-scene").classList.toggle("is-small", clr.states.length <= 12);
    mergeScene.show(clr.states.length, lalr.states);
  }

  function drawMerge() {
    drawMergeScene();
    const { clr, lalr, used } = model;
    const merged = lalr.states.filter((state) => state.merged);
    const shown = onlyUsed() ? merged.filter(({ index }) => used.lalr.states.has(index)) : merged;
    const conflicts = lalr.conflicts.length;
    find("merge-summary").textContent =
      `${plural(merged.length, "group")} of states match, so ${clr.states.length} states become ${lalr.states.length}. ` +
      (conflicts
        ? `Merging caused ${plural(conflicts, "conflict")}.`
        : "Merging caused no conflicts, so the grammar is LALR(1).");
    find("merge-body").replaceChildren(
      ...shown.map((state) => {
        const group = element("section", "merge-group");
        group.id = `merge-${state.index}`;
        const title = element("h2");
        title.append(
          state.members.map((member) => `I${member}`).join(" + "),
          element("span", "becomes", " → "),
          element("mark", "", `I${state.name}`),
        );
        const table = element("table");
        const kernel = state.items.slice(0, state.kernel);
        const same = ([rule, dot]) => ([otherRule, otherDot]) => rule === otherRule && dot === otherDot;
        const body = element("tbody");
        for (const member of state.members) {
          const { items } = clr.states[member];
          body.append(
            bodyRow([
              `I${member}`,
              ...kernel.map((item) =>
                element("span", "lookaheads", lookaheadText(items.find(same(item))[2])),
              ),
            ]),
          );
        }
        const result = bodyRow([
          `I${state.name}`,
          ...kernel.map((item) => element("span", "lookaheads", lookaheadText(item[2]))),
        ]);
        result.className = "is-merged";
        body.append(result);
        table.append(
          headRow(["State", ...kernel.map(([rule, dot]) => ruleNode(model.productions[rule], dot))]),
          body,
        );
        const scroller = element("div", "wide");
        scroller.append(table);
        group.append(title, scroller);
        return group;
      }),
    );
  }

  /* ---------- 7. The stack ---------- */

  const tokenText = (index) => visible(model.tokens[index]?.lexeme ?? "") || "$";

  function expectation() {
    const expected = new Set(model.parse.error.expected.map(nameOf));
    const parts = [];
    const take = (label, ...group) => {
      if (!group.some((name) => expected.has(name))) return;
      parts.push(label);
      group.forEach((name) => expected.delete(name));
    };
    if (expected.has("store")) {
      take("a statement", "store", "print", "if", "while", "break", "continue", "ret", "id");
    } else if (expected.has("num")) {
      take("a value", "num", "str", "true", "false", "null", "id", "(", "not");
    }
    take("a function", "func");
    take("an operator", "or", "and", "relop", "addop", "mulop");
    for (const name of expected) {
      if (name === "$") parts.push("the end of the code");
      else if (name === "id") parts.push("a name");
      else parts.push(`“${terminalWords[name]?.[0] ?? name}”`);
    }
    return parts.length > 1
      ? `${parts.slice(0, -1).join(", ")} or ${parts.at(-1)}`
      : parts[0];
  }

  function errorText() {
    const { token } = model.parse.error;
    const { line, column, type } = model.tokens[token];
    const after = token > 0 ? ` after “${tokenText(token - 1)}”` : "";
    const found = type === "EndOfFile" ? "the code ended" : `found “${tokenText(token)}”`;
    return `Line ${line}, column ${column}: expected ${expectation()}${after}, but ${found}`;
  }

  // What the bar at the bottom says about a move.
  function describeMove(move) {
    const { lalr } = model;
    const from = lalr.states[move.from].name;
    const next = nameOf(move.terminal);
    const cell = `ACTION[${from}, ${next}]`;
    if (move.rule === "accept") {
      return ["Accept", "The code is correct", `${cell} is Accept. The whole program was reduced to ${nameOf(model.productions[0].right[0])}.`];
    }
    if (move.rule === "error") {
      return ["Error", "The code can’t continue like this", `${cell} is empty. The parser expected ${expectation()}.`];
    }
    const to = lalr.states[move.top.state].name;
    if (move.rule === 0) {
      return [`S${to}`, `Shift ${next}`, `${cell} is S${to}. Push ${next} and state ${to}, then read the next token.`];
    }
    const production = model.productions[move.rule];
    const left = nameOf(production.left);
    const under = lalr.states[move.uncovered].name;
    return [
      `R${move.rule}`,
      `Reduce by ${ruleText(production)}`,
      `${cell} is R${move.rule}. Pop ${plural(production.right.length, "symbol")} with ${production.right.length === 1 ? "its state" : "their states"}. GOTO[${under}, ${left}] is ${to}, so push ${left} and ${to}.`,
    ];
  }

  // The stack as drawn on paper: popped entries stay, crossed out.
  function drawStack() {
    const move = model.moves[position - 1];
    const live = [];
    for (let entry = move?.top ?? model.bottom; entry; entry = entry.below) live.push(entry);
    const room = model.moves.length <= 24 ? Infinity : 6;
    const popped = [];
    for (let i = position - 1; i >= 0 && popped.length < room; i -= 1) {
      popped.push(...[...model.moves[i].popped].reverse());
    }
    const crossed = new Set(popped.slice(0, room));
    const entries = [...live, ...crossed].sort((a, b) => a.order - b.order);
    const newest = move && typeof move.rule === "number" ? move.top : null;

    const cells = entries.flatMap((entry) => {
      const parts = [];
      if (entry.symbol !== null) parts.push(symbolNode(entry.symbol));
      parts.push(element("span", "stack-state", model.lalr.states[entry.state].name));
      for (const part of parts) {
        part.classList.add("stack-cell");
        part.classList.toggle("is-popped", crossed.has(entry));
        part.classList.toggle("is-crossing", move?.popped.includes(entry) ?? false);
        part.classList.toggle("is-new", entry === newest);
      }
      return parts;
    });
    find("stack-tape").classList.toggle("is-long", room !== Infinity);
    find("stack-tape").replaceChildren(...cells);
    // A pushed entry swings down onto the end of the stack.
    for (const cell of cells) {
      if (!cell.classList.contains("is-new")) continue;
      animate(
        cell,
        {
          opacity: [0, 1],
          transform: [
            "perspective(420px) translateY(-26px) rotateX(85deg)",
            "perspective(420px) translateY(0px) rotateX(0deg)",
          ],
        },
        { type: "spring", duration: 0.45, bounce: 0.35 },
      );
    }
  }

  function drawInput() {
    const { tokens, moves } = model;
    const reading = position ? moves[position - 1].readAfter : 0;
    const from = Math.max(0, reading - 30);
    const input = find("syntax-input");
    input.replaceChildren(
      ...tokens.slice(from, reading + 40).map((token, offset) => {
        const index = from + offset;
        const cell = element("span", index < reading ? "is-read" : "", tokenText(index));
        if (index === reading) {
          const wrong = position && moves[position - 1].rule === "error";
          cell.className = wrong ? "is-reading is-wrong" : "is-reading";
        }
        return cell;
      }),
    );
    const current = input.children[reading - from];
    input.scrollLeft = current.offsetLeft + current.offsetWidth - input.clientWidth * 0.5;
  }

  function loadTree() {
    const { parse, moves } = model;
    const asSyntax = treeStyle === "syntax";
    let roots;
    let count = 0;
    if (asSyntax) {
      count = parse.nodes.length;
      if (count <= maxTreeNodes) {
        const nodes = parse.nodes.map(({ label, token, step: built }) => {
          const source = token >= 0 ? model.tokens[token] : null;
          const symbol = label && comparisonSigns[label];
          return {
            label: source ? shorten(tokenText(token)) : (symbol ?? label),
            kind: source ? source.kind : /^[a-z]/.test(label) && !symbol ? "keyword" : "operator",
            isLeaf: Boolean(source),
            step: built,
            children: [],
          };
        });
        parse.nodes.forEach(({ children }, index) => {
          nodes[index].children = children.map((child) => nodes[child]);
        });
        roots = parse.roots.map((root) => nodes[root]);
      }
    } else {
      count = parse.steps.length;
      if (count <= maxTreeNodes) {
        roots = [];
        const convert = (node) => {
          const terminal = node.token !== undefined;
          node.label = nameOf(node.symbol);
          node.isLeaf = terminal;
          if (terminal) {
            node.kind = model.tokens[node.token].kind ?? kindOfTerminal(node.label);
            const text = shorten(tokenText(node.token));
            node.note = text === node.label ? "" : text;
          }
          node.children.forEach(convert);
        };
        for (let entry = moves.at(-1).top; entry.below; entry = entry.below) {
          convert(entry.node);
          roots.unshift(entry.node);
        }
      }
    }
    find("tree-note").hidden = Boolean(roots?.length);
    find("tree-canvas").hidden = !roots?.length;
    find("tree-note").textContent = roots
      ? "The code broke off before any part of the tree could be built."
      : "This code is too long to draw as a tree. The stack still shows every move.";
    if (!roots?.length) {
      tree = null;
      find("tree-fit").hidden = true;
      return;
    }
    tree = drawTree(treeCanvas.svg, roots, { fromLeaves: !asSyntax, rowHeight: asSyntax ? 62 : 48 });
    treeCanvas.resize(tree.width, tree.height);
  }

  const shorten = (text) => (text.length > 22 ? `${text.slice(0, 20)}…` : text);
  const comparisonSigns = {
    bafaraHafai: ">",
    chofotafaHafai: "<",
    bafarrafabafarHafai: "==",
    bafarafaYafaBafarrafabafarHafai: ">=",
    chofotafaYafaBafarrafabafarHafai: "<=",
    mufukhtafalafifHafai: "!=",
    Afaur: "and",
    Yafa: "or",
    Nafain: "not",
  };

  function setTreeStyle(style) {
    treeStyle = style;
    for (const name of ["syntax", "parse"]) {
      find(`tree-${name}`).setAttribute("aria-pressed", String(name === style));
    }
    loadTree();
    showPosition({ smooth: false });
  }

  function drawMoves() {
    const { moves } = model;
    const tooMany = moves.length > maxListedMoves;
    find("moves-note").hidden = !tooMany;
    find("moves-note").textContent = `This code takes ${moves.length.toLocaleString("en")} moves, too many to list here.`;
    find("moves-table").hidden = tooMany;
    if (tooMany) return;
    find("move-rows").replaceChildren(
      ...moves.map((move, index) => {
        const { lalr, tokens } = model;
        const before = index ? moves[index - 1].top : model.bottom;
        const stack = [];
        for (let entry = before; entry; entry = entry.below) {
          stack.unshift(lalr.states[entry.state].name);
          if (entry.symbol !== null) stack.unshift(nameOf(entry.symbol));
        }
        const input = tokens.slice(move.read, move.read + 5).map((_, i) => tokenText(move.read + i));
        if (move.read + 5 < tokens.length) input.push("…");
        const [cell, meaning] = describeMove(move);
        const button = element("button", "", typeof move.rule === "number" ? `${cell}  ${meaning}` : meaning);
        button.type = "button";
        const row = bodyRow([String(index + 1), stack.join(" "), input.join(" "), button]);
        row.children[0].className = "num";
        row.children[1].className = "move-stack";
        row.children[2].className = "move-input";
        row.dataset.move = index + 1;
        if (move.rule === "error") row.dataset.kind = "error";
        return row;
      }),
    );
  }

  function showPosition({ smooth = true } = {}) {
    const total = model.moves.length;
    drawStack();
    drawInput();
    const newest = tree?.setStep(position);
    if (newest) treeCanvas.reveal(newest.x, newest.y, smooth && !reducedMotion.matches);
    for (const row of find("move-rows").querySelectorAll(".is-selected")) {
      row.classList.remove("is-selected");
    }
    find("move-rows").children[position - 1]?.classList.add("is-selected");
    find("stack-step").disabled = position >= total;
    find("stack-finish").disabled = position >= total;
    find("stack-play").textContent = playing ? "Pause" : position >= total ? "Replay" : "Play";
    drawReader();
  }

  function setPlaying(value) {
    clearTimeout(timer);
    playing = value;
    find("syntax-reader").setAttribute("aria-live", value ? "off" : "polite");
  }

  function moveTo(target, options) {
    const shifted = target === position + 1 && model.moves[position]?.rule === 0;
    position = Math.max(0, Math.min(target, model.moves.length));
    if (shifted) onShift();
    showPosition(options);
  }

  // Shifts get a little longer than reductions, and long code hurries.
  function tick() {
    const pace = Math.min(850, Math.max(45, 26000 / model.moves.length));
    const isShift = model.moves[position]?.rule === 0;
    if (position + 1 >= model.moves.length) setPlaying(false);
    moveTo(position + 1, { smooth: pace > 150 });
    if (playing) timer = setTimeout(tick, isShift ? pace * 1.3 : pace);
  }

  function play() {
    if (position >= model.moves.length) position = 0;
    setPlaying(true);
    showPosition();
    timer = setTimeout(tick, 450);
  }

  function pause() {
    if (!playing) return;
    setPlaying(false);
    if (step === "stack" && model) showPosition();
  }

  function drawStackStep() {
    const empty = !hasCode();
    find("stack-empty").hidden = !empty;
    find("stack-body").hidden = empty;
    find("syntax-errors").hidden = !model.parse?.error;
    if (empty) return;
    if (model.parse.error) find("syntax-error").textContent = errorText();
    position = 0;
    drawMoves();
    setTreeStyle(example ? "parse" : "syntax");
  }

  /* ---------- The page ---------- */

  function drawReader({ slide = 0 } = {}) {
    const index = names.indexOf(step);
    const inMoves = step === "stack" && hasCode();
    const total = model.moves.length;
    let [, , title, note] = syntaxSteps[index];
    let mark = `Step ${index + 1}`;
    let place = "of 7";
    let detail = "";
    if (inMoves && position > 0) {
      const move = model.moves[position - 1];
      [mark, title, note] = describeMove(move);
      place = `Move ${position} of ${total}`;
      const token = model.tokens[move.read];
      if (token.line) detail = `Line ${token.line}, column ${token.column}`;
    } else if (inMoves) {
      place = plural(total, "move");
    } else {
      place = `Step ${index + 1} of ${names.length}`;
      mark = "";
    }
    const text = element("p", "reader-note");
    text.append(element("strong", "", title), element("span", "", note));
    const where = element("p", "reader-place", `${place} `);
    if (detail) where.append(element("span", "", detail));
    const reader = find("syntax-reader");
    reader.replaceChildren(
      ...(mark ? [element("p", "reader-lexeme reader-move", mark)] : []),
      text,
      where,
    );
    find("syntax-previous").disabled = index === 0;
    find("syntax-next").disabled =
      index === names.length - 1 && (!inMoves || position >= total);
    if (slide) slideParts(reader, slide);
  }

  function markTabs() {
    document.body.dataset.step = step;
    for (const name of names) {
      const tab = find(`tab-${name}`);
      tab.setAttribute("aria-selected", String(name === step));
      tab.tabIndex = name === step ? 0 : -1;
      find(`view-${name}`).hidden = name !== step;
    }
    moveMarkerTo(find("syntax-marker"), find(`tab-${step}`));
    for (const button of find("syntax-source").children) {
      button.setAttribute("aria-pressed", String((button.dataset.source === "example") === example));
    }
    const filters = ["clr", "merge", "lalr"].includes(step) && hasCode() && !example;
    find("syntax-scope").hidden = !filters;
    find("syntax-scope").textContent = showAll ? "Show only what my code uses" : "Show all states";
    find("syntax-error-jump").hidden = example || !code?.parse?.error;
  }

  const drawers = {
    ambiguity: drawAmbiguity,
    grammar: drawGrammar,
    sets: drawSets,
    clr: () => drawTable("clr"),
    merge: drawMerge,
    lalr: () => drawTable("lalr"),
    stack: drawStackStep,
  };

  // Steps are drawn when they are first opened, because they measure text.
  function draw() {
    model = example ? lesson : code;
    if (!model) return;
    markTabs();
    const key = `${example} ${["clr", "merge", "lalr"].includes(step) && showAll}`;
    if (drawn[step] !== key) {
      drawn[step] = key;
      drawers[step]();
      if (step === "stack") fresh = true;
    }
    drawReader();
    if (step === "stack" && fresh && hasCode()) {
      fresh = false;
      if (reducedMotion.matches) moveTo(model.moves.length);
      else play();
    }
  }

  function openStep(name, { slide = 0 } = {}) {
    if (step === name) return;
    pause();
    step = name;
    draw();
    window.scrollTo(0, 0);
    if (!model) return;
    openSheet(find(`view-${name}`));
    slideParts(find("syntax-reader"), slide || 1);
  }

  // The bar's arrows walk through the steps, and in the last one, the moves.
  function walk(direction) {
    if (!model) return;
    const index = names.indexOf(step);
    const inMoves = step === "stack" && hasCode();
    if (inMoves && (direction > 0 ? position < model.moves.length : position > 0)) {
      setPlaying(false);
      moveTo(position + direction);
      return;
    }
    if (names[index + direction]) openStep(names[index + direction], { slide: direction });
  }

  async function setExample(value) {
    if (value === example) return;
    pause();
    if (value && !lesson) {
      const { tables, parse } = await getJson("/api/class-example");
      const kinds = { a: "identifier", b: "literal" };
      const tokens = parse.terminals.map((terminal) => {
        const lexeme = tables.symbols[terminal];
        return { lexeme: lexeme === "$" ? "" : lexeme, kind: kinds[lexeme], type: lexeme === "$" ? "EndOfFile" : "Letter" };
      });
      lesson = createModel(tables, parse, tokens);
    }
    example = value;
    drawn = {};
    draw();
  }

  for (const [name, label] of syntaxSteps) {
    const button = element("button", "", label);
    button.type = "button";
    button.id = `tab-${name}`;
    button.setAttribute("role", "tab");
    button.setAttribute("aria-controls", `view-${name}`);
    button.prepend(element("span", "step-number", names.indexOf(name) + 1));
    button.addEventListener("click", () => openStep(name));
    find("syntax-marker").before(button);
  }
  find("syntax-tabs").addEventListener("keydown", (event) => {
    const direction = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!direction) return;
    event.preventDefault();
    const index = names.findIndex((name) => event.target.id === `tab-${name}`);
    find(`tab-${names[(index + direction + names.length) % names.length]}`).focus();
  });
  for (const button of find("syntax-source").children) {
    button.addEventListener("click", () => setExample(button.dataset.source === "example").catch(showSyntaxNotice));
  }
  find("syntax-scope").addEventListener("click", () => {
    showAll = !showAll;
    draw();
  });
  for (const name of ["clr", "lalr"]) {
    find(`${name}-table`).addEventListener("click", (event) => {
      const button = event.target.closest("[data-state]");
      if (!button) return;
      const state = model[name].states[button.dataset.state];
      if (state.merged) {
        openStep("merge");
        find(`merge-${state.index}`)?.scrollIntoView({ block: "center" });
        return;
      }
      chosenState = name === "clr" ? state.index : state.members[0];
      delete drawn.sets;
      openStep("sets");
    });
  }
  find("merge-play").addEventListener("click", () => mergeScene?.play());
  find("stack-play").addEventListener("click", () => (playing ? pause() : play()));
  find("stack-step").addEventListener("click", () => {
    setPlaying(false);
    moveTo(position + 1);
  });
  find("stack-finish").addEventListener("click", () => {
    setPlaying(false);
    moveTo(model.moves.length, { smooth: false });
  });
  find("tree-syntax").addEventListener("click", () => setTreeStyle("syntax"));
  find("tree-parse").addEventListener("click", () => setTreeStyle("parse"));
  find("move-rows").addEventListener("click", (event) => {
    const row = event.target.closest("tr");
    if (!row) return;
    setPlaying(false);
    moveTo(Number(row.dataset.move));
  });
  find("syntax-previous").addEventListener("click", () => walk(-1));
  find("syntax-next").addEventListener("click", () => walk(1));
  find("syntax-error-jump").addEventListener("click", () => {
    openStep("stack");
    setPlaying(false);
    moveTo(model.moves.length, { smooth: false });
  });
  find("syntax-error").addEventListener("click", () => onShowToken(model.parse.error.token));
  addEventListener("resize", () => moveMarkerTo(find("syntax-marker"), find(`tab-${step}`)));

  function showSyntaxNotice(error) {
    find("syntax-notice").textContent = error ? error.message : "";
    find("syntax-notice").hidden = !error;
  }

  let tables = null;
  return {
    /** Parses new code. Resolves with the number of syntax errors. */
    async load(source, tokens) {
      pause();
      tables ??= await getJson("/api/tables");
      // Only the end marker: there is nothing to parse, and nothing wrong.
      const parse = tokens.length > 1 ? await getJson("/api/parse", { source }) : null;
      return () => {
        showSyntaxNotice(null);
        code = createModel(tables, parse, tokens);
        chosenState = 0;
        if (!example) drawn = {};
        return parse?.error ? 1 : 0;
      };
    },
    fail: showSyntaxNotice,
    show: draw,
    pause,
    walk,
    recolor: () => mergeScene?.recolor(),
  };
}

async function getJson(url, body) {
  let response;
  try {
    response = await fetch(
      url,
      body && {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      },
    );
  } catch {
    throw new Error(
      "Can’t reach the parser. Check that node server.js is still running, then try again.",
    );
  }
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "The parser could not read this code.");
  return result;
}
