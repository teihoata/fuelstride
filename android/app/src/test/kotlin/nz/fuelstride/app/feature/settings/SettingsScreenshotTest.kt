@file:Suppress("LargeClass", "LongMethod", "LongParameterList", "MagicNumber", "TooManyFunctions")

package nz.fuelstride.app.feature.settings

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.isDialog
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onRoot
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import nz.fuelstride.core.model.AccessTokenScope
import nz.fuelstride.core.model.ConnectionStatus
import nz.fuelstride.core.model.EnergyUnit
import nz.fuelstride.core.model.SourceId
import nz.fuelstride.design.FuelstrideTheme
import nz.fuelstride.design.ThemeSettings
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

private data class SettingsShot(val name: String, val dialog: Boolean = false, val content: @Composable () -> Unit)

private val sampleProviderList = listOf(
    ProviderItemUi(
        provider = SourceId.OURA,
        label = "Oura",
        available = true,
        status = ConnectionStatus.CONNECTED,
        connected = true,
        statusLabel = "Connected",
        lastSyncedLabel = "Last synced 21/12/2026 18:00",
        attribution = null,
        policyNote = settingsSourcePolicyNote(SourceId.OURA)
    ),
    ProviderItemUi(
        provider = SourceId.WHOOP,
        label = "WHOOP",
        available = true,
        status = ConnectionStatus.DISCONNECTED,
        connected = false,
        statusLabel = "Not connected",
        lastSyncedLabel = null,
        attribution = null,
        policyNote = settingsSourcePolicyNote(SourceId.WHOOP)
    ),
    ProviderItemUi(
        provider = SourceId.GARMIN,
        label = "Garmin",
        available = true,
        status = ConnectionStatus.CONNECTED,
        connected = true,
        statusLabel = "Connected",
        lastSyncedLabel = "Last synced 20/12/2026 07:30",
        attribution = "Garmin",
        policyNote = settingsSourcePolicyNote(SourceId.GARMIN)
    ),
    ProviderItemUi(
        provider = SourceId.STRAVA,
        label = "Strava",
        available = false,
        status = ConnectionStatus.DISCONNECTED,
        connected = false,
        statusLabel = "Not connected",
        lastSyncedLabel = null,
        attribution = null,
        policyNote = settingsSourcePolicyNote(SourceId.STRAVA)
    )
)

private fun connectionsContent(
    providers: List<ProviderItemUi> = sampleProviderList,
    importState: FileImportState = FileImportState.Idle,
    notice: String? = null,
    noticeIsError: Boolean = false,
    pendingDisconnect: SourceId? = null,
    disconnectingProvider: SourceId? = null,
    isStale: Boolean = false
): ConnectionsContent = ConnectionsContent(
    healthState = HealthStoreState.GRANTED,
    lastHealthSyncLabel = "Last synced 21/12/2026 18:00",
    syncingHealth = false,
    providers = providers,
    startingProvider = null,
    authorizationUrl = null,
    disconnectingProvider = disconnectingProvider,
    pendingDisconnect = pendingDisconnect,
    importState = importState,
    notice = notice,
    noticeIsError = noticeIsError,
    isStale = isStale
)

private val sampleOptions = listOf(
    ConsentOptionUi(
        SourceId.HEALTH_CONNECT,
        "Health Connect",
        "Workouts, heart rate, sleep, steps, weight and energy from Health Connect."
    ),
    ConsentOptionUi(
        SourceId.FILE_IMPORT,
        "File import",
        "Workouts from FIT, GPX and TCX files you import."
    ),
    ConsentOptionUi(SourceId.OURA, "Oura", "Data you connect from Oura.")
)

private fun privacyContent(
    aiProcessing: Boolean = true,
    selected: Set<SourceId> = setOf(SourceId.HEALTH_CONNECT, SourceId.FILE_IMPORT, SourceId.OURA),
    notice: String? = null,
    noticeIsError: Boolean = false,
    showDeleteConfirm: Boolean = false,
    deleting: Boolean = false,
    exporting: Boolean = false
): PrivacyContent = PrivacyContent(
    aiProcessing = aiProcessing,
    selected = selected,
    options = sampleOptions,
    isStale = false,
    saving = false,
    optionsError = null,
    notice = notice,
    noticeIsError = noticeIsError,
    exporting = exporting,
    exportReady = null,
    showDeleteConfirm = showDeleteConfirm,
    deleting = deleting
)

private val sampleTokens = listOf(
    TokenItemUi(
        id = "01936c8e-1c2a-7000-8000-000000000024",
        name = "Training agent",
        scopeLabels = listOf("Training", "Recovery"),
        createdLabel = "Created 10/12/2026",
        lastUsedLabel = "Last used 21/12/2026"
    ),
    TokenItemUi(
        id = "01936c8e-1c2a-7000-8000-000000000025",
        name = "Grocery helper",
        scopeLabels = listOf("Groceries"),
        createdLabel = "Created 19/12/2026",
        lastUsedLabel = "Never used"
    )
)

private const val MCP_ENDPOINT: String = "https://api.fuelstride.example/mcp"

private fun agentsData(
    tokens: List<TokenItemUi> = sampleTokens,
    formOpen: Boolean = false,
    form: TokenFormUi = TokenFormUi(),
    creating: Boolean = false,
    created: CreatedTokenUi? = null,
    revokingId: String? = null,
    pendingRevoke: TokenItemUi? = null,
    notice: String? = null,
    noticeIsError: Boolean = false
): AgentsData = AgentsData(
    mcpEndpoint = MCP_ENDPOINT,
    tokens = tokens,
    formOpen = formOpen,
    form = form,
    creating = creating,
    created = created,
    revokingId = revokingId,
    pendingRevoke = pendingRevoke,
    notice = notice,
    noticeIsError = noticeIsError
)

private fun allShots(): List<SettingsShot> = listOf(
    SettingsShot("home-loading") { SettingsHomeScreen(SettingsHomeUiState.Loading) },
    SettingsShot("home-content") {
        SettingsHomeScreen(SettingsHomeUiState.Content("alex.tane@example.test", isStale = false))
    },
    SettingsShot("home-stale") {
        SettingsHomeScreen(SettingsHomeUiState.Content("alex.tane@example.test", isStale = true))
    },
    SettingsShot("home-offline") { SettingsHomeScreen(SettingsHomeUiState.Offline) },
    SettingsShot("home-error") {
        SettingsHomeScreen(SettingsHomeUiState.Error("Could not load your account. Try again."))
    },
    SettingsShot("account-loading") { AccountScreen(AccountUiState.Loading) },
    SettingsShot("account-content") {
        AccountScreen(
            AccountUiState.Content("alex.tane@example.test", "Alex Tane", isStale = false),
            goalSummary = "Auckland Half Marathon · 18/04/2027"
        )
    },
    SettingsShot("account-delete-confirm", dialog = true) {
        AccountScreen(
            AccountUiState.Content(
                "alex.tane@example.test",
                "Alex Tane",
                isStale = false,
                showDeleteConfirm = true
            )
        )
    },
    SettingsShot("account-offline") { AccountScreen(AccountUiState.Offline) },
    SettingsShot("account-error") { AccountScreen(AccountUiState.Error("Server unavailable")) },
    SettingsShot("edit-profile-loading") { EditProfileScreen(EditProfileUiState.Loading) },
    SettingsShot("edit-profile-content") {
        EditProfileScreen(
            EditProfileUiState.Content(
                displayName = "Alex Tane",
                birthYear = "1990",
                sexIndex = 2,
                heightCm = "175",
                weightKg = "72.5"
            )
        )
    },
    SettingsShot("edit-profile-errors") {
        EditProfileScreen(
            EditProfileUiState.Content(
                displayName = "Alex Tane",
                birthYear = "1800",
                sexIndex = 2,
                heightCm = "999",
                weightKg = "2",
                errors = EditProfileErrors(
                    birthYear = "Enter a birth year between 1900 and 2026.",
                    height = "Enter a height in centimetres between 80 and 250.",
                    weight = "Enter a weight in kilograms between 25 and 400."
                )
            )
        )
    },
    SettingsShot("edit-profile-offline") { EditProfileScreen(EditProfileUiState.Offline) },
    SettingsShot("edit-profile-error") { EditProfileScreen(EditProfileUiState.Error("Server unavailable")) },
    SettingsShot("connections-loading") { ConnectionsScreen(ConnectionsUiState.Loading) },
    SettingsShot("connections-content") { ConnectionsScreen(ConnectionsUiState.Content(connectionsContent())) },
    SettingsShot("connections-empty") {
        ConnectionsScreen(ConnectionsUiState.Content(connectionsContent(providers = emptyList())))
    },
    SettingsShot("connections-notice") {
        ConnectionsScreen(
            ConnectionsUiState.Content(connectionsContent(notice = "Oura connected.", noticeIsError = false))
        )
    },
    SettingsShot("connections-import-uploading") {
        ConnectionsScreen(
            ConnectionsUiState.Content(
                connectionsContent(importState = FileImportState.Uploading("morning-run.gpx"))
            )
        )
    },
    SettingsShot("connections-import-started") {
        ConnectionsScreen(
            ConnectionsUiState.Content(
                connectionsContent(importState = FileImportState.Started("morning-run.gpx"))
            )
        )
    },
    SettingsShot("connections-import-error") {
        ConnectionsScreen(
            ConnectionsUiState.Content(
                connectionsContent(importState = FileImportState.Error("Files must be 25 MB or smaller."))
            )
        )
    },
    SettingsShot("connections-disconnect-confirm", dialog = true) {
        ConnectionsScreen(
            ConnectionsUiState.Content(connectionsContent(pendingDisconnect = SourceId.OURA))
        )
    },
    SettingsShot("connections-offline") { ConnectionsScreen(ConnectionsUiState.Offline) },
    SettingsShot("connections-error") { ConnectionsScreen(ConnectionsUiState.Error("Server unavailable")) },
    SettingsShot("privacy-loading") { PrivacyScreen(PrivacyUiState.Loading) },
    SettingsShot("privacy-content") { PrivacyScreen(PrivacyUiState.Content(privacyContent())) },
    SettingsShot("privacy-notice") {
        PrivacyScreen(PrivacyUiState.Content(privacyContent(notice = "AI consent saved.")))
    },
    SettingsShot("privacy-delete-confirm", dialog = true) {
        PrivacyScreen(PrivacyUiState.Content(privacyContent(showDeleteConfirm = true)))
    },
    SettingsShot("privacy-offline") { PrivacyScreen(PrivacyUiState.Offline) },
    SettingsShot("privacy-error") { PrivacyScreen(PrivacyUiState.Error("Server unavailable")) },
    SettingsShot("agents-loading") { AgentsScreen(AgentsUiState.Loading) },
    SettingsShot("agents-empty") {
        AgentsScreen(AgentsUiState.Empty(agentsData(tokens = emptyList())))
    },
    SettingsShot("agents-content") { AgentsScreen(AgentsUiState.Content(agentsData())) },
    SettingsShot("agents-create-sheet", dialog = true) {
        AgentsScreen(
            AgentsUiState.Content(
                agentsData(
                    formOpen = true,
                    form = TokenFormUi(
                        name = "Training agent",
                        selectedScopes = setOf(AccessTokenScope.READ_TRAINING, AccessTokenScope.READ_RECOVERY)
                    )
                )
            )
        )
    },
    SettingsShot("agents-create-errors", dialog = true) {
        AgentsScreen(
            AgentsUiState.Content(
                agentsData(
                    formOpen = true,
                    form = TokenFormUi(
                        name = "",
                        nameError = "Enter a name for this token.",
                        scopeError = "Choose at least one scope."
                    )
                )
            )
        )
    },
    SettingsShot("agents-secret") {
        AgentsScreen(
            AgentsUiState.Content(
                agentsData(created = CreatedTokenUi("Training agent", "fsk_example_secret_once"))
            )
        )
    },
    SettingsShot("agents-revoke-sheet", dialog = true) {
        AgentsScreen(
            AgentsUiState.Content(agentsData(pendingRevoke = sampleTokens.first()))
        )
    },
    SettingsShot("agents-offline") { AgentsScreen(AgentsUiState.Offline) },
    SettingsShot("agents-error") { AgentsScreen(AgentsUiState.Error("Server unavailable")) },
    SettingsShot("appearance-loading") { AppearanceScreen(AppearanceUiState(loading = true)) },
    SettingsShot("appearance-content") {
        AppearanceScreen(
            AppearanceUiState(
                theme = ThemeSettings(),
                energyUnit = EnergyUnit.KJ,
                loading = false
            )
        )
    },
    SettingsShot("appearance-notice") {
        AppearanceScreen(
            AppearanceUiState(
                theme = ThemeSettings(),
                energyUnit = EnergyUnit.KCAL,
                loading = false,
                notice = "Energy unit saved."
            )
        )
    },
    SettingsShot("appearance-error") {
        AppearanceScreen(
            AppearanceUiState(
                theme = ThemeSettings(),
                loading = false,
                loadError = "You're offline. Your energy unit couldn't be loaded; appearance changes still apply."
            )
        )
    },
    SettingsShot("about") { AboutScreen(version = "0.1.0") }
)

private val darkShotNames = setOf(
    "home-content",
    "account-content",
    "edit-profile-content",
    "connections-content",
    "privacy-content",
    "agents-content",
    "appearance-content",
    "about"
)

private val font200ShotNames = setOf(
    "home-content",
    "connections-content",
    "privacy-content",
    "agents-content",
    "appearance-content"
)

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w411dp-h891dp-xxhdpi")
class SettingsScreenshotTest {
    @get:Rule
    val composeRule = createComposeRule()

    @Test
    fun lightScreenshots() {
        captureShots(allShots(), dark = false, suffix = "light")
    }

    @Test
    fun darkScreenshots() {
        captureShots(allShots().filter { it.name in darkShotNames }, dark = true, suffix = "dark")
    }

    @Test
    fun fontScale200Screenshots() {
        RuntimeEnvironment.setFontScale(2f)
        captureShots(allShots().filter { it.name in font200ShotNames }, dark = false, suffix = "font200")
    }

    private fun captureShots(shots: List<SettingsShot>, dark: Boolean, suffix: String) {
        var current by mutableStateOf(shots.first())
        composeRule.setContent {
            FuelstrideTheme(darkTheme = dark, dynamicColor = false) {
                current.content()
            }
        }
        shots.forEach { shot ->
            composeRule.runOnIdle { current = shot }
            composeRule.waitForIdle()
            val target = if (shot.dialog) {
                composeRule.onNode(isDialog())
            } else {
                composeRule.onRoot()
            }
            target.captureRoboImage("src/test/screenshots/settings-${shot.name}-$suffix.png")
        }
    }
}
