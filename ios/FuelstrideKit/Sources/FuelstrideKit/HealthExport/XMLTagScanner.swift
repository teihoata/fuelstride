import Foundation

/// A small streaming reader for the tags of an Apple Health export.
///
/// The export carries all its data in attributes, so only tags are reported; text is skipped.
/// Foundation's `XMLParser` is not used because some iOS releases wrote a `DOCTYPE` that is not
/// valid XML, which makes a strict parser reject the whole file. Here the `DOCTYPE` is skipped
/// unread, along with comments, processing instructions and CDATA. Memory use is one tag.
struct XMLTagScanner {
    struct Tag {
        /// The bytes between `<` and `>`, without the slash of a closing or empty tag.
        let body: [UInt8]
        let isClosing: Bool
        let isSelfClosing: Bool
    }

    static let maxTagBytes = 4 * 1024 * 1024

    private enum State {
        case text
        case opening
        case tag(quote: UInt8)
        case comment(dashes: Int)
        case cdata(brackets: Int)
        case instruction(question: Bool)
        case doctype(depth: Int, quote: UInt8, comment: Bool)
    }

    private var state = State.text
    private var buffer: [UInt8] = []

    mutating func feed(_ bytes: UnsafeBufferPointer<UInt8>, onTag: (Tag) throws -> Void) throws {
        var index = 0
        while index < bytes.count {
            if case .text = state {
                while index < bytes.count, bytes[index] != UInt8(ascii: "<") { index += 1 }
                if index == bytes.count { return }
                state = .opening
                buffer.removeAll(keepingCapacity: true)
                index += 1
                continue
            }
            let byte = bytes[index]
            index += 1
            try step(byte, onTag: onTag)
        }
    }

    private mutating func step(_ byte: UInt8, onTag: (Tag) throws -> Void) throws {
        switch state {
        case .opening:
            try open(byte, onTag: onTag)
        case .tag(let quote):
            try tag(byte, quote: quote, onTag: onTag)
        case .comment, .cdata, .instruction, .doctype:
            skip(byte)
        case .text:
            break
        }
    }

    /// Passes over markup that carries no data.
    private mutating func skip(_ byte: UInt8) {
        switch state {
        case .comment(let dashes):
            skipToEnd(byte, seen: dashes, filler: "-") { .comment(dashes: $0) }
        case .cdata(let brackets):
            skipToEnd(byte, seen: brackets, filler: "]") { .cdata(brackets: $0) }
        case .instruction(let question):
            instruction(byte, question: question)
        case .doctype(let depth, let quote, let comment):
            doctype(byte, depth: depth, quote: quote, comment: comment)
        case .text, .opening, .tag:
            break
        }
    }

    private mutating func instruction(_ byte: UInt8, question: Bool) {
        state = question && byte == UInt8(ascii: ">")
            ? .text
            : .instruction(question: byte == UInt8(ascii: "?"))
    }

    /// Comments end `-->` and CDATA ends `]]>`: a `>` after at least two of the filler.
    private mutating func skipToEnd(_ byte: UInt8, seen: Int, filler: UnicodeScalar, next: (Int) -> State) {
        if byte == UInt8(ascii: ">"), seen >= 2 {
            state = .text
        } else {
            state = next(byte == UInt8(ascii: filler) ? seen + 1 : 0)
        }
    }

    /// Decides what kind of markup follows a `<`.
    private mutating func open(_ byte: UInt8, onTag: (Tag) throws -> Void) throws {
        if buffer.isEmpty, byte == UInt8(ascii: "?") {
            state = .instruction(question: false)
            return
        }
        guard buffer.first ?? byte == UInt8(ascii: "!") else {
            state = .tag(quote: 0)
            try tag(byte, quote: 0, onTag: onTag)
            return
        }
        buffer.append(byte)
        if buffer == Array("!--".utf8) {
            state = .comment(dashes: 0)
        } else if buffer == Array("![CDATA[".utf8) {
            state = .cdata(brackets: 0)
        } else if !Array("!--".utf8).starts(with: buffer), !Array("![CDATA[".utf8).starts(with: buffer) {
            state = .doctype(depth: byte == UInt8(ascii: "[") ? 1 : 0, quote: 0, comment: false)
            buffer.removeAll(keepingCapacity: true)
        }
    }

    private mutating func tag(_ byte: UInt8, quote: UInt8, onTag: (Tag) throws -> Void) throws {
        if quote != 0 {
            if byte == quote { state = .tag(quote: 0) }
        } else if byte == UInt8(ascii: "\"") || byte == UInt8(ascii: "'") {
            state = .tag(quote: byte)
        } else if byte == UInt8(ascii: ">") {
            state = .text
            try emit(onTag)
            return
        }
        guard buffer.count < Self.maxTagBytes else { throw HealthExportError.damaged }
        buffer.append(byte)
    }

    /// Reports the tag in the buffer, without its closing or empty-tag slash.
    private mutating func emit(_ onTag: (Tag) throws -> Void) throws {
        let isClosing = buffer.first == UInt8(ascii: "/")
        let isSelfClosing = buffer.last == UInt8(ascii: "/") && !isClosing
        if isClosing { buffer.removeFirst() }
        if isSelfClosing { buffer.removeLast() }
        try onTag(Tag(body: buffer, isClosing: isClosing, isSelfClosing: isSelfClosing))
    }

    /// Skips the `DOCTYPE` and its internal subset: a `>` ends it only outside brackets, quotes
    /// and comments. Exports contain comments with apostrophes and `>` inside the subset.
    private mutating func doctype(_ byte: UInt8, depth: Int, quote: UInt8, comment: Bool) {
        var depth = depth
        var quote = quote
        var comment = comment
        if comment {
            // Only the last three bytes matter: the comment ends `-->`.
            remember(byte, keeping: 3)
            comment = !buffer.elementsEqual("-->".utf8)
        } else if quote != 0 {
            if byte == quote { quote = 0 }
        } else {
            remember(byte, keeping: 4)
            comment = buffer.elementsEqual("<!--".utf8)
            if comment { buffer.removeAll(keepingCapacity: true) }
            if byte == UInt8(ascii: "\"") || byte == UInt8(ascii: "'") { quote = byte }
            if byte == UInt8(ascii: "[") { depth += 1 }
            if byte == UInt8(ascii: "]") { depth -= 1 }
            if byte == UInt8(ascii: ">"), depth <= 0 {
                state = .text
                return
            }
        }
        state = .doctype(depth: depth, quote: quote, comment: comment)
    }

    private mutating func remember(_ byte: UInt8, keeping count: Int) {
        buffer.append(byte)
        if buffer.count > count { buffer.removeFirst(buffer.count - count) }
    }
}

extension XMLTagScanner.Tag {
    var name: String {
        String(bytes: body.prefix { !Self.isSpace($0) }, encoding: .utf8) ?? ""
    }

    /// The tag's attributes with entities decoded. A repeated attribute keeps the last value.
    func attributes() -> [String: String] {
        var result: [String: String] = [:]
        var index = 0
        while index < body.count, !Self.isSpace(body[index]) { index += 1 }
        while index < body.count {
            while index < body.count, Self.isSpace(body[index]) { index += 1 }
            let nameStart = index
            while index < body.count, body[index] != UInt8(ascii: "="), !Self.isSpace(body[index]) { index += 1 }
            let name = body[nameStart..<index]
            while index < body.count, body[index] == UInt8(ascii: "=") || Self.isSpace(body[index]) { index += 1 }
            guard index < body.count, body[index] == UInt8(ascii: "\"") || body[index] == UInt8(ascii: "'")
            else { break }
            let quote = body[index]
            index += 1
            let valueStart = index
            while index < body.count, body[index] != quote { index += 1 }
            result[String(bytes: name, encoding: .utf8) ?? ""] = Self.decode(body[valueStart..<index])
            index += 1
        }
        return result
    }

    private static func isSpace(_ byte: UInt8) -> Bool {
        byte == 0x20 || byte == 0x0a || byte == 0x0d || byte == 0x09
    }

    private static func decode(_ bytes: ArraySlice<UInt8>) -> String {
        let text = String(bytes: bytes, encoding: .utf8) ?? ""
        guard text.utf8.contains(UInt8(ascii: "&")) else { return text }
        var result = ""
        var rest = Substring(text)
        while let ampersand = rest.firstIndex(of: "&") {
            result += rest[..<ampersand]
            rest = rest[ampersand...]
            guard let semicolon = rest.prefix(12).firstIndex(of: ";"),
                  let character = character(for: rest[rest.index(after: ampersand)..<semicolon])
            else {
                result += "&"
                rest = rest.dropFirst()
                continue
            }
            result.append(character)
            rest = rest[rest.index(after: semicolon)...]
        }
        return result + rest
    }

    private static func character(for entity: Substring) -> Character? {
        switch entity {
        case "amp": return "&"
        case "lt": return "<"
        case "gt": return ">"
        case "quot": return "\""
        case "apos": return "'"
        default:
            guard entity.hasPrefix("#") else { return nil }
            let digits = entity.dropFirst()
            let value = digits.hasPrefix("x") ? UInt32(digits.dropFirst(), radix: 16) : UInt32(digits)
            return value.flatMap(Unicode.Scalar.init).map(Character.init)
        }
    }
}
