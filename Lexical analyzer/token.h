#ifndef FAYZUL_LEXER_FROM_SCRATCH_TOKEN_H
#define FAYZUL_LEXER_FROM_SCRATCH_TOKEN_H

#include <string>

namespace fayzul {

enum class TokenType {
    String,
    Number,
    BoolTrue,
    BoolFalse,
    Null,
    Print,
    EndLine,
    Store,
    Assign,
    If,
    Else,
    While,
    Break,
    Continue,
    Function,
    Return,
    OpGreaterThan,
    OpLessThan,
    OpEqual,
    OpGreaterThanOrEqual,
    OpLessThanOrEqual,
    OpNotEqual,
    OpAnd,
    OpOr,
    OpNot,
    Plus,
    Minus,
    Multiply,
    Divide,
    Modulo,
    LeftParen,
    RightParen,
    LeftBrace,
    RightBrace,
    Semicolon,
    Comma,
    Identifier,
    EndOfFile
};

struct Token {
    TokenType type;
    std::string lexeme;
    std::size_t line;
    std::size_t column;
};

const char* tokenTypeName(TokenType type);

} // namespace fayzul

#endif
