#ifndef FAYZUL_LEXER_FROM_SCRATCH_TABLES_H
#define FAYZUL_LEXER_FROM_SCRATCH_TABLES_H

#include "grammar.h"

#include <bitset>
#include <map>
#include <string>
#include <vector>

namespace fayzul {

// One bit for each terminal.
using Lookaheads = std::bitset<64>;

// A -> x . y , lookaheads
struct Item {
    int production;
    std::size_t dot;
    Lookaheads lookaheads;
};

struct State {
    std::vector<Item> items;      // the kernel items, then their closure
    std::size_t kernelSize = 0;
    std::map<int, int> next;      // symbol -> state: the arrows of the DFA
    std::map<int, int> reduce;    // terminal -> production; 0 means accept
    std::vector<int> members;     // LALR(1) only: the CLR(1) states merged here
};

struct Conflict {
    int state;
    int terminal;
    std::string kind;
};

struct Table {
    std::vector<State> states;
    std::vector<Conflict> conflicts;
};

// The canonical LR(1) item sets I0, I1, ... and their ACTION and GOTO entries.
Table buildClr(const Grammar& grammar);

// Merges the CLR(1) states that hold the same items with different lookaheads.
Table mergeToLalr(const Grammar& grammar, const Table& clr);

} // namespace fayzul

#endif
