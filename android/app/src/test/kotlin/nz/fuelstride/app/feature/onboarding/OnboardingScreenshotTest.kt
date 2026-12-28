@file:Suppress("MagicNumber", "LongMethod", "TooManyFunctions", "LargeClass")

package nz.fuelstride.app.feature.onboarding

import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.snapshots.Snapshot
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.unit.Density
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import java.time.LocalDate
import java.time.ZoneOffset
import nz.fuelstride.app.feature.settings.AiKeyActions
import nz.fuelstride.app.feature.settings.AiKeyLoadState
import nz.fuelstride.app.feature.settings.AiKeyScreen
import nz.fuelstride.app.feature.settings.AiKeyScreenMode
import nz.fuelstride.app.feature.settings.AiKeyUiState
import nz.fuelstride.app.feature.settings.sampleAiSettings
import nz.fuelstride.core.model.ConnectionStatus
import nz.fuelstride.core.model.SourceId
import nz.fuelstride.design.Appearance
import nz.fuelstride.design.FuelstrideTheme
import nz.fuelstride.design.ThemeSettings
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w411dp-h891dp-xxhdpi")
class OnboardingScreenshotTest {
    @get:Rule
    val composeRule = createComposeRule()

    private val selected = mutableIntStateOf(0)

    private val screens: List<String> = listOf(
        "welcome",
        "sign-in-email",
        "sign-in-code",
        "about-you",
        "goal",
        "connect-sources",
        "ai-consent",
        "ai-key",
        "first-sync",
        "first-plan",
        "sign-in-loading",
        "sign-in-error",
        "connect-sources-loading",
        "connect-sources-error",
        "ai-consent-loading",
        "ai-consent-error",
        "first-sync-done",
        "first-sync-failed",
        "first-plan-empty",
        "sign-in-google",
        "sign-in-google-email",
        "sign-in-google-signing-in",
        "sign-in-google-not-allowed",
        "sign-in-methods-loading",
        "sign-in-methods-offline",
        "sign-in-methods-error",
        "sign-in-not-set-up",
        "sign-in-session-ended"
    )

    @Test
    fun lightScreenshots() {
        captureAll(dark = false, suffix = "light")
    }

    @Test
    fun darkScreenshots() {
        captureAll(dark = true, suffix = "dark")
    }

    @Test
    fun fontScale200Screenshots() {
        captureAll(dark = false, suffix = "font200", fontScale = 2f)
    }

    @Test
    @Config(qualifiers = "w1280dp-h800dp-mdpi")
    fun sessionEndedWideScreenshot() {
        selected.intValue = screens.indexOf("sign-in-session-ended")
        composeRule.setContent {
            FuelstrideTheme(
                settings = ThemeSettings(appearance = Appearance.Light, dynamicColor = false),
                reduceMotion = true,
                reduceTransparency = true
            ) {
                OnboardingScreenshotScreen(selected.intValue)
            }
        }
        composeRule.onRoot().captureRoboImage("src/test/screenshots/onboarding-sign-in-session-ended-wide.png")
    }

    private fun captureAll(dark: Boolean, suffix: String, fontScale: Float = 1f) {
        composeRule.setContent {
            val density = LocalDensity.current
            CompositionLocalProvider(LocalDensity provides Density(density.density, fontScale)) {
                FuelstrideTheme(
                    settings = ThemeSettings(
                        appearance = if (dark) Appearance.Dark else Appearance.Light,
                        dynamicColor = false
                    ),
                    reduceMotion = true,
                    reduceTransparency = true
                ) {
                    OnboardingScreenshotScreen(selected.intValue)
                }
            }
        }
        screens.forEachIndexed { index, name ->
            // The spinner only turns while the test clock is driven by hand.
            val spinning = name == "sign-in-google-signing-in"
            composeRule.mainClock.autoAdvance = !spinning
            composeRule.runOnUiThread {
                selected.intValue = index
                // Nothing else announces the change while the clock is stopped.
                Snapshot.sendApplyNotifications()
            }
            if (spinning) composeRule.mainClock.advanceTimeBy(SPINNER_SETTLE_MS) else composeRule.waitForIdle()
            composeRule.onRoot().captureRoboImage("src/test/screenshots/onboarding-$name-$suffix.png")
            composeRule.mainClock.autoAdvance = true
        }
    }
}

@Suppress("CyclomaticComplexMethod")
@Composable
private fun OnboardingScreenshotScreen(index: Int) {
    when (index) {
        0 -> WelcomeScreen(onGetStarted = {})

        1 -> SignInScreen(
            state = SignInUiState(methods = EmailOnly, email = "alex.tane@example.test"),
            onEmailChange = {},
            onCodeChange = {},
            onRequestCode = {},
            onResendCode = {},
            onVerifyCode = {},
            onBackToEmail = {},
            onBack = {}
        )

        2 -> SignInScreen(
            state = SignInUiState(
                methods = EmailOnly,
                phase = SignInPhase.CODE,
                email = "alex.tane@example.test",
                code = "482913",
                notice = "We sent a 6-digit code to alex.tane@example.test."
            ),
            onEmailChange = {},
            onCodeChange = {},
            onRequestCode = {},
            onResendCode = {},
            onVerifyCode = {},
            onBackToEmail = {},
            onBack = {}
        )

        3 -> AboutYouScreen(
            state = AboutYouUiState(
                birthYear = "1990",
                sexIndex = 0,
                heightCm = "175",
                weightKg = "72.5"
            ),
            onBirthYearChange = {},
            onSexChange = {},
            onHeightChange = {},
            onWeightChange = {},
            onSave = {},
            onSkip = {},
            onBack = {}
        )

        4 -> GoalScreen(
            state = GoalUiState(
                kindIndex = 0,
                title = "Auckland Half Marathon",
                sportIndex = 1,
                targetDateMillis = LocalDate.parse("2027-04-18")
                    .atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli(),
                selectedDays = setOf(0, 2, 4, 5),
                minutesPerDay = "45"
            ),
            onKindChange = {},
            onTitleChange = {},
            onSportChange = {},
            onTargetDateSelected = {},
            onDayToggled = {},
            onMinutesChange = {},
            onSubmit = {},
            onBack = {}
        )

        5 -> ConnectSourcesScreen(
            state = ConnectSourcesUiState(
                healthAvailability = HealthConnectAvailability.Available,
                healthPermission = HealthPermissionStatus.NEEDS_PERMISSION,
                connectionsLoading = false,
                providers = listOf(
                    ProviderItem(
                        provider = SourceId.OURA,
                        label = "Oura",
                        connected = true,
                        status = ConnectionStatus.CONNECTED,
                        attribution = null
                    ),
                    ProviderItem(
                        provider = SourceId.WHOOP,
                        label = "WHOOP",
                        connected = false,
                        status = ConnectionStatus.DISCONNECTED,
                        attribution = null
                    )
                )
            ),
            onRequestHealthPermission = {},
            onRetryHealth = {},
            onRetryConnections = {},
            onConnectProvider = {},
            onPickFile = {},
            onContinue = {},
            onBack = {}
        )

        6 -> AiConsentScreen(
            state = AiConsentUiState(
                options = listOf(
                    ConsentSourceOption(
                        SourceId.HEALTH_CONNECT,
                        "Health Connect",
                        "Workouts, heart rate, sleep, steps, weight and energy from Health Connect."
                    ),
                    ConsentSourceOption(
                        SourceId.FILE_IMPORT,
                        "Imported files",
                        "Workouts from FIT, GPX and TCX files you import."
                    ),
                    ConsentSourceOption(
                        SourceId.OURA,
                        "Oura",
                        "Data you connect from Oura."
                    )
                ),
                selected = setOf(SourceId.HEALTH_CONNECT, SourceId.FILE_IMPORT, SourceId.OURA),
                loadingOptions = false
            ),
            onToggle = { _, _ -> },
            onRetryOptions = {},
            onEnableAi = {},
            onNotNow = {},
            onBack = {}
        )

        7 -> AiKeyScreen(
            state = AiKeyUiState(load = AiKeyLoadState.Content(sampleAiSettings())),
            actions = AiKeyActions(),
            mode = AiKeyScreenMode.Onboarding,
            pasteAvailable = true
        )

        8 -> FirstSyncScreen(
            state = FirstSyncUiState(
                phase = SyncUiPhase.Running(0.65f, "Uploading your workouts")
            ),
            onRetry = {},
            onSkip = {},
            onContinue = {},
            onBack = {}
        )

        9 -> SignInScreen(
            state = SignInUiState(methods = EmailOnly, email = "alex.tane@example.test", isLoading = true),
            onEmailChange = {},
            onCodeChange = {},
            onRequestCode = {},
            onResendCode = {},
            onVerifyCode = {},
            onBackToEmail = {},
            onBack = {}
        )

        10 -> SignInScreen(
            state = SignInUiState(
                methods = EmailOnly,
                email = "alex.tane@example.test",
                errorMessage = "You're offline. Connect to the internet and try again."
            ),
            onEmailChange = {},
            onCodeChange = {},
            onRequestCode = {},
            onResendCode = {},
            onVerifyCode = {},
            onBackToEmail = {},
            onBack = {}
        )

        11, 12 -> ConnectSourcesScreen(
            state = if (index == 11) {
                ConnectSourcesUiState(connectionsLoading = true)
            } else {
                ConnectSourcesUiState(
                    healthAvailability = HealthConnectAvailability.Unavailable,
                    connectionsLoading = false,
                    connectionsError = "You're offline."
                )
            },
            onRequestHealthPermission = {},
            onRetryHealth = {},
            onRetryConnections = {},
            onConnectProvider = {},
            onPickFile = {},
            onContinue = {},
            onBack = {}
        )

        13, 14 -> AiConsentScreen(
            state = if (index == 13) {
                AiConsentUiState(loadingOptions = true)
            } else {
                AiConsentUiState(loadingOptions = false, errorMessage = "The server didn't respond.")
            },
            onToggle = { _, _ -> },
            onRetryOptions = {},
            onEnableAi = {},
            onNotNow = {},
            onBack = {}
        )

        15, 16 -> FirstSyncScreen(
            state = FirstSyncUiState(
                phase = if (index == 15) {
                    SyncUiPhase.Done(uploaded = 12)
                } else {
                    SyncUiPhase.Failed("You're offline. Your data is saved on this phone.")
                }
            ),
            onRetry = {},
            onSkip = {},
            onContinue = {},
            onBack = {}
        )

        17 -> FirstPlanScreen(
            state = FirstPlanUiState(hasGoal = false),
            onGenerate = {},
            onFinish = {},
            onBack = {}
        )

        19, 20, 21, 22, 23, 24, 25, 26 -> GoogleSignInShot(index)

        27 -> SignInScreen(
            state = SignInUiState(
                methods = SignInMethodsState.Ready(SignInMethods(google = true, emailCode = true)),
                notice = SESSION_ENDED_NOTICE
            ),
            onEmailChange = {},
            onCodeChange = {},
            onRequestCode = {},
            onResendCode = {},
            onVerifyCode = {},
            onBackToEmail = {},
            onBack = {}
        )

        else -> FirstPlanScreen(
            state = FirstPlanUiState(
                goalTitle = "Auckland Half Marathon",
                hasGoal = true,
                aiConsentOn = true
            ),
            onGenerate = {},
            onFinish = {},
            onBack = {}
        )
    }
}

private const val SPINNER_SETTLE_MS: Long = 700

private val EmailOnly = SignInMethodsState.Ready(SignInMethods(google = false, emailCode = true))

@Composable
private fun GoogleSignInShot(index: Int) {
    val googleOnly = SignInMethodsState.Ready(SignInMethods(google = true, emailCode = false))
    val both = SignInMethodsState.Ready(SignInMethods(google = true, emailCode = true))
    SignInScreen(
        state = when (index) {
            19 -> SignInUiState(methods = googleOnly)

            20 -> SignInUiState(methods = both)

            21 -> SignInUiState(methods = googleOnly, isCompletingGoogle = true)

            22 -> SignInUiState(
                methods = both,
                googleError = googleCallbackMessage("not_allowed")
            )

            23 -> SignInUiState(methods = SignInMethodsState.Loading)

            24 -> SignInUiState(methods = SignInMethodsState.Failed(offline = true))

            25 -> SignInUiState(methods = SignInMethodsState.Failed(offline = false))

            else -> SignInUiState(
                methods = SignInMethodsState.Ready(SignInMethods(google = false, emailCode = false))
            )
        },
        onEmailChange = {},
        onCodeChange = {},
        onRequestCode = {},
        onResendCode = {},
        onVerifyCode = {},
        onBackToEmail = {},
        onBack = {}
    )
}
