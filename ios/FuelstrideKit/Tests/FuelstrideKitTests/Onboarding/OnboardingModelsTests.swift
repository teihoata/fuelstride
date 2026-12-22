import Foundation
import Testing
@testable import FuelstrideKit

@MainActor
@Suite struct OnboardingModelsTests {
    @Test func stepsHaveOrderNumbersAndProgress() {
        #expect(OnboardingStep.allCases.count == 9)
        #expect(OnboardingStep.numberedSteps.count == 8)
        #expect(OnboardingStep.welcome.number == nil)
        #expect(OnboardingStep.signIn.number == 1)
        #expect(OnboardingStep.firstPlan.number == 8)
        #expect(OnboardingStep.welcome.previous == nil)
        #expect(OnboardingStep.welcome.next == .signIn)
        #expect(OnboardingStep.signIn.previous == .welcome)
        #expect(OnboardingStep.aiConsent.next == .aiKey)
        #expect(OnboardingStep.aiKey.previous == .aiConsent)
        #expect(OnboardingStep.aiKey.next == .firstSync)
        #expect(OnboardingStep.firstPlan.next == nil)
        #expect(OnboardingStep.welcome.progress > 0)
        #expect(OnboardingStep.firstPlan.progress == 1)
        #expect(OnboardingStep.signIn.progress < OnboardingStep.firstPlan.progress)
    }

    @Test func datesRoundTripInPacificAuckland() throws {
        let calendar = OnboardingDates.calendar()
        #expect(OnboardingDates.currentYear(now: testNow(), calendar: calendar) == 2026)
        #expect(OnboardingDates.today(now: testNow(), calendar: calendar) == "2026-12-21")
        let localDate = "2027-04-18"
        let date = try #require(OnboardingDates.date(fromLocalDate: localDate, calendar: calendar))
        #expect(OnboardingDates.localDateString(from: date, calendar: calendar) == localDate)
        #expect(OnboardingDates.date(fromLocalDate: "2026-02-30", calendar: calendar) == nil)
        #expect(OnboardingDates.date(fromLocalDate: "2027-02-29", calendar: calendar) == nil)
        #expect(OnboardingDates.date(fromLocalDate: "2028-02-29", calendar: calendar) != nil)
        #expect(OnboardingDates.date(fromLocalDate: "not-a-date", calendar: calendar) == nil)
        #expect(OnboardingDates.date(fromLocalDate: "2026-1-1", calendar: calendar) == nil)
    }

    @Test func userDefaultsStoreRoundTripsAndIgnoresCorruptData() throws {
        let suite = "OnboardingModelsTests.\(UUID().uuidString)"
        let defaults = try #require(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let store = UserDefaultsOnboardingProgressStore(defaults: defaults, key: "test.progress")
        #expect(store.load() == nil)

        let progress = OnboardingProgress(
            currentStep: .connectSources,
            signInEmail: "alex.tane@example.test",
            signInCodeRequested: false,
            signedInEmail: "alex.tane@example.test",
            aboutYou: AboutYouDraft(birthYear: "1990", sex: .female, heightCm: "171", weightKg: "68"),
            goal: GoalDraft(kind: .event, title: "Half", sport: .run, usesTargetDate: true, targetDate: "2027-04-18"),
            goalId: "goal-1",
            goalTitle: "Auckland Half Marathon",
            healthPermission: .requested,
            availableProviders: [.oura, .strava],
            connectedProviders: [.oura],
            importedFileNames: ["ride.fit"],
            aiConsent: AIConsentDraft(selectedSources: [.appleHealth], decision: .allowed),
            firstPlan: .requested(jobId: "job-1")
        )
        store.save(progress)
        #expect(store.load() == progress)
        store.clear()
        #expect(store.load() == nil)

        defaults.set(Data("not json".utf8), forKey: "test.progress")
        #expect(store.load() == nil)
    }

    @Test func errorMessagesAndLabelsArePlainAndPresent() {
        for code in APIErrorCode.allCases {
            #expect(!OnboardingError.api(code).message.isEmpty)
        }
        #expect(OnboardingError.offline.message.contains("offline"))
        #expect(OnboardingError.healthPermissionFailed.message.contains("Apple Health"))
        #expect(OnboardingError.invalidFile("Bad file").message == "Bad file")
        #expect(OnboardingError.custom("Try later").message == "Try later")
        for source in SourceId.allCases {
            #expect(!OnboardingLabels.sourceName(source).isEmpty)
        }
        for kind in GoalKind.allCases {
            #expect(!OnboardingLabels.goalKind(kind).isEmpty)
        }
        for sport in Sport.allCases {
            #expect(!OnboardingLabels.sport(sport).isEmpty)
        }
        for sex in Sex.allCases {
            #expect(!OnboardingLabels.sex(sex).isEmpty)
        }
        for status in [HealthPermissionStatus.notAsked, .requested, .declined, .unavailable] {
            #expect(!status.label.isEmpty)
        }
    }

    @Test func cloudCatalogSeparatesProvidersFromHealthStores() {
        #expect(CloudProviderCatalog.providers == [
            .oura, .whoop, .polar, .withings, .garmin, .strava, .googleHealth
        ])
        for provider in CloudProviderCatalog.providers {
            #expect(CloudProviderCatalog.isCloud(provider))
            #expect(!CloudProviderCatalog.policyNote(provider).isEmpty)
        }
        #expect(!CloudProviderCatalog.isCloud(.appleHealth))
        #expect(!CloudProviderCatalog.isCloud(.healthConnect))
        #expect(!CloudProviderCatalog.isCloud(.fileImport))
        #expect(CloudProviderCatalog.policyNote(.strava).contains("never used by AI"))
        #expect(CloudProviderCatalog.policyNote(.strava).contains("7 days"))
    }

    @Test func firstSyncSummaryLinesReadPlainly() {
        let summary = FirstSyncSummary(
            healthPermission: .requested,
            connectedProviders: [],
            aiProcessing: false
        )
        #expect(summary.lines == [
            "Apple Health: Permission asked",
            "Connected services: None",
            "AI features: Off"
        ])
        let connected = FirstSyncSummary(
            healthPermission: .declined,
            connectedProviders: [.oura, .withings],
            aiProcessing: true
        )
        #expect(connected.lines[1] == "Connected services: Oura, Withings")
        #expect(connected.lines[2] == "AI features: On")
    }

    @Test func apiClientConformsAndReportsSessions() async throws {
        let transport = StubTransport(json: "{}")
        let baseURL = testBaseURL()
        let empty = APIClient(baseURL: baseURL, transport: transport, tokenStore: InMemoryTokenStore())
        #expect(await empty.hasSession() == false)
        let tokens = AuthTokens(accessToken: "access", refreshToken: "refresh")
        let signedIn = APIClient(
            baseURL: baseURL,
            transport: transport,
            tokenStore: InMemoryTokenStore(tokens: tokens)
        )
        #expect(await signedIn.hasSession())
        let services = OnboardingServices(api: signedIn)
        #expect(await services.auth.hasSession())
    }
}
