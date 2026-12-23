/// Plain copy for the Garmin key screen, shared by Settings, onboarding and tests.
public enum GarminKeyCopy {
    public static let screenTitle = "Garmin"
    public static let keyPageURLString = "https://connect.garmin.com/app/settings/personalApiToken"

    public static let connectTitle = "Connect Garmin"
    public static let replaceTitle = "Replace your key"
    public static let connectedTitle = "Garmin connected"
    public static let expiredTitle = "Garmin key expired"
    public static let expiredMessage = "Your Garmin key has expired. Make a new one."
    public static let attentionMessage = "Garmin sync needs attention. If it stays this way, replace your key."

    public static let intro =
        "Make your own key on Garmin Connect, and Fuelstride can read your activities and health data from Garmin."
    public static let replaceIntro = "The new key takes over from the old one. Data already synced stays."

    public static let openStepTitle = "Open Garmin Connect"
    public static let openStepDetail = "Sign in on the web and accept the terms."
    public static let openButtonTitle = "Open Garmin Connect"
    public static let lifetimeStepTitle = "Choose how long it lasts"
    public static let lifetimeStepDetail = "One year is the easiest. Garmin emails you before the key runs out."
    public static let copyStepTitle = "Copy the key"
    public static let copyStepDetail = "Copy it straight away, because Garmin shows it only once. Then come back here."

    public static let fieldLabel = "Garmin key"
    public static let fieldPrompt = "Paste or type your key"
    public static let connectButtonTitle = "Connect"
    public static let replaceButtonTitle = "Replace key"
    public static let keepButtonTitle = "Keep my current key"
    public static let checkingMessage = "Checking your key with Garmin…"

    public static let privacyNote =
        "Your key goes to your Fuelstride server, which stores it encrypted. It isn't kept on this phone. "
        + "Garmin data isn't sent to AI unless you allow it."

    public static let firstSyncMessage = "First sync running. Your Garmin data will appear soon."
    public static let savedMessage = "Garmin key saved"

    public static let disconnectButtonTitle = "Disconnect Garmin"
    public static let disconnectConfirmTitle = "Disconnect Garmin?"
    public static let disconnectConfirmMessage =
        "Fuelstride deletes your key and the workouts, sleep and health data it synced from Garmin. "
        + "Your data in Garmin Connect stays. To end the key itself, delete it on Garmin Connect."
    public static let disconnectConfirmAction = "Disconnect"
    public static let disconnectedMessage = "Garmin disconnected. Its synced data was deleted."
    public static let disconnectingMessage = "Disconnecting"
    public static let cancelTitle = "Cancel"

    public static let cardNote = "Uses your own Garmin key. Not sent to AI unless you allow it."

    /// The button on a connection card that opens the key screen.
    public static func cardActionTitle(_ status: ConnectionStatus) -> String {
        switch status {
        case .connected, .error: "Manage key"
        case .needsReauth: "Add a new key"
        case .disconnected: connectButtonTitle
        }
    }
}

/// Why the last Garmin request failed, in the person's words.
public enum GarminKeyProblem: Equatable, Sendable {
    case keyNotAccepted
    case garminUnreachable
    case offline
    case unavailable
    case signedOut
    case server

    init(_ error: APIError) {
        switch error.code {
        case .validationError: self = .keyNotAccepted
        case .upstreamError, .rateLimited: self = .garminUnreachable
        case .featureUnavailable: self = .unavailable
        case .unauthorized: self = .signedOut
        case .forbidden, .consentRequired, .notFound, .conflict, .payloadTooLarge,
             .unsupportedMediaType, .internalError:
            self = .server
        }
    }
}

/// What the person was doing when a request failed.
public enum GarminKeyAction: Equatable, Sendable {
    case checking
    case disconnecting
    case refreshing
}

public struct GarminKeyFailure: Equatable, Sendable {
    public let action: GarminKeyAction
    public let problem: GarminKeyProblem

    public init(action: GarminKeyAction, problem: GarminKeyProblem) {
        self.action = action
        self.problem = problem
    }

    public var title: String {
        switch problem {
        case .keyNotAccepted: "Key not accepted"
        case .garminUnreachable: "Can't reach Garmin"
        case .offline: "You're offline"
        case .unavailable: "Garmin keys are switched off"
        case .signedOut: "Your session has expired"
        case .server: "Something went wrong"
        }
    }

    public var message: String {
        switch problem {
        case .keyNotAccepted:
            "Garmin didn't accept that key, so nothing was saved. Copy the whole key and check it hasn't "
                + "expired, or make a new one."
        case .garminUnreachable:
            action == .checking
                ? "Garmin isn't answering, so your key wasn't saved. Wait a few minutes, then paste it again."
                : "Garmin isn't answering. Wait a few minutes, then try again."
        case .offline:
            switch action {
            case .checking: "Your key wasn't saved. Connect to the internet, then paste it again."
            case .disconnecting: "Connect to the internet, then disconnect again."
            case .refreshing: "Connect to the internet to check your Garmin connection."
            }
        case .unavailable:
            "This server isn't taking Garmin keys right now."
        case .signedOut:
            "Sign in again, then come back to Garmin."
        case .server:
            "Fuelstride couldn't finish that. Try again."
        }
    }
}
