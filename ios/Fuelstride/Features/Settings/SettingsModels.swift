import Foundation
import FuelstrideDesign
import FuelstrideKit

/// Navigation destinations inside Settings.
enum SettingsRoute: Hashable {
    case account
    case connections
    case ai
    case privacy
    case agents
    case appearance
    case about
}

/// One state shape for every Settings screen.
enum SettingsScreenState<Value: Equatable & Sendable>: Equatable, Sendable {
    case loading
    case content(Value, isStale: Bool)
    case empty
    case error(SettingsError)

    var value: Value? {
        if case .content(let value, _) = self {
            return value
        }
        return nil
    }

    var isStale: Bool {
        if case .content(_, let isStale) = self {
            return isStale
        }
        return false
    }
}

/// A Settings failure shown in a banner or error state.
enum SettingsError: Equatable, Sendable {
    case offline
    case api(APIErrorCode)
    case message(String)

    var message: String {
        switch self {
        case .offline:
            "You're offline. Connect to the internet and try again."
        case .api(let code):
            apiMessage(code)
        case .message(let text):
            text
        }
    }

    // swiftlint:disable:next cyclomatic_complexity
    private func apiMessage(_ code: APIErrorCode) -> String {
        switch code {
        case .unauthorized:
            "Your session has expired. Sign out and sign in again."
        case .forbidden:
            "You don't have access to that."
        case .validationError:
            "Check what you entered and try again."
        case .notFound:
            "We couldn't find that. Try again."
        case .conflict:
            "Something changed. Refresh and try again."
        case .rateLimited:
            "Too many tries. Wait a minute, then try again."
        case .featureUnavailable:
            "This isn't available right now. Try again later."
        case .payloadTooLarge:
            "That file is too large. Try a smaller file."
        case .unsupportedMediaType:
            "That file type isn't supported. Use FIT, GPX or TCX."
        case .consentRequired:
            "Turn on AI features for this source first."
        case .upstreamError, .internalError:
            "Something went wrong on our side. Try again."
        }
    }
}

enum SettingsNoticeKind: Equatable, Sendable {
    case info
    case success
    case warning
    case error

    var noticeKind: NoticeKind {
        switch self {
        case .info: .info
        case .success: .success
        case .warning: .warning
        case .error: .error
        }
    }
}

/// A short message shown above Settings content.
struct SettingsNotice: Equatable, Sendable {
    let kind: SettingsNoticeKind
    let title: String
    let message: String?

    init(kind: SettingsNoticeKind, title: String, message: String? = nil) {
        self.kind = kind
        self.title = title
        self.message = message
    }
}

/// The loaded account summary on the Settings root.
struct SettingsRootContent: Equatable, Sendable {
    let email: String
    let displayName: String?
    let connectionsSummary: String

    init(
        email: String,
        displayName: String?,
        connectionsSummary: String = "Apple Health and connected services"
    ) {
        self.email = email
        self.displayName = displayName
        self.connectionsSummary = connectionsSummary
    }
}

/// The account screen's loaded content.
struct SettingsAccountContent: Equatable, Sendable {
    let user: User
    let profile: Profile

    var email: String { user.email }

    var memberSinceText: String {
        SettingsFormat.dateTimeOrDate(user.createdAt) ?? user.createdAt
    }

    var displayNameText: String {
        profile.displayName ?? "Not set"
    }

    var birthYearText: String {
        profile.birthYear.map(String.init) ?? "Not set"
    }

    var sexText: String {
        profile.sex.map(SettingsLabels.sex) ?? "Not set"
    }

    var heightText: String {
        profile.heightCm.map { "\(SettingsFormat.number($0)) cm" } ?? "Not set"
    }

    var weightText: String {
        profile.weightKg.map { "\(SettingsFormat.number($0)) kg" } ?? "Not set"
    }
}

/// Apple Health access and the most recent successful sync.
struct SettingsHealthInfo: Equatable, Sendable {
    let authorization: HealthAuthorizationState
    let lastSyncAt: Date?

    var isConnected: Bool {
        authorization == .authorized
    }

    var statusTitle: String {
        switch authorization {
        case .authorized: "Connected"
        case .notDetermined: "Not connected"
        case .denied: "Not connected"
        case .unavailable, .notAllowedForApp: "Not available"
        }
    }

    var statusMessage: String {
        switch authorization {
        case .authorized:
            "Fuelstride reads workouts, heart rate, sleep, steps, VO2 max and body measurements."
        case .notDetermined:
            "Allow access so Fuelstride can read your Apple Health data."
        case .denied:
            "Access is off. You can turn it on in the Health app or in iOS Settings."
        case .unavailable:
            "This device doesn't provide Apple Health data."
        case .notAllowedForApp:
            "Apple Health is not available to this copy of the app. Import an export from the Health "
                + "app below instead."
        }
    }

    var lastSyncText: String {
        guard let lastSyncAt else {
            return authorization == .authorized ? "Not synced yet" : "Not connected"
        }
        return "Last sync \(SettingsFormat.dateTime(lastSyncAt))"
    }
}

/// The result of a Settings-initiated health sync.
enum SettingsHealthSyncResult: Equatable, Sendable {
    case success(Date?)
    case inProgress
    case failure(SettingsError)
}

/// The privacy screen's loaded content.
struct SettingsPrivacyContent: Equatable, Sendable {
    let aiProcessing: Bool
    let availableSources: [SourceId]
    let selectedSources: Set<SourceId>
    let withheldSources: [SourceId]

    func isSelected(_ source: SourceId) -> Bool {
        selectedSources.contains(source)
    }
}

/// A JSON export ready to share through the system share sheet.
struct SettingsExportFile: Identifiable, Equatable, Sendable {
    let id: String
    let name: String
    let url: URL

    init(name: String, url: URL) {
        self.id = name
        self.name = name
        self.url = url
    }
}

/// The agents screen's loaded content.
struct SettingsAgentsContent: Equatable, Sendable {
    let tokens: [AccessToken]
    let mcpEndpoint: String
}

/// A newly created personal access token, shown once.
struct SettingsCreatedToken: Identifiable, Equatable, Sendable {
    let token: AccessToken
    let secret: String

    var id: String { token.id }
    var name: String { token.name }
    var scopes: [AccessTokenScope] { token.scopes }
}

/// The appearance screen's loaded content.
struct SettingsAppearanceContent: Equatable, Sendable {
    let energyUnit: EnergyUnit
}

struct SettingsAboutEntry: Identifiable, Equatable, Sendable {
    let id: String
    let title: String
    let body: String
}

/// Static About content read from the app bundle and the project documents.
struct SettingsAboutContent: Equatable, Sendable {
    let version: String
    let build: String
    let licences: [SettingsAboutEntry]
    let attributions: [SettingsAboutEntry]
    let disclaimer: String

    var versionText: String {
        build.isEmpty ? "Version \(version)" : "Version \(version) (\(build))"
    }

    static func current(bundle: Bundle = .main) -> SettingsAboutContent {
        let version = bundle.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "0.3.0"
        let build = bundle.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? ""
        return SettingsAboutContent(
            version: version,
            build: build,
            licences: Self.licences,
            attributions: Self.attributions,
            disclaimer: Self.disclaimer
        )
    }

    static let licences: [SettingsAboutEntry] = [
        SettingsAboutEntry(
            id: "mit",
            title: "Fuelstride",
            body: "Released under the MIT licence. You may use, copy, change and share the app's source code."
        )
    ]

    static let attributions: [SettingsAboutEntry] = [
        SettingsAboutEntry(
            id: "foodfiles",
            title: "New Zealand FOODfiles",
            body: "Food composition data comes from the New Zealand FOODfiles, used unaltered and attributed."
        ),
        SettingsAboutEntry(
            id: "stats-nz",
            title: "Stats NZ",
            body: "National average grocery prices are estimates based on Stats NZ Food Price Index data."
        ),
        SettingsAboutEntry(
            id: "providers",
            title: "Connected services",
            body: "Oura, WHOOP, Polar, Withings, Garmin, Strava and Google Health are trademarks of their owners. "
                + "Fuelstride is not affiliated with or endorsed by them."
        )
    ]

    static let disclaimer = "Fuelstride helps you plan training and meals from your own data. "
        + "It is not medical advice, and the coach is not a clinician. Talk to a health professional "
        + "about injury, illness or any health concern. On an iPhone that supports Apple "
        + "Intelligence, the on-device coach runs on your phone and its conversation stays there."
}
