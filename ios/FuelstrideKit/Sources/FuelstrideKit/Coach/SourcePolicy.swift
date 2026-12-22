import Foundation

/// One source's rules for AI use, mirroring `packages/core/src/policy/sources.ts` and
/// `docs/ARCHITECTURE.md` §5. The apps apply the same filter the server applies so a source
/// whose policy forbids AI use never reaches a model, on-device or not.
public struct SourcePolicy: Equatable, Sendable {
    public enum AiUse: String, Equatable, Sendable {
        case allowed
        case consentRequired = "consent_required"
        case forbidden
    }

    public enum Availability: String, Equatable, Sendable {
        case on
        case operatorOptIn = "operator_opt_in"
    }

    public let aiUse: AiUse
    public let externalAgents: Bool
    public let maxRetentionDays: Int?
    public let attribution: String?
    public let availability: Availability

    public init(
        aiUse: AiUse,
        externalAgents: Bool,
        maxRetentionDays: Int?,
        attribution: String?,
        availability: Availability
    ) {
        self.aiUse = aiUse
        self.externalAgents = externalAgents
        self.maxRetentionDays = maxRetentionDays
        self.attribution = attribution
        self.availability = availability
    }
}

/// The one source-policy table for the Kit, with the same values as the server's.
public enum SourcePolicies {
    public static func policy(for source: SourceId) -> SourcePolicy {
        switch source {
        case .appleHealth, .healthConnect, .fileImport, .manual:
            return consentPolicy(availability: .on)
        case .oura, .whoop, .polar, .withings:
            return consentPolicy(availability: .on)
        case .googleHealth:
            return consentPolicy(availability: .operatorOptIn)
        case .garmin:
            return SourcePolicy(
                aiUse: .consentRequired,
                externalAgents: false,
                maxRetentionDays: nil,
                attribution: "Garmin",
                availability: .operatorOptIn
            )
        case .strava:
            return SourcePolicy(
                aiUse: .forbidden,
                externalAgents: false,
                maxRetentionDays: 7,
                attribution: nil,
                availability: .operatorOptIn
            )
        }
    }

    /// Whether data from `source` may be sent to an AI model for this consent. A forbidden source
    /// never qualifies, even if it was somehow listed in `aiSources`.
    public static func canUseForAi(source: SourceId, consent: Consent) -> Bool {
        canUseForAi(source: source, aiProcessing: consent.aiProcessing, aiSources: consent.aiSources)
    }

    public static func canUseForAi(
        source: SourceId,
        aiProcessing: Bool,
        aiSources: [SourceId]
    ) -> Bool {
        let policy = policy(for: source)
        if policy.aiUse == .forbidden || !aiProcessing { return false }
        return aiSources.contains(source)
    }

    public static func canServeExternalAgents(source: SourceId) -> Bool {
        policy(for: source).externalAgents
    }

    private static func consentPolicy(availability: SourcePolicy.Availability) -> SourcePolicy {
        SourcePolicy(
            aiUse: .consentRequired,
            externalAgents: true,
            maxRetentionDays: nil,
            attribution: nil,
            availability: availability
        )
    }
}
