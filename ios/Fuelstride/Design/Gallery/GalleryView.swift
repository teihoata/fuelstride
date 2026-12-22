import FuelstrideDesign
import SwiftUI

/// A gallery showing every design system component in the current scheme and Dynamic Type size.
///
/// Previews show it in light, dark and the largest text size.
struct GalleryView: View {
    var body: some View {
        Screen {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
                Text("Fuelstride design system", role: .headlineMedium)
                    .accessibilityAddTraits(.isHeader)
                Text("Content is Material. Chrome is glass.", role: .bodyMedium, colorRole: .onSurfaceVariant)
            }
            EnergyGallerySection()
            ShopCoachGallerySection()
            PrimitiveGallerySection()
            ActionGallerySection()
            ControlGallerySection()
            ContainerGallerySection()
            DataGallerySection()
        }
    }
}

/// A titled group of gallery entries.
struct GallerySection<Content: View>: View {
    private let title: String
    private let content: Content

    init(_ title: String, @ViewBuilder content: () -> Content) {
        self.title = title
        self.content = content()
    }

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.lg) {
            Text(title, role: .titleLarge)
                .accessibilityAddTraits(.isHeader)
            content
        }
    }
}

/// One named component sample in the gallery.
struct GalleryEntry<Content: View>: View {
    private let title: String
    private let content: Content

    init(_ title: String, @ViewBuilder content: () -> Content) {
        self.title = title
        self.content = content()
    }

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            Text(title, role: .labelLarge, colorRole: .onSurfaceVariant)
            content
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .contain)
    }
}
