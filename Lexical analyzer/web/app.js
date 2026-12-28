const exampleSource = `// C++: auto fz_n = (10 + 2);
rafkkhafo n 10 + 2 kefeBafarrafabafar;

// C++: auto fz_i = 0;
rafkkhafo i 0 kefeBafarrafabafar;

// C++: while ((fz_i < fz_n)) {
jafabTafak (i chofotafaHafai n) {
    // C++: auto fz_j = 0;
    rafkkhafo j 0 kefeBafarrafabafar;
    // C++: while ((fz_j < fz_i)) {
    jafabTafak (j chofotafaHafai i) {
        // C++: std::cout << "* ";
        difikhkhafa("* ");
        // C++: fz_j = (fz_j + 1);
        j j + 1 kefeBafarrafabafar;
    // C++: }
    }
    // C++: std::cout << " " << std::endl;
    difikhkhafa(" ", bafas);
    // C++: fz_i = (fz_i + 1);
    i i + 1 kefeBafarrafabafar;
// C++: }
}`;

// The Urdu behind each reserved word: [Urdu, romanised, literal sense, job in FayZul].
const words = {
  difikhkhafa: ["دکھا", "dikha", "show", "prints values"],
  bafas: ["بس", "bas", "enough", "ends the printed line"],
  rafkkhafo: ["رکھو", "rakho", "keep", "declares a variable"],
  kefeBafarrafabafar: ["کے برابر", "ke barabar", "equal to", "assigns the value before it"],
  afagafar: ["اگر", "agar", "if", "starts a condition"],
  wafarnafa: ["ورنہ", "warna", "otherwise", "starts the else branch"],
  jafabTafak: ["جب تک", "jab tak", "as long as", "starts a while loop"],
  Rufukufo: ["رکو", "ruko", "stop", "breaks out of a loop"],
  chafalnayDafo: ["چلنے دو", "chalnay do", "let it run", "continues with the next turn of a loop"],
  kafaam: ["کام", "kaam", "work", "declares a function"],
  Wafapafas: ["واپس", "wapas", "back", "returns from a function"],
  Safach: ["سچ", "sach", "truth", "the value true"],
  Jhufoot: ["جھوٹ", "jhoot", "lie", "the value false"],
  Khafalafi: ["خالی", "khali", "empty", "the null value"],
  bafaraHafai: ["بڑا ہے", "bara hai", "is bigger", "same as > in C++"],
  chofotafaHafai: ["چھوٹا ہے", "chota hai", "is smaller", "same as < in C++"],
  bafarrafabafarHafai: ["برابر ہے", "barabar hai", "is equal", "same as == in C++"],
  bafarafaYafaBafarrafabafarHafai: ["بڑا یا برابر ہے", "bara ya barabar hai", "is bigger or equal", "same as >= in C++"],
  chofotafaYafaBafarrafabafarHafai: ["چھوٹا یا برابر ہے", "chota ya barabar hai", "is smaller or equal", "same as <= in C++"],
  mufukhtafalafifHafai: ["مختلف ہے", "mukhtalif hai", "is different", "same as != in C++"],
  Afaur: ["اور", "aur", "and", "same as && in C++"],
  Yafa: ["یا", "ya", "or", "same as || in C++"],
  Nafain: ["نہیں", "nahin", "no", "same as ! in C++"],
};

const kinds = [
  ["keyword", "Keywords"],
  ["operator", "Operators"],
  ["identifier", "Identifiers"],
  ["literal", "Literals"],
  ["punctuation", "Punctuation"],
];

const kindByType = {
  Identifier: "identifier",
  String: "literal",
  Number: "literal",
  BoolTrue: "literal",
  BoolFalse: "literal",
  Null: "literal",
  Plus: "operator",
  Minus: "operator",
  Multiply: "operator",
  Divide: "operator",
  Modulo: "operator",
  LeftParen: "punctuation",
  RightParen: "punctuation",
  LeftBrace: "punctuation",
  RightBrace: "punctuation",
  Semicolon: "punctuation",
  Comma: "punctuation",
  EndOfFile: "end",
};

const notesByType = {
  String: "Text between double quotes",
  Number: "A number written in the code",
  Plus: "Adds two values",
  Minus: "Subtracts the second value from the first",
  Multiply: "Multiplies two values",
  Divide: "Divides the first value by the second",
  Modulo: "Gives the remainder of a division",
  LeftParen: "Opens a group, condition, or argument list",
  RightParen: "Closes a group, condition, or argument list",
  LeftBrace: "Opens a block",
  RightBrace: "Closes a block",
  Semicolon: "Ends a statement",
  Comma: "Separates arguments",
  EndOfFile: "The lexer adds this when the source runs out",
};

const maxInkedPieces = 5000;
const maxSplitPieces = 2000;
const $ = (selector) => document.querySelector(selector);
const editor = $("#source");
const ink = $("#ink");
const tokensView = $("#view-tokens");
const reader = $("#reader");
const viewNames = ["edit", "tokens", "dfa", "table"];

// `pieces` are the tokens and errors in reading order, each tied to its place
// in `text`, the source they were read from.
let text = "";
let pieces = [];
let symbols = [];
let selected = -1;
let view = "";
let latestRequest = 0;
let pendingTimer = 0;
let pendingRead = Promise.resolve();
let parsedText = null; // the code the Syntax Analyzer last read

const rosette = createRosette($("#rosette"));

const phaseNav = createPhases({
  rosette,
  onOpen(id) {
    if (id === "lexical") {
      moveMarker();
      syntax.pause();
      return;
    }
    if (view === "dfa") dfa.pause();
    if (pendingTimer) readNow();
    else parseIfNeeded();
    if (phaseNav.shown() === "syntax") syntax.show();
    else syntax.pause();
  },
});

const syntax = createSyntaxView({
  onShift: () => rosette.tick(1),
  // Opens the code at a token, to fix it.
  onShowToken(index) {
    selected = index;
    // The editor can't be focused until its page is showing.
    addEventListener("hashchange", () => openView("edit"), { once: true });
    location.hash = "lexical";
  },
});

const dfa = createDfaView({
  onToken(index) {
    rosette.tick(1);
    selected = index;
    renderReader();
  },
  // Tokens go by too fast during playback to be read aloud.
  onPlaying(playing) {
    reader.setAttribute("aria-live", playing ? "off" : "polite");
  },
});

function element(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
}

const plural = (count, noun) => `${count} ${noun}${count === 1 ? "" : "s"}`;
const isError = (piece) => piece.kind === "error";
const kindOf = (type) =>
  kindByType[type] || (type.startsWith("Op") ? "operator" : "keyword");
const visible = (lexeme) => lexeme.replace(/\n/g, "\\n").replace(/\t/g, "\\t");

/* ---------- Reading the source ---------- */

// The C++ lexer counts columns in UTF-8 bytes; the page works in UTF-16 units.
function createLocator(source) {
  const lines = source.split("\n");
  const starts = [];
  let start = 0;
  for (const line of lines) {
    starts.push(start);
    start += line.length + 1;
  }
  return (line, column) => {
    const content = lines[line - 1] ?? "";
    let index = 0;
    let bytes = 1;
    while (index < content.length) {
      const code = content.codePointAt(index);
      bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
      if (bytes > column) break;
      index += code > 0xffff ? 2 : 1;
    }
    return starts[line - 1] + index;
  };
}

function lineEnd(source, start) {
  const end = source.indexOf("\n", start);
  return end === -1 ? source.length : end;
}

// A string's lexeme has its escapes resolved, so its length in the source has
// to be found by reading up to the closing quote.
function stringEnd(source, start) {
  let index = start + 1;
  while (index < source.length && source[index] !== '"') {
    index += source[index] === "\\" ? 2 : 1;
  }
  return Math.min(index + 1, source.length);
}

function buildPieces(source, result) {
  const locate = createLocator(source);
  const found = result.tokens.map((token) => {
    const start = locate(token.line, token.column);
    const end =
      token.type === "String"
        ? stringEnd(source, start)
        : start + token.lexeme.length;
    return { ...token, kind: kindOf(token.type), start, end };
  });

  const errorStarts = new Set();
  for (const error of result.errors) {
    const start = locate(error.line, error.column);
    // One non-ASCII character is several bytes, and the lexer reports each.
    if (errorStarts.has(start)) continue;
    errorStarts.add(start);
    const unknown = error.message.startsWith("Unknown character");
    const character = String.fromCodePoint(source.codePointAt(start) ?? 32);
    const end = unknown ? start + character.length : lineEnd(source, start);
    found.push({
      kind: "error",
      type: unknown ? "Unknown character" : error.message,
      lexeme: source.slice(start, end),
      line: error.line,
      column: error.column,
      start,
      end,
    });
  }
  return found.sort((a, b) => a.start - b.start);
}

async function readSource() {
  const request = ++latestRequest;
  const source = editor.value;
  try {
    const response = await fetch("/api/tokenize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source }),
    });
    const result = await response.json();
    if (request !== latestRequest) return;
    if (!response.ok) {
      showNotice(result.error || "The lexer could not read this source.");
      return;
    }
    showNotice("");
    text = source;
    pieces = buildPieces(source, result);
    symbols = result.symbols;
    selected = -1;
    dfa.load(text, pieces);
    render();
    if (view === "edit") selectAtCaret();
  } catch {
    if (request !== latestRequest) return;
    showNotice(
      "Can’t reach the lexer. Check that node server.js is still running, then try again.",
    );
  }
}

function readNow() {
  clearTimeout(pendingTimer);
  pendingTimer = 0;
  pendingRead = readSource();
  return pendingRead;
}

function readSoon() {
  clearTimeout(pendingTimer);
  pendingTimer = setTimeout(readNow, 180);
}

// Later phases read the code only once someone opens them.
async function parseIfNeeded() {
  if (phaseNav.shown() === "lexical" || parsedText === text || pieces.length === 0) return;
  if (pieces.some(isError)) return;
  const source = text;
  parsedText = source;
  try {
    const finish = await syntax.load(source, pieces);
    if (source !== text) return;
    phaseNav.parsed(finish());
    if (phaseNav.shown() === "syntax") syntax.show();
  } catch (error) {
    if (source !== text) return;
    parsedText = null;
    syntax.fail(error);
  }
}

function showNotice(message) {
  $("#notice").textContent = message;
  $("#notice").hidden = !message;
}

/* ---------- Drawing ---------- */

function render() {
  const errors = pieces.filter(isError);
  phaseNav.lexed(errors.length);
  $("#token-count").textContent = pieces.length - errors.length;
  $("#error-jump").hidden = errors.length === 0;
  $("#error-jump").textContent = plural(errors.length, "error");
  renderKey();
  renderErrors();
  renderSymbols();
  renderView();
  renderReader();
  parsedText = null;
  parseIfNeeded();
}

function renderView() {
  if (view === "edit") renderInk();
  if (view === "tokens") renderTokens();
  if (view === "dfa") dfa.open();
  if (view === "table") renderTable();
  markSelection();
  moveMarker();
}

function renderKey() {
  for (const [kind] of kinds) {
    $(`#key [data-kind="${kind}"] .count`).textContent = pieces.filter(
      (piece) => piece.kind === kind,
    ).length;
  }
}

function renderInk() {
  const source = editor.value;
  const lineCount = source.split("\n").length;
  $("#line-numbers").textContent = Array.from(
    { length: lineCount },
    (_, index) => index + 1,
  ).join("\n");

  // While a new reading is on its way, keep colouring the text on either side
  // of the edit, so typing does not make the page flicker.
  let before = 0;
  const shortest = Math.min(source.length, text.length);
  while (before < shortest && source[before] === text[before]) before += 1;
  let after = 0;
  while (
    after < shortest - before &&
    source[source.length - 1 - after] === text[text.length - 1 - after]
  ) {
    after += 1;
  }
  const shift = source.length - text.length;

  const fragment = document.createDocumentFragment();
  let position = 0;
  for (const piece of pieces.length > maxInkedPieces ? [] : pieces) {
    if (piece.start === piece.end) continue;
    let { start, end } = piece;
    if (start >= text.length - after) {
      start += shift;
      end += shift;
    } else if (end > before) {
      continue;
    }
    fragment.append(source.slice(position, start));
    const span = element("span", "", source.slice(start, end));
    span.dataset.kind = piece.kind;
    fragment.append(span);
    position = end;
  }
  // The trailing newline gives a final empty line its height.
  fragment.append(`${source.slice(position)}\n`);
  ink.replaceChildren(fragment);
}

function indentWidth(line) {
  let width = 0;
  for (const character of line) {
    if (character === "\t") width += 4 - (width % 4);
    else if (character === " ") width += 1;
    else break;
  }
  return width;
}

function renderTokens() {
  const fragment = document.createDocumentFragment();
  let lineStart = 0;
  let next = 0;
  text.split("\n").forEach((line, index) => {
    const end = lineStart + line.length;
    const row = element("div", "line");
    const content = element("div", "line-tokens");
    content.style.paddingLeft = `min(${indentWidth(line)}ch, 20vw)`;
    let position = lineStart;
    while (next < pieces.length && pieces[next].start <= end) {
      const piece = pieces[next];
      const button = element("button", "token");
      button.type = "button";
      button.tabIndex = -1;
      button.dataset.kind = piece.kind;
      button.dataset.index = next;
      button.append(
        element("span", "lexeme", text.slice(piece.start, piece.end) || " "),
        element("span", "type", piece.type),
      );
      content.append(button);
      position = piece.end;
      next += 1;
    }
    const skipped = text.slice(position, end).trim();
    if (skipped) {
      const remark = element("span", "remark", skipped);
      remark.title = "Comment, skipped by the lexer";
      const last = content.lastElementChild;
      if (last?.dataset.kind === "end") last.before(remark);
      else content.append(remark);
    }
    if (!content.childElementCount) row.classList.add("is-blank");
    else if (!content.querySelector(".token")) row.classList.add("is-remark");
    row.append(element("span", "line-number", index + 1), content);
    fragment.append(row);
    lineStart = end + 1;
  });
  tokensView.replaceChildren(fragment);
}

function renderTable() {
  const fragment = document.createDocumentFragment();
  let number = 0;
  pieces.forEach((piece, index) => {
    if (isError(piece)) return;
    number += 1;
    const row = element("tr");
    row.dataset.kind = piece.kind;
    row.dataset.index = index;
    const lexeme = element("td");
    const button = element("button", "lexeme-link", visible(piece.lexeme) || "(end)");
    button.type = "button";
    lexeme.append(button);
    row.append(
      element("td", "num", number),
      lexeme,
      element("td", "", piece.type),
      element("td", "num", piece.line),
      element("td", "num", piece.column),
    );
    fragment.append(row);
  });
  $("#token-rows").replaceChildren(fragment);
}

function renderErrors() {
  $("#errors").hidden = !pieces.some(isError);
  $("#error-list").replaceChildren(
    ...pieces.filter(isError).map((piece) => {
      const item = element("li");
      const button = element(
        "button",
        "",
        `Line ${piece.line}, column ${piece.column}: ${piece.type} ${piece.lexeme}`,
      );
      button.type = "button";
      button.addEventListener("click", () => goTo(pieces.indexOf(piece)));
      item.append(button);
      return item;
    }),
  );
}

function renderSymbols() {
  $("#symbols-empty").hidden = symbols.length !== 0;
  $("#symbols-table").hidden = symbols.length === 0;
  const indexByPlace = new Map(
    pieces.map((piece, index) => [`${piece.line}:${piece.column}`, index]),
  );
  $("#symbol-rows").replaceChildren(
    ...symbols.map((symbol) => {
      const row = element("tr");
      row.dataset.kind = "identifier";
      const places = element("div", "places");
      for (const { line, column } of symbol.occurrences) {
        const place = `${line}:${column}`;
        const button = element("button", "", place);
        button.type = "button";
        button.addEventListener("click", () => goTo(indexByPlace.get(place)));
        places.append(button);
      }
      const cell = element("td");
      cell.append(places);
      const name = element("td");
      name.append(element("span", "lexeme-link", symbol.name));
      row.append(name, element("td", "num", symbol.occurrences.length), cell);
      return row;
    }),
  );
}

/* ---------- The selected token ---------- */

function describe(piece) {
  const word = words[piece.lexeme];
  if (word) return `${word[1]}, “${word[2]}”: ${word[3]}`;
  if (piece.kind === "identifier") {
    const symbol = symbols.find(({ name }) => name === piece.lexeme);
    return `A name you chose, used ${plural(symbol.occurrences.length, "time")}`;
  }
  if (isError(piece)) {
    if (piece.type === "Unknown character") {
      return "FayZul has no use for this character. Remove it.";
    }
    return piece.type.startsWith("Escape")
      ? "Finish the escape and close the string."
      : "Close the string with \" before the line ends.";
  }
  return notesByType[piece.type] || "";
}

function renderReader() {
  const piece = pieces[selected];
  $("#previous").disabled = selected <= 0;
  $("#next").disabled = selected >= pieces.length - 1;
  if (!piece) {
    reader.replaceChildren(
      element("p", "", "Select a token to see what it means, or step through them in the order the lexer reads them."),
    );
    return;
  }

  const parts = [element("p", "reader-lexeme", visible(piece.lexeme) || "(end)")];
  const word = words[piece.lexeme];
  if (word) {
    const urdu = element("p", "reader-urdu", word[0]);
    urdu.lang = "ur";
    urdu.dir = "rtl";
    parts.push(urdu);
  }
  const note = element("p", "reader-note");
  note.append(element("strong", "", piece.type), element("span", "", describe(piece)));
  const place = element("p", "reader-place", `Line ${piece.line}, column ${piece.column} `);
  if (!isError(piece)) {
    const tokens = pieces.filter((other) => !isError(other));
    place.append(
      element("span", "", `Token ${tokens.indexOf(piece) + 1} of ${tokens.length}`),
    );
  }
  reader.replaceChildren(...parts, note, place);
}

function animate(node, frames, options) {
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) node.animate(frames, options);
}

const slideReader = (direction) => slideParts(reader, direction);

function slideParts(container, direction) {
  [...container.children].forEach((part, order) =>
    animate(part, [{ opacity: 0, transform: `translateX(${direction * 28}px)` }, {}], {
      duration: 420,
      delay: order * 35,
      easing: "cubic-bezier(0.16, 1, 0.3, 1)",
      fill: "backwards",
    }),
  );
}

function moveMarker() {
  moveMarkerTo($("#view-marker"), $(`#tab-${view}`));
}

function moveMarkerTo(marker, tab) {
  if (!tab?.offsetWidth) return;
  marker.style.transform = `translateX(${tab.offsetLeft}px) scaleX(${tab.offsetWidth})`;
}

function shownNode(index) {
  if (view === "tokens") return tokensView.querySelector(`[data-index="${index}"]`);
  if (view === "table") return $(`#token-rows [data-index="${index}"]`);
  return null;
}

function markSelection() {
  const name = pieces[selected]?.kind === "identifier" ? pieces[selected].lexeme : null;
  const container = view === "tokens" ? tokensView : $("#token-rows");
  for (const node of container.querySelectorAll("[data-index]")) {
    const index = Number(node.dataset.index);
    const piece = pieces[index];
    if (!piece) continue;
    node.classList.toggle("is-selected", index === selected);
    node.classList.toggle(
      "is-same",
      index !== selected && name !== null && piece.kind === "identifier" && piece.lexeme === name,
    );
    // Only one token is in the tab order; arrow keys reach the rest.
    if (view === "tokens") node.tabIndex = index === Math.max(selected, 0) ? 0 : -1;
  }
}

function select(index, { reveal = false, focus = false } = {}) {
  if (index < -1 || index >= pieces.length || index === undefined) return;
  const moved = index - selected;
  selected = index;
  markSelection();
  renderReader();
  if (moved && index >= 0) {
    rosette.tick(Math.sign(moved));
    slideReader(Math.sign(moved));
  }
  const piece = pieces[index];
  if (!piece) return;
  if (view === "edit" && reveal) {
    editor.focus({ preventScroll: true });
    editor.setSelectionRange(piece.start, piece.end);
    const lineHeight = parseFloat(getComputedStyle(editor).lineHeight);
    const top = editor.getBoundingClientRect().top + (piece.line - 1) * lineHeight;
    if (top < 100 || top > window.innerHeight - 160) {
      window.scrollBy({ top: top - window.innerHeight / 2 });
    }
    return;
  }
  if (view === "dfa") {
    dfa.showToken(piece);
    return;
  }
  const node = shownNode(index);
  if (focus) node?.focus({ preventScroll: true });
  if (reveal) node?.scrollIntoView({ block: "nearest" });
}

// Errors are not rows in the table, so show them where they happened.
function goTo(index) {
  if (view === "table" && isError(pieces[index])) setView("tokens", { split: false });
  select(index, { reveal: true, focus: true });
}

function step(direction, options) {
  let index = selected + direction;
  while (view === "table" && pieces[index] && isError(pieces[index])) index += direction;
  if (pieces[index]) select(index, { reveal: true, ...options });
}

function selectAtCaret() {
  if (editor.value !== text) return;
  const caret = editor.selectionStart;
  // Between two touching tokens, prefer the one the caret is in front of.
  let index = pieces.findIndex((piece) => piece.start <= caret && caret < piece.end);
  if (index === -1) index = pieces.findIndex((piece) => piece.end === caret && piece.start < caret);
  if (index !== selected) select(index);
}

/* ---------- Views ---------- */

function setView(name, { split = true } = {}) {
  const changed = view !== name;
  if (view === "dfa" && changed) dfa.pause();
  view = name;
  document.body.dataset.view = name;
  // The colour key has nothing to highlight in the diagram.
  $("#key").hidden = name === "dfa";
  for (const other of viewNames) {
    const tab = $(`#tab-${other}`);
    tab.setAttribute("aria-selected", String(other === name));
    tab.tabIndex = other === name ? 0 : -1;
    $(`#view-${other}`).hidden = other !== name;
  }
  renderView();
  if (!changed) return;
  if (name !== "tokens") {
    animate($(`#view-${name}`), [{ opacity: 0, transform: "translateY(18px)" }, {}], {
      duration: 550,
      easing: "cubic-bezier(0.16, 1, 0.3, 1)",
    });
  }
  if (selected >= 0 && shownNode(selected)) shownNode(selected).scrollIntoView({ block: "center" });
  else window.scrollTo(0, 0);
  if (name === "tokens" && split) splitApart();
}

async function openView(name) {
  if (name !== "edit") await (pendingTimer ? readNow() : pendingRead);
  setView(name);
  if (name === "edit") {
    if (pieces[selected]) select(selected, { reveal: true });
    else editor.focus({ preventScroll: true });
  }
}

// Each line starts as plain source, tight together. Then a wave runs down the
// page: the words spring apart, and their labels are drawn in underneath.
function splitApart() {
  if (pieces.length > maxSplitPieces) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  tokensView.classList.add("is-splitting");
  const probe = element("span", "lexeme", "0".repeat(100));
  probe.style.cssText = "position:absolute;padding:0;white-space:pre;visibility:hidden";
  tokensView.append(probe);
  const characterWidth = probe.getBoundingClientRect().width / 100;
  probe.remove();
  const spring = getComputedStyle(document.documentElement).getPropertyValue("--spring");

  const lines = [...tokensView.children]
    .map((line) => [line, line.getBoundingClientRect()])
    .filter(([, box]) => box.bottom > 0 && box.top < window.innerHeight)
    .map(([line]) => [
      line,
      [...line.querySelectorAll(".token")].map((node) => [node, node.getBoundingClientRect()]),
    ]);

  const animations = [];
  lines.forEach(([line, tokens], order) => {
    const lineDelay = 150 + order * 55;
    animations.push(
      line.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 260,
        delay: order * 22,
        fill: "backwards",
      }),
    );
    if (!tokens.length) return;
    const [, first] = tokens[0];
    const firstStart = pieces[Number(tokens[0][0].dataset.index)].start;
    tokens.forEach(([node, box], place) => {
      const piece = pieces[Number(node.dataset.index)];
      const x = first.left + (piece.start - firstStart) * characterWidth - box.left;
      const delay = lineDelay + place * 14;
      const [lexeme, type] = node.children;
      animations.push(
        lexeme.animate(
          [{ transform: `translate(${x}px, ${first.top - box.top}px)` }, { transform: "none" }],
          { duration: 850, delay, easing: spring || "ease-out", fill: "backwards" },
        ),
        type.animate(
          [{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0 0 0)" }],
          { duration: 450, delay: delay + 190, easing: "cubic-bezier(0.16, 1, 0.3, 1)", fill: "backwards" },
        ),
      );
    });
  });
  // Redrawing mid-flight cancels the animations, so settle rather than resolve.
  Promise.allSettled(animations.map(({ finished }) => finished)).then(() =>
    tokensView.classList.remove("is-splitting"),
  );
}

/* ---------- Page actions ---------- */

// The sticky controls only need a background once code scrolls beneath them.
addEventListener("resize", moveMarker);
addEventListener(
  "scroll",
  () => {
    for (const controls of document.querySelectorAll(".controls")) {
      controls.classList.toggle("is-stuck", controls.getBoundingClientRect().top <= 0);
    }
  },
  { passive: true },
);

async function loadSource(source, fileName) {
  editor.value = source;
  editor.setSelectionRange(0, 0);
  $("#file-name").textContent = fileName;
  await readNow();
}

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  $("#theme-toggle").textContent = theme === "dark" ? "Light" : "Dark";
  $("#theme-toggle").setAttribute(
    "aria-label",
    `Switch to ${theme === "dark" ? "light" : "dark"} theme`,
  );
  $('meta[name="theme-color"]').content = theme === "dark" ? "#0c2620" : "#f5f8f3";
}

for (const [kind, label] of kinds) {
  const button = element("button", "", label);
  button.type = "button";
  button.dataset.kind = kind;
  button.setAttribute("aria-pressed", "false");
  button.append(element("span", "count"));
  button.addEventListener("click", () => {
    const active = document.body.dataset.focus === kind;
    if (active) delete document.body.dataset.focus;
    else document.body.dataset.focus = kind;
    for (const other of $("#key").children) {
      other.setAttribute("aria-pressed", String(!active && other === button));
    }
  });
  $("#key").append(button);
}

for (const name of viewNames) {
  $(`#tab-${name}`).addEventListener("click", () => openView(name));
}

$(".views").addEventListener("keydown", (event) => {
  const direction = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
  if (!direction) return;
  event.preventDefault();
  const index = viewNames.findIndex((name) => event.target.id === `tab-${name}`);
  $(`#tab-${viewNames[(index + direction + viewNames.length) % viewNames.length]}`).focus();
});

editor.addEventListener("input", () => {
  renderInk();
  readSoon();
});
for (const type of ["click", "keyup"]) editor.addEventListener(type, selectAtCaret);

tokensView.addEventListener("click", (event) => {
  const token = event.target.closest(".token");
  if (token) select(Number(token.dataset.index));
});
tokensView.addEventListener("dblclick", () => openView("edit"));
tokensView.addEventListener("keydown", (event) => {
  const direction = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
  if (!direction) return;
  event.preventDefault();
  step(direction, { focus: true });
});

$("#token-rows").addEventListener("click", (event) => {
  const row = event.target.closest("tr");
  if (row) select(Number(row.dataset.index));
});

$("#previous").addEventListener("click", () => step(-1));
$("#next").addEventListener("click", () => step(1));
$("#error-jump").addEventListener("click", () => goTo(pieces.findIndex(isError)));

document.addEventListener("keydown", (event) => {
  if (phaseNav.shown() === "syntax") {
    const direction = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    // Leave the keys alone where they already do something.
    if (direction && event.target === document.body) syntax.walk(direction);
    return;
  }
  if (phaseNav.shown() !== "lexical") return;
  if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
    event.preventDefault();
    openView("tokens");
  } else if (event.key === "Escape" && view !== "edit") {
    openView("edit");
  }
});

$("#open-file").addEventListener("click", () => $("#file-input").click());
$("#file-input").addEventListener("change", async (event) => {
  const [file] = event.target.files;
  event.target.value = "";
  if (!file) return;
  try {
    await loadSource(await file.text(), file.name);
    if (view === "tokens") splitApart();
  } catch {
    showNotice(`Can’t read ${file.name}. Check that it is a text file.`);
  }
});

$("#load-example").addEventListener("click", async () => {
  await loadSource(exampleSource, "example.fz");
  if (view === "tokens") splitApart();
});

$("#clear-source").addEventListener("click", async () => {
  setView("edit");
  await loadSource("", "untitled.fz");
  editor.focus();
});

$("#theme-toggle").addEventListener("click", () => {
  const theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  setTheme(theme);
  localStorage.setItem("fayzul-lexer-theme", theme);
});

setTheme(
  localStorage.getItem("fayzul-lexer-theme") ||
    (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"),
);
phaseNav.start();
loadSource(exampleSource, "example.fz").then(async () => {
  await document.fonts.ready;
  setView("tokens");
});
