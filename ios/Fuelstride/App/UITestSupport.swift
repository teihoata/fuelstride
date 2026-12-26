#if DEBUG
import Foundation
import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// Debug-only hooks the UI test target drives through launch environment variables.
@MainActor
enum UITestSupport {
    static let isActive: Bool = environment["FUELSTRIDE_UI_TEST"] == "1"
    static let startsSignedIn: Bool = environment["FUELSTRIDE_UI_TEST_SESSION"] == "1"
    static let startsOnMain: Bool = environment["FUELSTRIDE_UI_TEST_ONBOARDED"] == "1"
    static let resetsState: Bool = environment["FUELSTRIDE_UI_TEST_RESET"] == "1"
    static let forceReduceMotion: Bool = environment["FUELSTRIDE_UI_TEST_REDUCE_MOTION"] == "1"
    static let forceReduceTransparency: Bool = environment["FUELSTRIDE_UI_TEST_REDUCE_TRANSPARENCY"] == "1"
    static let forceLargestText: Bool = environment["FUELSTRIDE_UI_TEST_LARGEST_TEXT"] == "1"
    /// Offers Garmin with a personal key in the connection list.
    static let offersGarminKey: Bool = environment["FUELSTRIDE_UI_TEST_GARMIN"] == "1"
    static let showsGallery: Bool = environment["FUELSTRIDE_UI_TEST_GALLERY"] == "1"
    /// Fails the first grocery-list reads so a UI test can check the Shop tab's recovery from empty.
    static let failsShopEmpty: Bool = environment["FUELSTRIDE_UI_TEST_SHOP_EMPTY"] == "1"

    static let tokenStore = InMemoryTokenStore(
        tokens: startsSignedIn
            ? AuthTokens(accessToken: "ui-access-token", refreshToken: "ui-refresh-token")
            : nil
    )
    static let transport = UITestStubTransport(
        offersGarminKey: offersGarminKey,
        isNewAccount: !startsOnMain,
        failsShopEmpty: failsShopEmpty
    )

    static func prepare(defaults: UserDefaults = .standard) {
        guard isActive else { return }
        if resetsState, let domain = Bundle.main.bundleIdentifier {
            defaults.removePersistentDomain(forName: domain)
        }
    }

    static func configure<Content: View>(_ content: Content) -> some View {
        content.modifier(UITestEnvironmentModifier())
    }

    private static let environment: [String: String] = ProcessInfo.processInfo.environment
}

@MainActor
private struct UITestEnvironmentModifier: ViewModifier {
    @ViewBuilder
    func body(content: Content) -> some View {
        let overrides = AccessibilityOverrides(
            reduceMotion: UITestSupport.forceReduceMotion ? true : nil,
            reduceTransparency: UITestSupport.forceReduceTransparency ? true : nil
        )
        let withAccessibility = content
            .environment(\.accessibilityOverrides, overrides)
        if UITestSupport.forceLargestText {
            withAccessibility.dynamicTypeSize(.accessibility5)
        } else {
            withAccessibility
        }
    }
}

/// A browser sheet that comes straight back signed in, with the `state` it was opened with.
struct UITestWebAuthenticator: WebAuthenticating {
    func authenticate(url: URL, callbackScheme: String, privateSession: Bool) async -> URL? {
        let state = URLComponents(url: url, resolvingAgainstBaseURL: false)?
            .queryItems?.first { $0.name == "state" }?.value ?? ""
        return URL(string: "\(callbackScheme)://auth/callback?code=ui-code&state=\(state)")
    }
}

/// Apple Health double for onboarding and Settings in UI tests.
struct UITestHealthSource: HealthSource {
    func requestAuthorization() async throws -> HealthPermissionStatus {
        .requested
    }
}

/// Apple Health double for the Settings Connections screen in UI tests.
struct UITestSettingsHealthService: SettingsHealthService {
    private static let lastSync = Date(timeIntervalSince1970: 1_797_719_600)

    func status() async -> SettingsHealthInfo {
        SettingsHealthInfo(authorization: .authorized, lastSyncAt: Self.lastSync)
    }

    func requestAuthorization() async -> HealthAuthorizationState {
        .authorized
    }

    func syncNow() async -> SettingsHealthSyncResult {
        .success(Self.lastSync)
    }
}

/// Answers every API call from the generated contract fixtures, with dates moved to today
/// so the Today, Train and Fuel screens show content whichever day the tests run.
final class UITestStubTransport: HTTPTransport, @unchecked Sendable {
    private let today: String
    private let nextWeek: String
    private let garmin: UITestGarminStub?
    private let profile = UITestProfileStub()

    /// An account going through onboarding has no goal yet, so the Goal step starts empty.
    private let isNewAccount: Bool
    /// The Today tab reads the grocery list once on launch; the Shop tab's first read is next.
    private var shopFailuresLeft: Int

    init(
        offersGarminKey: Bool = false,
        isNewAccount: Bool = false,
        failsShopEmpty: Bool = false
    ) {
        self.isNewAccount = isNewAccount
        shopFailuresLeft = failsShopEmpty ? 2 : 0
        garmin = offersGarminKey ? UITestGarminStub() : nil
        let formatter = DateFormatter()
        formatter.calendar = Calendar(identifier: .gregorian)
        formatter.timeZone = TimeZone(identifier: "Pacific/Auckland")
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.dateFormat = "yyyy-MM-dd"
        today = formatter.string(from: Date())
        nextWeek = formatter.string(from: Date().addingTimeInterval(7 * 24 * 60 * 60))
    }

    func data(for request: URLRequest) async throws -> (Data, HTTPURLResponse) {
        guard let url = request.url else {
            throw URLError(.badURL)
        }
        let method = request.httpMethod ?? "GET"
        let body = request.httpBody.flatMap { String(data: $0, encoding: .utf8) } ?? ""
        let (status, data) = garmin?.response(method: method, path: url.path, body: body)
            ?? response(method: method, path: url.path, body: body)
        guard let response = HTTPURLResponse(
            url: url,
            statusCode: status,
            httpVersion: "HTTP/1.1",
            headerFields: ["Content-Type": "application/json"]
        ) else {
            throw URLError(.badServerResponse)
        }
        return (data, response)
    }

    func stream(
        for request: URLRequest
    ) async throws -> (AsyncThrowingStream<String, Error>, HTTPURLResponse) {
        guard let url = request.url,
              let response = HTTPURLResponse(
                  url: url,
                  statusCode: 200,
                  httpVersion: "HTTP/1.1",
                  headerFields: ["Content-Type": "text/event-stream"]
              )
        else {
            throw URLError(.badServerResponse)
        }
        let lines = AsyncThrowingStream<String, Error> { continuation in
            let events = [
                #"data: {"type":"tool_activity","tool":"get_profile_and_goal","# +
                    #""status":"completed","summary":"Read your profile and goal"}"#,
                "",
                #"data: {"type":"text_delta","delta":"Here is your plan."}"#,
                "",
                #"data: {"type":"done","messageId":"01936c8e-1c2a-7000-8000-000000000099"}"#,
                ""
            ]
            for line in events {
                continuation.yield(line)
            }
            continuation.finish()
        }
        return (lines, response)
    }

    // swiftlint:disable:next cyclomatic_complexity function_body_length
    private func response(method: String, path: String, body: String) -> (Int, Data) {
        if shopFailuresLeft > 0, method == "GET", path == "/v1/grocery-lists" {
            shopFailuresLeft -= 1
            let error = #"{"error":{"code":"not_found","message":"No grocery lists yet."}}"#
            return (404, Data(error.utf8))
        }
        switch (method, path) {
        case ("GET", "/v1/me"):
            return profile.response(patch: nil, base: fixture("get-me.response.json"))
        case ("PATCH", "/v1/me"):
            return profile.response(patch: body, base: fixture("update-me.response.json"))
        case ("DELETE", "/v1/me"):
            return (204, Data())
        case ("GET", "/v1/me/consent"):
            return fixture("get-consent.response.json")
        case ("GET", "/v1/settings/ai"):
            return fixture("get-ai-settings.response.json")
        case ("PUT", "/v1/settings/ai"):
            return fixture("update-ai-settings.response.json")
        case ("DELETE", "/v1/settings/ai"):
            return (204, Data())

        case ("PUT", "/v1/me/consent"):
            return consentResponse(body: body)
        case ("GET", "/v1/me/export"):
            return fixture("export-account.response.json")
        // Not the contract fixture: it has email off, and the onboarding UI test walks both ways in.
        case ("GET", "/v1/auth/methods"):
            return (200, Data(#"{"google":true,"emailCode":true}"#.utf8))
        case ("POST", "/v1/auth/google/start"):
            return fixture("start-google-sign-in.response.json")
        case ("POST", "/v1/auth/google/complete"):
            return fixture("complete-google-sign-in.response.json")
        case ("POST", "/v1/auth/otp/request"):
            return fixture("request-otp.response.json")
        case ("POST", "/v1/auth/otp/verify"):
            return fixture("verify-otp.response.json")
        case ("POST", "/v1/auth/refresh"):
            return (200, Data(#"{"accessToken":"ui-access-token","refreshToken":"ui-refresh-token"}"#.utf8))
        case ("POST", "/v1/auth/logout"):
            return fixture("logout.response.json")
        case ("GET", "/v1/connections"):
            return fixture("list-connections.response.json")
        case ("GET", "/v1/goals/current"):
            return isNewAccount
                ? (200, Data(#"{"goal":null}"#.utf8))
                : fixture("current-goal.response.json")
        case ("GET", "/v1/goals"):
            return isNewAccount
                ? (200, Data(#"{"items":[],"nextCursor":null}"#.utf8))
                : fixture("list-goals.response.json")
        case ("POST", "/v1/goals"):
            return fixture("create-goal.response.json")
        case ("POST", "/v1/plans/generate"):
            return fixture("generate-training-plan.response.json")
        case ("GET", "/v1/plans/active"):
            return fixture("get-active-plan.response.json")
        case ("GET", "/v1/daily"):
            return fixture("get-daily.response.json")
        case ("GET", "/v1/workouts"):
            return fixture("list-workouts.response.json")
        case ("GET", "/v1/insights/fitness"): return fixture("get-fitness-trend.response.json")
        case ("GET", "/v1/insights/training"):
            return fixture("get-training-insights.response.json")
        case ("GET", "/v1/insights/weekly-review"):
            return fixture("get-weekly-review.response.json")
        case ("GET", "/v1/nutrition/targets"):
            return fixture("get-nutrition-targets.response.json")
        case ("GET", "/v1/meal-plans/current"):
            return fixture("get-current-meal-plan.response.json")
        case ("GET", "/v1/nutrition/refuel"):
            return (404, Data(#"{"error":{"code":"not_found","message":"Nothing to refuel after right now."}}"#.utf8))
        case ("GET", "/v1/meal-plans/next"):
            return fixture("get-next-meal-plan.response.json")
        case ("POST", "/v1/meal-plans/generate"):
            return fixture("generate-meal-plan.response.json")
        case ("GET", "/v1/recipes"):
            return fixture("list-recipes.response.json")
        case ("GET", "/v1/proposals"):
            return fixture("list-proposals.response.json")
        case ("GET", "/v1/grocery-lists"):
            return fixture("list-grocery-lists.response.json")
        case ("POST", "/v1/grocery-lists"):
            return fixture("create-grocery-list.response.json")
        case ("GET", "/v1/pantry"):
            return fixture("list-pantry.response.json")
        case ("POST", "/v1/pantry"):
            return fixture("create-pantry-item.response.json")
        case ("GET", "/v1/retailers"):
            return fixture("list-retailers.response.json")
        case ("POST", "/v1/prices"):
            return fixture("create-price.response.json")
        case ("POST", "/v1/receipts"):
            return fixture("scan-receipt.response.json")
        case ("GET", "/v1/coach/threads"):
            return fixture("list-coach-threads.response.json")
        case ("POST", "/v1/coach/threads"):
            return fixture("create-coach-thread.response.json")
        case ("GET", "/v1/access-tokens"):
            return fixture("list-access-tokens.response.json")
        case ("POST", "/v1/access-tokens"):
            return fixture("create-access-token.response.json")
        case ("POST", "/v1/imports/file"):
            return fixture("import-file.response.json")
        case ("POST", "/v1/ingest/batch"):
            return fixture("ingest-batch.response.json")
        default:
            return dynamicResponse(method: method, path: path)
        }
    }

    // swiftlint:disable:next cyclomatic_complexity
    private func dynamicResponse(method: String, path: String) -> (Int, Data) {
        if path.hasPrefix("/v1/grocery-lists/") {
            return groceryListResponse(method: method, path: path)
        }
        if path.hasPrefix("/v1/recipes/") {
            return fixture("get-recipe.response.json")
        }
        if path.hasPrefix("/v1/plans/") {
            if path.contains("/workouts/") {
                return fixture("update-planned-workout.response.json")
            }
            return fixture("get-training-plan.response.json")
        }
        if path.hasPrefix("/v1/coach/threads/") {
            return fixture("get-coach-thread.response.json")
        }
        if path.hasPrefix("/v1/proposals/") {
            if path.hasSuffix("/accept") {
                return fixture("accept-proposal.response.json")
            }
            if path.hasSuffix("/reject") {
                return fixture("reject-proposal.response.json")
            }
            return fixture("list-proposals.response.json")
        }
        if path.hasPrefix("/v1/goals/") {
            if method == "DELETE" {
                return (204, Data())
            }
            return fixture("update-goal.response.json")
        }
        if path.hasPrefix("/v1/workouts/") {
            return fixture("get-workout.response.json")
        }
        if path.hasPrefix("/v1/meal-plans/") {
            return fixture("update-meal-plan.response.json")
        }
        if path.hasPrefix("/v1/pantry/") {
            if method == "DELETE" {
                return (204, Data())
            }
            return fixture("update-pantry-item.response.json")
        }
        if path.hasPrefix("/v1/access-tokens/") {
            return (204, Data())
        }
        if path.hasPrefix("/v1/connections/") {
            if method == "POST" {
                return fixture("start-connection.response.json")
            }
            if method == "DELETE" {
                return (204, Data())
            }
            return fixture("connection-callback.response.json")
        }
        if path.hasPrefix("/v1/jobs/") {
            return fixture("get-job.response.json")
        }
        let message = #"{"error":{"code":"not_found","message":"No UI test response for \#(method) \#(path)"}}"#
        return (404, Data(message.utf8))
    }

    private func groceryListResponse(method: String, path: String) -> (Int, Data) {
        let rest = String(path.dropFirst("/v1/grocery-lists/".count))
        if rest.hasSuffix("/estimate") {
            return fixture("get-grocery-estimate.response.json")
        }
        if rest.contains("/items/") {
            return fixture("update-grocery-item.response.json")
        }
        if rest == "create" {
            return fixture("create-grocery-list.response.json")
        }
        if method == "PATCH" {
            return fixture("update-grocery-list.response.json")
        }
        return fixture("get-grocery-list.response.json")
    }

    private func consentResponse(body: String) -> (Int, Data) {
        let enabled = !body.contains(#""aiProcessing":false"#) && !body.contains(#""aiProcessing": false"#)
        let base = enabled ? "get-consent.response.json" : "update-consent.response.json"
        guard var text = UITestFixtures.responses[base] else {
            return (500, Data())
        }
        if !enabled {
            text = text
                .replacingOccurrences(of: #""aiProcessing": true"#, with: #""aiProcessing": false"#)
                .replacingOccurrences(of: #""aiProcessing":true"#, with: #""aiProcessing":false"#)
        }
        return (200, Data(text.utf8))
    }

    private func fixture(_ name: String) -> (Int, Data) {
        guard let raw = UITestFixtures.responses[name] else {
            return (500, Data(#"{"error":{"code":"internal_error","message":"Missing fixture"}}"#.utf8))
        }
        // Next week's plan stays a week after this one, so both can be told apart on any day.
        let dated = name == "get-next-meal-plan.response.json"
            ? raw.replacingOccurrences(of: "2026-12-28", with: nextWeek)
            : raw
        let rewritten = dated
            .replacingOccurrences(of: "2026-12-22", with: today)
            .replacingOccurrences(of: "2026-12-21", with: today)
            .replacingOccurrences(of: "2026-12-20", with: today)
        return (200, Data(rewritten.utf8))
    }
}
#endif
