@file:Suppress("MagicNumber", "LongMethod", "TooManyFunctions", "LargeClass")

package nz.fuelstride.app.feature.onboarding

import androidx.compose.runtime.Composable
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onRoot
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
import org.robolectric.RuntimeEnvironment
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
        "first-plan"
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
    fun aiKeyFontScale200Screenshot() {
        RuntimeEnvironment.setFontScale(2f)
        composeRule.setContent {
            FuelstrideTheme(
                settings = ThemeSettings(appearance = Appearance.Light, dynamicColor = false),
                reduceMotion = true,
                reduceTransparency = true
            ) {
                OnboardingScreenshotScreen(7)
            }
        }
        composeRule.waitForIdle()
        composeRule.onRoot().captureRoboImage("src/test/screenshots/onboarding-ai-key-font200.png")
    }

    private fun captureAll(dark: Boolean, suffix: String) {
        composeRule.setContent {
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
        screens.forEachIndexed { index, name ->
            composeRule.runOnIdle { selected.intValue = index }
            composeRule.waitForIdle()
            composeRule.onRoot().captureRoboImage("src/test/screenshots/onboarding-$name-$suffix.png")
        }
    }
}

@Composable
private fun OnboardingScreenshotScreen(index: Int) {
    when (index) {
        0 -> WelcomeScreen(onGetStarted = {})

        1 -> SignInScreen(
            state = SignInUiState(email = "alex.tane@example.test"),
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
