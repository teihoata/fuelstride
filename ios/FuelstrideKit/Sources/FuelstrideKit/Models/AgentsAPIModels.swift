import Foundation

public struct AccessToken: Codable, Equatable, Sendable {
    public let id: String
    public let name: String
    public let scopes: [AccessTokenScope]
    public let createdAt: String
    public let lastUsedAt: String?

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case id, name, scopes, createdAt, lastUsedAt
    }
}

public struct AccessTokenCreateBody: Codable, Equatable, Sendable {
    public let name: String
    public let scopes: [AccessTokenScope]

    public init(name: String, scopes: [AccessTokenScope]) {
        self.name = name
        self.scopes = scopes
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case name, scopes
    }
}

public struct AccessTokenCreateResponse: Codable, Equatable, Sendable {
    public let token: AccessToken
    public let secret: String

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case token, secret
    }
}

public enum McpRequestID: Codable, Equatable, Sendable {
    case string(String)
    case number(Int)

    public init(from decoder: Decoder) throws {
        let container = try decoder.singleValueContainer()
        if let value = try? container.decode(Int.self) {
            self = .number(value)
        } else if let value = try? container.decode(String.self) {
            self = .string(value)
        } else {
            throw DecodingError.dataCorrupted(
                DecodingError.Context(
                    codingPath: decoder.codingPath,
                    debugDescription: "MCP request id must be a string or number"
                )
            )
        }
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.singleValueContainer()
        switch self {
        case .string(let value):
            try container.encode(value)
        case .number(let value):
            try container.encode(value)
        }
    }
}

public enum McpResponseID: Codable, Equatable, Sendable {
    case string(String)
    case number(Int)
    case null

    public init(from decoder: Decoder) throws {
        let container = try decoder.singleValueContainer()
        if container.decodeNil() {
            self = .null
        } else if let value = try? container.decode(Int.self) {
            self = .number(value)
        } else if let value = try? container.decode(String.self) {
            self = .string(value)
        } else {
            throw DecodingError.dataCorrupted(
                DecodingError.Context(
                    codingPath: decoder.codingPath,
                    debugDescription: "MCP response id must be a string, number or null"
                )
            )
        }
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.singleValueContainer()
        switch self {
        case .string(let value):
            try container.encode(value)
        case .number(let value):
            try container.encode(value)
        case .null:
            try container.encodeNil()
        }
    }
}

/// Loose JSON-RPC request body; extra fields are preserved.
public struct McpRequestBody: Codable, Equatable, Sendable {
    public let jsonrpc: String
    public let id: McpRequestID?
    public let method: String
    public let params: JSONValue?
    public let extra: [String: JSONValue]

    public init(
        jsonrpc: String = "2.0",
        id: McpRequestID? = nil,
        method: String,
        params: JSONValue? = nil,
        extra: [String: JSONValue] = [:]
    ) {
        self.jsonrpc = jsonrpc
        self.id = id
        self.method = method
        self.params = params
        self.extra = extra
    }

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: DynamicCodingKey.self)
        jsonrpc = try container.decode(String.self, forKey: DynamicCodingKey("jsonrpc"))
        method = try container.decode(String.self, forKey: DynamicCodingKey("method"))
        id = try container.decodeIfPresent(McpRequestID.self, forKey: DynamicCodingKey("id"))
        params = try container.decodeIfPresent(JSONValue.self, forKey: DynamicCodingKey("params"))
        var unknown: [String: JSONValue] = [:]
        let known: Set<String> = ["jsonrpc", "id", "method", "params"]
        for key in container.allKeys where !known.contains(key.stringValue) {
            unknown[key.stringValue] = try container.decode(JSONValue.self, forKey: key)
        }
        extra = unknown
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: DynamicCodingKey.self)
        try container.encode(jsonrpc, forKey: DynamicCodingKey("jsonrpc"))
        try container.encodeIfPresent(id, forKey: DynamicCodingKey("id"))
        try container.encode(method, forKey: DynamicCodingKey("method"))
        try container.encodeIfPresent(params, forKey: DynamicCodingKey("params"))
        for (name, value) in extra {
            try container.encode(value, forKey: DynamicCodingKey(name))
        }
    }
}

public struct McpError: Codable, Equatable, Sendable {
    public let code: Int
    public let message: String
    public let data: JSONValue?

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case code, message, data
    }
}

/// Loose JSON-RPC response body; extra fields are preserved.
public struct McpResponse: Codable, Equatable, Sendable {
    public let jsonrpc: String
    public let id: McpResponseID
    public let result: JSONValue?
    public let error: McpError?
    public let extra: [String: JSONValue]

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: DynamicCodingKey.self)
        jsonrpc = try container.decode(String.self, forKey: DynamicCodingKey("jsonrpc"))
        id = try container.decode(McpResponseID.self, forKey: DynamicCodingKey("id"))
        result = try container.decodeIfPresent(JSONValue.self, forKey: DynamicCodingKey("result"))
        error = try container.decodeIfPresent(McpError.self, forKey: DynamicCodingKey("error"))
        var unknown: [String: JSONValue] = [:]
        let known: Set<String> = ["jsonrpc", "id", "result", "error"]
        for key in container.allKeys where !known.contains(key.stringValue) {
            unknown[key.stringValue] = try container.decode(JSONValue.self, forKey: key)
        }
        extra = unknown
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: DynamicCodingKey.self)
        try container.encode(jsonrpc, forKey: DynamicCodingKey("jsonrpc"))
        try container.encode(id, forKey: DynamicCodingKey("id"))
        try container.encodeIfPresent(result, forKey: DynamicCodingKey("result"))
        try container.encodeIfPresent(error, forKey: DynamicCodingKey("error"))
        for (name, value) in extra {
            try container.encode(value, forKey: DynamicCodingKey(name))
        }
    }
}
