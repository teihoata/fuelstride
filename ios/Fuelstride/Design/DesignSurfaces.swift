import FuelstrideDesign
import SwiftUI

/// A screen container: the base surface, screen gutters and a scrolling column.
struct Screen<Content: View>: View {
    private let scrolls: Bool
    private let content: Content

    @Environment(\.scheme) private var scheme
    @Environment(\.isDesignFrozen) private var isFrozen

    init(scrolls: Bool = true, @ViewBuilder content: () -> Content) {
        self.scrolls = scrolls
        self.content = content()
    }

    var body: some View {
        Group {
            if scrolls && !isFrozen {
                ScrollView { column }
            } else {
                column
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
        .padding(.horizontal, GeneratedTokens.Spacing.screenGutter)
        .padding(.vertical, GeneratedTokens.Spacing.screenGutter)
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

private struct IsInGlassContainerKey: EnvironmentKey {
    static let defaultValue = false
}

extension EnvironmentValues {
    fileprivate var isInGlassContainer: Bool {
        get { self[IsInGlassContainerKey.self] }
        set { self[IsInGlassContainerKey.self] = newValue }
    }
}

/// Groups glass elements that sit together so they blend as one Liquid Glass group on iOS 26.
struct GlassContainer<Content: View>: View {
    private let spacing: CGFloat
    private let content: Content

    init(spacing: CGFloat = GeneratedTokens.Spacing.sm, @ViewBuilder content: () -> Content) {
        self.spacing = spacing
        self.content = content()
    }

    var body: some View {
        if #available(iOS 26.0, *) {
            GlassEffectContainer(spacing: spacing) {
                content.environment(\.isInGlassContainer, true)
            }
        } else {
            content
        }
    }
}

/// The chrome surface: Liquid Glass on iOS 26+, ultra-thin material on iOS 17–18, and opaque when
/// Reduce Transparency is on, in Low Power Mode or in a rendered gallery image.
struct GlassSurface<Content: View>: View {
    private let shape: ShapeScale
    private let content: Content

    @Environment(\.scheme) private var scheme
    @Environment(\.accessibilityReduceTransparency) private var systemReduceTransparency
    @Environment(\.accessibilityOverrides) private var overrides
    @Environment(\.isInGlassContainer) private var isInGlassContainer
    @Environment(\.isDesignFrozen) private var isFrozen

    init(shape: ShapeScale = .lg, @ViewBuilder content: () -> Content) {
        self.shape = shape
        self.content = content()
    }

    private var reduceTransparency: Bool {
        overrides.reduceTransparency(system: systemReduceTransparency)
    }

    var body: some View {
        Group {
            if usesOpaqueChrome {
                content
                    .background(scheme.color(.surfaceContainerHigh), in: shape.roundedRectangle)
            } else if #available(iOS 26.0, *) {
                if isInGlassContainer {
                    glass(content)
                } else {
                    GlassEffectContainer(spacing: 0) {
                        glass(content)
                    }
                }
            } else {
                content
                    .background(.ultraThinMaterial, in: shape.roundedRectangle)
                    .overlay {
                        shape.roundedRectangle.stroke(scheme.color(.outlineVariant), lineWidth: 1)
                    }
            }
        }
        .accessibilityElement(children: .contain)
    }

    private var usesOpaqueChrome: Bool {
        reduceTransparency || isFrozen || ProcessInfo.processInfo.isLowPowerModeEnabled
    }

    @available(iOS 26.0, *)
    private func glass(_ view: Content) -> some View {
        view.glassEffect(.regular, in: shape.roundedRectangle)
    }
}

/// An opaque tonal content surface. Elevation is expressed by tone, never by shadow.
struct Surface<Content: View>: View {
    private let level: SurfaceLevel
    private let shape: ShapeScale
    private let padding: CGFloat
    private let content: Content

    @Environment(\.scheme) private var scheme

    init(
        level: SurfaceLevel = .low,
        shape: ShapeScale = .lg,
        padding: CGFloat = GeneratedTokens.Spacing.cardPadding,
        @ViewBuilder content: () -> Content
    ) {
        self.level = level
        self.shape = shape
        self.padding = padding
        self.content = content()
    }

    var body: some View {
        content
            .padding(padding)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(scheme.color(level.role), in: shape.roundedRectangle)
            .foregroundStyle(scheme.color(.onSurface))
            .accessibilityElement(children: .contain)
    }
}
