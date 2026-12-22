import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// A glass toast saying a screen is showing saved data.
struct FuelStaleToast: View {
    var body: some View {
        Toast("Offline or out of date. Showing the last saved version.", kind: .warning)
    }
}

extension View {
    /// Floats the saved-data toast over the bottom of a screen without pushing its content.
    func fuelStaleToast(_ isStale: Bool) -> some View {
        safeAreaInset(edge: .bottom, spacing: 0) {
            if isStale {
                FuelStaleToast()
                    .padding(.horizontal, GeneratedTokens.Spacing.screenGutter)
                    .padding(.bottom, GeneratedTokens.Spacing.sm)
            }
        }
    }

    /// Over a full-bleed hero the nav bar stays clear, gaining glass only as content scrolls under
    /// it, and the hero carries the title. Without a hero the bar shows its title.
    func fuelNavigation(_ title: String, overHero: Bool) -> some View {
        navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                if overHero {
                    ToolbarItem(placement: .principal) {
                        Color.clear
                            .frame(width: 1, height: 1)
                            .accessibilityHidden(true)
                    }
                }
            }
    }
}

/// The shared error state for a Fuel screen. When AI is not connected it offers to open the AI
/// screen to add a key, with retry kept as a secondary action.
struct FuelErrorView: View {
    let error: FuelScreenError
    let onConnectAI: (() -> Void)?
    let onRetry: () -> Void

    init(
        error: FuelScreenError,
        onConnectAI: (() -> Void)? = nil,
        onRetry: @escaping () -> Void
    ) {
        self.error = error
        self.onConnectAI = onConnectAI
        self.onRetry = onRetry
    }

    var body: some View {
        if error == .unavailable, let onConnectAI {
            VStack(spacing: GeneratedTokens.Spacing.md) {
                EmptyState(
                    title: error.title,
                    message: error.message,
                    systemImage: .fuel
                )
                EnergyFilledButton(title: "Connect an AI", energy: .fuel) {
                    onConnectAI()
                }
                EnergyTextButton(title: "Try again", energy: .fuel) {
                    onRetry()
                }
            }
            .energy(.fuel)
        } else {
            ErrorState(
                title: error.title,
                message: error.message,
                systemImage: .warning,
                onRetry: onRetry
            )
        }
    }
}

/// A section heading on a Fuel screen.
struct FuelSectionHeader: View {
    let title: String

    var body: some View {
        Text(title, role: .headlineSmall)
            .accessibilityAddTraits(.isHeader)
    }
}

/// A skeleton in the shape of a list of cover cards.
struct FuelLoadingSection: View {
    let label: String

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            Skeleton(width: 180, height: 32)
            ForEach(0..<3, id: \.self) { _ in
                Skeleton(height: 128, shape: .lg)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(label)
    }
}

/// The energy field behind a Fuel hero, shaded at the top so small text never sits on the
/// highlight.
struct FuelFieldBackground: View {
    @Environment(\.scheme) private var scheme
    @Environment(\.heroTopInset) private var topInset

    var body: some View {
        let deep = Color(argb: Energy.fuel.fieldColors(isDark: scheme.isDark)[0])
        ZStack(alignment: .top) {
            EnergyField(.fuel, showsScrim: true)
            LinearGradient(
                stops: [
                    .init(color: deep.opacity(Legibility.fieldTopShade), location: 0),
                    .init(color: deep.opacity(Legibility.fieldTopShade), location: 0.7),
                    .init(color: deep.opacity(0), location: 1)
                ],
                startPoint: .top,
                endPoint: .bottom
            )
            .frame(height: topInset + 150)
        }
        .accessibilityHidden(true)
    }
}

/// Generated cover art for a recipe from its ingredients.
struct FuelCover: View {
    let recipeId: String
    let ingredients: [Ingredient]

    var body: some View {
        RecipeCover(
            recipeID: recipeId,
            ingredients: ingredients.map { ingredient in
                RecipeCoverIngredient(
                    aisle: DesignAisle(rawValue: ingredient.category.rawValue) ?? .other,
                    grams: Int(ingredient.grams.rounded())
                )
            }
        )
    }
}

/// A cover beside its text, or above it at accessibility text sizes, on one card.
struct FuelCoverCard<Cover: View, Details: View>: View {
    private let cover: Cover
    private let details: Details

    @Environment(\.scheme) private var scheme
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    init(@ViewBuilder cover: () -> Cover, @ViewBuilder details: () -> Details) {
        self.cover = cover()
        self.details = details()
    }

    var body: some View {
        let isStacked = dynamicTypeSize.isAccessibilitySize
        let layout = isStacked
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 0))
            : AnyLayout(HStackLayout(spacing: 0))
        layout {
            cover
                .frame(width: isStacked ? nil : 112, height: isStacked ? 112 : nil)
                .frame(maxWidth: isStacked ? .infinity : nil, maxHeight: isStacked ? nil : .infinity)
            details
                .padding(GeneratedTokens.Spacing.lg)
                .frame(maxWidth: .infinity, alignment: .leading)
        }
        .fixedSize(horizontal: false, vertical: true)
        .background(scheme.color(.surfaceContainer))
        .clipShape(ShapeScale.lg.roundedRectangle)
        .accessibilityElement(children: .contain)
    }
}

/// The macro grams, and fibre and fluid when known, as big figures with their colour keys.
struct FuelMacroKey: View {
    struct Item: Identifiable {
        let label: String
        let value: String
        let macro: Macro?

        var id: String { label }
    }

    let items: [Item]

    @Environment(\.scheme) private var scheme
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    var body: some View {
        // Wide enough that a label or figure never breaks inside a word at large text.
        let minimum: CGFloat = dynamicTypeSize.isAccessibilitySize ? 150 : 96
        LazyVGrid(
            columns: [GridItem(.adaptive(minimum: minimum), spacing: GeneratedTokens.Spacing.md, alignment: .leading)],
            alignment: .leading,
            spacing: GeneratedTokens.Spacing.md
        ) {
            ForEach(items) { item in
                VStack(alignment: .leading, spacing: 2) {
                    HStack(spacing: GeneratedTokens.Spacing.xs) {
                        if let macro = item.macro {
                            ShapeScale.xs.roundedRectangle
                                .fill(scheme.dataColor(macro.color))
                                .frame(width: 12, height: 12)
                        }
                        Text(item.label, role: .eyebrow, colorRole: .onSurfaceVariant)
                    }
                    Text(item.value, role: .titleLarge, monospacedDigits: true)
                }
                .accessibilityElement(children: .combine)
            }
        }
    }

    static func macros(proteinG: Double, carbsG: Double, fatG: Double) -> [Item] {
        [
            Item(label: "Protein", value: grams(proteinG), macro: .protein),
            Item(label: "Carbs", value: grams(carbsG), macro: .carbs),
            Item(label: "Fat", value: grams(fatG), macro: .fat)
        ]
    }

    static func grams(_ value: Double) -> String {
        "\(FuelFormat.grams(value).value) g"
    }
}

/// A label above its value, used in the generator's preference ticket.
struct FuelSummaryRow: View {
    let label: String
    let value: String

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(label, role: .eyebrow)
            Text(value, role: .titleMedium, colorRole: .onSurface)
        }
        .padding(.top, GeneratedTokens.Spacing.sm)
        .accessibilityElement(children: .combine)
    }
}
