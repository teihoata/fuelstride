import Foundation

/// Coding key that accepts any field name, used by loose JSON objects.
public struct DynamicCodingKey: CodingKey, Sendable {
    public let stringValue: String
    public let intValue: Int?

    public init(_ name: String) {
        stringValue = name
        intValue = nil
    }

    public init?(stringValue: String) {
        self.init(stringValue)
    }

    public init?(intValue: Int) {
        stringValue = String(intValue)
        self.intValue = intValue
    }
}

public struct OkResponse: Codable, Equatable, Sendable {
    public let ok: Bool

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case ok
    }
}

public struct JobAcceptedResponse: Codable, Equatable, Sendable {
    public let jobId: String

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case jobId
    }
}

public struct Job: Codable, Equatable, Sendable {
    public let id: String
    public let kind: String
    public let status: JobStatus
    public let createdAt: String
    public let startedAt: String?
    public let finishedAt: String?
    public let error: APIErrorDetail?
    public let result: JSONValue?

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case id, kind, status, createdAt, startedAt, finishedAt, error, result
    }
}

public enum HealthStatus: String, Codable, CaseIterable, Sendable {
    case ok
}

public struct HealthResponse: Codable, Equatable, Sendable {
    public let status: HealthStatus

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case status
    }
}

public struct ReadyResponse: Codable, Equatable, Sendable {
    public let status: ReadyStatus

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case status
    }
}

/// Loose OpenAPI document; extra top-level keys are preserved.
public struct OpenApiDocument: Codable, Equatable, Sendable {
    public let openapi: String
    public let info: JSONValue
    public let paths: JSONValue
    public let extra: [String: JSONValue]

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: DynamicCodingKey.self)
        openapi = try container.decode(String.self, forKey: DynamicCodingKey("openapi"))
        info = try container.decode(JSONValue.self, forKey: DynamicCodingKey("info"))
        paths = try container.decode(JSONValue.self, forKey: DynamicCodingKey("paths"))
        var unknown: [String: JSONValue] = [:]
        let known: Set<String> = ["openapi", "info", "paths"]
        for key in container.allKeys where !known.contains(key.stringValue) {
            unknown[key.stringValue] = try container.decode(JSONValue.self, forKey: key)
        }
        extra = unknown
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: DynamicCodingKey.self)
        try container.encode(openapi, forKey: DynamicCodingKey("openapi"))
        try container.encode(info, forKey: DynamicCodingKey("info"))
        try container.encode(paths, forKey: DynamicCodingKey("paths"))
        for (name, value) in extra {
            try container.encode(value, forKey: DynamicCodingKey(name))
        }
    }
}

public struct Page<Element: Codable & Equatable & Sendable>: Codable, Equatable, Sendable {
    public let items: [Element]
    public let nextCursor: String?

    public init(items: [Element], nextCursor: String?) {
        self.items = items
        self.nextCursor = nextCursor
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case items, nextCursor
    }

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        items = try container.decode([Element].self, forKey: .items)
        if try container.decodeNil(forKey: .nextCursor) {
            nextCursor = nil
        } else {
            nextCursor = try container.decode(String.self, forKey: .nextCursor)
        }
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(items, forKey: .items)
        if let nextCursor {
            try container.encode(nextCursor, forKey: .nextCursor)
        } else {
            try container.encodeNil(forKey: .nextCursor)
        }
    }
}
