import Foundation

struct JSONValueDecoder: Decoder {
    let value: JSONValue
    let codingPath: [CodingKey]
    var userInfo: [CodingUserInfoKey: Any] { [:] }

    func container<Key: CodingKey>(keyedBy type: Key.Type) throws -> KeyedDecodingContainer<Key> {
        guard case .object(let dictionary) = value else {
            throw DecodingError.typeMismatch(
                [String: JSONValue].self,
                DecodingError.Context(
                    codingPath: codingPath,
                    debugDescription: "Expected a JSON object"
                )
            )
        }
        if let strict = Key.self as? any StrictCodingKey.Type {
            let allowed = strict.strictKeyNames
            if let unknown = dictionary.keys.sorted().first(where: { !allowed.contains($0) }) {
                let path: [CodingKey] = codingPath + [JSONCodingKey(stringValue: unknown)].compactMap { $0 }
                throw DecodingError.dataCorrupted(
                    DecodingError.Context(
                        codingPath: path,
                        debugDescription: "Unknown field '\(unknown)'"
                    )
                )
            }
        }
        return KeyedDecodingContainer(JSONKeyedContainer<Key>(dictionary: dictionary, codingPath: codingPath))
    }

    func unkeyedContainer() throws -> UnkeyedDecodingContainer {
        guard case .array(let array) = value else {
            throw DecodingError.typeMismatch(
                [JSONValue].self,
                DecodingError.Context(
                    codingPath: codingPath,
                    debugDescription: "Expected a JSON array"
                )
            )
        }
        return JSONUnkeyedContainer(values: array, codingPath: codingPath)
    }

    func singleValueContainer() throws -> SingleValueDecodingContainer {
        JSONSingleValueContainer(value: value, codingPath: codingPath)
    }
}

struct JSONSingleValueContainer: SingleValueDecodingContainer {
    let value: JSONValue
    let codingPath: [CodingKey]

    func decodeNil() -> Bool {
        value == .null
    }

    func decode(_ type: Bool.Type) throws -> Bool {
        guard case .bool(let result) = value else { throw mismatch(type) }
        return result
    }

    func decode(_ type: String.Type) throws -> String {
        guard case .string(let result) = value else { throw mismatch(type) }
        return result
    }

    func decode(_ type: Double.Type) throws -> Double {
        switch value {
        case .double(let result):
            return result
        case .int(let result):
            return Double(result)
        default:
            throw mismatch(type)
        }
    }

    func decode(_ type: Float.Type) throws -> Float {
        Float(try decode(Double.self))
    }

    func decode(_ type: Int.Type) throws -> Int {
        guard case .int(let result) = value else { throw mismatch(type) }
        return result
    }

    func decode(_ type: Int8.Type) throws -> Int8 {
        try narrow(Int8.self)
    }

    func decode(_ type: Int16.Type) throws -> Int16 {
        try narrow(Int16.self)
    }

    func decode(_ type: Int32.Type) throws -> Int32 {
        try narrow(Int32.self)
    }

    func decode(_ type: Int64.Type) throws -> Int64 {
        try narrow(Int64.self)
    }

    func decode(_ type: UInt.Type) throws -> UInt {
        try narrow(UInt.self)
    }

    func decode(_ type: UInt8.Type) throws -> UInt8 {
        try narrow(UInt8.self)
    }

    func decode(_ type: UInt16.Type) throws -> UInt16 {
        try narrow(UInt16.self)
    }

    func decode(_ type: UInt32.Type) throws -> UInt32 {
        try narrow(UInt32.self)
    }

    func decode(_ type: UInt64.Type) throws -> UInt64 {
        try narrow(UInt64.self)
    }

    func decode<T: Decodable>(_ type: T.Type) throws -> T {
        if value == .null {
            throw DecodingError.valueNotFound(
                type,
                DecodingError.Context(codingPath: codingPath, debugDescription: "Unexpected null value")
            )
        }
        return try T(from: JSONValueDecoder(value: value, codingPath: codingPath))
    }

    private func mismatch(_ type: Any.Type) -> DecodingError {
        DecodingError.typeMismatch(
            type,
            DecodingError.Context(codingPath: codingPath, debugDescription: "Unexpected JSON value \(value)")
        )
    }

    private func narrow<T: FixedWidthInteger>(_ type: T.Type) throws -> T {
        let integer = try decode(Int.self)
        guard let result = T(exactly: integer) else { throw mismatch(type) }
        return result
    }
}

