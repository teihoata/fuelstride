import FuelstrideDesign
import SwiftUI

/// The sensory feedback kinds from `docs/DESIGN_LANGUAGE.md` §6.
enum SensoryFeedbackKind: String, CaseIterable, Sendable {
    case selection
    case tap
    case success
    case warning

    /// The SwiftUI sensory feedback this maps to.
    var feedback: SensoryFeedback {
        switch self {
        case .selection: .selection
        case .tap: .impact(weight: .light)
        case .success: .success
        case .warning: .warning
        }
    }
}

/// The motion springs resolved for SwiftUI.
enum DesignMotion {
    /// The spring animation for a generated motion role.
    static func spring(_ role: MotionRole) -> Animation {
        let token = role.token
        return .spring(response: token.response, dampingFraction: token.dampingRatio)
    }

    /// The cross-fade used when Reduce Motion is on.
    static var crossfade: Animation {
        .easeInOut(duration: Motion.crossfadeDuration)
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

private struct SensoryFeedbackConditionModifier<Trigger: Equatable>: ViewModifier {
    let kind: SensoryFeedbackKind
    let trigger: Trigger
    let condition: (Trigger, Trigger) -> Bool

    func body(content: Content) -> some View {
        content.sensoryFeedback(kind.feedback, trigger: trigger, condition: condition)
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

    /// Plays the chosen sensory feedback only when the condition passes for the old and new value.
    func fuelstrideSensoryFeedback<Trigger: Equatable>(
        _ kind: SensoryFeedbackKind,
        trigger: Trigger,
        condition: @escaping (Trigger, Trigger) -> Bool
    ) -> some View {
        modifier(SensoryFeedbackConditionModifier(kind: kind, trigger: trigger, condition: condition))
    }
}
