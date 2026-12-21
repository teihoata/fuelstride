import Foundation

/// The permission state for the phone's health store.
public enum HealthPermissionStatus: String, Codable, Equatable, Sendable {
    case notAsked
    case requested
    case declined
    case unavailable

    /// A short status line for the Connect sources summary.
    public var label: String {
        switch self {
        case .notAsked: "Not asked"
        case .requested: "Permission asked"
        case .declined: "Not connected"
        case .unavailable: "Not available"
        }
    }
}

/// The health store permission boundary used by onboarding.
///
/// The HealthKit implementation lives in the app target. Plain-Swift tests inject a fake.
public protocol HealthSource: Sendable {
    /// Asks the health store for read access to the data Fuelstride needs.
    func requestAuthorization() async throws -> HealthPermissionStatus
}
