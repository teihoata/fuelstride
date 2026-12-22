package nz.fuelstride.app.feature.onboarding

/** Everything the onboarding flow needs from the app and the data layer. */
data class OnboardingDependencies(
    val progressRepository: OnboardingProgressRepository,
    val gateway: OnboardingGateway,
    val healthReader: HealthConnectPermissionReader,
    val syncRunner: OnboardingSyncRunner,
    val googleSignIn: GoogleSignInSession = GoogleSignInSession()
)
