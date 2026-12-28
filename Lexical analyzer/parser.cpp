#include "parser.h"

#include <stdexcept>
#include <utility>

namespace fayzul {

namespace {

// A symbol on the stack, the state above it, and what it built.
struct Entry {
    int state;
    int token;
    std::vector<int> nodes;
};

int reduceState(const Grammar& grammar, const Table& table,
                std::vector<int>& states, int production) {
    const Production& rule = grammar.productions[production];
    states.resize(states.size() - rule.right.size());
    states.push_back(table.states[states.back()].next.at(rule.left));
    return states.back();
}

// Merged states can reduce a few times before they notice an error, so try
// each terminal on the stack as it was when the bad token was first seen.
std::vector<int> expectedTerminals(const Grammar& grammar, const Table& table,
                                   const std::vector<int>& stack) {
    std::vector<int> expected;
    for (int terminal = 0; terminal < grammar.terminalCount; ++terminal) {
        std::vector<int> states = stack;
        for (;;) {
            const State& state = table.states[states.back()];
            if (state.next.count(terminal) != 0) {
                expected.push_back(terminal);
                break;
            }
            auto found = state.reduce.find(terminal);
            if (found == state.reduce.end()) {
                break;
            }
            if (found->second == 0) {
                expected.push_back(terminal);
                break;
            }
            reduceState(grammar, table, states, found->second);
        }
    }
    return expected;
}

// Repeats the moves up to the last shift, to get that stack back.
std::vector<int> stackAfterLastShift(const Grammar& grammar, const Table& table,
                                     const std::vector<ParserToken>& tokens,
                                     const std::vector<int>& steps) {
    std::size_t count = steps.size();
    while (count > 0 && steps[count - 1] != 0) {
        --count;
    }
    std::vector<int> states = {0};
    std::size_t position = 0;
    for (std::size_t i = 0; i < count; ++i) {
        if (steps[i] == 0) {
            states.push_back(table.states[states.back()].next.at(
                tokens[position++].terminal));
        } else {
            reduceState(grammar, table, states, steps[i]);
        }
    }
    return states;
}

class TreeBuilder {
public:
    TreeBuilder(const Grammar& grammar, const std::vector<ParserToken>& tokens,
                ParseResult& result)
        : grammar_(grammar), tokens_(tokens), result_(result) {}

    // Only tokens that carry meaning become leaves; the rest are punctuation
    // that the shape of the tree already expresses.
    std::vector<int> leaf(int token) {
        const std::string& name =
            grammar_.symbols[tokens_[token].terminal];
        for (const char* kept : {"id", "num", "str", "true", "false", "null",
                                 "endl", "a", "b"}) {
            if (name == kept) {
                return {add("", token, {})};
            }
        }
        return {};
    }

    std::vector<int> reduce(const Production& rule, const Entry* parts) {
        std::vector<int> built;
        for (std::size_t i = 0; i < rule.right.size(); ++i) {
            built.insert(built.end(), parts[i].nodes.begin(),
                         parts[i].nodes.end());
        }
        switch (rule.build) {
            case Build::Pass:
                return built;
            case Build::Node:
                return {add(rule.node, -1, std::move(built))};
            case Build::Operator: {
                // The operator is the only token directly in the rule.
                int token = -1;
                for (std::size_t i = 0; i < rule.right.size(); ++i) {
                    if (parts[i].token >= 0) {
                        token = parts[i].token;
                    }
                }
                return {add(tokens_[token].text, -1, std::move(built))};
            }
            case Build::Function: {
                // name, parameters..., body
                std::vector<int> parameters(built.begin() + 1,
                                            built.end() - 1);
                const int list =
                    add("parameters", -1, std::move(parameters));
                return {add(rule.node, -1,
                            {built.front(), list, built.back()})};
            }
        }
        return built;
    }

private:
    const Grammar& grammar_;
    const std::vector<ParserToken>& tokens_;
    ParseResult& result_;

    int add(std::string label, int token, std::vector<int> children) {
        result_.nodes.push_back({std::move(label), token, std::move(children),
                                 result_.steps.size()});
        return static_cast<int>(result_.nodes.size()) - 1;
    }
};

} // namespace

ParseResult parse(const Grammar& grammar, const Table& table,
                  const std::vector<ParserToken>& tokens) {
    if (tokens.empty() || tokens.back().terminal != grammar.end()) {
        throw std::runtime_error("The input must finish with the end marker.");
    }
    ParseResult result;
    TreeBuilder tree(grammar, tokens, result);
    std::vector<Entry> stack = {{0, -1, {}}};
    std::size_t position = 0;

    for (;;) {
        const State& state = table.states[stack.back().state];
        const int terminal = tokens[position].terminal;

        // Shift: push the token and the next state.
        auto shift = state.next.find(terminal);
        if (shift != state.next.end()) {
            result.steps.push_back(0);
            const int token = static_cast<int>(position);
            stack.push_back({shift->second, token, tree.leaf(token)});
            ++position;
            continue;
        }

        auto reduce = state.reduce.find(terminal);
        if (reduce == state.reduce.end()) {
            result.error = SyntaxError{
                position,
                expectedTerminals(grammar, table,
                                  stackAfterLastShift(grammar, table, tokens,
                                                      result.steps))};
            break;
        }
        if (reduce->second == 0) {
            break;  // accept
        }

        // Reduce: pop the right side, then push the left side and its GOTO.
        const Production& rule = grammar.productions[reduce->second];
        result.steps.push_back(reduce->second);
        const std::size_t base = stack.size() - rule.right.size();
        std::vector<int> nodes = tree.reduce(rule, &stack[base]);
        stack.resize(base);
        const int next = table.states[stack.back().state].next.at(rule.left);
        stack.push_back({next, -1, std::move(nodes)});
    }

    for (const Entry& entry : stack) {
        result.roots.insert(result.roots.end(), entry.nodes.begin(),
                            entry.nodes.end());
    }
    return result;
}

} // namespace fayzul
