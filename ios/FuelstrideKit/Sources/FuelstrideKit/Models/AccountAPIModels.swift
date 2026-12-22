import Foundation

public struct RequestOtpBody: Codable, Equatable, Sendable {
    public let email: String

    public init(email: String) {
        self.email = email
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case email
    }
}

public struct VerifyOtpBody: Codable, Equatable, Sendable {
    public let email: String
    public let code: String

    public init(email: String, code: String) {
        self.email = email
        self.code = code
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case email, code
    }
}

public struct RefreshTokenBody: Codable, Equatable, Sendable {
    public let refreshToken: String

    public init(refreshToken: String) {
        self.refreshToken = refreshToken
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case refreshToken
    }
}

public struct LogoutBody: Codable, Equatable, Sendable {
    public let refreshToken: String

    public init(refreshToken: String) {
        self.refreshToken = refreshToken
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case refreshToken
    }
}

public struct AuthTokens: Codable, Equatable, Sendable {
    public let accessToken: String
    public let refreshToken: String

    public init(accessToken: String, refreshToken: String) {
        self.accessToken = accessToken
        self.refreshToken = refreshToken
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case accessToken, refreshToken
    }
}

/// Which ways to sign in the server has switched on.
public struct SignInMethodsResponse: Codable, Equatable, Sendable {
    public let google: Bool
    public let emailCode: Bool

    public init(google: Bool, emailCode: Bool) {
        self.google = google
        self.emailCode = emailCode
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case google, emailCode
    }
}

public struct StartGoogleSignInBody: Codable, Equatable, Sendable {
    public let codeChallenge: String

    public init(codeChallenge: String) {
        self.codeChallenge = codeChallenge
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case codeChallenge
    }
}

public struct StartGoogleSignInResponse: Codable, Equatable, Sendable {
    public let authorizationUrl: String
    public let state: String

    public init(authorizationUrl: String, state: String) {
        self.authorizationUrl = authorizationUrl
        self.state = state
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case authorizationUrl, state
    }
}

public struct CompleteGoogleSignInBody: Codable, Equatable, Sendable {
    public let code: String
    public let codeVerifier: String

    public init(code: String, codeVerifier: String) {
        self.code = code
        self.codeVerifier = codeVerifier
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case code, codeVerifier
    }
}

public struct VerifyOtpResponse: Codable, Equatable, Sendable {
    public let accessToken: String
    public let refreshToken: String
    public let user: User

    public init(accessToken: String, refreshToken: String, user: User) {
        self.accessToken = accessToken
        self.refreshToken = refreshToken
        self.user = user
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case accessToken, refreshToken, user
    }
}

public struct MeResponse: Codable, Equatable, Sendable {
    public let user: User
    public let profile: Profile

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case user, profile
    }
}

public struct UpdateMeBody: Codable, Equatable, Sendable {
    public let displayName: String?
    public let birthYear: Int?
    public let sex: Sex?
    public let heightCm: Double?
    public let weightKg: Double?
    public let timeZone: String?
    public let locale: String?
    public let energyUnit: EnergyUnit?
    public let dietary: DietaryPrefs?
    public let householdSize: Int?
    public let weeklyGroceryBudgetCents: Int?

    public init(
        displayName: String? = nil,
        birthYear: Int? = nil,
        sex: Sex? = nil,
        heightCm: Double? = nil,
        weightKg: Double? = nil,
        timeZone: String? = nil,
        locale: String? = nil,
        energyUnit: EnergyUnit? = nil,
        dietary: DietaryPrefs? = nil,
        householdSize: Int? = nil,
        weeklyGroceryBudgetCents: Int? = nil
    ) {
        self.displayName = displayName
        self.birthYear = birthYear
        self.sex = sex
        self.heightCm = heightCm
        self.weightKg = weightKg
        self.timeZone = timeZone
        self.locale = locale
        self.energyUnit = energyUnit
        self.dietary = dietary
        self.householdSize = householdSize
        self.weeklyGroceryBudgetCents = weeklyGroceryBudgetCents
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case displayName, birthYear, sex, heightCm, weightKg, timeZone, locale
        case energyUnit, dietary, householdSize, weeklyGroceryBudgetCents
    }
}

public struct UpdateConsentBody: Codable, Equatable, Sendable {
    public let aiProcessing: Bool
    public let aiSources: [SourceId]

    public init(aiProcessing: Bool, aiSources: [SourceId]) {
        self.aiProcessing = aiProcessing
        self.aiSources = aiSources
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case aiProcessing, aiSources
    }
}

public struct AccountExportResponse: Codable, Equatable, Sendable {
    public let exportedAt: String
    public let user: User
    public let profile: Profile
    public let consent: Consent
    public let goals: [Goal]
    public let workouts: [Workout]
    public let samples: [MetricSample]
    public let sleepSessions: [SleepSession]
    public let dailySummaries: [DailySummary]
    public let trainingPlans: [TrainingPlan]
    public let mealPlans: [MealPlan]
    public let recipes: [Recipe]
    public let groceryLists: [GroceryList]
    public let pantryItems: [PantryItem]
    public let priceObservations: [PriceObservation]
    public let proposals: [Proposal]

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case exportedAt, user, profile, consent, goals, workouts, samples
        case sleepSessions, dailySummaries, trainingPlans, mealPlans, recipes
        case groceryLists, pantryItems, priceObservations, proposals
    }
}
