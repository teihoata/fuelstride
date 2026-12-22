import Foundation

/// The written words of the Coach screen's header, suggestions and quiet lines.
public enum CoachCopy {
    public static let eyebrow = "Coach"
    public static let statement = "Ask me about your week."
    /// The short title of the bar once the thread has messages.
    public static let compactTitle = "Your week."
    public static let detail = "The coach reads your data and suggests changes for you to accept."
    /// The standing note shown with the input. The second sentence sits in the header.
    public static let disclaimer = "General guidance, not medical advice"
    public static let disclaimerDetail = "Talk to a health professional about injury or illness."
    /// The note by the input bar, in sentence case.
    public static let guidanceNote = "\(disclaimer). \(disclaimerDetail)"
    public static let suggestions = [
        "How was my week?",
        "What should I eat today?",
        "Can I move my long run?"
    ]

    /// The quiet line for one tool the coach used, saying in words whether it has finished.
    public static func toolLine(label: String, finished: Bool) -> String {
        finished ? "\(label) · done" : "\(label)…"
    }

    /// The same, as VoiceOver says it.
    public static func toolSpoken(label: String, finished: Bool) -> String {
        "\(label), \(finished ? "done" : "in progress")"
    }
}
