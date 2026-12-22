import Foundation

/// The VoiceOver order of a screen's parts. Views pass `priority` to
/// `accessibilitySortPriority`, so the spoken order is the order written here.
public enum ReadingPart: CaseIterable, Sendable {
    /// Back and progress controls.
    case navigation
    /// The label above the headline.
    case eyebrow
    /// The spoken headline.
    case headline
    /// The one line under the headline.
    case detail
    /// Everything else: the controls, the conversation, the lists.
    case content

    /// Higher is read first.
    public var priority: Double {
        switch self {
        case .navigation: 50
        case .eyebrow: 40
        case .headline: 30
        case .detail: 20
        case .content: 10
        }
    }
}

/// Spoken and written summaries for the screens with a hero.
public enum HeroSummary {
    /// The hero read as one sentence: eyebrow, headline, then detail.
    public static func text(eyebrow: String, headline: String, detail: String?) -> String {
        [eyebrow, headline, detail]
            .compactMap { $0?.trimmingCharacters(in: .whitespacesAndNewlines) }
            .filter { !$0.isEmpty }
            .map { $0.last.map { ".!?".contains($0) } == true ? $0 : $0 + "." }
            .joined(separator: " ")
    }

    /// A step counter's spoken value, or an empty string before the numbered steps.
    public static func step(_ number: Int?, of total: Int) -> String {
        guard let number else { return "" }
        return "Step \(number) of \(total)"
    }
}
