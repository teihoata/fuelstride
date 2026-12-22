import FuelstrideDesign

/// The five top-level destinations, in tab order.
enum AppTab: String, CaseIterable, Identifiable {
    case today
    case train
    case fuel
    case shop
    case coach

    var id: String { rawValue }

    var title: String {
        switch self {
        case .today: "Today"
        case .train: "Train"
        case .fuel: "Fuel"
        case .shop: "Shop"
        case .coach: "Coach"
        }
    }

    /// The generated custom glyph for this tab.
    var glyph: GeneratedTokens.Glyph {
        switch self {
        case .today: GeneratedTokens.Glyphs.today
        case .train: GeneratedTokens.Glyphs.train
        case .fuel: GeneratedTokens.Glyphs.fuel
        case .shop: GeneratedTokens.Glyphs.shop
        case .coach: GeneratedTokens.Glyphs.coach
        }
    }

    /// The energy colour that tints this tab when selected.
    var energy: Energy {
        switch self {
        case .today, .train: .stride
        case .fuel, .shop: .fuel
        case .coach: .dusk
        }
    }
}
