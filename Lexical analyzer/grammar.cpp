#include "grammar.h"

#include <algorithm>
#include <set>
#include <sstream>
#include <stdexcept>

namespace fayzul {

int Grammar::symbol(const std::string& name) const {
    auto found = std::find(symbols.begin(), symbols.end(), name);
    if (found == symbols.end()) {
        throw std::runtime_error("Unknown grammar symbol: " + name);
    }
    return static_cast<int>(found - symbols.begin());
}

Grammar makeGrammar(const std::vector<Rule>& rules) {
    std::set<std::string> lefts;
    for (const Rule& rule : rules) {
        lefts.insert(rule.left);
    }

    Grammar grammar;
    std::vector<std::string> nonterminals = {rules.front().left + "'"};
    auto addOnce = [](std::vector<std::string>& list, const std::string& name) {
        if (std::find(list.begin(), list.end(), name) == list.end()) {
            list.push_back(name);
        }
    };
    for (const Rule& rule : rules) {
        addOnce(nonterminals, rule.left);
        std::istringstream words(rule.right);
        std::string word;
        while (words >> word) {
            if (lefts.count(word) == 0) {
                addOnce(grammar.symbols, word);
            }
        }
    }
    grammar.symbols.push_back("$");
    grammar.terminalCount = static_cast<int>(grammar.symbols.size());
    grammar.symbols.insert(grammar.symbols.end(), nonterminals.begin(),
                           nonterminals.end());

    grammar.productions.push_back({grammar.symbol(nonterminals.front()),
                                   {grammar.symbol(rules.front().left)},
                                   Build::Pass,
                                   ""});
    for (const Rule& rule : rules) {
        Production production{grammar.symbol(rule.left), {}, rule.build,
                              rule.node};
        std::istringstream words(rule.right);
        std::string word;
        while (words >> word) {
            production.right.push_back(grammar.symbol(word));
        }
        if (production.right.empty()) {
            throw std::runtime_error("Empty production for " + rule.left);
        }
        grammar.productions.push_back(production);
    }
    return grammar;
}

const Grammar& fayzulGrammar() {
    static const Grammar grammar = makeGrammar({
        // Functions can only be declared at the top level.
        {"P", "L", Build::Node, "program"},
        {"L", "L D"},
        {"L", "D"},
        {"D", "S"},
        {"D", "func id ( Q ) B", Build::Function, "function"},
        {"D", "func id ( ) B", Build::Function, "function"},
        {"Q", "Q , id"},
        {"Q", "id"},

        {"S", "store id E assign ;", Build::Node, "store"},
        {"S", "id E assign ;", Build::Node, "assign"},
        {"S", "print ( A ) ;", Build::Node, "print"},
        {"S", "print ( ) ;", Build::Node, "print"},
        {"S", "if ( E ) B", Build::Node, "if"},
        {"S", "if ( E ) B else B", Build::Node, "if"},
        {"S", "while ( E ) B", Build::Node, "while"},
        {"S", "break ;", Build::Node, "break"},
        {"S", "continue ;", Build::Node, "continue"},
        {"S", "ret ;", Build::Node, "return"},
        {"S", "ret E ;", Build::Node, "return"},
        // One argument and several are kept apart: after `x ( 5 )` the parser
        // cannot know yet whether this is a call or the start of `x (5) assign`.
        {"S", "id ( E ) ;", Build::Node, "call"},
        {"S", "id ( H ) ;", Build::Node, "call"},
        {"S", "id ( ) ;", Build::Node, "call"},

        {"B", "{ K }", Build::Node, "block"},
        {"B", "{ }", Build::Node, "block"},
        {"K", "K S"},
        {"K", "S"},
        {"A", "A , I"},
        {"A", "I"},
        {"I", "E"},
        {"I", "endl"},
        {"H", "E , G"},
        {"G", "G , E"},
        {"G", "E"},

        // Each level binds tighter than the one above it.
        {"E", "E or T1", Build::Operator},
        {"E", "T1"},
        {"T1", "T1 and N", Build::Operator},
        {"T1", "N"},
        {"N", "not N", Build::Operator},
        {"N", "C"},
        {"C", "X relop X", Build::Operator},
        {"C", "X"},
        {"X", "X addop T", Build::Operator},
        {"X", "T"},
        {"T", "T mulop F", Build::Operator},
        {"T", "F"},
        {"F", "( E )"},
        {"F", "id"},
        {"F", "id ( G )", Build::Node, "call"},
        {"F", "id ( )", Build::Node, "call"},
        {"F", "num"},
        {"F", "str"},
        {"F", "true"},
        {"F", "false"},
        {"F", "null"},
    });
    return grammar;
}

const Grammar& classGrammar() {
    static const Grammar grammar = makeGrammar({
        {"S", "A A", Build::Node, "S"},
        {"A", "a A", Build::Node, "A"},
        {"A", "b", Build::Node, "A"},
    });
    return grammar;
}

const char* terminalName(TokenType type) {
    switch (type) {
        case TokenType::String: return "str";
        case TokenType::Number: return "num";
        case TokenType::BoolTrue: return "true";
        case TokenType::BoolFalse: return "false";
        case TokenType::Null: return "null";
        case TokenType::Print: return "print";
        case TokenType::EndLine: return "endl";
        case TokenType::Store: return "store";
        case TokenType::Assign: return "assign";
        case TokenType::If: return "if";
        case TokenType::Else: return "else";
        case TokenType::While: return "while";
        case TokenType::Break: return "break";
        case TokenType::Continue: return "continue";
        case TokenType::Function: return "func";
        case TokenType::Return: return "ret";
        case TokenType::OpGreaterThan:
        case TokenType::OpLessThan:
        case TokenType::OpEqual:
        case TokenType::OpGreaterThanOrEqual:
        case TokenType::OpLessThanOrEqual:
        case TokenType::OpNotEqual: return "relop";
        case TokenType::OpAnd: return "and";
        case TokenType::OpOr: return "or";
        case TokenType::OpNot: return "not";
        case TokenType::Plus:
        case TokenType::Minus: return "addop";
        case TokenType::Multiply:
        case TokenType::Divide:
        case TokenType::Modulo: return "mulop";
        case TokenType::LeftParen: return "(";
        case TokenType::RightParen: return ")";
        case TokenType::LeftBrace: return "{";
        case TokenType::RightBrace: return "}";
        case TokenType::Semicolon: return ";";
        case TokenType::Comma: return ",";
        case TokenType::Identifier: return "id";
        case TokenType::EndOfFile: return "$";
    }
    return "$";
}

} // namespace fayzul
