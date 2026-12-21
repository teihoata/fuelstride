import Foundation

struct JSONUnkeyedContainer: UnkeyedDecodingContainer {
    let values: [JSONValue]
    let codingPath: [CodingKey]
    var currentIndex = 0

    var count: Int? { values.count }
    var isAtEnd: Bool { currentIndex >= values.count }

    mutating func decodeNil() throws -> Bool {
        guard !isAtEnd else {
            throw DecodingError.valueNotFound(
                JSONValue.self,
                DecodingError.Context(codingPath: codingPath, debugDescription: "No more array elements")
            )
        }
        if values[currentIndex] == .null {
            currentIndex += 1
            return true
        }
        return false
    }

    mutating func decode(_ type: Bool.Type) throws -> Bool {
        try decodeSingle(type)
    }

    mutating func decode(_ type: String.Type) throws -> String {
        try decodeSingle(type)
    }

    mutating func decode(_ type: Double.Type) throws -> Double {
        try decodeSingle(type)
    }

    mutating func decode(_ type: Float.Type) throws -> Float {
        try decodeSingle(type)
    }

    mutating func decode(_ type: Int.Type) throws -> Int {
        try decodeSingle(type)
    }

    mutating func decode(_ type: Int8.Type) throws -> Int8 {
        try decodeSingle(type)
    }

    mutating func decode(_ type: Int16.Type) throws -> Int16 {
        try decodeSingle(type)
    }

    mutating func decode(_ type: Int32.Type) throws -> Int32 {
        try decodeSingle(type)
    }

    mutating func decode(_ type: Int64.Type) throws -> Int64 {
        try decodeSingle(type)
    }

    mutating func decode(_ type: UInt.Type) throws -> UInt {
        try decodeSingle(type)
    }

    mutating func decode(_ type: UInt8.Type) throws -> UInt8 {
        try decodeSingle(type)
    }

    mutating func decode(_ type: UInt16.Type) throws -> UInt16 {
        try decodeSingle(type)
    }

    mutating func decode(_ type: UInt32.Type) throws -> UInt32 {
        try decodeSingle(type)
    }

    mutating func decode(_ type: UInt64.Type) throws -> UInt64 {
        try decodeSingle(type)
    }

    mutating func decode<T: Decodable>(_ type: T.Type) throws -> T {
        let value = try nextValue()
        if value == .null {
            throw DecodingError.valueNotFound(
                type,
                DecodingError.Context(codingPath: codingPath, debugDescription: "Array element is null")
            )
        }
        return try T(from: JSONValueDecoder(value: value, codingPath: codingPath))
    }

    mutating func nestedContainer<NestedKey: CodingKey>(
        keyedBy type: NestedKey.Type
    ) throws -> KeyedDecodingContainer<NestedKey> {
        let value = try nextValue()
        return try JSONValueDecoder(value: value, codingPath: codingPath).container(keyedBy: type)
    }

    mutating func nestedUnkeyedContainer() throws -> UnkeyedDecodingContainer {
        let value = try nextValue()
        return try JSONValueDecoder(value: value, codingPath: codingPath).unkeyedContainer()
    }

    mutating func superDecoder() throws -> Decoder {
        let value = try nextValue()
        return JSONValueDecoder(value: value, codingPath: codingPath)
    }

    private mutating func decodeSingle<T: Decodable>(_ type: T.Type) throws -> T {
        let value = try nextValue()
        return try JSONSingleValueContainer(value: value, codingPath: codingPath).decode(type)
    }

    private mutating func nextValue() throws -> JSONValue {
        guard !isAtEnd else {
            throw DecodingError.valueNotFound(
                JSONValue.self,
                DecodingError.Context(codingPath: codingPath, debugDescription: "No more array elements")
            )
        }
        let value = values[currentIndex]
        currentIndex += 1
        return value
    }
}
