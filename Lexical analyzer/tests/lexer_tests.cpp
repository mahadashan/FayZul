#include "../lexer.h"

#include <iostream>
#include <stdexcept>
#include <string>
#include <vector>

using fayzul::Lexer;
using fayzul::Token;
using fayzul::TokenType;

namespace {

int failures = 0;

void expect(bool condition, const std::string& message) {
    if (!condition) {
        std::cerr << "FAIL: " << message << "\n";
        ++failures;
    }
}

void expectError(const std::string& source, const std::string& expectedPrefix,
                 const std::string& message) {
    Lexer lexer(source);
    lexer.tokenize();
    const std::vector<fayzul::LexicalError>& errors = lexer.errors();
    expect(errors.size() == 1, message + " (expected one recorded error)");
    if (errors.size() == 1) {
        const fayzul::LexicalError& error = errors[0];
        std::string formatted = "[Lexer Error] Line "
            + std::to_string(error.line) + ", Column "
            + std::to_string(error.column) + ": " + error.message;
        expect(formatted.find(expectedPrefix) == 0,
               message + " (" + formatted + ")");
    }
}

}

int main() {
    {
        std::vector<Token> tokens = Lexer("").tokenize();
        expect(tokens.size() == 1, "empty source has exactly EOF");
        expect(tokens[0].type == TokenType::EndOfFile, "empty source EOF type");
        expect(tokens[0].lexeme.empty(), "empty source EOF lexeme");
        expect(tokens[0].line == 1 && tokens[0].column == 1,
               "empty source EOF location");
    }

    {
        std::vector<Token> tokens =
            Lexer("  \t\r\n\n").tokenize();
        expect(tokens.size() == 1, "whitespace source only emits EOF");
        expect(tokens[0].line == 3 && tokens[0].column == 1,
               "LF advances line and resets column");
    }

    {
        std::vector<Token> tokens =
            Lexer("difikhkhafa bafas rafkkhafo kefeBafarrafabafar "
                  "afagafar wafarnafa jafabTafak Rufukufo chafalnayDafo "
                  "kafaam Wafapafas Safach Jhufoot Khafalafi").tokenize();
        std::vector<TokenType> expected = {
            TokenType::Print, TokenType::EndLine, TokenType::Store,
            TokenType::Assign, TokenType::If, TokenType::Else,
            TokenType::While, TokenType::Break, TokenType::Continue,
            TokenType::Function, TokenType::Return, TokenType::BoolTrue,
            TokenType::BoolFalse, TokenType::Null, TokenType::EndOfFile
        };
        expect(tokens.size() == expected.size(), "reserved word token count");
        for (std::size_t i = 0; i < expected.size() && i < tokens.size(); ++i) {
            expect(tokens[i].type == expected[i], "reserved word mapping");
        }
    }

    {
        Lexer lexer("difikhkhafa \"Muhammad Naveed\"\n"
                    "rafkkhafo total kefeBafarrafabafar 42");
        std::vector<Token> tokens = lexer.tokenize();
        std::vector<TokenType> expected = {
            TokenType::Print, TokenType::String, TokenType::Store,
            TokenType::Identifier, TokenType::Assign, TokenType::Number,
            TokenType::EndOfFile
        };
        expect(tokens.size() == expected.size(),
               "sample print and variable declaration token count");
        for (std::size_t i = 0; i < expected.size() && i < tokens.size(); ++i) {
            expect(tokens[i].type == expected[i],
                   "sample print and variable declaration token mapping");
        }
        expect(tokens[3].lexeme == "total", "declaration identifier lexeme");
        expect(tokens[5].lexeme == "42", "declaration number lexeme");
        const std::vector<fayzul::SymbolEntry>& symbols = lexer.symbolTable();
        expect(symbols.size() == 1 && symbols[0].name == "total",
               "declaration identifier appears in symbol table");
    }

    {
        std::vector<Token> tokens =
            Lexer("bafaraHafai chofotafaHafai bafarrafabafarHafai "
                  "bafarafaYafaBafarrafabafarHafai "
                  "chofotafaYafaBafarrafabafarHafai "
                  "mufukhtafalafifHafai Afaur Yafa Nafain").tokenize();
        std::vector<TokenType> expected = {
            TokenType::OpGreaterThan, TokenType::OpLessThan,
            TokenType::OpEqual, TokenType::OpGreaterThanOrEqual,
            TokenType::OpLessThanOrEqual, TokenType::OpNotEqual,
            TokenType::OpAnd, TokenType::OpOr, TokenType::OpNot,
            TokenType::EndOfFile
        };
        expect(tokens.size() == expected.size(), "operator token count");
        for (std::size_t i = 0; i < expected.size() && i < tokens.size(); ++i) {
            expect(tokens[i].type == expected[i], "operator mapping");
        }
    }

    {
        std::vector<Token> tokens =
            Lexer("_name name123 difikhkhafaX Xdifikhkhafa "
                  "Safachly").tokenize();
        expect(tokens.size() == 6, "identifier count");
        for (const Token& token : tokens) {
            if (token.type != TokenType::EndOfFile) {
                expect(token.type == TokenType::Identifier,
                       "identifier boundaries and case");
            }
        }
        expect(tokens[0].lexeme == "_name", "underscore identifier");
        expect(tokens[1].lexeme == "name123", "identifier digits");
    }

    {
        std::vector<Token> tokens =
            Lexer("+ - * / % ( ) { } ; ,").tokenize();
        std::vector<TokenType> expected = {
            TokenType::Plus, TokenType::Minus, TokenType::Multiply,
            TokenType::Divide, TokenType::Modulo, TokenType::LeftParen,
            TokenType::RightParen, TokenType::LeftBrace,
            TokenType::RightBrace, TokenType::Semicolon, TokenType::Comma,
            TokenType::EndOfFile
        };
        expect(tokens.size() == expected.size(), "symbol count");
        for (std::size_t i = 0; i < expected.size() && i < tokens.size(); ++i) {
            expect(tokens[i].type == expected[i], "symbol mapping");
        }
    }

    {
        std::vector<Token> tokens = Lexer("0 42 3.14 -3").tokenize();
        expect(tokens.size() == 6, "number and sign token count");
        expect(tokens[0].lexeme == "0", "zero number");
        expect(tokens[1].lexeme == "42", "integer number");
        expect(tokens[2].lexeme == "3.14", "decimal number");
        expect(tokens[3].type == TokenType::Minus, "leading sign is separate");
        expect(tokens[4].lexeme == "3", "negative value second number");
    }
    expectError("12.", "[Lexer Error] Line 1, Column 3:",
                "trailing decimal point rejected");
    {
        std::vector<Token> tokens = Lexer("1e3").tokenize();
        expect(tokens.size() == 3, "exponent spelling is split, not a number");
        expect(tokens[0].type == TokenType::Number && tokens[0].lexeme == "1",
               "exponent prefix is an ordinary number");
        expect(tokens[1].type == TokenType::Identifier && tokens[1].lexeme == "e3",
               "exponent suffix is an identifier");
    }

    {
        std::vector<Token> tokens =
            Lexer("\"\" \"a\\nb\" \"tab\\t\" \"quote\\\"\" "
                  "\"slash\\\\\" \"unknown\\q\" "
                  "\"// not comment\"").tokenize();
        expect(tokens.size() == 8, "string token count");
        expect(tokens[0].lexeme == "\"\"", "empty string");
        expect(tokens[1].lexeme == "\"a\nb\"", "newline escape");
        expect(tokens[2].lexeme == "\"tab\t\"", "tab escape");
        expect(tokens[3].lexeme == "\"quote\"\"", "escaped quote");
        expect(tokens[4].lexeme == "\"slash\\\"", "backslash escape");
        expect(tokens[5].lexeme == "\"unknown\\q\"", "unknown escape preserved");
        expect(tokens[6].lexeme == "\"// not comment\"", "comment text in string");
    }

    expectError("\"unterminated\n", "[Lexer Error] Line 1, Column 1:",
                "newline in string location");
    expectError("\"unterminated", "[Lexer Error] Line 1, Column 1:",
                "EOF in string location");
    expectError("\"ends\\", "[Lexer Error] Line 1, Column 1:",
                "backslash at EOF");
    expectError("=", "[Lexer Error] Line 1, Column 1:",
                "equals sign rejected");
    expectError("@", "[Lexer Error] Line 1, Column 1:",
                "at sign rejected");

    {
        Lexer lexer("@ alpha\n\"unfinished\nbeta #");
        std::vector<Token> tokens = lexer.tokenize();
        const std::vector<fayzul::LexicalError>& errors = lexer.errors();
        expect(errors.size() == 3, "lexer records multiple errors");
        expect(tokens.size() == 3, "lexer continues tokenizing after errors");
        expect(tokens[0].lexeme == "alpha" && tokens[1].lexeme == "beta",
               "valid identifiers after errors are retained");
        if (errors.size() == 3) {
            expect(errors[0].line == 1 && errors[0].column == 1,
                   "first error location");
            expect(errors[1].line == 2 && errors[1].column == 1,
                   "malformed string error location");
            expect(errors[2].line == 3 && errors[2].column == 6,
                   "later error location after malformed string");
        }
    }

    {
        std::vector<Token> tokens =
            Lexer("difikhkhafa // comment\nbafas\r\nname").tokenize();
        expect(tokens.size() == 4, "comments are discarded");
        expect(tokens[0].line == 1 && tokens[0].column == 1,
               "first token location");
        expect(tokens[1].line == 2 && tokens[1].column == 1,
               "line comment next-line location");
        expect(tokens[2].line == 3 && tokens[2].column == 1,
               "CRLF next-line location");
        expect(tokens[3].type == TokenType::EndOfFile,
               "EOF after comment and CRLF");
    }

    {
        Lexer lexer("alpha beta alpha\nAlpha // beta in comment\n\"beta\"");
        lexer.tokenize();
        const std::vector<fayzul::SymbolEntry>& symbols = lexer.symbolTable();
        expect(symbols.size() == 3, "symbol table stores unique identifiers");
        if (symbols.size() == 3) {
            expect(symbols[0].name == "alpha", "symbol table preserves first-seen order");
            expect(symbols[0].occurrences.size() == 2,
                   "repeated identifier occurrences are collected");
            expect(symbols[0].occurrences[0].line == 1
                       && symbols[0].occurrences[0].column == 1,
                   "first identifier occurrence location");
            expect(symbols[0].occurrences[1].line == 1
                       && symbols[0].occurrences[1].column == 12,
                   "repeated identifier occurrence location");
            expect(symbols[1].name == "beta"
                       && symbols[1].occurrences.size() == 1,
                   "identifier text in comments and strings is ignored");
            expect(symbols[2].name == "Alpha",
                   "symbol table preserves case-sensitive identifiers");
        }
    }

    {
        Lexer lexer("difikhkhafa userName");
        lexer.tokenize();
        const std::vector<fayzul::SymbolEntry>& symbols = lexer.symbolTable();
        expect(symbols.size() == 1 && symbols[0].name == "userName",
               "reserved words are excluded from symbol table");
    }

    {
        std::vector<Token> tokens = Lexer("// at start").tokenize();
        expect(tokens.size() == 1, "file comment emits only EOF");
        expect(tokens[0].line == 1 && tokens[0].column == 12,
               "EOF location after comment");
    }

    if (failures == 0) {
        std::cout << "All lexer tests passed.\n";
        return 0;
    }
    std::cout << failures << " lexer test(s) failed.\n";
    return 1;
}
