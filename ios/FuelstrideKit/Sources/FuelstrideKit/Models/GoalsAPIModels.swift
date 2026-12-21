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

    public init(
        kind: GoalKind? = nil,
        title: String? = nil,
        sport: Sport? = nil,
        targetDate: String? = nil,
        targetValue: Double? = nil,
        availability: GoalAvailability? = nil,
        constraints: [String]? = nil,
        status: GoalStatus? = nil
    ) {
        self.kind = kind
        self.title = title
        self.sport = sport
        self.targetDate = targetDate
        self.targetValue = targetValue
        self.availability = availability
        self.constraints = constraints
        self.status = status
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case kind, title, sport, targetDate, targetValue, availability, constraints, status
    }
}
