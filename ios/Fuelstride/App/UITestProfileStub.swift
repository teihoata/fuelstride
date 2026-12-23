#if DEBUG
import Foundation

/// Keeps the profile fields a test has saved and lays them over the fixture.
final class UITestProfileStub: @unchecked Sendable {
    private let lock = NSLock()
    private var saved: [String: Any] = [:]

    func response(patch: String?, base: (Int, Data)) -> (Int, Data) {
        lock.lock()
        defer { lock.unlock() }
        if let patch, let fields = try? JSONSerialization.jsonObject(with: Data(patch.utf8)) as? [String: Any] {
            saved.merge(fields) { _, new in new }
        }
        guard var response = try? JSONSerialization.jsonObject(with: base.1) as? [String: Any],
              var profile = response["profile"] as? [String: Any]
        else { return base }
        profile.merge(saved) { _, new in new }
        response["profile"] = profile
        return (base.0, (try? JSONSerialization.data(withJSONObject: response)) ?? base.1)
    }
}
#endif
