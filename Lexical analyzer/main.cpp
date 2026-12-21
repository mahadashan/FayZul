#include "lexer.h"

#include <fstream>
#include <iostream>
#include <iterator>
#include <stdexcept>
#include <string>

namespace {

void writeJsonString(std::ostream& output, const std::string& value) {
    static const char hex[] = "0123456789abcdef";
    output << '"';
    for (unsigned char c : value) {
        switch (c) {
            case '"': output << "\\\""; break;
            case '\\': output << "\\\\"; break;
            case '\b': output << "\\b"; break;
            case '\f': output << "\\f"; break;
            case '\n': output << "\\n"; break;
            case '\r': output << "\\r"; break;
            case '\t': output << "\\t"; break;
            default:
                if (c < 0x20) {
                    output << "\\u00" << hex[c >> 4] << hex[c & 0x0f];
                } else {
                    output << static_cast<char>(c);
                }
                break;
        }
    }
    output << '"';
}

int runJsonMode() {
    std::string source((std::istreambuf_iterator<char>(std::cin)),
                       std::istreambuf_iterator<char>());

    try {
        fayzul::Lexer lexer(source);
        std::vector<fayzul::Token> tokens = lexer.tokenize();

        std::cout << "{\"tokens\":[";
        for (std::size_t i = 0; i < tokens.size(); ++i) {
            if (i != 0) {
                std::cout << ',';
            }
            const fayzul::Token& token = tokens[i];
            std::cout << "{\"type\":";
            writeJsonString(std::cout, fayzul::tokenTypeName(token.type));
            std::cout << ",\"lexeme\":";
            writeJsonString(std::cout, token.lexeme);
            std::cout << ",\"line\":" << token.line
                      << ",\"column\":" << token.column << '}';
        }

        std::cout << "],\"symbols\":[";
        const std::vector<fayzul::SymbolEntry>& symbols = lexer.symbolTable();
        for (std::size_t i = 0; i < symbols.size(); ++i) {
            if (i != 0) {
                std::cout << ',';
            }
            const fayzul::SymbolEntry& symbol = symbols[i];
            std::cout << "{\"name\":";
            writeJsonString(std::cout, symbol.name);
            std::cout << ",\"occurrences\":[";
            for (std::size_t j = 0; j < symbol.occurrences.size(); ++j) {
                if (j != 0) {
                    std::cout << ',';
                }
                std::cout << "{\"line\":" << symbol.occurrences[j].line
                          << ",\"column\":" << symbol.occurrences[j].column
                          << '}';
            }
            std::cout << "]}";
        }
        std::cout << "],\"errors\":[";
        const std::vector<fayzul::LexicalError>& errors = lexer.errors();
        for (std::size_t i = 0; i < errors.size(); ++i) {
            if (i != 0) {
                std::cout << ',';
            }
            std::cout << "{\"line\":" << errors[i].line
                      << ",\"column\":" << errors[i].column
                      << ",\"message\":";
            writeJsonString(std::cout, errors[i].message);
            std::cout << '}';
        }
        std::cout << "]}\n";
    } catch (const std::runtime_error& error) {
        std::cerr << error.what() << '\n';
        return 1;
    }

    return 0;
}

}

int main(int argc, char** argv) {
    if (argc == 2 && std::string(argv[1]) == "--json") {
        return runJsonMode();
    }

    if (argc != 2) {
        std::cerr << "Usage: fayzul-lexer.exe <file.fz>\n";
        return 1;
    }

    std::ifstream input(argv[1], std::ios::in | std::ios::binary);
    if (!input) {
        std::cerr << "[Lexer Error] Could not open file: " << argv[1] << "\n";
        return 1;
    }

    std::string source((std::istreambuf_iterator<char>(input)),
                       std::istreambuf_iterator<char>());

    try {
        fayzul::Lexer lexer(source);
        std::vector<fayzul::Token> tokens = lexer.tokenize();
        for (const fayzul::Token& token : tokens) {
            std::cout << fayzul::tokenTypeName(token.type)
                      << " \"" << token.lexeme << "\" "
                      << token.line << ":" << token.column << "\n";
        }

        std::cout << "\nSymbol Table:\n";
        const std::vector<fayzul::SymbolEntry>& symbols = lexer.symbolTable();
        if (symbols.empty()) {
            std::cout << "(no identifiers)\n";
        } else {
            for (const fayzul::SymbolEntry& symbol : symbols) {
                std::cout << symbol.name << " ("
                          << symbol.occurrences.size() << " occurrence(s)): ";
                for (std::size_t i = 0; i < symbol.occurrences.size(); ++i) {
                    if (i != 0) {
                        std::cout << ", ";
                    }
                    std::cout << symbol.occurrences[i].line << ":"
                              << symbol.occurrences[i].column;
                }
                std::cout << "\n";
            }
        }

        std::cout << "\nError Table:\n";
        const std::vector<fayzul::LexicalError>& errors = lexer.errors();
        for (const fayzul::LexicalError& error : errors) {
            std::cout << error.line << ":" << error.column << " "
                      << error.message << "\n";
        }
        if (errors.empty()) {
            std::cout << "(no errors)\n";
        }
        return errors.empty() ? 0 : 1;
    } catch (const std::runtime_error& error) {
        std::cerr << error.what() << "\n";
        return 1;
    }

    return 0;
}
