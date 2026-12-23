import Foundation
import FuelstrideKit

extension SettingsConnectionsViewModel {
    /// Whether this connection is set up with a personal key rather than a browser sign-in.
    static func usesPersonalKey(_ connection: Connection) -> Bool {
        connection.provider == .garmin && connection.connectMethod == .apiKey && connection.available
    }

    static func visible(_ connections: [Connection]) -> [Connection] {
        connections.filter { connection in
            CloudProviderCatalog.isCloud(connection.provider)
                && (connection.available || connection.status != .disconnected)
        }
    }

    static func sorted(_ connections: [Connection]) -> [Connection] {
        connections.sorted { left, right in
            let leftIndex = CloudProviderCatalog.providers.firstIndex(of: left.provider) ?? Int.max
            let rightIndex = CloudProviderCatalog.providers.firstIndex(of: right.provider) ?? Int.max
            if leftIndex != rightIndex {
                return leftIndex < rightIndex
            }
            return left.provider.rawValue < right.provider.rawValue
        }
    }

    static func disconnectedCopy(of connection: Connection) -> Connection? {
        var object: [String: JSONValue] = [
            "provider": .string(connection.provider.rawValue),
            "status": .string(ConnectionStatus.disconnected.rawValue),
            "available": .bool(connection.available),
            "connectMethod": .string(connection.connectMethod.rawValue),
            "attribution": connection.attribution.map(JSONValue.string) ?? .null,
            "policyNote": connection.policyNote.map(JSONValue.string) ?? .null
        ]
        if let connectedAt = connection.connectedAt {
            object["connectedAt"] = .string(connectedAt)
        }
        if let lastSyncedAt = connection.lastSyncedAt {
            object["lastSyncedAt"] = .string(lastSyncedAt)
        }
        guard let data = try? JSONEncoder().encode(JSONValue.object(object)) else {
            return nil
        }
        return try? StrictJSONDecoder().decode(Connection.self, from: data)
    }
}
