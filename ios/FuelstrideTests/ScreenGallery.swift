import SwiftUI

/// One screen for the iOS reviewer gallery. Screen tasks call `registerScreen` in their preview or
/// test support file so their screens render in light, dark and largest text for design review.
///
/// Example:
/// ```swift
/// ScreenGallery.registerScreen("today") {
///     TodayPreviewScreen(state: .content)
/// }
/// ```
@MainActor
enum ScreenGallery {
    struct Entry {
        let name: String
        let makeView: () -> AnyView
    }

    private(set) static var entries: [Entry] = []

    /// Registers a screen for the rendered gallery. The harness renders it in light, dark and
    /// largest text and uploads the PNGs in the `ios-screens` artifact.
    static func registerScreen<Content: View>(_ name: String, @ViewBuilder _ content: @escaping () -> Content) {
        entries.append(Entry(name: name) { AnyView(content()) })
    }
}
