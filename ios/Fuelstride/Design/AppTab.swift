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

    /// The symbol from the shared SF Symbols mapping.
    var symbol: FuelstrideSymbol {
        switch self {
        case .today: .today
        case .train: .train
        case .fuel: .fuel
        case .shop: .shop
        case .coach: .coach
        }
    }

    /// The SF Symbol name for each tab.
    var systemImage: String {
        symbol.systemName
    }
}
