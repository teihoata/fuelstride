import SwiftUI

#Preview("About · Light") {
    SettingsPreviewHost(.light) {
        SettingsAboutScreen(content: SettingsAboutContent.current())
    }
}

#Preview("About · Dark") {
    SettingsPreviewHost(.dark) {
        SettingsAboutScreen(content: SettingsAboutContent.current())
    }
}

#Preview("About · Largest text") {
    SettingsPreviewHost(.largestText) {
        SettingsAboutScreen(content: SettingsAboutContent.current())
    }
}
