import FuelstrideDesign
import FuelstrideKit
import SwiftUI
import Testing
@testable import Fuelstride

/// The Apple Health export import in each of its states, for the design review images.
@MainActor
enum HealthImportScreens {
    static func register() {
        sheet("instructions", .instructions)
        sheet("period", .choosingPeriod)
        sheet("period-everything", .choosingPeriod, period: .everything)
        sheet("reading", .reading(share: 0.42))
        sheet("sending", .sending(sent: 31, total: 78))
        sheet("offline", .stopped(.offline, sent: 31, total: 78))
        let error = APIError(code: .internalError, message: "Unavailable")
        sheet("stopped", .stopped(.failed(error), sent: 31, total: 78))
        sheet(
            "finished",
            .finished(
                HealthImportSummary(
                    workouts: 181,
                    nights: 362,
                    measurements: 38_419,
                    firstDate: Date(timeIntervalSince1970: 1_766_400_000),
                    lastDate: Date(timeIntervalSince1970: 1_797_700_000)
                )
            )
        )
        sheet("nothing-found", .nothingFound(.last90Days))
        sheet("wrong-file", .wrongFile(HealthExportError.notAHealthExport.message))
        sheet("cancelled", .cancelled(sent: 31, total: 78))
    }

    private static func sheet(_ name: String, _ phase: HealthImportPhase, period: HealthExportPeriod = .lastYear) {
        ScreenGallery.registerScreen("health-import-\(name)", fullHeight: true) {
            HealthImportContent(phase: phase, period: .constant(period), actions: HealthImportActions())
                .energy(.stride)
        }
    }
}

/// Connections when HealthKit refuses the app. It has a navigation stack, which only a hosted
/// snapshot can draw.
@MainActor
@Suite(.serialized) struct HealthNotAllowedRenderTests {
    @Test(arguments: PreviewMode.allCases)
    func rendersConnections(mode: PreviewMode) async throws {
        let view = SettingsPreviewHost(mode) {
            SettingsConnectionsScreen(
                model: SettingsConnectionsViewModel(
                    services: SettingsPreviewService(),
                    healthService: SettingsPreviewHealthService(),
                    initialState: .empty,
                    initialHealth: SettingsHealthInfo(authorization: .notAllowedForApp, lastSyncAt: nil)
                )
            )
        }
        let image = try await ScreenSnapshot.write(view, name: "settings-connections-health-not-allowed", mode: mode)
        #expect(ScreenSnapshot.hasVisibleContent(image), "Expected Connections to render")
    }
}
