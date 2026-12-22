import Foundation

public struct AiSettingsResponse: Codable, Equatable, Sendable {
    public let provider: AiProvider?
    public let keySet: Bool
    public let keyHint: String?
    public let source: AiKeySource
    public let updatedAt: String?

    public init(
        provider: AiProvider?,
        keySet: Bool,
        keyHint: String?,
        source: AiKeySource,
        updatedAt: String?
    ) {
        self.provider = provider
        self.keySet = keySet
        self.keyHint = keyHint
        self.source = source
        self.updatedAt = updatedAt
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case provider, keySet, keyHint, source, updatedAt
    }

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        if try container.decodeNil(forKey: .provider) {
            provider = nil
        } else {
            provider = try container.decode(AiProvider.self, forKey: .provider)
        }
        keySet = try container.decode(Bool.self, forKey: .keySet)
        if try container.decodeNil(forKey: .keyHint) {
            keyHint = nil
        } else {
            keyHint = try container.decode(String.self, forKey: .keyHint)
        }
        source = try container.decode(AiKeySource.self, forKey: .source)
        if try container.decodeNil(forKey: .updatedAt) {
            updatedAt = nil
        } else {
            updatedAt = try container.decode(String.self, forKey: .updatedAt)
        }
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        if let provider {
            try container.encode(provider, forKey: .provider)
        } else {
            try container.encodeNil(forKey: .provider)
        }
        try container.encode(keySet, forKey: .keySet)
        if let keyHint {
            try container.encode(keyHint, forKey: .keyHint)
        } else {
            try container.encodeNil(forKey: .keyHint)
        }
        try container.encode(source, forKey: .source)
        if let updatedAt {
            try container.encode(updatedAt, forKey: .updatedAt)
        } else {
            try container.encodeNil(forKey: .updatedAt)
        }
    }
}

public struct UpdateAiSettingsBody: Codable, Equatable, Sendable {
    public let provider: AiProvider
    public let apiKey: String

    public init(provider: AiProvider, apiKey: String) {
        self.provider = provider
        self.apiKey = apiKey
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case provider, apiKey
    }
}
