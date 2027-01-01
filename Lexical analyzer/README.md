# FayZul Compiler, Phase by Phase

A standalone C++17 lexical analyzer and LALR(1) syntax analyzer for the FayZul
language, with a web page that shows how each one works. They do not include or
depend on the existing compiler source.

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

The server builds the C++ lexer and parser if their source files have changed, then opens
the UI at <http://127.0.0.1:4173>. Keep the terminal running while you use the
page; press `Ctrl+C` to stop the server. Nothing has to be installed from npm,
and the page needs no internet connection.

The navigation at the top follows the phases of a compiler. The frontend is the
Lexical Analyzer, Syntax Analyzer, Semantic Analyzer, and Intermediate Code
Generator; the backend is the Target Code Generator and Code Optimization. The
line between them fills as each phase completes, and stops at the first phase
that finds an error. The Lexical Analyzer and the Syntax Analyzer are built so
far. The other phases show a placeholder.

### Lexical Analyzer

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

### Syntax Analyzer

The Syntax Analyzer is an LALR(1) parser, worked through in seven steps:

1. **Ambiguity**: why the grammar gives every program only one tree.
2. **Grammar**: the numbered rules, augmented with a new start symbol.
3. **Item sets**: the LR(1) item sets with their lookaheads, as a DFA of boxes
   and arrows.
4. **CLR(1)**: the ACTION and GOTO table of those sets.
5. **Merge**: the states with the same items but different lookaheads. In 3D,
   each state is a tile, and the ones that match fly onto one pile. Choose a
   pile to see its lookaheads.
6. **LALR(1)**: the table after merging them.
7. **Stack**: the code run through the stack one move at a time, with popped
   entries crossed out, while the tree grows below. Switch between the syntax
   tree and the full parse tree. Every move is also listed in a table.

**Class example** shows the same steps for the grammar `S → AA`, `A → aA | b`
and the string `aabb`. For **Your code**, the item sets and tables show only the
states the code goes through; **Show all states** shows the whole table.

A merged state is named after the states in it, so 3 and 6 become 36. Groups in
FayZul's grammar are too large for that, so `6+` is the merged state that starts
with 6.

FayZul's grammar has 54 rules. Its 335 CLR(1) states merge into 109 LALR(1)
states, with no shift/reduce or reduce/reduce conflicts. If the code has a
syntax error, the parser stops at that token and says what it expected there.
Choose the message to open the token in the editor.

### Appearance

`Ctrl+Enter` opens the Tokens view and `Esc` returns to Edit. The page follows
your system's light or dark theme until you choose one. Fonts are bundled in
`web/fonts` (SIL Open Font License), so the page works offline.

The rosette behind the page has six carved rings, one for each phase. A ring
lights up and rises when its phase completes, and turns red if the phase finds
an error. The inner rings turn over whenever you change phase.

The 3D scenes are drawn with [three.js](https://threejs.org), and
[Motion](https://motion.dev) (formerly Framer Motion) runs the animations. Both
are bundled in `web/vendor`, with their licenses. Animations are off if your
system asks for reduced motion. On a slow computer the 3D scenes get simpler,
and without a graphics card the page shows a flat rosette instead.

## Build and test

To run the focused C++ tests from this directory:

```powershell
New-Item -ItemType Directory -Force build | Out-Null
g++ -std=c++17 -Wall -Wextra -pedantic -I. -o build\lexer-tests.exe tests\lexer_tests.cpp lexer.cpp
.\build\lexer-tests.exe
g++ -std=c++17 -Wall -Wextra -pedantic -I. -o build\parser-tests.exe tests\parser_tests.cpp parser.cpp tables.cpp grammar.cpp lexer.cpp
.\build\parser-tests.exe
```
