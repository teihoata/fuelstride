import SwiftUI

#Preview("Connections · Content · Light") {
    SettingsPreviewHost(.light) {
        SettingsConnectionsScreen(
            model: SettingsPreviewData.connections(
                .content(SettingsPreviewData.connections, isStale: false)
            )
        )
    }
}

#Preview("Connections · Content · Dark") {
    SettingsPreviewHost(.dark) {
        SettingsConnectionsScreen(
            model: SettingsPreviewData.connections(
                .content(SettingsPreviewData.connections, isStale: false)
            )
        )
    }
}

#Preview("Connections · Content · Largest text") {
    SettingsPreviewHost(.largestText) {
        SettingsConnectionsScreen(
            model: SettingsPreviewData.connections(
                .content(SettingsPreviewData.connections, isStale: false)
            )
        )
    }
}

#Preview("Connections · Health not connected · Light") {
    SettingsPreviewHost(.light) {
        SettingsConnectionsScreen(
            model: SettingsPreviewData.connections(
                .content(SettingsPreviewData.connections, isStale: false),
                health: SettingsHealthInfo(authorization: .notDetermined, lastSyncAt: nil)
            )
        )
    }
}

#Preview("Connections · Loading · Light") {
    SettingsPreviewHost(.light) {
        SettingsConnectionsScreen(model: SettingsPreviewData.connections(.loading))
    }
}

#Preview("Connections · Empty · Light") {
    SettingsPreviewHost(.light) {
        SettingsConnectionsScreen(model: SettingsPreviewData.connections(.empty))
    }
}

#Preview("Connections · Offline · Light") {
    SettingsPreviewHost(.light) {
        SettingsConnectionsScreen(model: SettingsPreviewData.connections(.error(.offline)))
    }
}
