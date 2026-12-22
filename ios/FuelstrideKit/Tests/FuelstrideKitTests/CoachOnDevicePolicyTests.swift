import Foundation
import Testing
@testable import FuelstrideKit

@Suite struct SourcePolicyTests {
    @Test func everySourceMatchesTheServerPolicyTable() {
        for source in SourceId.allCases {
            let policy = SourcePolicies.policy(for: source)
            #expect(policy.aiUse != .allowed)
        }
        #expect(SourcePolicies.policy(for: .strava).aiUse == .forbidden)
        #expect(SourcePolicies.policy(for: .strava).externalAgents == false)
        #expect(SourcePolicies.policy(for: .strava).maxRetentionDays == 7)
        #expect(SourcePolicies.policy(for: .garmin).attribution == "Garmin")
        #expect(SourcePolicies.policy(for: .garmin).externalAgents == false)
        #expect(SourcePolicies.policy(for: .googleHealth).availability == .operatorOptIn)
        #expect(SourcePolicies.policy(for: .appleHealth).availability == .on)
        #expect(SourcePolicies.policy(for: .manual).externalAgents)
    }

    @Test func aiUseRequiresProcessingConsentAndTheSource() throws {
        let consent = try makeCoachConsent(aiProcessing: true, sources: [.appleHealth, .oura])
        #expect(SourcePolicies.canUseForAi(source: .appleHealth, consent: consent))
        #expect(SourcePolicies.canUseForAi(source: .oura, consent: consent))
        #expect(!SourcePolicies.canUseForAi(source: .whoop, consent: consent))
    }

    @Test func stravaNeverQualifiesEvenWhenListed() throws {
        let consent = try makeCoachConsent(aiProcessing: true, sources: [.appleHealth, .strava])
        #expect(!SourcePolicies.canUseForAi(source: .strava, consent: consent))
        #expect(SourcePolicies.policy(for: .strava).aiUse == .forbidden)
    }

    @Test func consentOffBlocksEverySource() throws {
        let consent = try makeCoachConsent(aiProcessing: false, sources: [.appleHealth])
        for source in SourceId.allCases {
            #expect(!SourcePolicies.canUseForAi(source: source, consent: consent))
        }
    }
}

@Suite struct CoachEngineResolverTests {
    private func settings(source: AiKeySource, provider: AiProvider? = .gemini) -> AiSettingsResponse {
        AiSettingsResponse(
            provider: provider,
            keySet: source != .none,
            keyHint: source == .personal ? "WXYZ" : nil,
            source: source,
            updatedAt: "2026-12-21T00:00:00Z"
        )
    }

    @Test(arguments: OnDeviceCoachAvailability.allCases)
    func everySourceAvailabilityAndConsentCombination(availability: OnDeviceCoachAvailability) throws {
        let onConsent = try makeCoachConsent(aiProcessing: true, sources: [.appleHealth])
        let offConsent = try makeCoachConsent(aiProcessing: false, sources: [.appleHealth])

        #expect(
            CoachEngineResolver.decide(
                consent: onConsent,
                aiSettings: settings(source: .personal),
                availability: availability
            ) == .server(provider: .gemini)
        )
        #expect(
            CoachEngineResolver.decide(
                consent: onConsent,
                aiSettings: settings(source: .operatorKey),
                availability: availability
            ) == .server(provider: .gemini)
        )
        let noneExpected: CoachEngineDecision = availability == .available
            ? .onDevice
            : .connectAI(availability: availability)
        #expect(
            CoachEngineResolver.decide(
                consent: onConsent,
                aiSettings: settings(source: .none),
                availability: availability
            ) == noneExpected
        )
        #expect(
            CoachEngineResolver.decide(
                consent: onConsent,
                aiSettings: nil,
                availability: availability
            ) == noneExpected
        )
        #expect(
            CoachEngineResolver.decide(
                consent: offConsent,
                aiSettings: settings(source: .personal),
                availability: availability
            ) == .needsConsent
        )
        #expect(
            CoachEngineResolver.decide(
                consent: offConsent,
                aiSettings: nil,
                availability: .available
            ) == .needsConsent
        )
        #expect(
            CoachEngineResolver.decide(
                consent: nil,
                aiSettings: nil,
                availability: .available
            ) == .needsConsent
        )
    }

    @Test func engineEyebrowNamesTheProviderOrThePhone() {
        #expect(CoachEngineResolver.engineEyebrow(provider: .gemini) == "Gemini")
        #expect(CoachEngineResolver.engineEyebrow(provider: .anthropic) == "Claude")
        #expect(OnDeviceCoachCopy.eyebrow == "On this iPhone")
    }

    @Test func unavailableCopyExplainsWhereToSwitchItOn() {
        #expect(OnDeviceCoachCopy.unavailableTitle(.appleIntelligenceOff) == "Turn on Apple Intelligence")
        let message = OnDeviceCoachCopy.unavailableMessage(.appleIntelligenceOff)
        #expect(message.contains("Settings › Apple Intelligence & Siri"))
        #expect(OnDeviceCoachCopy.unavailableTitle(.modelNotReady) == "Coach is getting ready")
        #expect(OnDeviceCoachCopy.unavailableMessage(.deviceNotEligible).contains("Connect"))
        #expect(OnDeviceCoachCopy.detail.contains("cannot change"))
    }
}
