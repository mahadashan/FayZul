#include "../lexer.h"
#include "../parser.h"

#include <iostream>
#include <string>
#include <vector>

using namespace fayzul;

namespace {

int failures = 0;

void expect(bool condition, const std::string& message) {
    if (!condition) {
        std::cerr << "FAIL: " << message << "\n";
        ++failures;
    }
}

void expectEqual(const std::string& actual, const std::string& expected,
                 const std::string& message) {
    expect(actual == expected, message + "\n  expected: " + expected +
                                   "\n  actual:   " + actual);
}

const Table& fayzulTable() {
    static const Table table =
        mergeToLalr(fayzulGrammar(), buildClr(fayzulGrammar()));
    return table;
}

std::vector<Token> lex(const std::string& source) {
    Lexer lexer(source);
    return lexer.tokenize();
}

ParseResult parseSource(const std::vector<Token>& source) {
    std::vector<ParserToken> tokens;
    for (const Token& token : source) {
        tokens.push_back({fayzulGrammar().symbol(terminalName(token.type)),
                          token.lexeme});
    }
    return parse(fayzulGrammar(), fayzulTable(), tokens);
}

std::string write(const ParseResult& result, const std::vector<Token>& tokens,
                  int index) {
    const SyntaxNode& node = result.nodes[index];
    if (node.token >= 0) {
        return tokens[node.token].lexeme;
    }
    std::string text = "(" + node.label;
    for (int child : node.children) {
        text += " " + write(result, tokens, child);
    }
    return text + ")";
}

// The tree as text, or where the error is and what was expected there.
std::string outcome(const std::string& source) {
    const std::vector<Token> tokens = lex(source);
    const ParseResult result = parseSource(tokens);
    if (result.error) {
        const Token& token = tokens[result.error->token];
        std::string text = std::to_string(token.line) + ":" +
                           std::to_string(token.column);
        for (int terminal : result.error->expected) {
            text += " " + fayzulGrammar().symbols[terminal];
        }
        return text;
    }
    return write(result, tokens, result.roots.at(0));
}

std::string cell(const Grammar& grammar, const Table& table, int state,
                 const std::string& name) {
    const State& row = table.states[state];
    const int symbol = grammar.symbol(name);
    if (row.next.count(symbol) != 0) {
        const std::string target = std::to_string(row.next.at(symbol));
        return grammar.isTerminal(symbol) ? "S" + target : target;
    }
    if (row.reduce.count(symbol) != 0) {
        const int rule = row.reduce.at(symbol);
        return rule == 0 ? "ACCEPT" : "R" + std::to_string(rule);
    }
    return "-";
}

// The tables worked out by hand in class for S -> A A, A -> a A | b.
void testClassExample() {
    const Grammar& grammar = classGrammar();
    const Table clr = buildClr(grammar);
    const std::vector<std::vector<std::string>> expected = {
        {"S3", "S4", "-", "1", "2"},  {"-", "-", "ACCEPT", "-", "-"},
        {"S6", "S7", "-", "-", "5"},  {"S3", "S4", "-", "-", "8"},
        {"R3", "R3", "-", "-", "-"},  {"-", "-", "R1", "-", "-"},
        {"S6", "S7", "-", "-", "9"},  {"-", "-", "R3", "-", "-"},
        {"R2", "R2", "-", "-", "-"},  {"-", "-", "R2", "-", "-"},
    };
    const std::vector<std::string> columns = {"a", "b", "$", "S", "A"};
    expect(clr.states.size() == expected.size(), "class CLR(1) state count");
    for (std::size_t s = 0; s < expected.size() && s < clr.states.size(); ++s) {
        for (std::size_t c = 0; c < columns.size(); ++c) {
            expectEqual(cell(grammar, clr, static_cast<int>(s), columns[c]),
                        expected[s][c],
                        "class CLR(1) state " + std::to_string(s) + " on " +
                            columns[c]);
        }
    }

    const Table lalr = mergeToLalr(grammar, clr);
    std::vector<std::vector<int>> members;
    for (const State& state : lalr.states) {
        members.push_back(state.members);
    }
    expect(members == std::vector<std::vector<int>>{
                          {0}, {1}, {2}, {3, 6}, {4, 7}, {5}, {8, 9}},
           "class merges 3 with 6, 4 with 7, and 8 with 9");
    expect(lalr.conflicts.empty(), "class LALR(1) has no conflicts");

    std::vector<ParserToken> tokens;
    for (const char* name : {"a", "a", "b", "b", "$"}) {
        tokens.push_back({grammar.symbol(name), name});
    }
    const ParseResult result = parse(grammar, lalr, tokens);
    expect(!result.error, "class string aabb is accepted");
    expect(result.steps == std::vector<int>{0, 0, 0, 3, 2, 2, 0, 3, 1},
           "class string aabb takes the moves worked out by hand");
}

void testConflictsAreFound() {
    // Ambiguous: 1 + 1 + 1 has two trees.
    const Grammar ambiguous = makeGrammar({{"E", "E + E"}, {"E", "num"}});
    expect(!buildClr(ambiguous).conflicts.empty(),
           "an ambiguous grammar has a conflict");

    // LR(1), but merging puts two reductions in one cell.
    const Grammar notLalr = makeGrammar({{"S", "a A d"},
                                         {"S", "b B d"},
                                         {"S", "a B e"},
                                         {"S", "b A e"},
                                         {"A", "c"},
                                         {"B", "c"}});
    const Table clr = buildClr(notLalr);
    expect(clr.conflicts.empty(), "the CLR(1) table has no conflict");
    const Table lalr = mergeToLalr(notLalr, clr);
    expect(!lalr.conflicts.empty() &&
               lalr.conflicts.front().kind == "reduce/reduce",
           "merging can cause a reduce/reduce conflict");
}

void testFayzulGrammar() {
    const Table clr = buildClr(fayzulGrammar());
    expect(clr.conflicts.empty(), "FayZul has no CLR(1) conflicts");
    expect(fayzulTable().conflicts.empty(), "FayZul has no LALR(1) conflicts");
    expect(fayzulTable().states.size() < clr.states.size(),
           "merging leaves fewer states");
}

void testTrees() {
    const std::string assign = " kefeBafarrafabafar;";
    expectEqual(outcome("rafkkhafo n 1 + 2 * 3" + assign),
                "(program (store n (+ 1 (* 2 3))))", "* binds before +");
    expectEqual(outcome("n 7 - 2 - 1" + assign),
                "(program (assign n (- (- 7 2) 1)))", "- groups from the left");
    expectEqual(outcome("n (1 + 2) * 3" + assign),
                "(program (assign n (* (+ 1 2) 3)))", "parentheses group");
    expectEqual(outcome("n Nafain a Afaur b Yafa c" + assign),
                "(program (assign n (Yafa (Afaur (Nafain a) b) c)))",
                "not, and, or bind in that order");
    expectEqual(outcome("f(5); f(1, 2); f(); f (5)" + assign),
                "(program (call f 5) (call f 1 2) (call f) (assign f 5))",
                "a call and an assignment can start the same way");
    expectEqual(outcome("difikhkhafa(); difikhkhafa(\"a\", bafas);"),
                "(program (print) (print \"a\" bafas))", "print");
    expectEqual(
        outcome("afagafar (Safach) { } wafarnafa { Rufukufo; }"),
        "(program (if Safach (block) (block (break))))", "if and else");
    expectEqual(
        outcome("kafaam f(a, b) { Wafapafas a; } kafaam g() { Wafapafas; }"),
        "(program (function f (parameters a b) (block (return a))) "
        "(function g (parameters) (block (return))))",
        "functions");
}

void testErrors() {
    const std::string assign = " kefeBafarrafabafar";
    expectEqual(outcome("rafkkhafo n 1" + assign + "\nn 2" + assign + ";"),
                "2:1 ;", "a missing semicolon");
    expectEqual(outcome("rafkkhafo 5" + assign + ";"), "1:11 id",
                "a missing name");
    expectEqual(outcome("jafabTafak (Safach) { "), "1:23 id store print if "
                "while break continue ret }",
                "a block that is never closed");
    expectEqual(outcome("wafarnafa { }"),
                "1:1 func id store print if while break continue ret",
                "an else without an if");
    expectEqual(outcome("afagafar (Safach) { kafaam f() { } }"),
                "1:21 id store print if while break continue ret }",
                "a function inside a block");
    // The merged table reduces past `1` before it stops here, so this checks
    // that only terminals that can really follow are listed.
    expectEqual(outcome("difikhkhafa(1;"),
                "1:14 ) , or and relop addop mulop", "an unclosed print");
    expectEqual(outcome("n 1 bafaraHafai 2 bafaraHafai 3" + assign + ";"),
                "1:19 assign or and addop mulop", "chained comparisons");
}

void testLongInput() {
    std::string source = "n ";
    source += std::string(20000, '(') + "1" + std::string(20000, ')');
    source += " kefeBafarrafabafar;";
    expectEqual(outcome(source), "(program (assign n 1))", "deep nesting");
}

} // namespace

int main() {
    testClassExample();
    testConflictsAreFound();
    testFayzulGrammar();
    testTrees();
    testErrors();
    testLongInput();
    if (failures == 0) {
        std::cout << "All parser tests passed.\n";
        return 0;
    }
    std::cerr << failures << " parser test(s) failed.\n";
    return 1;
}
