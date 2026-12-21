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

In the UI, edit source or open a `.fz` file, then choose **Run lexer** (or press
`Ctrl+Enter`). View tokens, the symbol table, and lexical errors in separate
tabs. Use the theme button in the title bar to switch between dark and light
themes; your choice is remembered in the browser.

## Build and test

To run the focused C++ tests from this directory:

```powershell
New-Item -ItemType Directory -Force build | Out-Null
g++ -std=c++17 -Wall -Wextra -pedantic -I. -o build\lexer-tests.exe tests\lexer_tests.cpp lexer.cpp
.\build\lexer-tests.exe
```
