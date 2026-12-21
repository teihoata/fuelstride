import FuelstrideDesign
import SwiftUI

/// The three preview configurations every component is shown in.
enum PreviewMode: String, CaseIterable, Sendable {
    case light
    case dark
    case largestText

    var scheme: Scheme {
        switch self {
        case .light, .largestText: Scheme(seed: .brand, isDark: false)
        case .dark: Scheme(seed: .brand, isDark: true)
        }
    }

    var dynamicTypeSize: DynamicTypeSize {
        switch self {
        case .light, .dark: .large
        case .largestText: .accessibility5
        }
    }

    var label: String {
        switch self {
        case .light: "Light"
        case .dark: "Dark"
        case .largestText: "Largest text"
        }
    }
}

/// Wraps a component preview in its scheme, Dynamic Type size and base surface.
struct PreviewFrame<Content: View>: View {
    private let mode: PreviewMode
    private let scrolls: Bool
    private let content: Content

    init(_ mode: PreviewMode, scrolls: Bool = true, @ViewBuilder content: () -> Content) {
        self.mode = mode
        self.scrolls = scrolls
        self.content = content()
    }

    var body: some View {
        Group {
            if scrolls {
                ScrollView {
                    content
                        .padding(GeneratedTokens.Spacing.screenGutter)
                        .frame(maxWidth: .infinity, alignment: .leading)
                }
            } else {
                content
            }
        }
        .background(mode.scheme.color(.surface).ignoresSafeArea())
        .foregroundStyle(mode.scheme.color(.onSurface))
        .fuelstrideScheme(mode.scheme)
        .dynamicTypeSize(mode.dynamicTypeSize)
    }
}
