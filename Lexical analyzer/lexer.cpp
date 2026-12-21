#include "lexer.h"

#include <cctype>
#include <unordered_map>
#include <utility>

namespace fayzul {

namespace {

const std::unordered_map<std::string, TokenType> reservedWords = {
    {"difikhkhafa", TokenType::Print},
    {"bafas", TokenType::EndLine},
    {"rafkkhafo", TokenType::Store},
    {"kefeBafarrafabafar", TokenType::Assign},
    {"afagafar", TokenType::If},
    {"wafarnafa", TokenType::Else},
    {"jafabTafak", TokenType::While},
    {"Rufukufo", TokenType::Break},
    {"chafalnayDafo", TokenType::Continue},
    {"kafaam", TokenType::Function},
    {"Wafapafas", TokenType::Return},
    {"Safach", TokenType::BoolTrue},
    {"Jhufoot", TokenType::BoolFalse},
    {"Khafalafi", TokenType::Null},
    {"bafaraHafai", TokenType::OpGreaterThan},
    {"chofotafaHafai", TokenType::OpLessThan},
    {"bafarrafabafarHafai", TokenType::OpEqual},
    {"bafarafaYafaBafarrafabafarHafai", TokenType::OpGreaterThanOrEqual},
    {"chofotafaYafaBafarrafabafarHafai", TokenType::OpLessThanOrEqual},
    {"mufukhtafalafifHafai", TokenType::OpNotEqual},
    {"Afaur", TokenType::OpAnd},
    {"Yafa", TokenType::OpOr},
    {"Nafain", TokenType::OpNot}
};

bool isIdentifierStart(char c) {
    unsigned char uc = static_cast<unsigned char>(c);
    return std::isalpha(uc) != 0 || c == '_';
}

bool isIdentifierPart(char c) {
    unsigned char uc = static_cast<unsigned char>(c);
    return std::isalnum(uc) != 0 || c == '_';
}

}

const char* tokenTypeName(TokenType type) {
    switch (type) {
        case TokenType::String: return "String";
        case TokenType::Number: return "Number";
        case TokenType::BoolTrue: return "BoolTrue";
        case TokenType::BoolFalse: return "BoolFalse";
        case TokenType::Null: return "Null";
        case TokenType::Print: return "Print";
        case TokenType::EndLine: return "EndLine";
        case TokenType::Store: return "Store";
        case TokenType::Assign: return "Assign";
        case TokenType::If: return "If";
        case TokenType::Else: return "Else";
        case TokenType::While: return "While";
        case TokenType::Break: return "Break";
        case TokenType::Continue: return "Continue";
        case TokenType::Function: return "Function";
        case TokenType::Return: return "Return";
        case TokenType::OpGreaterThan: return "OpGreaterThan";
        case TokenType::OpLessThan: return "OpLessThan";
        case TokenType::OpEqual: return "OpEqual";
        case TokenType::OpGreaterThanOrEqual: return "OpGreaterThanOrEqual";
        case TokenType::OpLessThanOrEqual: return "OpLessThanOrEqual";
        case TokenType::OpNotEqual: return "OpNotEqual";
        case TokenType::OpAnd: return "OpAnd";
        case TokenType::OpOr: return "OpOr";
        case TokenType::OpNot: return "OpNot";
        case TokenType::Plus: return "Plus";
        case TokenType::Minus: return "Minus";
        case TokenType::Multiply: return "Multiply";
        case TokenType::Divide: return "Divide";
        case TokenType::Modulo: return "Modulo";
        case TokenType::LeftParen: return "LeftParen";
        case TokenType::RightParen: return "RightParen";
        case TokenType::LeftBrace: return "LeftBrace";
        case TokenType::RightBrace: return "RightBrace";
        case TokenType::Semicolon: return "Semicolon";
        case TokenType::Comma: return "Comma";
        case TokenType::Identifier: return "Identifier";
        case TokenType::EndOfFile: return "EndOfFile";
    }
    return "Unknown";
}

Lexer::Lexer(std::string source) : source_(std::move(source)) {}

bool Lexer::atEnd() const {
    return position_ >= source_.size();
}

char Lexer::peek() const {
    return atEnd() ? '\0' : source_[position_];
}

char Lexer::peekNext() const {
    return position_ + 1 >= source_.size() ? '\0' : source_[position_ + 1];
}

char Lexer::advance() {
    char c = source_[position_++];
    if (c == '\n') {
        ++line_;
        column_ = 1;
    } else {
        ++column_;
    }
    return c;
}

void Lexer::recordError(std::size_t line, std::size_t column,
                        const std::string& message) {
    errors_.push_back(LexicalError{line, column, message});
}

Token Lexer::makeToken(TokenType type, std::string lexeme,
                       std::size_t line, std::size_t column) const {
    return Token{type, std::move(lexeme), line, column};
}

const std::vector<SymbolEntry>& Lexer::symbolTable() const {
    return symbols_;
}

const std::vector<LexicalError>& Lexer::errors() const {
    return errors_;
}

void Lexer::recordIdentifier(const std::string& name, std::size_t line,
                             std::size_t column) {
    auto found = symbolIndices_.find(name);
    if (found == symbolIndices_.end()) {
        std::size_t index = symbols_.size();
        symbolIndices_.emplace(name, index);
        symbols_.push_back(SymbolEntry{name, {}});
        found = symbolIndices_.find(name);
    }

    symbols_[found->second].occurrences.push_back(
        SymbolOccurrence{line, column});
}

void Lexer::skipWhitespace() {
    while (!atEnd()) {
        char c = peek();
        if (c == ' ' || c == '\t' || c == '\r' || c == '\n') {
            advance();
        } else {
            break;
        }
    }
}

void Lexer::skipLineComment() {
    advance();
    advance();
    while (!atEnd() && peek() != '\n') {
        advance();
    }
}

Token Lexer::scanIdentifier() {
    std::size_t startLine = line_;
    std::size_t startColumn = column_;
    std::size_t start = position_;

    while (!atEnd() && isIdentifierPart(peek())) {
        advance();
    }

    std::string word = source_.substr(start, position_ - start);
    auto found = reservedWords.find(word);
    TokenType type = found == reservedWords.end()
                         ? TokenType::Identifier
                         : found->second;
    if (type == TokenType::Identifier) {
        recordIdentifier(word, startLine, startColumn);
    }
    return makeToken(type, word, startLine, startColumn);
}

Token Lexer::scanNumber() {
    std::size_t startLine = line_;
    std::size_t startColumn = column_;
    std::size_t start = position_;

    while (!atEnd() && std::isdigit(static_cast<unsigned char>(peek())) != 0) {
        advance();
    }

    if (peek() == '.' && std::isdigit(static_cast<unsigned char>(peekNext())) != 0) {
        advance();
        while (!atEnd() && std::isdigit(static_cast<unsigned char>(peek())) != 0) {
            advance();
        }
    }

    return makeToken(TokenType::Number,
                     source_.substr(start, position_ - start),
                     startLine, startColumn);
}

std::optional<Token> Lexer::scanString() {
    std::size_t openingLine = line_;
    std::size_t openingColumn = column_;
    advance();
    std::string value;

    while (!atEnd()) {
        char c = peek();
        if (c == '"') {
            advance();
            return makeToken(TokenType::String, "\"" + value + "\"",
                             openingLine, openingColumn);
        }
        if (c == '\n') {
            recordError(openingLine, openingColumn, "Newline in string");
            return std::nullopt;
        }
        if (c == '\\') {
            advance();
            if (atEnd()) {
                recordError(openingLine, openingColumn,
                            "Escape at end of file");
                return std::nullopt;
            }
            char escaped = advance();
            if (escaped == '\n') {
                recordError(openingLine, openingColumn, "Newline in string");
                return std::nullopt;
            }
            switch (escaped) {
                case 'n': value.push_back('\n'); break;
                case 't': value.push_back('\t'); break;
                case '"': value.push_back('"'); break;
                case '\\': value.push_back('\\'); break;
                default:
                    value.push_back('\\');
                    value.push_back(escaped);
                    break;
            }
        } else {
            value.push_back(advance());
        }
    }

    recordError(openingLine, openingColumn, "Unterminated string");
    return std::nullopt;
}

std::vector<Token> Lexer::tokenize() {
    std::vector<Token> tokens;

    while (!atEnd()) {
        skipWhitespace();
        if (atEnd()) {
            break;
        }

        std::size_t startLine = line_;
        std::size_t startColumn = column_;
        char c = peek();

        if (c == '/' && peekNext() == '/') {
            skipLineComment();
            continue;
        }
        if (isIdentifierStart(c)) {
            tokens.push_back(scanIdentifier());
            continue;
        }
        if (std::isdigit(static_cast<unsigned char>(c)) != 0) {
            tokens.push_back(scanNumber());
            continue;
        }
        if (c == '"') {
            std::optional<Token> token = scanString();
            if (token) {
                tokens.push_back(std::move(*token));
            }
            continue;
        }

        advance();
        switch (c) {
            case '+': tokens.push_back(makeToken(TokenType::Plus, "+", startLine, startColumn)); break;
            case '-': tokens.push_back(makeToken(TokenType::Minus, "-", startLine, startColumn)); break;
            case '*': tokens.push_back(makeToken(TokenType::Multiply, "*", startLine, startColumn)); break;
            case '/': tokens.push_back(makeToken(TokenType::Divide, "/", startLine, startColumn)); break;
            case '%': tokens.push_back(makeToken(TokenType::Modulo, "%", startLine, startColumn)); break;
            case '(': tokens.push_back(makeToken(TokenType::LeftParen, "(", startLine, startColumn)); break;
            case ')': tokens.push_back(makeToken(TokenType::RightParen, ")", startLine, startColumn)); break;
            case '{': tokens.push_back(makeToken(TokenType::LeftBrace, "{", startLine, startColumn)); break;
            case '}': tokens.push_back(makeToken(TokenType::RightBrace, "}", startLine, startColumn)); break;
            case ';': tokens.push_back(makeToken(TokenType::Semicolon, ";", startLine, startColumn)); break;
            case ',': tokens.push_back(makeToken(TokenType::Comma, ",", startLine, startColumn)); break;
            default:
                recordError(startLine, startColumn,
                            std::string("Unknown character '") + c + "'");
                break;
        }
    }

    tokens.push_back(makeToken(TokenType::EndOfFile, "", line_, column_));
    return tokens;
}

} // namespace fayzul
