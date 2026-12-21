import SwiftUI

#Preview("Privacy · Content · Light") {
    SettingsPreviewHost(.light) {
        SettingsPrivacyScreen(
            model: SettingsPreviewData.privacy(
                .content(SettingsPreviewData.privacyContent, isStale: false)
            )
        )
    }
}

#Preview("Privacy · Content · Dark") {
    SettingsPreviewHost(.dark) {
        SettingsPrivacyScreen(
            model: SettingsPreviewData.privacy(
                .content(SettingsPreviewData.privacyContent, isStale: false)
            )
        )
    }
}

#Preview("Privacy · Content · Largest text") {
    SettingsPreviewHost(.largestText) {
        SettingsPrivacyScreen(
            model: SettingsPreviewData.privacy(
                .content(SettingsPreviewData.privacyContent, isStale: false)
            )
        )
    }
}

#Preview("Privacy · Loading · Light") {
    SettingsPreviewHost(.light) {
        SettingsPrivacyScreen(model: SettingsPreviewData.privacy(.loading))
    }
}

#Preview("Privacy · Empty · Light") {
    SettingsPreviewHost(.light) {
        SettingsPrivacyScreen(model: SettingsPreviewData.privacy(.empty))
    }
}

#Preview("Privacy · Offline · Light") {
    SettingsPreviewHost(.light) {
        SettingsPrivacyScreen(model: SettingsPreviewData.privacy(.error(.offline)))
    }
}
