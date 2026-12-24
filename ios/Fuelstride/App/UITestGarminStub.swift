#if DEBUG
import Foundation
import FuelstrideKit

/// Garmin with a personal key: a key containing "wrong" is turned away, any other connects and
/// has synced by the next time the list is read.
final class UITestGarminStub: @unchecked Sendable {
    private let lock = NSLock()
    private var status = "disconnected"
    private var isSynced = false

    func response(method: String, path: String, body: String) -> (Int, Data)? {
        lock.lock()
        defer { lock.unlock() }
        switch (method, path) {
        case ("GET", "/v1/connections"):
            let answer = Data(#"{"items":[\#(connection)],"nextCursor":null}"#.utf8)
            isSynced = status == "connected"
            return (200, answer)
        case ("PUT", "/v1/connections/garmin/key"):
            if body.contains("wrong") {
                let error = #"{"error":{"code":"validation_error","message":"Garmin rejected the key."}}"#
                return (400, Data(error.utf8))
            }
            status = "connected"
            isSynced = false
            return (200, Data(connection.utf8))
        case ("DELETE", "/v1/connections/garmin"):
            status = "disconnected"
            isSynced = false
            return (204, Data())
        default:
            return nil
        }
    }

    private var connection: String {
        let synced = isSynced ? #","lastSyncedAt":"2026-12-22T01:00:00Z""# : ""
        return #"{"provider":"garmin","status":"\#(status)","available":true,"attribution":"Garmin","#
            + #""policyNote":null,"connectMethod":"api_key"\#(synced)}"#
    }
}
#endif
