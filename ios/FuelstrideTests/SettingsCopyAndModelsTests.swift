import Foundation
import Testing
@testable import Fuelstride
@testable import FuelstrideKit

@Suite struct SettingsCopyAndModelsTests {
    @Test func errorMessagesCoverOfflineAPIAndCustom() {
        #expect(SettingsError.offline.message.contains("offline"))
        #expect(SettingsError.message("Try that again.").message == "Try that again.")
        #expect(SettingsError.api(.unauthorized).message.contains("session"))
        for code in APIErrorCode.allCases {
            #expect(!SettingsError.api(code).message.isEmpty)
        }
    }

    @Test func stateHelpersExposeValueAndStaleFlag() {
        let content = SettingsRootContent(email: "a@example.test", displayName: nil)
        let state: SettingsScreenState<SettingsRootContent> = .content(content, isStale: true)
        #expect(state.value == content)
        #expect(state.isStale)
        #expect(SettingsScreenState<SettingsRootContent>.loading.value == nil)
        #expect(!SettingsScreenState<SettingsRootContent>.empty.isStale)
    }

    @Test func aboutContentHasPlainTextAndVersion() {
        let content = SettingsAboutContent.current()
        #expect(!content.version.isEmpty)
        #expect(content.versionText.hasPrefix("Version "))
        #expect(!content.licences.isEmpty)
        #expect(!content.attributions.isEmpty)
        #expect(content.disclaimer.contains("not medical advice"))
        let noBuild = SettingsAboutContent(
            version: "1.2.3",
            build: "",
            licences: content.licences,
            attributions: content.attributions,
            disclaimer: content.disclaimer
        )
        #expect(noBuild.versionText == "Version 1.2.3")
        let withBuild = SettingsAboutContent(
            version: "1.2.3",
            build: "45",
            licences: content.licences,
            attributions: content.attributions,
            disclaimer: content.disclaimer
        )
        #expect(withBuild.versionText == "Version 1.2.3 (45)")
    }

    @Test func sourcePolicyNotesAreSpecific() {
        #expect(
            SettingsLabels.policyNote(.strava)
                == "Shown to you only, never used by AI, kept 7 days."
        )
        #expect(SettingsLabels.policyNote(.garmin).contains("partner programme"))
        #expect(SettingsLabels.policyNote(.oura).contains("Privacy and data"))
        #expect(SettingsLabels.sourceName(.appleHealth) == "Apple Health")
        for source in SourceId.allCases {
            #expect(!SettingsLabels.aiSourceNote(source).isEmpty)
        }
        for scope in AccessTokenScope.allCases {
            #expect(!SettingsLabels.scopeTitle(scope).isEmpty)
            #expect(!SettingsLabels.scopeDetail(scope).isEmpty)
        }
    }

    @Test func formattingMatchesNewZealandDefaults() {
        #expect(SettingsFormat.dateTime(fixedSettingsDate) == "21/12/2026 at 12:00 pm")
        #expect(SettingsFormat.dateTime("2026-12-21T05:00:00Z") == "21/12/2026 at 6:00 pm")
        #expect(SettingsFormat.dateTimeOrDate("2026-12-01T08:00:00Z") == "01/12/2026")
        #expect(SettingsFormat.dateTime("not a date") == nil)
        #expect(SettingsFormat.number(72.5) == "72.5")
        #expect(SettingsFormat.number(175) == "175")
        #expect(SettingsFormat.importFormat(for: "ride.FIT") == .fit)
        #expect(SettingsFormat.importFormat(for: "route.gpx") == .gpx)
        #expect(SettingsFormat.importFormat(for: "session.tcx") == .tcx)
        #expect(SettingsFormat.importFormat(for: "notes.txt") == nil)
        #expect(SettingsFormat.exportFileName(now: fixedSettingsDate) == "fuelstride-export-2026-12-21.json")
    }

    @Test func mcpEndpointIsBuiltFromTheAPIBase() throws {
        let base = try #require(URL(string: "http://localhost:8787/"))
        #expect(SettingsFormat.mcpEndpoint(baseURL: base) == "http://localhost:8787/mcp")
        let plain = try #require(URL(string: "https://fuelstride.example.test"))
        #expect(SettingsFormat.mcpEndpoint(baseURL: plain) == "https://fuelstride.example.test/mcp")
    }

    @Test func healthInfoExplainsEachAuthorizationState() {
        let connected = SettingsHealthInfo(authorization: .authorized, lastSyncAt: fixedSettingsDate)
        #expect(connected.isConnected)
        #expect(connected.statusTitle == "Connected")
        #expect(connected.lastSyncText == "Last sync 21/12/2026 at 12:00 pm")
        let never = SettingsHealthInfo(authorization: .authorized, lastSyncAt: nil)
        #expect(never.lastSyncText == "Not synced yet")
        for state in [HealthAuthorizationState.notDetermined, .denied, .unavailable] {
            let info = SettingsHealthInfo(authorization: state, lastSyncAt: nil)
            #expect(!info.isConnected)
            #expect(!info.statusMessage.isEmpty)
            #expect(info.lastSyncText == "Not connected")
        }
        #expect(SettingsLabels.energyUnit(.kJ).contains("kJ"))
        #expect(SettingsLabels.energyUnit(.kcal).contains("kcal"))
        #expect(SettingsLabels.appearance(.system) == "System")
        #expect(SettingsLabels.seed(.brand) == "Brand")
    }
}
