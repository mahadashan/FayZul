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

const sourceEditor = document.querySelector("#source");
const lineNumbers = document.querySelector("#line-numbers");
const analyzeButton = document.querySelector("#analyze");
const status = document.querySelector("#run-status");
const statusLed = document.querySelector(".status-led");
const resultIndicator = document.querySelector("#result-indicator");
const errorCard = document.querySelector("#error-card");
const errorMessage = document.querySelector("#error-message");
const tokenRows = document.querySelector("#token-rows");
const symbolRows = document.querySelector("#symbol-rows");
const errorRows = document.querySelector("#error-rows");
const tokensEmpty = document.querySelector("#tokens-empty");
const symbolsEmpty = document.querySelector("#symbols-empty");
const errorsEmpty = document.querySelector("#errors-empty");
const tokensView = document.querySelector("#tokens-view");
const symbolsView = document.querySelector("#symbols-view");
const errorsView = document.querySelector("#errors-view");
const tokensTab = document.querySelector("#tokens-tab");
const symbolsTab = document.querySelector("#symbols-tab");
const errorsTab = document.querySelector("#errors-tab");
const themeToggle = document.querySelector("#theme-toggle");
const cursorPosition = document.querySelector("#cursor-position");

function updateLineNumbers() {
  const lines = Math.max(1, sourceEditor.value.split("\n").length);
  lineNumbers.textContent = Array.from(
    { length: lines },
    (_, index) => index + 1,
  ).join("\n");
  document.querySelector("#source-meta").textContent =
    `FayZul · ${sourceEditor.value.length.toLocaleString()} characters`;
  updateCursorPosition();
}

function updateCursorPosition() {
  const precedingText = sourceEditor.value.slice(0, sourceEditor.selectionStart);
  const lines = precedingText.split("\n");
  cursorPosition.textContent =
    `Ln ${lines.length}, Col ${lines[lines.length - 1].length + 1}`;
}

function setStatus(message, state) {
  status.textContent = message;
  statusLed.className = `status-led ${state || ""}`.trim();
}

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const nextTheme = theme === "dark" ? "light" : "dark";
  themeToggle.setAttribute("aria-label", `Switch to ${nextTheme} theme`);
  themeToggle.title = `Switch to ${nextTheme} theme`;
  themeToggle.querySelector(".theme-icon").textContent =
    theme === "dark" ? "☼" : "☾";
  document
    .querySelector('meta[name="theme-color"]')
    .setAttribute("content", theme === "dark" ? "#1e1e1e" : "#f3f3f3");
  localStorage.setItem("fayzul-lexer-theme", theme);
}

function setFileName(fileName) {
  for (const selector of [".active-file", ".file-label"]) {
    const container = document.querySelector(selector);
    const glyph = document.createElement("span");
    glyph.className = "file-glyph";
    glyph.textContent = "ƒ";
    container.replaceChildren(glyph, document.createTextNode(` ${fileName}`));
  }
  document.querySelector(".breadcrumbs strong").textContent = fileName;
}

function setResultView(view) {
  const views = {
    tokens: [tokensTab, tokensView],
    symbols: [symbolsTab, symbolsView],
    errors: [errorsTab, errorsView],
  };
  for (const [name, [tab, panel]] of Object.entries(views)) {
    const selected = name === view;
    tab.classList.toggle("is-active", selected);
    tab.setAttribute("aria-selected", String(selected));
    panel.hidden = !selected;
  }
}

function createCell(text, className) {
  const cell = document.createElement("td");
  if (className) cell.className = className;
  cell.textContent = text;
  return cell;
}

function renderTokens(tokens) {
  tokenRows.replaceChildren();
  for (const token of tokens) {
    const row = document.createElement("tr");
    const type = createCell("", "token-type-cell");
    const badge = document.createElement("span");
    badge.className = "token-badge";
    badge.textContent = token.type;
    type.append(badge);
    row.append(type);
    row.append(createCell(token.lexeme, "lexeme-cell"));
    row.append(createCell(`${token.line}:${token.column}`, "location-cell"));
    tokenRows.append(row);
  }
  tokensEmpty.hidden = tokens.length !== 0;
}

function renderSymbols(symbols) {
  symbolRows.replaceChildren();
  for (const symbol of symbols) {
    const row = document.createElement("tr");
    row.append(createCell(symbol.name, "symbol-name-cell"));
    row.append(createCell(String(symbol.occurrences.length), "count-cell"));
    row.append(
      createCell(
        symbol.occurrences
          .map((occurrence) => `${occurrence.line}:${occurrence.column}`)
          .join(", "),
        "location-cell",
      ),
    );
    symbolRows.append(row);
  }
  symbolsEmpty.hidden = symbols.length !== 0;
}

function renderErrors(errors) {
  errorRows.replaceChildren();
  for (const error of errors) {
    const row = document.createElement("tr");
    row.append(createCell(String(error.line), "location-cell"));
    row.append(createCell(String(error.column), "location-cell"));
    row.append(createCell(error.message, "error-message-cell"));
    errorRows.append(row);
  }
  errorsEmpty.hidden = errors.length !== 0;
}

function resetResults() {
  renderTokens([]);
  renderSymbols([]);
  renderErrors([]);
  document.querySelector("#token-count").textContent = "—";
  document.querySelector("#symbol-count").textContent = "—";
  document.querySelector("#error-count").textContent = "—";
  document.querySelector("#tokens-tab-count").textContent = "0";
  document.querySelector("#symbols-tab-count").textContent = "0";
  document.querySelector("#errors-tab-count").textContent = "0";
  errorCard.hidden = true;
  resultIndicator.textContent = "Waiting";
}

async function analyzeSource() {
  analyzeButton.disabled = true;
  analyzeButton.querySelector("span:nth-child(2)").textContent = "Analyzing…";
  errorCard.hidden = true;
  resultIndicator.textContent = "Analyzing";
  setStatus("Analyzing source", "is-running");

  try {
    const response = await fetch("/api/tokenize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source: sourceEditor.value }),
    });
    const result = await response.json();

    if (!response.ok) {
      resetResults();
      errorMessage.textContent = result.error || "Could not analyze the source.";
      errorCard.hidden = false;
      resultIndicator.textContent = "Error";
      setStatus("Lexical error", "has-error");
      setResultView("tokens");
      return;
    }

    renderTokens(result.tokens);
    renderSymbols(result.symbols);
    renderErrors(result.errors);
    document.querySelector("#token-count").textContent = String(
      result.tokens.length,
    );
    document.querySelector("#symbol-count").textContent = String(
      result.symbols.length,
    );
    document.querySelector("#error-count").textContent = String(
      result.errors.length,
    );
    document.querySelector("#tokens-tab-count").textContent = String(
      result.tokens.length,
    );
    document.querySelector("#symbols-tab-count").textContent = String(
      result.symbols.length,
    );
    document.querySelector("#errors-tab-count").textContent = String(
      result.errors.length,
    );
    document.querySelector("#line-count").textContent = String(
      Math.max(1, sourceEditor.value.split("\n").length),
    );
    if (result.errors.length !== 0) {
      resultIndicator.textContent = "Errors";
      setStatus(`${result.errors.length} lexical error(s)`, "has-error");
      setResultView("errors");
    } else {
      resultIndicator.textContent = "Complete";
      setStatus("Analysis complete", "is-success");
      setResultView("tokens");
    }
  } catch (error) {
    resetResults();
    errorMessage.textContent =
      error instanceof Error ? error.message : "Could not reach the lexer.";
    errorCard.hidden = false;
    resultIndicator.textContent = "Unavailable";
    setStatus("Could not reach the lexer", "has-error");
  } finally {
    analyzeButton.disabled = false;
    analyzeButton.querySelector("span:nth-child(2)").textContent =
      "Run lexer";
  }
}

document.querySelector("#open-file").addEventListener("click", () => {
  document.querySelector("#file-input").click();
});

document.querySelector("#file-input").addEventListener("change", async (event) => {
  const [file] = event.target.files;
  if (!file) return;
  try {
    sourceEditor.value = await file.text();
    setFileName(file.name);
    updateLineNumbers();
    setStatus(`Loaded ${file.name}`, "");
    resetResults();
  } catch {
    setStatus("Could not read the file", "has-error");
  }
  event.target.value = "";
});

document.querySelector("#load-example").addEventListener("click", () => {
  sourceEditor.value = exampleSource;
  setFileName("example.fz");
  updateLineNumbers();
  setResultView("tokens");
  analyzeSource();
});

document.querySelector("#clear-source").addEventListener("click", () => {
  sourceEditor.value = "";
  updateLineNumbers();
  resetResults();
  setResultView("tokens");
  setStatus("Ready to analyze", "");
  sourceEditor.focus();
});

analyzeButton.addEventListener("click", analyzeSource);
tokensTab.addEventListener("click", () => setResultView("tokens"));
symbolsTab.addEventListener("click", () => setResultView("symbols"));
errorsTab.addEventListener("click", () => setResultView("errors"));
sourceEditor.addEventListener("input", updateLineNumbers);
sourceEditor.addEventListener("click", updateCursorPosition);
sourceEditor.addEventListener("keyup", updateCursorPosition);
sourceEditor.addEventListener("select", updateCursorPosition);
sourceEditor.addEventListener("scroll", () => {
  lineNumbers.scrollTop = sourceEditor.scrollTop;
});
sourceEditor.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
    event.preventDefault();
    analyzeSource();
  }
});
themeToggle.addEventListener("click", () => {
  const currentTheme = document.documentElement.dataset.theme;
  setTheme(currentTheme === "dark" ? "light" : "dark");
});

setTheme(
  localStorage.getItem("fayzul-lexer-theme") === "light" ? "light" : "dark",
);
sourceEditor.value = exampleSource;
updateLineNumbers();
analyzeSource();
