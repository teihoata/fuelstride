import SwiftUI

/// Wraps a Fuel screen preview in its colour scheme and Dynamic Type size.
struct FuelPreviewHost<Content: View>: View {
    private let mode: PreviewMode
    private let content: Content

    init(_ mode: PreviewMode, @ViewBuilder content: () -> Content) {
        self.mode = mode
        self.content = content()
    }

    var body: some View {
        content
            .fuelstrideScheme(mode.scheme)
            .dynamicTypeSize(mode.dynamicTypeSize)
    }
}
