@file:Suppress("LongMethod", "TooManyFunctions", "LongParameterList")

package nz.fuelstride.app.feature.settings

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import androidx.navigation.NavGraphBuilder
import androidx.navigation.NavHostController
import androidx.navigation.compose.composable
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.io.InputStream
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import nz.fuelstride.app.BuildConfig
import nz.fuelstride.app.FuelstrideApplication
import nz.fuelstride.app.navigation.Routes
import nz.fuelstride.core.ai.AI_KEY_PRIVACY_URL
import nz.fuelstride.design.Banner
import nz.fuelstride.design.Divider
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.ListGroup
import nz.fuelstride.design.ListRow
import nz.fuelstride.design.Role
import nz.fuelstride.design.Skeleton
import nz.fuelstride.design.SurfaceLevel

internal object SettingsRoutes {
    const val ACCOUNT: String = "settings/account"
    const val ACCOUNT_EDIT: String = "settings/account/edit"
    const val CONNECTIONS: String = "settings/connections"
    const val AI: String = "settings/ai"
    const val PRIVACY: String = "settings/privacy"
    const val AGENTS: String = "settings/agents"
    const val APPEARANCE: String = "settings/appearance"
    const val ABOUT: String = "settings/about"
}

internal data class SettingsHomeActions(
    val onBack: () -> Unit = {},
    val onOpenAccount: () -> Unit = {},
    val onOpenConnections: () -> Unit = {},
    val onOpenAi: () -> Unit = {},
    val onOpenPrivacy: () -> Unit = {},
    val onOpenAgents: () -> Unit = {},
    val onOpenAppearance: () -> Unit = {},
    val onOpenAbout: () -> Unit = {},
    val onRetry: () -> Unit = {}
)

/** The Settings graph: the home list and its detail screens. */
@Suppress("LongMethod")
fun NavGraphBuilder.settingsGraph(
    navController: NavHostController,
    connectionCallback: String? = null,
    onConnectionCallbackConsumed: () -> Unit = {}
) {
    composable(Routes.SETTINGS) {
        val gateway = rememberSettingsGateway()
        val viewModel: SettingsHomeViewModel = viewModel(
            factory = viewModelFactory { initializer { SettingsHomeViewModel(gateway) } }
        )
        val state by viewModel.state.collectAsStateWithLifecycle()
        SettingsHomeScreen(
            state = state,
            actions = SettingsHomeActions(
                onBack = { navController.popBackStack() },
                onOpenAccount = { navController.navigate(SettingsRoutes.ACCOUNT) },
                onOpenConnections = { navController.navigate(SettingsRoutes.CONNECTIONS) },
                onOpenAi = { navController.navigate(SettingsRoutes.AI) },
                onOpenPrivacy = { navController.navigate(SettingsRoutes.PRIVACY) },
                onOpenAgents = { navController.navigate(SettingsRoutes.AGENTS) },
                onOpenAppearance = { navController.navigate(SettingsRoutes.APPEARANCE) },
                onOpenAbout = { navController.navigate(SettingsRoutes.ABOUT) },
                onRetry = viewModel::retry
            )
        )
    }
    composable(SettingsRoutes.ACCOUNT) {
        val gateway = rememberSettingsGateway()
        val viewModel: AccountViewModel = viewModel(
            factory = viewModelFactory {
                initializer {
                    AccountViewModel(
                        gateway = gateway,
                        onSignedOut = { navController.leaveSettingsForOnboarding() },
                        onAccountDeleted = { navController.leaveSettingsForOnboarding() }
                    )
                }
            }
        )
        val state by viewModel.state.collectAsStateWithLifecycle()
        AccountScreen(
            state = state,
            actions = AccountActions(
                onBack = { navController.popBackStack() },
                onEditProfile = { navController.navigate(SettingsRoutes.ACCOUNT_EDIT) },
                onSignOut = viewModel::signOut,
                onRequestDelete = viewModel::requestDelete,
                onDismissDelete = viewModel::dismissDelete,
                onConfirmDelete = viewModel::confirmDelete,
                onRetry = viewModel::retry
            )
        )
    }
    composable(SettingsRoutes.ACCOUNT_EDIT) {
        val gateway = rememberSettingsGateway()
        val viewModel: EditProfileViewModel = viewModel(
            factory = viewModelFactory {
                initializer {
                    EditProfileViewModel(
                        gateway = gateway,
                        onSaved = { navController.popBackStack() }
                    )
                }
            }
        )
        val state by viewModel.state.collectAsStateWithLifecycle()
        EditProfileScreen(
            state = state,
            actions = EditProfileActions(
                onBack = { navController.popBackStack() },
                onRetry = viewModel::retry,
                onDisplayNameChange = viewModel::updateDisplayName,
                onBirthYearChange = viewModel::updateBirthYear,
                onSexChange = viewModel::updateSex,
                onHeightChange = viewModel::updateHeightCm,
                onWeightChange = viewModel::updateWeightKg,
                onSave = viewModel::save
            )
        )
    }
    composable(SettingsRoutes.CONNECTIONS) {
        ConnectionsRoute(
            navController = navController,
            connectionCallback = connectionCallback,
            onConnectionCallbackConsumed = onConnectionCallbackConsumed
        )
    }
    composable(SettingsRoutes.AI) {
        AiKeyRoute(navController)
    }
    composable(SettingsRoutes.PRIVACY) {
        PrivacyRoute(navController)
    }
    composable(SettingsRoutes.AGENTS) {
        AgentsRoute(navController)
    }
    composable(SettingsRoutes.APPEARANCE) {
        AppearanceRoute(navController)
    }
    composable(SettingsRoutes.ABOUT) {
        AboutRoute(navController)
    }
}

private fun NavHostController.leaveSettingsForOnboarding() {
    navigate(Routes.ONBOARDING) {
        popUpTo(graph.id) { inclusive = true }
        launchSingleTop = true
    }
}

@Composable
private fun ConnectionsRoute(
    navController: NavHostController,
    connectionCallback: String?,
    onConnectionCallbackConsumed: () -> Unit
) {
    val gateway = rememberSettingsGateway()
    val store = rememberAppearanceStore()
    val viewModel: ConnectionsViewModel = viewModel(
        factory = viewModelFactory { initializer { ConnectionsViewModel(gateway, store) } }
    )
    val state by viewModel.state.collectAsStateWithLifecycle()
    val systemActions = rememberSettingsSystemActions()
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) {
            scope.launch {
                val picked = withContext(Dispatchers.IO) { readPickedFile(context, uri) }
                if (picked != null) {
                    viewModel.importFile(picked.first, picked.second)
                } else {
                    viewModel.onFileReadFailed()
                }
            }
        }
    }
    LaunchedEffect(connectionCallback) {
        val uri = connectionCallback ?: return@LaunchedEffect
        viewModel.handleCallbackUri(uri)
        onConnectionCallbackConsumed()
    }
    val content = (state as? ConnectionsUiState.Content)?.content
    LaunchedEffect(content?.authorizationUrl) {
        val url = content?.authorizationUrl ?: return@LaunchedEffect
        if (systemActions.openCustomTab(url)) {
            viewModel.onAuthorizationOpened()
        } else {
            viewModel.onAuthorizationOpenFailed()
        }
    }
    ConnectionsScreen(
        state = state,
        actions = ConnectionsActions(
            onBack = { navController.popBackStack() },
            onRetry = viewModel::retry,
            onSyncNow = viewModel::syncNow,
            onConnect = viewModel::connect,
            onRequestDisconnect = viewModel::requestDisconnect,
            onDismissDisconnect = viewModel::dismissDisconnect,
            onConfirmDisconnect = viewModel::confirmDisconnect,
            onPickFile = { picker.launch(arrayOf("*/*")) }
        )
    )
}

@Composable
private fun AiKeyRoute(navController: NavHostController) {
    val gateway = rememberSettingsGateway()
    val viewModel: AiKeyViewModel = viewModel(
        factory = viewModelFactory { initializer { AiKeyViewModel(gateway) } }
    )
    val state by viewModel.state.collectAsStateWithLifecycle()
    val systemActions = rememberSettingsSystemActions()
    val pasteAvailable = rememberAppReturnedToForeground()
    val clipboard = remember(systemActions) {
        AiKeyClipboard { systemActions.readClipboardText() }
    }
    AiKeyScreen(
        state = state,
        actions = AiKeyActions(
            onRetry = viewModel::retry,
            onProviderChange = viewModel::selectProvider,
            onKeyChange = viewModel::onKeyChange,
            onPasteKey = viewModel::pasteKey,
            onCheckAndSave = viewModel::checkAndSave,
            onOpenUrl = { url ->
                if (!systemActions.openCustomTab(url)) viewModel.onBrowserOpenFailed(url)
            },
            onBrowserOpenFailed = viewModel::onBrowserOpenFailed,
            onRequestRemove = viewModel::requestRemove,
            onDismissRemove = viewModel::dismissRemove,
            onConfirmRemove = viewModel::confirmRemove,
            onPrivacy = {
                if (!systemActions.openCustomTab(AI_KEY_PRIVACY_URL)) {
                    viewModel.onBrowserOpenFailed(AI_KEY_PRIVACY_URL)
                }
            },
            onBack = { navController.popBackStack() }
        ),
        mode = AiKeyScreenMode.Settings,
        pasteAvailable = pasteAvailable,
        clipboard = clipboard
    )
}

@Composable
private fun PrivacyRoute(navController: NavHostController) {
    val gateway = rememberSettingsGateway()
    val viewModel: PrivacyViewModel = viewModel(
        factory = viewModelFactory {
            initializer {
                PrivacyViewModel(
                    gateway = gateway,
                    onAccountDeleted = {
                        navController.navigate(Routes.ONBOARDING) {
                            popUpTo(navController.graph.id) { inclusive = true }
                            launchSingleTop = true
                        }
                    }
                )
            }
        }
    )
    val state by viewModel.state.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var pendingExport by remember { mutableStateOf<ExportFileUi?>(null) }
    val exportLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.CreateDocument("application/json")
    ) { uri ->
        val file = pendingExport
        pendingExport = null
        if (uri != null && file != null) {
            scope.launch {
                val saved = withContext(Dispatchers.IO) { writeDocument(context, uri, file.content) }
                viewModel.onExportSaved(saved)
            }
        }
    }
    val exportReady = (state as? PrivacyUiState.Content)?.content?.exportReady
    LaunchedEffect(exportReady) {
        val file = exportReady ?: return@LaunchedEffect
        pendingExport = file
        exportLauncher.launch(file.filename)
        viewModel.onExportPromptOpened()
    }
    PrivacyScreen(
        state = state,
        actions = PrivacyActions(
            onBack = { navController.popBackStack() },
            onRetry = viewModel::retry,
            onRetryOptions = viewModel::retryOptions,
            onToggleAiProcessing = viewModel::toggleAiProcessing,
            onToggleSource = viewModel::toggleSource,
            onSaveConsent = viewModel::saveConsent,
            onExport = viewModel::exportData,
            onRequestDelete = viewModel::requestDelete,
            onDismissDelete = viewModel::dismissDelete,
            onConfirmDelete = viewModel::confirmDelete
        )
    )
}

@Composable
private fun AgentsRoute(navController: NavHostController) {
    val gateway = rememberSettingsGateway()
    val viewModel: AgentsViewModel = viewModel(
        factory = viewModelFactory { initializer { AgentsViewModel(gateway) } }
    )
    val state by viewModel.state.collectAsStateWithLifecycle()
    val systemActions = rememberSettingsSystemActions()
    AgentsScreen(
        state = state,
        actions = AgentsActions(
            onBack = { navController.popBackStack() },
            onRetry = viewModel::retry,
            onOpenCreate = viewModel::openCreate,
            onDismissCreate = viewModel::dismissCreate,
            onFormNameChange = viewModel::updateFormName,
            onToggleScope = viewModel::toggleScope,
            onSubmitCreate = viewModel::submitCreate,
            onDismissSecret = viewModel::dismissSecret,
            onRequestRevoke = viewModel::requestRevoke,
            onDismissRevoke = viewModel::dismissRevoke,
            onConfirmRevoke = viewModel::confirmRevoke,
            onCopy = systemActions::copy
        )
    )
}

@Composable
private fun AppearanceRoute(navController: NavHostController) {
    val gateway = rememberSettingsGateway()
    val store = rememberAppearanceStore()
    val viewModel: AppearanceViewModel = viewModel(
        factory = viewModelFactory { initializer { AppearanceViewModel(gateway, store) } }
    )
    val state by viewModel.state.collectAsStateWithLifecycle()
    AppearanceScreen(
        state = state,
        actions = AppearanceActions(
            onBack = { navController.popBackStack() },
            onRetry = viewModel::retry,
            onAppearanceChange = viewModel::updateAppearance,
            onSeedChange = viewModel::updateSeed,
            onDynamicColorChange = viewModel::updateDynamicColor,
            onEnergyUnitChange = viewModel::updateEnergyUnit
        )
    )
}

@Composable
private fun AboutRoute(navController: NavHostController) {
    AboutScreen(
        version = BuildConfig.VERSION_NAME,
        onBack = { navController.popBackStack() }
    )
}

@Composable
internal fun rememberSettingsGateway(): SettingsGateway {
    val context = LocalContext.current
    val application = context.applicationContext as FuelstrideApplication
    return remember(application) { application.container.settingsGateway }
}

@Composable
internal fun rememberAppearanceStore(): AppearanceStore {
    val context = LocalContext.current
    return remember(context) { SettingsStoreProvider.get(context.applicationContext) }
}

@Composable
internal fun SettingsHomeScreen(state: SettingsHomeUiState, actions: SettingsHomeActions = SettingsHomeActions()) {
    SettingsSurface {
        SettingsColumn {
            SettingsHeader(title = "Settings", onBack = actions.onBack)
            when (state) {
                SettingsHomeUiState.Loading -> Skeleton(
                    modifier = Modifier.fillMaxWidth().height(48.dp),
                    contentDescription = "Loading account"
                )

                is SettingsHomeUiState.Error -> Banner(
                    title = "Couldn't load your account",
                    message = state.message,
                    symbol = FuelstrideSymbols.Warning,
                    role = Role.ErrorContainer,
                    actionLabel = "Try again",
                    onAction = actions.onRetry
                )

                SettingsHomeUiState.Offline -> Banner(
                    title = "You're offline",
                    message = "Your account details aren't available until you're back online.",
                    symbol = FuelstrideSymbols.CloudOff,
                    role = Role.PrimaryContainer,
                    actionLabel = "Try again",
                    onAction = actions.onRetry
                )

                is SettingsHomeUiState.Content -> if (state.isStale) {
                    Banner(
                        title = "Showing saved account details",
                        message = "This updates when you're back online.",
                        symbol = FuelstrideSymbols.CloudOff,
                        role = Role.SurfaceContainerHigh
                    )
                }
            }
            ListGroup(tonalLevel = SurfaceLevel.Low) {
                ListRow(
                    headline = "Account",
                    supportingText = accountSupporting(state),
                    leadingSymbol = FuelstrideSymbols.AccountCircle,
                    trailingSymbol = FuelstrideSymbols.ChevronRight,
                    trailingDescription = "Open account",
                    onClick = actions.onOpenAccount
                )
                Divider()
                ListRow(
                    headline = "Connections",
                    supportingText = "Health Connect, cloud providers, file import",
                    leadingSymbol = FuelstrideSymbols.Checklist,
                    trailingSymbol = FuelstrideSymbols.ChevronRight,
                    trailingDescription = "Open connections",
                    onClick = actions.onOpenConnections
                )
                Divider()
                ListRow(
                    headline = "AI",
                    supportingText = "Use your own Gemini or Claude key",
                    leadingSymbol = FuelstrideSymbols.SmartToy,
                    trailingSymbol = FuelstrideSymbols.ChevronRight,
                    trailingDescription = "Open AI",
                    onClick = actions.onOpenAi
                )
                Divider()
                ListRow(
                    headline = "Privacy and data",
                    supportingText = "AI consent, export, delete data",
                    leadingSymbol = FuelstrideSymbols.Settings,
                    trailingSymbol = FuelstrideSymbols.ChevronRight,
                    trailingDescription = "Open privacy and data",
                    onClick = actions.onOpenPrivacy
                )
                Divider()
                ListRow(
                    headline = "Agents",
                    supportingText = "Personal access tokens and MCP endpoint",
                    leadingSymbol = FuelstrideSymbols.SmartToy,
                    trailingSymbol = FuelstrideSymbols.ChevronRight,
                    trailingDescription = "Open agents",
                    onClick = actions.onOpenAgents
                )
                Divider()
                ListRow(
                    headline = "Appearance",
                    supportingText = "Theme, colour and energy units",
                    leadingSymbol = FuelstrideSymbols.Palette,
                    trailingSymbol = FuelstrideSymbols.ChevronRight,
                    trailingDescription = "Open appearance",
                    onClick = actions.onOpenAppearance
                )
                Divider()
                ListRow(
                    headline = "About",
                    supportingText = "Version, licences, attributions, disclaimer",
                    leadingSymbol = FuelstrideSymbols.Info,
                    trailingSymbol = FuelstrideSymbols.ChevronRight,
                    trailingDescription = "Open about",
                    onClick = actions.onOpenAbout
                )
            }
            SettingsNote("Manage your account, connections, privacy and appearance.")
        }
    }
}

private fun accountSupporting(state: SettingsHomeUiState): String = when (state) {
    SettingsHomeUiState.Loading -> "Loading account…"
    is SettingsHomeUiState.Content -> state.email.ifBlank { "Profile, sign out, delete account" }
    SettingsHomeUiState.Offline -> "Not available offline"
    is SettingsHomeUiState.Error -> "Profile, sign out, delete account"
}

private fun readPickedFile(context: Context, uri: Uri): Pair<String, ByteArray>? {
    val bytes = context.contentResolver.openInputStream(uri)?.use { stream ->
        readUpTo(stream, MAX_IMPORT_BYTES + 1)
    } ?: return null
    return displayName(context, uri) to bytes
}

private fun readUpTo(stream: InputStream, limit: Int): ByteArray {
    val output = ByteArrayOutputStream()
    val buffer = ByteArray(READ_BUFFER_BYTES)
    var total = 0
    while (total < limit) {
        val read = stream.read(buffer, 0, minOf(buffer.size, limit - total))
        if (read < 0) break
        output.write(buffer, 0, read)
        total += read
    }
    return output.toByteArray()
}

private fun displayName(context: Context, uri: Uri): String {
    val name = context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
        ?.use { cursor ->
            if (!cursor.moveToFirst()) return@use null
            val index = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
            if (index < 0) null else cursor.getString(index)?.takeIf { it.isNotBlank() }
        }
    return name ?: uri.lastPathSegment?.substringAfterLast('/')?.takeIf { it.isNotBlank() } ?: "workout-file"
}

@Suppress("SwallowedException")
private fun writeDocument(context: Context, uri: Uri, content: String): Boolean = try {
    context.contentResolver.openOutputStream(uri)?.use { stream ->
        stream.write(content.toByteArray())
        true
    } ?: false
} catch (e: IOException) {
    false
} catch (e: SecurityException) {
    false
}

private const val READ_BUFFER_BYTES: Int = 8192
