#include "tables.h"

#include <algorithm>
#include <stdexcept>
#include <tuple>
#include <utility>

namespace fayzul {

namespace {

// FIRST of every symbol. With no empty productions, FIRST of a string is
// simply FIRST of its first symbol.
std::vector<Lookaheads> firstSets(const Grammar& grammar) {
    std::vector<Lookaheads> first(grammar.symbols.size());
    for (int terminal = 0; terminal < grammar.terminalCount; ++terminal) {
        first[terminal].set(terminal);
    }
    bool changed = true;
    while (changed) {
        changed = false;
        for (const Production& production : grammar.productions) {
            Lookaheads& set = first[production.left];
            const Lookaheads before = set;
            set |= first[production.right.front()];
            changed = changed || set != before;
        }
    }
    return first;
}

// For A -> x . B y , a   add   B -> . z , FIRST(y a)   for every B -> z.
void addClosure(const Grammar& grammar, const std::vector<Lookaheads>& first,
                State& state) {
    std::map<int, std::size_t> place;  // production -> its item with dot at 0
    for (std::size_t i = 0; i < state.items.size(); ++i) {
        if (state.items[i].dot == 0) {
            place[state.items[i].production] = i;
        }
    }
    bool changed = true;
    while (changed) {
        changed = false;
        for (std::size_t i = 0; i < state.items.size(); ++i) {
            const Item item = state.items[i];
            const std::vector<int>& right =
                grammar.productions[item.production].right;
            if (item.dot == right.size() ||
                grammar.isTerminal(right[item.dot])) {
                continue;
            }
            const Lookaheads lookaheads = item.dot + 1 < right.size()
                ? first[right[item.dot + 1]]
                : item.lookaheads;
            for (std::size_t p = 0; p < grammar.productions.size(); ++p) {
                if (grammar.productions[p].left != right[item.dot]) {
                    continue;
                }
                const int production = static_cast<int>(p);
                auto [found, isNew] =
                    place.emplace(production, state.items.size());
                if (isNew) {
                    state.items.push_back({production, 0, lookaheads});
                    changed = true;
                    continue;
                }
                Lookaheads& existing = state.items[found->second].lookaheads;
                if ((existing | lookaheads) != existing) {
                    existing |= lookaheads;
                    changed = true;
                }
            }
        }
    }
}

using Core = std::vector<std::pair<int, std::size_t>>;
using Kernel = std::vector<std::tuple<int, std::size_t, unsigned long long>>;

Kernel kernelOf(const std::vector<Item>& items, std::size_t count) {
    Kernel kernel;
    for (std::size_t i = 0; i < count; ++i) {
        kernel.emplace_back(items[i].production, items[i].dot,
                            items[i].lookaheads.to_ullong());
    }
    std::sort(kernel.begin(), kernel.end());
    return kernel;
}

Core coreOf(const State& state) {
    Core core;
    for (std::size_t i = 0; i < state.kernelSize; ++i) {
        core.emplace_back(state.items[i].production, state.items[i].dot);
    }
    std::sort(core.begin(), core.end());
    return core;
}

// A finished item A -> x .  reduces on each of its lookaheads. Two choices for
// the same state and terminal are a conflict.
void addReductions(const Grammar& grammar, Table& table) {
    for (std::size_t s = 0; s < table.states.size(); ++s) {
        State& state = table.states[s];
        for (const Item& item : state.items) {
            if (item.dot != grammar.productions[item.production].right.size()) {
                continue;
            }
            for (int t = 0; t < grammar.terminalCount; ++t) {
                if (!item.lookaheads.test(t)) {
                    continue;
                }
                if (state.next.count(t) != 0) {
                    table.conflicts.push_back(
                        {static_cast<int>(s), t, "shift/reduce"});
                }
                if (!state.reduce.emplace(t, item.production).second) {
                    table.conflicts.push_back(
                        {static_cast<int>(s), t, "reduce/reduce"});
                }
            }
        }
    }
}

} // namespace

Table buildClr(const Grammar& grammar) {
    if (grammar.terminalCount > static_cast<int>(Lookaheads().size())) {
        throw std::runtime_error("The grammar has too many terminals.");
    }
    const std::vector<Lookaheads> first = firstSets(grammar);
    Table table;
    std::map<Kernel, int> known;

    State start;
    start.items.push_back({0, 0, Lookaheads().set(grammar.end())});
    start.kernelSize = 1;
    known[kernelOf(start.items, 1)] = 0;
    addClosure(grammar, first, start);
    table.states.push_back(start);

    for (std::size_t s = 0; s < table.states.size(); ++s) {
        // Follow the symbols in the order they appear after a dot.
        std::vector<int> order;
        std::map<int, std::vector<Item>> moved;
        for (const Item& item : table.states[s].items) {
            const std::vector<int>& right =
                grammar.productions[item.production].right;
            if (item.dot == right.size()) {
                continue;
            }
            const int symbol = right[item.dot];
            if (moved.count(symbol) == 0) {
                order.push_back(symbol);
            }
            moved[symbol].push_back(
                {item.production, item.dot + 1, item.lookaheads});
        }
        for (int symbol : order) {
            State target;
            target.items = moved[symbol];
            target.kernelSize = target.items.size();
            const int number = static_cast<int>(table.states.size());
            auto [found, isNew] = known.emplace(
                kernelOf(target.items, target.kernelSize), number);
            if (isNew) {
                addClosure(grammar, first, target);
                table.states.push_back(std::move(target));
            }
            table.states[s].next[symbol] = found->second;
        }
    }
    addReductions(grammar, table);
    return table;
}

Table mergeToLalr(const Grammar& grammar, const Table& clr) {
    Table table;
    std::map<Core, int> known;
    std::vector<int> mergedInto;
    for (std::size_t s = 0; s < clr.states.size(); ++s) {
        const State& state = clr.states[s];
        const int number = static_cast<int>(table.states.size());
        auto [found, isNew] = known.emplace(coreOf(state), number);
        if (isNew) {
            State merged;
            merged.items = state.items;
            merged.kernelSize = state.kernelSize;
            table.states.push_back(std::move(merged));
        } else {
            for (Item& item : table.states[found->second].items) {
                for (const Item& other : state.items) {
                    if (other.production == item.production &&
                        other.dot == item.dot) {
                        item.lookaheads |= other.lookaheads;
                    }
                }
            }
        }
        table.states[found->second].members.push_back(static_cast<int>(s));
        mergedInto.push_back(found->second);
    }
    // States with the same items also move to states with the same items.
    for (State& state : table.states) {
        for (const auto& [symbol, target] :
             clr.states[state.members.front()].next) {
            state.next[symbol] = mergedInto[target];
        }
    }
    addReductions(grammar, table);
    return table;
}

} // namespace fayzul
