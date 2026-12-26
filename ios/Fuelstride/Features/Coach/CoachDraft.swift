import Observation

/// Lets another screen open the coach with a question in its message box. The person still sends it.
@MainActor
@Observable
final class CoachDraft {
    static let shared = CoachDraft()

    private(set) var text: String?
    /// Counts the asks, so asking the same question again still opens the coach.
    private(set) var asks = 0

    func ask(_ question: String) {
        text = question
        asks += 1
    }

    /// The waiting question, once.
    func take() -> String? {
        defer { text = nil }
        return text
    }
}
