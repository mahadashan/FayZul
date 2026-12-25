# FayZul Lexer From Scratch

A standalone C++17 lexical analyzer for the FayZul language. It does not
include or depend on the existing compiler source.

The lexer tokenizes FayZul source and reports lexical errors with line and
column locations. It continues scanning after recoverable errors and collects
them in an error table. It also builds a symbol table of unique identifiers,
recording every occurrence location. Reserved words, comments, and text inside
strings are not entered in the symbol table. This lexical symbol table does
not check declarations, types, or scope.

## Run the interactive UI

Node.js and MinGW-w64 (`g++`) are required. From this directory, start the
local web app:

```powershell
node server.js
```

The server builds the C++ lexer if its source files have changed, then opens
the UI at <http://127.0.0.1:4173>. Keep the terminal running while you use the
page; press `Ctrl+C` to stop the server. No npm packages or external services
are required.

The navigation at the top follows the phases of a compiler. The frontend is the
Lexical Analyzer, Syntax Analyzer, Semantic Analyzer, and Intermediate Code
Generator; the backend is the Target Code Generator and Code Optimization. The
line between them fills as each phase completes, and stops at the Lexical
Analyzer while the code has lexical errors. Only the Lexical Analyzer is built
so far. The other phases show a placeholder.

The Lexical Analyzer is a single sheet of code with four views:

- **Edit**: write FayZul. The lexer runs as you type and colours each token.
- **Tokens**: the same code, split apart, with the token type under each lexeme.
  Comments stay visible but faded, because the lexer skips them.
- **DFA**: the automaton behind the lexer, built as it reads your code. Each
  state and transition is drawn the first time a character needs it.
- **Table**: every token with its lexeme, type, line, and column.

Select any token to read about it in the bar at the bottom, including the Urdu
word behind each reserved word. Use the arrow keys to step through the tokens
in the order the lexer reads them. The coloured labels at the top highlight one
kind of token. Errors are marked in red where they occur and listed below the
code, followed by the symbol table.

`Ctrl+Enter` opens the Tokens view and `Esc` returns to Edit. The page follows
your system's light or dark theme until you choose one. Fonts are bundled in
`web/fonts` (SIL Open Font License), so the page works offline.

The rosette behind the page has six rings, one for each phase, and a ring lights
up when its phase completes. Animations are off if your system asks for reduced
motion.

## Build and test

To run the focused C++ tests from this directory:

```powershell
New-Item -ItemType Directory -Force build | Out-Null
g++ -std=c++17 -Wall -Wextra -pedantic -I. -o build\lexer-tests.exe tests\lexer_tests.cpp lexer.cpp
.\build\lexer-tests.exe
```
