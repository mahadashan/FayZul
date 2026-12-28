#ifndef FAYZUL_LEXER_FROM_SCRATCH_JSON_H
#define FAYZUL_LEXER_FROM_SCRATCH_JSON_H

#include <ostream>
#include <string>

namespace fayzul {

inline void writeJsonString(std::ostream& output, const std::string& value) {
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

// Writes [a,b,c], calling `write` for each item.
template <typename List, typename Write>
void writeJsonList(std::ostream& output, const List& list, Write write) {
    output << '[';
    bool isFirst = true;
    for (const auto& item : list) {
        if (!isFirst) {
            output << ',';
        }
        isFirst = false;
        write(item);
    }
    output << ']';
}

} // namespace fayzul

#endif
