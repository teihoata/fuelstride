import Foundation

public struct CoachThread: Codable, Equatable, Sendable {
    public let id: String
    public let userId: String
    public let title: String
    public let createdAt: String
    public let updatedAt: String

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case id, userId, title, createdAt, updatedAt
    }
}

public struct CoachMessage: Codable, Equatable, Sendable {
    public let id: String
    public let threadId: String
    public let role: CoachMessageRole
    public let content: String
    public let createdAt: String

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case id, threadId, role, content, createdAt
    }
}

public struct CoachThreadDetail: Codable, Equatable, Sendable {
    public let id: String
    public let userId: String
    public let title: String
    public let createdAt: String
    public let updatedAt: String
    public let messages: [CoachMessage]

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case id, userId, title, createdAt, updatedAt, messages
    }
}

public struct CoachThreadCreateBody: Codable, Equatable, Sendable {
    public let title: String?

    public init(title: String? = nil) {
        self.title = title
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case title
    }
}

public struct SendCoachMessageBody: Codable, Equatable, Sendable {
    public let content: String

    public init(content: String) {
        self.content = content
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case content
    }
}

public struct RejectProposalBody: Codable, Equatable, Sendable {
    public let reason: String?

    public init(reason: String? = nil) {
        self.reason = reason
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case reason
    }
}

/// One Server-Sent Event payload on the coach stream.
public enum CoachStreamEvent: Codable, Equatable, Sendable {
    case textDelta(delta: String)
    case toolActivity(tool: String, status: ToolActivityStatus, summary: String?)
    case proposal(Proposal)
    case done(messageId: String)
    case error(APIErrorDetail)

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: DynamicCodingKey.self)
        let type = try container.decode(String.self, forKey: DynamicCodingKey("type"))
        let keys = Set(container.allKeys.map(\.stringValue))
        switch type {
        case "text_delta":
            try Self.rejectExtraKeys(keys, allowed: ["type", "delta"], path: decoder.codingPath)
            let delta = try container.decode(String.self, forKey: DynamicCodingKey("delta"))
            self = .textDelta(delta: delta)
        case "tool_activity":
            try Self.rejectExtraKeys(
                keys,
                allowed: ["type", "tool", "status", "summary"],
                path: decoder.codingPath
            )
            let tool = try container.decode(String.self, forKey: DynamicCodingKey("tool"))
            let status = try container.decode(
                ToolActivityStatus.self,
                forKey: DynamicCodingKey("status")
            )
            let summary = try container.decodeIfPresent(String.self, forKey: DynamicCodingKey("summary"))
            self = .toolActivity(tool: tool, status: status, summary: summary)
        case "proposal":
            try Self.rejectExtraKeys(keys, allowed: ["type", "proposal"], path: decoder.codingPath)
            let proposal = try container.decode(Proposal.self, forKey: DynamicCodingKey("proposal"))
            self = .proposal(proposal)
        case "done":
            try Self.rejectExtraKeys(keys, allowed: ["type", "messageId"], path: decoder.codingPath)
            let messageId = try container.decode(String.self, forKey: DynamicCodingKey("messageId"))
            self = .done(messageId: messageId)
        case "error":
            try Self.rejectExtraKeys(keys, allowed: ["type", "error"], path: decoder.codingPath)
            let error = try container.decode(APIErrorDetail.self, forKey: DynamicCodingKey("error"))
            self = .error(error)
        default:
            throw DecodingError.dataCorrupted(
                DecodingError.Context(
                    codingPath: decoder.codingPath,
                    debugDescription: "Unknown coach event type '\(type)'"
                )
            )
        }
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: DynamicCodingKey.self)
        switch self {
        case .textDelta(let delta):
            try container.encode("text_delta", forKey: DynamicCodingKey("type"))
            try container.encode(delta, forKey: DynamicCodingKey("delta"))
        case .toolActivity(let tool, let status, let summary):
            try container.encode("tool_activity", forKey: DynamicCodingKey("type"))
            try container.encode(tool, forKey: DynamicCodingKey("tool"))
            try container.encode(status, forKey: DynamicCodingKey("status"))
            try container.encodeIfPresent(summary, forKey: DynamicCodingKey("summary"))
        case .proposal(let proposal):
            try container.encode("proposal", forKey: DynamicCodingKey("type"))
            try container.encode(proposal, forKey: DynamicCodingKey("proposal"))
        case .done(let messageId):
            try container.encode("done", forKey: DynamicCodingKey("type"))
            try container.encode(messageId, forKey: DynamicCodingKey("messageId"))
        case .error(let error):
            try container.encode("error", forKey: DynamicCodingKey("type"))
            try container.encode(error, forKey: DynamicCodingKey("error"))
        }
    }

    private static func rejectExtraKeys(_ keys: Set<String>, allowed: Set<String>, path: [CodingKey]) throws {
        if let extra = keys.subtracting(allowed).sorted().first {
            throw DecodingError.dataCorrupted(
                DecodingError.Context(
                    codingPath: path,
                    debugDescription: "Unexpected field '\(extra)'"
                )
            )
        }
    }
}

public typealias CoachStreamEvents = [CoachStreamEvent]
