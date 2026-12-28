#ifndef FAYZUL_LEXER_FROM_SCRATCH_GRAMMAR_H
#define FAYZUL_LEXER_FROM_SCRATCH_GRAMMAR_H

#include "token.h"

#include <cstddef>
#include <string>
#include <vector>

namespace fayzul {

// How a reduction builds the syntax tree.
enum class Build {
    Pass,      // no node of its own: hand up what the right side built
    Node,      // a node named by the production
    Operator,  // a node named by the operator token on the right side
    Function   // a function: its name, its parameters, and its body
};

// Symbols are numbered: terminals first, `$` last among them, and then the
// nonterminals.
struct Production {
    int left;
    std::vector<int> right;
    Build build;
    std::string node;
};

// An augmented grammar: production 0 is S' -> S.
// No production may have an empty right side.
struct Grammar {
    std::vector<std::string> symbols;
    int terminalCount = 0;
    std::vector<Production> productions;

    int end() const { return terminalCount - 1; }
    bool isTerminal(int symbol) const { return symbol < terminalCount; }
    int symbol(const std::string& name) const;
};

struct Rule {
    std::string left;
    std::string right;  // symbols separated by spaces
    Build build = Build::Pass;
    std::string node = "";
};

// Numbers the symbols in the order they appear and adds production 0.
Grammar makeGrammar(const std::vector<Rule>& rules);

const Grammar& fayzulGrammar();

// The grammar worked through in class: S -> A A, A -> a A | b.
const Grammar& classGrammar();

// The terminal of fayzulGrammar() that a token stands for.
const char* terminalName(TokenType type);

} // namespace fayzul

#endif
