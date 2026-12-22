import FuelstrideDesign
import SwiftUI

/// A screen container: the base surface, an optional full-bleed hero, screen gutters and a
/// scrolling column. The hero runs under the status bar and reads `heroTopInset` to clear it.
struct Screen<Hero: View, Content: View>: View {
    private let scrolls: Bool
    private let hasHero: Bool
    private let hero: Hero
    private let content: Content

    @Environment(\.scheme) private var scheme
    @Environment(\.isDesignFrozen) private var isFrozen

    init(scrolls: Bool = true, @ViewBuilder hero: () -> Hero, @ViewBuilder content: () -> Content) {
        self.scrolls = scrolls
        self.hasHero = true
        self.hero = hero()
        self.content = content()
    }

    var body: some View {
        Group {
            if isFrozen {
                TopPinned { column }
                    .clipped()
                    .environment(\.heroTopInset, hasHero ? DesignLayout.renderedStatusBar : 0)
            } else if hasHero {
                GeometryReader { proxy in
                    ScrollView { column }
                        .ignoresSafeArea(.container, edges: .top)
                        .environment(\.heroTopInset, proxy.safeAreaInsets.top)
                }
            } else if scrolls {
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
        VStack(alignment: .leading, spacing: 0) {
            hero
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
                content
            }
            .padding(.horizontal, GeneratedTokens.Spacing.screenGutter)
            .padding(.vertical, GeneratedTokens.Spacing.screenGutter)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

extension Screen where Hero == EmptyView {
    init(scrolls: Bool = true, @ViewBuilder content: () -> Content) {
        self.scrolls = scrolls
        self.hasHero = false
        self.hero = EmptyView()
        self.content = content()
    }
}

extension Screen {
    /// A screen whose hero is a plain energy field with `onField` text, clear of the status bar.
    /// The caller sets the screen's energy in the environment.
    init<Banner: View>(
        _ energy: Energy,
        pulse: Int = 0,
        @ViewBuilder hero: () -> Banner,
        @ViewBuilder content: () -> Content
    ) where Hero == EnergyBanner<Banner> {
        let banner = EnergyBanner(energy: energy, pulse: pulse, content: hero())
        self.init(hero: { banner }, content: content)
    }
}

/// The hero `Screen(_:pulse:hero:content:)` draws.
struct EnergyBanner<Content: View>: View {
    let energy: Energy
    let pulse: Int
    let content: Content

    @Environment(\.heroTopInset) private var topInset
    @Environment(\.isDesignFrozen) private var isFrozen

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            content
        }
        .onFieldContent()
        .padding(.horizontal, GeneratedTokens.Spacing.screenGutter)
        .padding(.top, (isFrozen ? DesignLayout.renderedBannerInset : topInset) + GeneratedTokens.Spacing.sm)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background { EnergyField(energy, showsScrim: true, pulse: pulse) }
    }
}

/// Layout values the design system needs outside the generated tokens.
enum DesignLayout {
    /// The status bar height a rendered image leaves above a full-bleed hero.
    static let renderedStatusBar: CGFloat = 59
    /// The same for an `EnergyBanner`, which rendered images have always drawn slightly shorter.
    static let renderedBannerInset: CGFloat = 54
}

private struct HeroTopInsetKey: EnvironmentKey {
    static let defaultValue: CGFloat = 0
}

extension EnvironmentValues {
    /// The height a full-bleed hero keeps clear for the status bar and top bar.
    var heroTopInset: CGFloat {
        get { self[HeroTopInsetKey.self] }
        set { self[HeroTopInsetKey.self] = newValue }
    }
}

/// Lays its content out at its natural height from the top, taking the height it is offered.
/// Rendered images use it where the app scrolls, because `ImageRenderer` cannot draw scroll views.
struct TopPinned: Layout {
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let natural = subviews.first?.sizeThatFits(ProposedViewSize(width: proposal.width, height: nil)) ?? .zero
        return CGSize(width: proposal.width ?? natural.width, height: proposal.height ?? natural.height)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        subviews.first?.place(
            at: bounds.origin,
            proposal: ProposedViewSize(width: bounds.width, height: nil)
        )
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
