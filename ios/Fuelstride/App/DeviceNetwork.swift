import Foundation
import FuelstrideKit
import Network
import os

/// Whether the phone has a network connection, and the device log of requests that failed.
final class DeviceNetwork: Sendable {
    static let shared = DeviceNetwork()

    private let monitor = NWPathMonitor()
    private let logger = Logger(subsystem: Bundle.main.bundleIdentifier ?? "Fuelstride", category: "requests")

    private init() {
        monitor.start(queue: DispatchQueue(label: "fuelstride.network"))
    }

    var hasConnection: Bool {
        monitor.currentPath.status == .satisfied
    }

    func log(_ failure: RequestFailure) {
        // Public on purpose: the description holds no query, body or identifier.
        logger.error("\(failure.description, privacy: .public)")
    }
}
