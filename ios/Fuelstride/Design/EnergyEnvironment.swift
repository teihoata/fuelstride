import FuelstrideDesign
import SwiftUI

private struct EnergyEnvironmentKey: EnvironmentKey {
    static let defaultValue: Energy = .stride
}

private struct DesignFrozenEnvironmentKey: EnvironmentKey {
    static let defaultValue = false
}

private struct OnFieldContentEnvironmentKey: EnvironmentKey {
    static let defaultValue = false
}

extension EnvironmentValues {
    /// The energy the current screen belongs to, so components can ask for its roles and field.
    var energy: Energy {
        get { self[EnergyEnvironmentKey.self] }
        set { self[EnergyEnvironmentKey.self] = newValue }
    }

    /// Freezes motion for rendered gallery images and screenshot tests.
    var isDesignFrozen: Bool {
        get { self[DesignFrozenEnvironmentKey.self] }
        set { self[DesignFrozenEnvironmentKey.self] = newValue }
    }

    /// Whether text and glyphs sit on an energy field and should use the `onField` colour.
    var isOnFieldContent: Bool {
        get { self[OnFieldContentEnvironmentKey.self] }
        set { self[OnFieldContentEnvironmentKey.self] = newValue }
    }
}

extension View {
    /// Sets the screen's energy in the environment.
    func energy(_ energy: Energy) -> some View {
        environment(\.energy, energy)
    }

    /// Freezes motion and settles animations for a rendered image.
    func designFrozen(_ frozen: Bool = true) -> some View {
        environment(\.isDesignFrozen, frozen)
    }

    /// Marks content sitting over an energy field, so default text uses `onField`.
    func onFieldContent(_ isOnField: Bool = true) -> some View {
        environment(\.isOnFieldContent, isOnField)
    }
}

/// The living gradient behind a hero area, from `docs/DESIGN_LANGUAGE.md` §1.3 and §8.
///
/// iOS 18+ uses an animated `MeshGradient`; iOS 17, Reduce Motion, Low Power Mode and rendered
/// images use the layered radial-gradient fallback. The highlight stays in the top-trailing corner.
struct EnergyField: View {
    /// How the four colours sit: a hero band, or a whole page whose top stays deep for text.
    enum Layout {
        case hero
        case page
    }

    private let energy: Energy
    private let target: Energy?
    private let layout: Layout
    private let showsScrim: Bool
    private let freezesDrift: Bool
    private let pulseTrigger: Int

    @Environment(\.scheme) private var scheme
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.isDesignFrozen) private var isFrozen
    @Environment(\.scenePhase) private var scenePhase

    init(
        _ energy: Energy,
        showsScrim: Bool = false,
        staticFrame: Bool = false,
        pulse: Int = 0,
        toward target: Energy? = nil,
        layout: Layout = .hero
    ) {
        self.energy = energy
        self.target = target
        self.layout = layout
        self.showsScrim = showsScrim
        self.freezesDrift = staticFrame
        self.pulseTrigger = pulse
    }

    var body: some View {
        ZStack {
            if layout == .page {
                pageGradients
            } else if usesStaticFallback {
                layeredGradients
            } else if #available(iOS 18.0, *) {
                driftingMesh
            } else {
                layeredGradients
            }
            if showsScrim {
                FieldScrim()
            }
            FieldPulse(trigger: pulseTrigger)
        }
        .clipped()
        .accessibilityHidden(true)
    }

    private var usesStaticFallback: Bool {
        freezesDrift || isFrozen || reduceMotion || ProcessInfo.processInfo.isLowPowerModeEnabled
    }

    private var colors: [Color] {
        FieldBlend.colors(energy, toward: target, isDark: scheme.isDark).map { Color(argb: $0) }
    }

    /// A full page: deep and mid run down from the top, where the question sits, the vivid colour
    /// glows from low on the page and drifts, and the highlight is a small lick in the corner.
    @ViewBuilder
    private var pageGradients: some View {
        if usesStaticFallback {
            page(drift: 0)
        } else {
            TimelineView(.animation(minimumInterval: 1.0 / 30.0, paused: scenePhase != .active)) { timeline in
                let period = 20.0
                let time = timeline.date.timeIntervalSinceReferenceDate
                page(drift: sin(time.truncatingRemainder(dividingBy: period) / period * 2 * Double.pi) * 0.12)
            }
        }
    }

    private func page(drift: Double) -> some View {
        GeometryReader { geometry in
            let side = min(geometry.size.width, geometry.size.height)
            ZStack {
                LinearGradient(
                    stops: [
                        .init(color: colors[0], location: 0),
                        .init(color: colors[1], location: 0.55),
                        .init(color: colors[0], location: 1)
                    ],
                    startPoint: .top,
                    endPoint: .bottom
                )
                RadialGradient(
                    colors: [colors[2], colors[2].opacity(0)],
                    center: UnitPoint(x: 0.85 - drift, y: 0.82 + drift * 0.5),
                    startRadius: 0,
                    endRadius: side * 0.95
                )
                RadialGradient(
                    colors: [colors[3], colors[3].opacity(0)],
                    center: UnitPoint(x: 1.0, y: 0.0),
                    startRadius: 0,
                    endRadius: side * 0.3
                )
            }
        }
    }

    /// The fallback for iOS 17, Reduce Motion, Low Power Mode and tests: deep and mid fill the
    /// leading and lower part, where text goes, vivid glows through the trailing middle and the
    /// highlight sits as a small lick in the top-trailing corner.
    private var layeredGradients: some View {
        GeometryReader { geometry in
            let size = geometry.size
            let side = min(size.width, size.height)
            ZStack {
                colors[0]
                glow(colors[1], center: UnitPoint(x: 0.1, y: 0.12), radius: side * 0.95)
                glow(colors[1], center: UnitPoint(x: 0.85, y: 0.9), radius: side * 0.7)
                glow(colors[2], center: UnitPoint(x: 0.95, y: 0.32), radius: side * 0.62)
                glow(colors[3], center: UnitPoint(x: 1.0, y: 0.0), radius: side * 0.42)
            }
        }
    }

    private func glow(_ color: Color, center: UnitPoint, radius: CGFloat) -> some View {
        RadialGradient(
            colors: [color, color.opacity(0)],
            center: center,
            startRadius: 0,
            endRadius: radius
        )
    }

    @available(iOS 18.0, *)
    private var driftingMesh: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 30.0, paused: scenePhase != .active)) { timeline in
            let period = 20.0
            let phase = timeline.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: period)
                / period * 2 * Double.pi
            MeshGradient(
                width: 3,
                height: 3,
                points: meshPoints(phase: phase),
                // Rows from the top: the highlight top-trailing, vivid in the trailing middle,
                // deep and mid under the text.
                colors: [colors[1], colors[1], colors[3], colors[0], colors[1], colors[2],
                         colors[0], colors[0], colors[1]]
            )
        }
    }

    @available(iOS 18.0, *)
    private func meshPoints(phase: Double) -> [SIMD2<Float>] {
        let first = Float(sin(phase)) * 0.07
        let second = Float(cos(phase)) * 0.07
        // Points on an edge only slide along it: pulled inward they would let the page show
        // through at the side of the field.
        return [
            SIMD2<Float>(0, 0),
            SIMD2<Float>(0.5 + first, 0),
            SIMD2<Float>(1, 0),
            SIMD2<Float>(0, 0.48 + first * 0.5),
            SIMD2<Float>(0.5 + first * 0.8, 0.5 + second * 0.7),
            SIMD2<Float>(1, 0.52 + first * 0.5),
            SIMD2<Float>(0, 1),
            SIMD2<Float>(0.5 - first, 1),
            SIMD2<Float>(1, 1)
        ]
    }
}

/// The smooth vertical scrim behind large text over a field, never a flat band.
struct FieldScrim: View {
    var body: some View {
        let scrim = GeneratedTokens.Fields.scrim
        let color = Color(argb: scrim.color)
        LinearGradient(
            stops: [
                .init(color: color.opacity(scrim.topOpacity), location: 0),
                .init(color: color.opacity(scrim.topOpacity), location: 0.35),
                .init(color: color.opacity(scrim.bottomOpacity), location: 1)
            ],
            startPoint: .top,
            endPoint: .bottom
        )
    }
}

/// One pulse through a hero field when an action is done; Reduce Motion replaces it with a
/// short cross-fade.
private struct FieldPulse: View {
    let trigger: Int

    @State private var isPulsing = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.isDesignFrozen) private var isFrozen

    var body: some View {
        GeometryReader { geometry in
            RadialGradient(
                colors: [Color.white.opacity(0.55), Color.white.opacity(0)],
                center: .center,
                startRadius: 0,
                endRadius: max(geometry.size.width, geometry.size.height) * 0.75
            )
            .scaleEffect(isPulsing ? 1.25 : 0.8)
            .opacity(isPulsing ? 1 : 0)
            .animation(reduceMotion ? DesignMotion.crossfade : DesignMotion.spring(.spatialBouncy), value: isPulsing)
        }
        .allowsHitTesting(false)
        .onChange(of: trigger) { _, newValue in
            guard newValue > 0, !isFrozen else { return }
            isPulsing = true
            Task { @MainActor in
                try? await Task.sleep(for: .milliseconds(520))
                isPulsing = false
            }
        }
        .accessibilityHidden(true)
    }
}
