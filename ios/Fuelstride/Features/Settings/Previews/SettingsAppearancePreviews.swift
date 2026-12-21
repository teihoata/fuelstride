import FuelstrideKit
import SwiftUI

#Preview("Appearance · Content · Light") {
    SettingsPreviewHost(.light) {
        SettingsAppearanceScreen(
            model: SettingsPreviewData.appearance(
                .content(SettingsAppearanceContent(energyUnit: .kJ), isStale: false)
            )
        )
    }
}

#Preview("Appearance · Content · Dark") {
    SettingsPreviewHost(.dark) {
        SettingsAppearanceScreen(
            model: SettingsPreviewData.appearance(
                .content(SettingsAppearanceContent(energyUnit: .kJ), isStale: false)
            )
        )
    }
}

#Preview("Appearance · Content · Largest text") {
    SettingsPreviewHost(.largestText) {
        SettingsAppearanceScreen(
            model: SettingsPreviewData.appearance(
                .content(SettingsAppearanceContent(energyUnit: .kcal), isStale: false)
            )
        )
    }
}

#Preview("Appearance · Loading · Light") {
    SettingsPreviewHost(.light) {
        SettingsAppearanceScreen(model: SettingsPreviewData.appearance(.loading))
    }
}

#Preview("Appearance · Empty · Light") {
    SettingsPreviewHost(.light) {
        SettingsAppearanceScreen(model: SettingsPreviewData.appearance(.empty))
    }
}

#Preview("Appearance · Offline · Light") {
    SettingsPreviewHost(.light) {
        SettingsAppearanceScreen(model: SettingsPreviewData.appearance(.error(.offline)))
    }
}
