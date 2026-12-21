import SwiftUI

#Preview("Settings · Content · Light") {
    SettingsPreviewHost(.light) {
        SettingsRootScreen(
            model: SettingsPreviewData.root(
                .content(SettingsPreviewData.rootContent, isStale: false)
            )
        )
    }
}

#Preview("Settings · Content · Dark") {
    SettingsPreviewHost(.dark) {
        SettingsRootScreen(
            model: SettingsPreviewData.root(
                .content(SettingsPreviewData.rootContent, isStale: false)
            )
        )
    }
}

#Preview("Settings · Content · Largest text") {
    SettingsPreviewHost(.largestText) {
        SettingsRootScreen(
            model: SettingsPreviewData.root(
                .content(SettingsPreviewData.rootContent, isStale: false)
            )
        )
    }
}

#Preview("Settings · Saved details · Light") {
    SettingsPreviewHost(.light) {
        SettingsRootScreen(
            model: SettingsPreviewData.root(
                .content(SettingsPreviewData.rootContent, isStale: true)
            )
        )
    }
}

#Preview("Settings · Loading · Light") {
    SettingsPreviewHost(.light) {
        SettingsRootScreen(model: SettingsPreviewData.root(.loading))
    }
}

#Preview("Settings · Empty · Light") {
    SettingsPreviewHost(.light) {
        SettingsRootScreen(model: SettingsPreviewData.root(.empty))
    }
}

#Preview("Settings · Offline · Light") {
    SettingsPreviewHost(.light) {
        SettingsRootScreen(model: SettingsPreviewData.root(.error(.offline)))
    }
}

#Preview("Settings · Error · Light") {
    SettingsPreviewHost(.light) {
        SettingsRootScreen(
            model: SettingsPreviewData.root(
                .error(.message("The settings service is unavailable right now."))
            )
        )
    }
}
