import SwiftUI

#Preview("Agents · Content · Light") {
    SettingsPreviewHost(.light) {
        SettingsAgentsScreen(
            model: SettingsPreviewData.agents(
                .content(SettingsPreviewData.agentsContent, isStale: false)
            )
        )
    }
}

#Preview("Agents · Content · Dark") {
    SettingsPreviewHost(.dark) {
        SettingsAgentsScreen(
            model: SettingsPreviewData.agents(
                .content(SettingsPreviewData.agentsContent, isStale: false)
            )
        )
    }
}

#Preview("Agents · Content · Largest text") {
    SettingsPreviewHost(.largestText) {
        SettingsAgentsScreen(
            model: SettingsPreviewData.agents(
                .content(SettingsPreviewData.agentsContent, isStale: false)
            )
        )
    }
}

#Preview("Agents · Loading · Light") {
    SettingsPreviewHost(.light) {
        SettingsAgentsScreen(model: SettingsPreviewData.agents(.loading))
    }
}

#Preview("Agents · Empty · Light") {
    SettingsPreviewHost(.light) {
        SettingsAgentsScreen(model: SettingsPreviewData.agents(.empty))
    }
}

#Preview("Agents · Offline · Light") {
    SettingsPreviewHost(.light) {
        SettingsAgentsScreen(model: SettingsPreviewData.agents(.error(.offline)))
    }
}

#Preview("Agents · Create token · Light") {
    SettingsPreviewHost(.light) {
        SettingsCreateTokenView(model: SettingsPreviewData.agents(.empty))
    }
}

#Preview("Agents · New secret · Light") {
    SettingsPreviewHost(.light) {
        SettingsCreatedTokenView(
            created: SettingsPreviewData.createdToken,
            copied: false,
            onCopy: {},
            onDone: {}
        )
    }
}
