#ifndef FAYZUL_LEXER_FROM_SCRATCH_PARSER_H
#define FAYZUL_LEXER_FROM_SCRATCH_PARSER_H

#include "tables.h"

#include <optional>
#include <string>
#include <vector>

namespace fayzul {

// What the parser needs to know about one token.
struct ParserToken {
    int terminal;
    std::string text;  // names an operator in the syntax tree
};

struct SyntaxNode {
    std::string label;          // empty for a leaf
    int token;                  // the leaf's token, or -1
    std::vector<int> children;  // places in ParseResult::nodes
    std::size_t step;           // the step that built this node
};

struct SyntaxError {
    std::size_t token;          // the token that cannot come next
    std::vector<int> expected;  // the terminals that could
};

struct ParseResult {
    // One entry for each move: 0 is a shift, and n reduces by production n.
    std::vector<int> steps;
    std::vector<SyntaxNode> nodes;
    std::vector<int> roots;     // one root, or what was built before an error
    std::optional<SyntaxError> error;
};

// Runs the stack machine. The last token must be the end marker, `$`.
ParseResult parse(const Grammar& grammar, const Table& table,
                  const std::vector<ParserToken>& tokens);

} // namespace fayzul

#endif
