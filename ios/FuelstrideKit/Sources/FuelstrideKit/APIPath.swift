import Foundation

/// Builds paths for the Fuelstride API.
public enum APIPath {
    /// The version prefix every Fuelstride API route starts with.
    public static let version = "v1"

    /// Builds an absolute API path from a route fragment.
    ///
    ///     APIPath.path("workouts")   // "/v1/workouts"
    ///     APIPath.path("/workouts")  // "/v1/workouts"
    ///     APIPath.path("")           // "/v1"
    public static func path(_ route: String) -> String {
        let trimmed = route.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        return trimmed.isEmpty ? "/\(version)" : "/\(version)/\(trimmed)"
    }
}
