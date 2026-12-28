#include "json.h"
#include "lexer.h"
#include "parser.h"

#include <fstream>
#include <iostream>
#include <iterator>
#include <stdexcept>
#include <string>
#include <vector>

namespace {

using namespace fayzul;

void writeNumbers(std::ostream& output, const std::vector<int>& numbers) {
    writeJsonList(output, numbers, [&](int number) { output << number; });
}

void writeTable(std::ostream& output, const Grammar& grammar,
                const Table& table) {
    auto writePair = [&](const std::pair<const int, int>& entry) {
        output << '[' << entry.first << ',' << entry.second << ']';
    };
    output << "{\"states\":";
    writeJsonList(output, table.states, [&](const State& state) {
        output << "{\"kernel\":" << state.kernelSize << ",\"items\":";
        writeJsonList(output, state.items, [&](const Item& item) {
            std::vector<int> lookaheads;
            for (int t = 0; t < grammar.terminalCount; ++t) {
                if (item.lookaheads.test(t)) {
                    lookaheads.push_back(t);
                }
            }
            output << '[' << item.production << ',' << item.dot << ',';
            writeNumbers(output, lookaheads);
            output << ']';
        });
        output << ",\"next\":";
        writeJsonList(output, state.next, writePair);
        output << ",\"reduce\":";
        writeJsonList(output, state.reduce, writePair);
        output << ",\"members\":";
        writeNumbers(output, state.members);
        output << '}';
    });
    output << ",\"conflicts\":";
    writeJsonList(output, table.conflicts, [&](const Conflict& conflict) {
        output << "{\"state\":" << conflict.state
               << ",\"terminal\":" << conflict.terminal << ",\"kind\":";
        writeJsonString(output, conflict.kind);
        output << '}';
    });
    output << '}';
}

void writeTables(std::ostream& output, const Grammar& grammar,
                 const Table& clr, const Table& lalr) {
    output << "{\"symbols\":";
    writeJsonList(output, grammar.symbols, [&](const std::string& name) {
        writeJsonString(output, name);
    });
    output << ",\"terminalCount\":" << grammar.terminalCount
           << ",\"productions\":";
    writeJsonList(output, grammar.productions, [&](const Production& rule) {
        output << "{\"left\":" << rule.left << ",\"right\":";
        writeNumbers(output, rule.right);
        output << '}';
    });
    output << ",\"clr\":";
    writeTable(output, grammar, clr);
    output << ",\"lalr\":";
    writeTable(output, grammar, lalr);
    output << '}';
}

void writeParse(std::ostream& output, const std::vector<ParserToken>& tokens,
                const ParseResult& result) {
    output << "{\"terminals\":";
    writeJsonList(output, tokens,
                  [&](const ParserToken& token) { output << token.terminal; });
    output << ",\"steps\":";
    writeNumbers(output, result.steps);
    output << ",\"nodes\":";
    writeJsonList(output, result.nodes, [&](const SyntaxNode& node) {
        output << "{\"label\":";
        writeJsonString(output, node.label);
        output << ",\"token\":" << node.token << ",\"step\":" << node.step
               << ",\"children\":";
        writeNumbers(output, node.children);
        output << '}';
    });
    output << ",\"roots\":";
    writeNumbers(output, result.roots);
    output << ",\"error\":";
    if (result.error) {
        output << "{\"token\":" << result.error->token << ",\"expected\":";
        writeNumbers(output, result.error->expected);
        output << '}';
    } else {
        output << "null";
    }
    output << '}';
}

// A table with a conflict could not say which tree is the right one.
Table checkedLalr(const Grammar& grammar, const Table& clr) {
    Table table = mergeToLalr(grammar, clr);
    if (!table.conflicts.empty()) {
        const Conflict& conflict = table.conflicts.front();
        throw std::runtime_error(
            "[Grammar Error] The LALR(1) table has a " + conflict.kind +
            " conflict in state " + std::to_string(conflict.state) + " on " +
            grammar.symbols[conflict.terminal] + ".");
    }
    return table;
}

std::string readAll(std::istream& input) {
    return std::string(std::istreambuf_iterator<char>(input),
                       std::istreambuf_iterator<char>());
}

std::vector<ParserToken> toParserTokens(const std::vector<Token>& tokens) {
    const Grammar& grammar = fayzulGrammar();
    std::vector<ParserToken> converted;
    for (const Token& token : tokens) {
        converted.push_back(
            {grammar.symbol(terminalName(token.type)), token.lexeme});
    }
    return converted;
}

void rejectLexicalErrors(const Lexer& lexer) {
    if (lexer.errors().empty()) {
        return;
    }
    const LexicalError& error = lexer.errors().front();
    throw std::runtime_error("[Lexer Error] Line " +
                             std::to_string(error.line) + ", Column " +
                             std::to_string(error.column) + ": " +
                             error.message);
}

int printTables() {
    const Grammar& grammar = fayzulGrammar();
    const Table clr = buildClr(grammar);
    writeTables(std::cout, grammar, clr, checkedLalr(grammar, clr));
    std::cout << '\n';
    return 0;
}

// The class grammar's tables, and the string from class parsed with them.
int printClassExample() {
    const Grammar& grammar = classGrammar();
    const Table clr = buildClr(grammar);
    const Table lalr = checkedLalr(grammar, clr);
    std::vector<ParserToken> tokens;
    for (const char* name : {"a", "a", "b", "b", "$"}) {
        tokens.push_back({grammar.symbol(name), name});
    }
    std::cout << "{\"tables\":";
    writeTables(std::cout, grammar, clr, lalr);
    std::cout << ",\"parse\":";
    writeParse(std::cout, tokens, parse(grammar, lalr, tokens));
    std::cout << "}\n";
    return 0;
}

int printJsonParse() {
    Lexer lexer(readAll(std::cin));
    const std::vector<Token> source = lexer.tokenize();
    rejectLexicalErrors(lexer);
    const Grammar& grammar = fayzulGrammar();
    const Table lalr = checkedLalr(grammar, buildClr(grammar));
    const std::vector<ParserToken> tokens = toParserTokens(source);
    writeParse(std::cout, tokens, parse(grammar, lalr, tokens));
    std::cout << '\n';
    return 0;
}

void printNode(const ParseResult& result, const std::vector<Token>& tokens,
               int index, int depth) {
    const SyntaxNode& node = result.nodes[index];
    std::cout << std::string(static_cast<std::size_t>(depth) * 2, ' ')
              << (node.token >= 0 ? tokens[node.token].lexeme : node.label)
              << '\n';
    for (int child : node.children) {
        printNode(result, tokens, child, depth + 1);
    }
}

int parseFile(const char* path) {
    std::ifstream input(path, std::ios::in | std::ios::binary);
    if (!input) {
        throw std::runtime_error(
            std::string("[Parser Error] Could not open file: ") + path);
    }
    Lexer lexer(readAll(input));
    const std::vector<Token> source = lexer.tokenize();
    rejectLexicalErrors(lexer);
    if (source.size() == 1) {
        std::cout << "(no code)\n";
        return 0;
    }
    const Grammar& grammar = fayzulGrammar();
    const Table lalr = checkedLalr(grammar, buildClr(grammar));
    const ParseResult result = parse(grammar, lalr, toParserTokens(source));
    if (result.error) {
        const Token& token = source[result.error->token];
        std::string message = "[Parser Error] Line " +
            std::to_string(token.line) + ", Column " +
            std::to_string(token.column) + ": Unexpected " +
            (token.type == TokenType::EndOfFile ? "end of code"
                                                : "'" + token.lexeme + "'") +
            ". Expected";
        for (int terminal : result.error->expected) {
            message += ' ' + grammar.symbols[terminal];
        }
        throw std::runtime_error(message);
    }
    for (int root : result.roots) {
        printNode(result, source, root, 0);
    }
    return 0;
}

} // namespace

int main(int argc, char** argv) {
    if (argc != 2) {
        std::cerr << "Usage: fayzul-parser.exe <file.fz>\n";
        return 1;
    }
    try {
        const std::string mode = argv[1];
        if (mode == "--tables") return printTables();
        if (mode == "--class") return printClassExample();
        if (mode == "--json") return printJsonParse();
        return parseFile(argv[1]);
    } catch (const std::exception& error) {
        std::cerr << error.what() << '\n';
        return 1;
    }
}
