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

    private enum CodingKeys: String, CodingKey {
        case type, delta, tool, status, summary, proposal, messageId, error
    }

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        let type = try container.decode(String.self, forKey: .type)
        let keys = Set(container.allKeys)
        switch type {
        case "text_delta":
            try Self.rejectExtraKeys(keys, allowed: [.type, .delta], path: decoder.codingPath)
            self = .textDelta(delta: try container.decode(String.self, forKey: .delta))
        case "tool_activity":
            let allowed: Set<CodingKeys> = [.type, .tool, .status, .summary]
            try Self.rejectExtraKeys(keys, allowed: allowed, path: decoder.codingPath)
            self = .toolActivity(
                tool: try container.decode(String.self, forKey: .tool),
                status: try container.decode(ToolActivityStatus.self, forKey: .status),
                summary: try container.decodeIfPresent(String.self, forKey: .summary)
            )
        case "proposal":
            try Self.rejectExtraKeys(keys, allowed: [.type, .proposal], path: decoder.codingPath)
            self = .proposal(try container.decode(Proposal.self, forKey: .proposal))
        case "done":
            try Self.rejectExtraKeys(keys, allowed: [.type, .messageId], path: decoder.codingPath)
            self = .done(messageId: try container.decode(String.self, forKey: .messageId))
        case "error":
            try Self.rejectExtraKeys(keys, allowed: [.type, .error], path: decoder.codingPath)
            self = .error(try container.decode(APIErrorDetail.self, forKey: .error))
        default:
            throw DecodingError.dataCorruptedError(
                forKey: .type,
                in: container,
                debugDescription: "Unknown coach event type '\(type)'"
            )
        }
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        switch self {
        case .textDelta(let delta):
            try container.encode("text_delta", forKey: .type)
            try container.encode(delta, forKey: .delta)
        case .toolActivity(let tool, let status, let summary):
            try container.encode("tool_activity", forKey: .type)
            try container.encode(tool, forKey: .tool)
            try container.encode(status, forKey: .status)
            try container.encodeIfPresent(summary, forKey: .summary)
        case .proposal(let proposal):
            try container.encode("proposal", forKey: .type)
            try container.encode(proposal, forKey: .proposal)
        case .done(let messageId):
            try container.encode("done", forKey: .type)
            try container.encode(messageId, forKey: .messageId)
        case .error(let error):
            try container.encode("error", forKey: .type)
            try container.encode(error, forKey: .error)
        }
    }

    private static func rejectExtraKeys(
        _ keys: Set<CodingKeys>,
        allowed: Set<CodingKeys>,
        path: [CodingKey]
    ) throws {
        if let first = keys.subtracting(allowed).sorted(by: { $0.stringValue < $1.stringValue }).first {
            throw DecodingError.dataCorrupted(
                DecodingError.Context(
                    codingPath: path + [first],
                    debugDescription: "Unexpected field '\(first.stringValue)'"
                )
            )
        }
    }
}

public typealias CoachStreamEvents = [CoachStreamEvent]
