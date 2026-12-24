import Foundation

public struct GoalCreateBody: Codable, Equatable, Sendable {
    public let kind: GoalKind
    public let title: String
    public let sport: Sport?
    public let targetDate: String?
    public let targetValue: Double?
    public let availability: GoalAvailability
    public let constraints: [String]

    public init(
        kind: GoalKind,
        title: String,
        sport: Sport? = nil,
        targetDate: String? = nil,
        targetValue: Double? = nil,
        availability: GoalAvailability,
        constraints: [String]
    ) {
        self.kind = kind
        self.title = title
        self.sport = sport
        self.targetDate = targetDate
        self.targetValue = targetValue
        self.availability = availability
        self.constraints = constraints
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case kind, title, sport, targetDate, targetValue, availability, constraints
    }
}

public struct GoalUpdateBody: Codable, Equatable, Sendable {
    public let kind: GoalKind?
    public let title: String?
    public let sport: Sport?
    public let targetDate: String?
    public let targetValue: Double?
    public let availability: GoalAvailability?
    public let constraints: [String]?
    public let status: GoalStatus?
    public let clear: [GoalClearableField]?

    public init(
        kind: GoalKind? = nil,
        title: String? = nil,
        sport: Sport? = nil,
        targetDate: String? = nil,
        targetValue: Double? = nil,
        availability: GoalAvailability? = nil,
        constraints: [String]? = nil,
        status: GoalStatus? = nil,
        clear: [GoalClearableField]? = nil
    ) {
        self.kind = kind
        self.title = title
        self.sport = sport
        self.targetDate = targetDate
        self.targetValue = targetValue
        self.availability = availability
        self.constraints = constraints
        self.status = status
        self.clear = clear
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case kind, title, sport, targetDate, targetValue, availability, constraints, status, clear
    }
}

/// The optional values of a goal that an update can remove.
public enum GoalClearableField: String, Codable, CaseIterable, Sendable {
    case sport, targetDate, targetValue
}

/// The goal targets, meal plans and the coach work from; nil when no goal is active.
public struct GoalCurrentResponse: Codable, Equatable, Sendable {
    public let goal: Goal?

    public init(goal: Goal?) {
        self.goal = goal
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case goal
    }

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        if try container.decodeNil(forKey: .goal) {
            goal = nil
        } else {
            goal = try container.decode(Goal.self, forKey: .goal)
        }
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        if let goal {
            try container.encode(goal, forKey: .goal)
        } else {
            try container.encodeNil(forKey: .goal)
        }
    }
}
