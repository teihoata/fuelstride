import Observation

/// Lets another screen open the coach with a question in its message box. The person still sends it.
@MainActor
@Observable
final class CoachDraft {
    static let shared = CoachDraft()

    private(set) var text: String?

    func ask(_ question: String) {
        text = question
    }

    /// The waiting question, once.
    func take() -> String? {
        defer { text = nil }
        return text
    }
}
