import FuelstrideDesign
import SwiftUI

/// A content card: a tonal low surface with the large card radius and 16-point padding.
struct Card<Content: View>: View {
    private let content: Content

    init(@ViewBuilder content: () -> Content) {
        self.content = content()
    }

    var body: some View {
        Surface(level: .low, shape: .lg, padding: GeneratedTokens.Spacing.cardPadding) {
            content
        }
        .accessibilityElement(children: .contain)
    }
}

/// A hero card with asymmetric continuous corners: `xl` on top-leading and bottom-trailing, `lg`
/// on the other two. One per screen at most.
struct HeroCard<Content: View>: View {
    private let content: Content

    @Environment(\.scheme) private var scheme

    init(@ViewBuilder content: () -> Content) {
        self.content = content()
    }

    var body: some View {
        content
            .padding(GeneratedTokens.Spacing.cardPadding)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(scheme.color(.surfaceContainerLow), in: heroCardShape)
            .foregroundStyle(scheme.color(.onSurface))
            .accessibilityElement(children: .contain)
    }
}

/// A grouped set of list rows. Only the first and last rows carry the card's outer corners.
struct ListGroup<Content: View>: View {
    private let content: Content

    @Environment(\.scheme) private var scheme

    init(@ViewBuilder content: () -> Content) {
        self.content = content()
    }

    var body: some View {
        VStack(spacing: 0) {
            content
        }
        .background(scheme.color(.surfaceContainerLow))
        .clipShape(ShapeScale.lg.roundedRectangle)
        .accessibilityElement(children: .contain)
    }
}

/// A list row with optional icon, subtitle, chevron and trailing view. A row with an action is a button.
struct ListRow<Trailing: View>: View {
    private let title: String
    private let subtitle: String?
    private let systemImage: FuelstrideSymbol?
    private let showsChevron: Bool
    private let showsDivider: Bool
    private let iconEnergy: Energy?
    private let action: (() -> Void)?
    private let trailing: Trailing

    @Environment(\.scheme) private var scheme

    init(
        _ title: String,
        subtitle: String? = nil,
        systemImage: FuelstrideSymbol? = nil,
        showsChevron: Bool = false,
        showsDivider: Bool = true,
        iconEnergy: Energy? = nil,
        action: (() -> Void)? = nil,
        @ViewBuilder trailing: () -> Trailing
    ) {
        self.iconEnergy = iconEnergy
        self.title = title
        self.subtitle = subtitle
        self.systemImage = systemImage
        self.showsChevron = showsChevron
        self.showsDivider = showsDivider
        self.action = action
        self.trailing = trailing()
    }

    var body: some View {
        VStack(spacing: 0) {
            rowContent
            if showsDivider {
                Divider()
                    .padding(.leading, dividerInset)
            }
        }
    }

    @ViewBuilder
    private var rowContent: some View {
        if let action {
            SwiftUI.Button(action: action) {
                rowLabel
            }
            .buttonStyle(PressedButtonStyle())
        } else {
            rowLabel
        }
    }

    private var rowLabel: some View {
        HStack(spacing: GeneratedTokens.Spacing.md) {
            if let systemImage {
                if let iconEnergy {
                    Icon(systemImage, size: 18)
                        .foregroundStyle(scheme.onContainerColor(iconEnergy))
                        .frame(width: 40, height: 40)
                        .background(scheme.containerColor(iconEnergy), in: ScallopShape())
                } else {
                    Icon(systemImage, size: 20, colorRole: .onSurfaceVariant)
                }
            }
            VStack(alignment: .leading, spacing: 2) {
                Text(title, role: .bodyLarge)
                if let subtitle {
                    Text(subtitle, role: .bodySmall, colorRole: .onSurfaceVariant)
                }
            }
            Spacer(minLength: GeneratedTokens.Spacing.sm)
            trailing
            if showsChevron {
                Icon(.chevronRight, size: 14, colorRole: .onSurfaceVariant)
            }
        }
        .padding(.horizontal, GeneratedTokens.Spacing.cardPadding)
        .padding(.vertical, GeneratedTokens.Spacing.md)
        .frame(minHeight: 44)
        .contentShape(Rectangle())
        .foregroundStyle(scheme.color(.onSurface))
    }

    private var dividerInset: CGFloat {
        if systemImage == nil {
            return GeneratedTokens.Spacing.cardPadding
        }
        return GeneratedTokens.Spacing.cardPadding + (iconEnergy == nil ? 20 : 40) + GeneratedTokens.Spacing.md
    }
}

extension ListRow where Trailing == EmptyView {
    init(
        _ title: String,
        subtitle: String? = nil,
        systemImage: FuelstrideSymbol? = nil,
        showsChevron: Bool = false,
        showsDivider: Bool = true,
        iconEnergy: Energy? = nil,
        action: (() -> Void)? = nil
    ) {
        self.init(
            title,
            subtitle: subtitle,
            systemImage: systemImage,
            showsChevron: showsChevron,
            showsDivider: showsDivider,
            iconEnergy: iconEnergy,
            action: action
        ) {
            EmptyView()
        }
    }
}

/// A sheet container with a glass header and scrolling opaque content.
struct Sheet<Content: View>: View {
    private let title: String
    private let onClose: (() -> Void)?
    private let isCloseHidden: Bool
    private let content: Content

    @Environment(\.scheme) private var scheme
    @Environment(\.isDesignFrozen) private var isFrozen

    /// `isCloseHidden` takes the close button away for a while without changing the header's size.
    init(
        _ title: String,
        onClose: (() -> Void)? = nil,
        isCloseHidden: Bool = false,
        @ViewBuilder content: () -> Content
    ) {
        self.title = title
        self.onClose = onClose
        self.isCloseHidden = isCloseHidden
        self.content = content()
    }

    var body: some View {
        VStack(spacing: 0) {
            GlassSurface(shape: .lg) {
                HStack(spacing: GeneratedTokens.Spacing.md) {
                    Text(title, role: .titleLarge)
                        .accessibilityAddTraits(.isHeader)
                    Spacer(minLength: GeneratedTokens.Spacing.sm)
                    if let onClose {
                        IconButton(.close, accessibilityLabel: "Close", action: onClose)
                            .opacity(isCloseHidden ? 0 : 1)
                            .disabled(isCloseHidden)
                            .accessibilityHidden(isCloseHidden)
                    }
                }
                .padding(.horizontal, GeneratedTokens.Spacing.screenGutter)
                .padding(.vertical, GeneratedTokens.Spacing.md)
            }
            // Rendered images cannot draw a scroll view.
            if isFrozen {
                column
                    .fixedSize(horizontal: false, vertical: true)
                    .frame(minHeight: 0, maxHeight: .infinity, alignment: .top)
            } else {
                ScrollView { column }
            }
        }
        .background(scheme.color(.surface).ignoresSafeArea())
        .foregroundStyle(scheme.color(.onSurface))
        .accessibilityElement(children: .contain)
    }

    private var column: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            content
        }
        .padding(GeneratedTokens.Spacing.screenGutter)
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}
