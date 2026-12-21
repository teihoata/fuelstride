import SwiftUI

#Preview("Account · Content · Light") {
    SettingsPreviewHost(.light) {
        SettingsAccountScreen(
            model: SettingsPreviewData.account(
                .content(SettingsPreviewData.accountContent, isStale: false)
            )
        )
    }
}

#Preview("Account · Content · Dark") {
    SettingsPreviewHost(.dark) {
        SettingsAccountScreen(
            model: SettingsPreviewData.account(
                .content(SettingsPreviewData.accountContent, isStale: false)
            )
        )
    }
}

#Preview("Account · Content · Largest text") {
    SettingsPreviewHost(.largestText) {
        SettingsAccountScreen(
            model: SettingsPreviewData.account(
                .content(SettingsPreviewData.accountContent, isStale: false)
            )
        )
    }
}

#Preview("Account · Loading · Light") {
    SettingsPreviewHost(.light) {
        SettingsAccountScreen(model: SettingsPreviewData.account(.loading))
    }
}

#Preview("Account · Empty · Light") {
    SettingsPreviewHost(.light) {
        SettingsAccountScreen(model: SettingsPreviewData.account(.empty))
    }
}

#Preview("Account · Offline · Light") {
    SettingsPreviewHost(.light) {
        SettingsAccountScreen(model: SettingsPreviewData.account(.error(.offline)))
    }
}

#Preview("Account · Edit profile · Light") {
    SettingsPreviewHost(.light) {
        SettingsProfileEditorScreen(
            model: SettingsPreviewData.editor(),
            onClose: {},
            onSaved: { _ in }
        )
    }
}
