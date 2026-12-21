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

    /// The SF Symbol for each tab.
    var systemImage: String {
        switch self {
        case .today: "sun.max"
        case .train: "figure.run"
        case .fuel: "fork.knife"
        case .shop: "cart"
        case .coach: "bubble.left.and.bubble.right"
        }
    }
}
