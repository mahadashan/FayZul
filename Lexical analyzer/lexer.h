#ifndef FAYZUL_LEXER_FROM_SCRATCH_LEXER_H
#define FAYZUL_LEXER_FROM_SCRATCH_LEXER_H

#include "token.h"

#include <optional>
#include <string>
#include <unordered_map>
#include <vector>

namespace fayzul {

struct SymbolOccurrence {
    std::size_t line;
    std::size_t column;
};

struct SymbolEntry {
    std::string name;
    std::vector<SymbolOccurrence> occurrences;
};

struct LexicalError {
    std::size_t line;
    std::size_t column;
    std::string message;
};

class Lexer {
public:
    explicit Lexer(std::string source);

    std::vector<Token> tokenize();
    const std::vector<SymbolEntry>& symbolTable() const;
    const std::vector<LexicalError>& errors() const;

private:
    std::string source_;
    std::size_t position_ = 0;
    std::size_t line_ = 1;
    std::size_t column_ = 1;
    std::vector<SymbolEntry> symbols_;
    std::unordered_map<std::string, std::size_t> symbolIndices_;
    std::vector<LexicalError> errors_;

    bool atEnd() const;
    char peek() const;
    char peekNext() const;
    char advance();
    void skipWhitespace();
    void skipLineComment();
    Token makeToken(TokenType type, std::string lexeme,
                    std::size_t line, std::size_t column) const;
    Token scanIdentifier();
    Token scanNumber();
    std::optional<Token> scanString();
    void recordIdentifier(const std::string& name, std::size_t line,
                          std::size_t column);
    void recordError(std::size_t line, std::size_t column,
                     const std::string& message);
};

} // namespace fayzul

#endif
