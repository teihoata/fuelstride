import Foundation

extension GeneratedTokens.Seed {
    /// The seeds Appearance offers, in order. `ember` is the earlier name of `gold`, kept so a
    /// saved choice still loads; it is not offered twice.
    public static let choices: [GeneratedTokens.Seed] = [.brand, .ocean, .violet, .rose, .gold]

    /// The offered swatch that stands for this seed.
    public var choice: GeneratedTokens.Seed {
        self == .ember ? .gold : self
    }
}
