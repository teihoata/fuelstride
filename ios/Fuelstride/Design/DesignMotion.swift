import FuelstrideDesign
import SwiftUI

/// The sensory feedback kinds from `docs/DESIGN_LANGUAGE.md` §6.
enum SensoryFeedbackKind: String, CaseIterable, Sendable {
    case selection
    case success
    case warning

    /// The SwiftUI sensory feedback this maps to.
    var feedback: SensoryFeedback {
        switch self {
        case .selection: .selection
        case .success: .success
        case .warning: .warning
        }
    }
}

private struct MotionAnimationModifier<Value: Equatable>: ViewModifier {
    let role: MotionRole
    let value: Value

    @Environment(\.accessibilityReduceMotion) private var systemReduceMotion
    @Environment(\.accessibilityOverrides) private var overrides

    func body(content: Content) -> some View {
        let spec = Motion.spec(for: role, reduceMotion: overrides.reduceMotion(system: systemReduceMotion))
        content.animation(animation(for: spec), value: value)
    }

    private func animation(for spec: MotionSpec) -> Animation {
        switch spec.kind {
        case .spring:
            .spring(response: spec.response, dampingFraction: spec.dampingRatio)
        case .crossfade:
            .easeInOut(duration: spec.duration)
        }
    }
}

private struct SensoryFeedbackModifier<Trigger: Equatable>: ViewModifier {
    let kind: SensoryFeedbackKind
    let trigger: Trigger

    func body(content: Content) -> some View {
        content.sensoryFeedback(kind.feedback, trigger: trigger)
    }
}

extension View {
    /// Animates changes with a design-language spring, or a short cross-fade with Reduce Motion on.
    func fuelstrideAnimation<Value: Equatable>(_ role: MotionRole, value: Value) -> some View {
        modifier(MotionAnimationModifier(role: role, value: value))
    }

    /// Plays the chosen sensory feedback whenever the trigger value changes.
    func fuelstrideSensoryFeedback<Trigger: Equatable>(
        _ kind: SensoryFeedbackKind,
        trigger: Trigger
    ) -> some View {
        modifier(SensoryFeedbackModifier(kind: kind, trigger: trigger))
    }
}
