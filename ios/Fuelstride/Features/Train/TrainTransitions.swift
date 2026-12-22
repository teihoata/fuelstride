import FuelstrideDesign
import SwiftUI

/// A card that opens its detail screen as one shape on iOS 18 and later. Rendered images show the
/// card alone, because they cannot draw navigation.
struct DetailLink<Destination: View, Label: View>: View {
    private let id: String
    private let namespace: Namespace.ID
    private let destination: Destination
    private let label: Label

    @Environment(\.isDesignFrozen) private var isFrozen

    init(
        id: String,
        namespace: Namespace.ID,
        @ViewBuilder destination: () -> Destination,
        @ViewBuilder label: () -> Label
    ) {
        self.id = id
        self.namespace = namespace
        self.destination = destination()
        self.label = label()
    }

    var body: some View {
        if isFrozen {
            label
        } else {
            NavigationLink {
                destination.modifier(ZoomDestination(id: id, namespace: namespace))
            } label: {
                label.modifier(ZoomSource(id: id, namespace: namespace))
            }
            .buttonStyle(PressedButtonStyle())
        }
    }
}

private struct ZoomSource: ViewModifier {
    let id: String
    let namespace: Namespace.ID

    func body(content: Content) -> some View {
        if #available(iOS 18.0, *) {
            content.matchedTransitionSource(id: id, in: namespace)
        } else {
            content
        }
    }
}

private struct ZoomDestination: ViewModifier {
    let id: String
    let namespace: Namespace.ID

    func body(content: Content) -> some View {
        if #available(iOS 18.0, *) {
            content.navigationTransition(.zoom(sourceID: id, in: namespace))
        } else {
            content
        }
    }
}
