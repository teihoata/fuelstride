import Foundation

/// The SF Symbols Fuelstride uses, in one mapping.
///
/// The raw value is the SF Symbol name. Views choose a symbol through this type so the mapping
/// stays in one place and can be checked without rendering.
public enum FuelstrideSymbol: String, CaseIterable, Sendable {
    // Tabs
    case today = "sun.max"
    case train = "figure.run"
    case fuel = "fork.knife"
    case shop = "cart"
    case coach = "bubble.left.and.bubble.right"

    // Settings and account
    case settings = "gearshape"
    case appearance = "paintpalette"
    case connections = "link"
    case privacy = "hand.raised"
    case agents = "sparkles"
    case ai = "key.fill"
    case about = "info.circle"
    case account = "person.crop.circle"
    case signOut = "rectangle.portrait.and.arrow.right"
    case exportData = "tray.and.arrow.up"
    case delete = "trash"

    // Actions
    case add = "plus"
    case remove = "minus"
    case close = "xmark"
    case check = "checkmark"
    case chevronRight = "chevron.right"
    case chevronDown = "chevron.down"
    case search = "magnifyingglass"
    case share = "square.and.arrow.up"
    case copy = "doc.on.doc"
    case refresh = "arrow.clockwise"
    case filter = "line.3.horizontal.decrease"
    case edit = "pencil"
    case more = "ellipsis"
    case camera = "camera"
    case photoLibrary = "photo.on.rectangle"
    case barcode = "barcode.viewfinder"
    case document = "doc"
    case play = "play.fill"
    case pause = "pause.fill"
    case skip = "forward.end"
    case star = "star"

    // Health, training, nutrition and groceries
    case heart = "heart.fill"
    case sleep = "bed.double.fill"
    case recovery = "heart.circle"
    case energy = "flame.fill"
    case protein = "bolt.fill"
    case carbs = "leaf.fill"
    case fat = "drop.fill"
    case fibre = "square.grid.3x3.fill"
    case fluid = "drop"
    case steps = "figure.walk"
    case distance = "map"
    case time = "clock"
    case calendar = "calendar"
    case workout = "figure.strengthtraining.traditional"
    case ride = "figure.outdoor.cycle"
    case swim = "figure.pool.swim"
    case hike = "figure.hiking"
    case row = "figure.rower"
    case yoga = "figure.yoga"
    case pilates = "figure.pilates"
    case hiit = "figure.highintensity.intervaltraining"
    case ski = "figure.skiing.downhill"
    case paddle = "oar.2.crossed"
    case teamSport = "sportscourt"
    case plan = "list.bullet"
    case trend = "chart.line.uptrend.xyaxis"
    case proposal = "text.bubble"
    case pantry = "shippingbox"
    case receipt = "receipt"
    case price = "tag"
    case groceryList = "basket"
    case warning = "exclamationmark.triangle"
    case error = "xmark.octagon"
    case info = "info.circle.fill"
    case success = "checkmark.circle"
    case toast = "bell"

    /// The SF Symbol name.
    public var systemName: String { rawValue }

    /// A plain default accessibility label for the symbol.
    public var defaultLabel: String {
        Self.labels[self] ?? rawValue
    }

    private static let labels: [FuelstrideSymbol: String] = [
        .today: "Today",
        .train: "Train",
        .fuel: "Fuel",
        .shop: "Shop",
        .coach: "Coach",
        .settings: "Settings",
        .appearance: "Appearance",
        .connections: "Connections",
        .privacy: "Privacy and data",
        .agents: "Agents",
        .ai: "AI key",
        .about: "About",
        .account: "Account",
        .signOut: "Sign out",
        .exportData: "Export data",
        .delete: "Delete",
        .add: "Add",
        .remove: "Remove",
        .close: "Close",
        .check: "Done",
        .chevronRight: "Next",
        .chevronDown: "Show more",
        .search: "Search",
        .share: "Share",
        .copy: "Copy",
        .refresh: "Refresh",
        .filter: "Filter",
        .edit: "Edit",
        .more: "More",
        .camera: "Camera",
        .photoLibrary: "Photos",
        .barcode: "Scan barcode",
        .document: "File",
        .play: "Start",
        .pause: "Pause",
        .skip: "Skip",
        .star: "Favourite",
        .heart: "Heart rate",
        .sleep: "Sleep",
        .recovery: "Recovery",
        .energy: "Energy",
        .protein: "Protein",
        .carbs: "Carbohydrate",
        .fat: "Fat",
        .fibre: "Fibre",
        .fluid: "Fluid",
        .steps: "Steps",
        .distance: "Distance",
        .time: "Time",
        .calendar: "Calendar",
        .workout: "Workout",
        .ride: "Ride",
        .swim: "Swim",
        .hike: "Hike",
        .row: "Row",
        .yoga: "Yoga",
        .pilates: "Pilates",
        .hiit: "HIIT",
        .ski: "Ski",
        .paddle: "Paddle",
        .teamSport: "Team sport",
        .plan: "Plan",
        .trend: "Trend",
        .proposal: "Proposal",
        .pantry: "Pantry",
        .receipt: "Receipt",
        .price: "Price",
        .groceryList: "Grocery list",
        .warning: "Warning",
        .error: "Error",
        .info: "Information",
        .success: "Success",
        .toast: "Notification"
    ]
}
