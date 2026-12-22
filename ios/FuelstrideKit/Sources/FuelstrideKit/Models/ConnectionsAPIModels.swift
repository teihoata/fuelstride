import Foundation

public struct Connection: Codable, Equatable, Sendable {
    public let provider: SourceId
    public let status: ConnectionStatus
    public let available: Bool
    public let attribution: String?
    public let policyNote: String?
    public let connectedAt: String?
    public let lastSyncedAt: String?

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case provider, status, available, attribution, policyNote, connectedAt, lastSyncedAt
    }

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        provider = try container.decode(SourceId.self, forKey: .provider)
        status = try container.decode(ConnectionStatus.self, forKey: .status)
        available = try container.decode(Bool.self, forKey: .available)
        if try container.decodeNil(forKey: .attribution) {
            attribution = nil
        } else {
            attribution = try container.decode(String.self, forKey: .attribution)
        }
        if try container.decodeNil(forKey: .policyNote) {
            policyNote = nil
        } else {
            policyNote = try container.decode(String.self, forKey: .policyNote)
        }
        connectedAt = try container.decodeIfPresent(String.self, forKey: .connectedAt)
        lastSyncedAt = try container.decodeIfPresent(String.self, forKey: .lastSyncedAt)
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(provider, forKey: .provider)
        try container.encode(status, forKey: .status)
        try container.encode(available, forKey: .available)
        if let attribution {
            try container.encode(attribution, forKey: .attribution)
        } else {
            try container.encodeNil(forKey: .attribution)
        }
        if let policyNote {
            try container.encode(policyNote, forKey: .policyNote)
        } else {
            try container.encodeNil(forKey: .policyNote)
        }
        try container.encodeIfPresent(connectedAt, forKey: .connectedAt)
        try container.encodeIfPresent(lastSyncedAt, forKey: .lastSyncedAt)
    }
}

public struct ConnectionStartResponse: Codable, Equatable, Sendable {
    public let authorizationUrl: String
    public let state: String

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case authorizationUrl, state
    }
}
