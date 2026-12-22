import Foundation
import FuelstrideDesign
import Testing
@testable import Fuelstride

@Suite struct DesignSystemTests {
    @Test func appTabsUseTheGeneratedGlyphsAndEnergies() {
        #expect(AppTab.allCases.map(\.title) == ["Today", "Train", "Fuel", "Shop", "Coach"])
        #expect(AppTab.allCases.map(\.glyph.id) == [.today, .train, .fuel, .shop, .coach])
        #expect(AppTab.allCases.map(\.energy) == [.stride, .stride, .fuel, .fuel, .dusk])
        #expect(AppTab.train.glyph.label == "Train")
        #expect(GeneratedTokens.Glyphs.all.count == 6)
    }

    @Test func previewModesCoverLightDarkAndLargestText() {
        #expect(PreviewMode.allCases == [.light, .dark, .largestText])
        #expect(!PreviewMode.light.scheme.isDark)
        #expect(PreviewMode.dark.scheme.isDark)
        #expect(!PreviewMode.largestText.scheme.isDark)
        #expect(PreviewMode.light.dynamicTypeSize == .large)
        #expect(PreviewMode.dark.dynamicTypeSize == .large)
        #expect(PreviewMode.largestText.dynamicTypeSize == .accessibility5)
        #expect(PreviewMode.largestText.dynamicTypeSize.typeSizeStep.scale == 2)
    }

    @Test @MainActor func themeSettingsLoadSaveAndResolveSchemes() throws {
        let suiteName = "ThemeSettingsTests.\(UUID().uuidString)"
        let defaults = try #require(UserDefaults(suiteName: suiteName))
        defer { defaults.removePersistentDomain(forName: suiteName) }
        let store = AppearanceStore(defaults: defaults)

        let theme = ThemeSettings(store: store)
        #expect(theme.seed == .brand)
        #expect(theme.appearance == .system)
        #expect(!theme.scheme(systemIsDark: false).isDark)
        #expect(theme.scheme(systemIsDark: true).isDark)

        theme.seed = .ocean
        theme.appearance = .dark
        #expect(theme.scheme(systemIsDark: false).seed == .ocean)
        #expect(theme.scheme(systemIsDark: false).isDark)

        let reloaded = ThemeSettings(store: AppearanceStore(defaults: defaults))
        #expect(reloaded.seed == .ocean)
        #expect(reloaded.appearance == .dark)

        reloaded.appearance = .light
        #expect(!reloaded.scheme(systemIsDark: true).isDark)
    }

    @Test func designFormattingDropsTrailingZeroes() {
        #expect(DesignFormat.number(45) == "45")
        #expect(DesignFormat.number(45.5) == "45.5")
        #expect(DesignFormat.number(45.46) == "45.5")
        #expect(DesignFormat.number(-2.04) == "-2")
        #expect(DesignFormat.number(0) == "0")
    }

    @Test func noticeKindsMapToRolesAndSymbols() {
        for kind in NoticeKind.allCases {
            #expect(!kind.label.isEmpty)
            #expect(!kind.symbol.systemName.isEmpty)
            #expect(kind.containerRole != kind.foregroundRole)
        }
        #expect(NoticeKind.success.label == "Success")
        #expect(NoticeKind.error.containerRole == .errorContainer)
        #expect(NoticeKind.warning.symbol == .warning)
        #expect(SensoryFeedbackKind.allCases.count == 4)
        #expect(DesignFormat.grouped(11_200) == "11,200")
        #expect(DesignFormat.grouped(-950) == "-950")
    }

    @Test func weekDayMarkersAllHavePlainLabels() {
        for marker in WeekDayMarker.allCases {
            #expect(!marker.label.isEmpty)
        }
        let day = WeekDay(id: "thu", weekday: "Thu", dayNumber: 18, isToday: true, marker: .planned)
        #expect(day.weekday == "Thu")
        #expect(day.isToday)
        #expect(day.marker.label == "Planned")
    }
}
