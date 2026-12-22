@file:Suppress("LongMethod", "TooManyFunctions", "LongParameterList")

package nz.fuelstride.app.feature.onboarding

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalUriHandler
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import androidx.navigation.NavGraphBuilder
import androidx.navigation.compose.composable
import java.io.ByteArrayOutputStream
import java.io.InputStream
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import nz.fuelstride.app.FuelstrideApplication
import nz.fuelstride.app.feature.settings.AiKeyActions
import nz.fuelstride.app.feature.settings.AiKeyClipboard
import nz.fuelstride.app.feature.settings.AiKeyScreen
import nz.fuelstride.app.feature.settings.AiKeyScreenMode
import nz.fuelstride.app.feature.settings.AiKeyViewModel
import nz.fuelstride.app.feature.settings.rememberAppReturnedToForeground
import nz.fuelstride.app.feature.settings.rememberSettingsSystemActions
import nz.fuelstride.app.navigation.Routes
import nz.fuelstride.core.ai.AI_KEY_PRIVACY_URL

fun NavGraphBuilder.onboardingGraph(onFinished: () -> Unit = {}) {
    composable(Routes.ONBOARDING) {
        val context = LocalContext.current
        val application = context.applicationContext as FuelstrideApplication
        val dependencies = remember(application) { application.container.onboardingDependencies }
        OnboardingFlow(dependencies = dependencies, onFinished = onFinished)
    }
}

@Suppress("CyclomaticComplexMethod")
@Composable
fun OnboardingFlow(dependencies: OnboardingDependencies, onFinished: () -> Unit) {
    val coordinator: OnboardingCoordinator = viewModel(
        factory = viewModelFactory {
            initializer { OnboardingCoordinator(dependencies.progressRepository) }
        }
    )
    val step by coordinator.step.collectAsStateWithLifecycle()
    val finished by coordinator.finished.collectAsStateWithLifecycle()
    LaunchedEffect(finished) {
        if (finished) onFinished()
    }
    BackHandler(enabled = step != OnboardingStep.WELCOME) {
        coordinator.back()
    }
    when (step) {
        OnboardingStep.WELCOME -> {
            val welcome: WelcomeViewModel = viewModel(
                key = "welcome",
                factory = viewModelFactory {
                    initializer { WelcomeViewModel(onContinue = coordinator::next) }
                }
            )
            WelcomeScreen(onGetStarted = welcome::continueToSignIn)
        }

        OnboardingStep.SIGN_IN -> {
            val signIn: SignInViewModel = viewModel(
                key = "sign-in",
                factory = viewModelFactory {
                    initializer {
                        SignInViewModel(
                            gateway = dependencies.gateway,
                            progressRepository = dependencies.progressRepository,
                            googleSignIn = dependencies.googleSignIn,
                            onNext = coordinator::next
                        )
                    }
                }
            )
            val state by signIn.state.collectAsStateWithLifecycle()
            val systemActions = rememberSettingsSystemActions()
            LaunchedEffect(state.authorizationUrl) {
                val url = state.authorizationUrl ?: return@LaunchedEffect
                if (systemActions.openCustomTab(url)) {
                    signIn.onAuthorizationOpened()
                } else {
                    signIn.onAuthorizationOpenFailed()
                }
            }
            SignInScreen(
                state = state,
                onContinueWithGoogle = signIn::continueWithGoogle,
                onRetryMethods = signIn::loadMethods,
                onEmailChange = signIn::onEmailChange,
                onCodeChange = signIn::onCodeChange,
                onRequestCode = signIn::requestCode,
                onResendCode = signIn::resendCode,
                onVerifyCode = signIn::verifyCode,
                onBackToEmail = signIn::backToEmail,
                onBack = { coordinator.back() }
            )
        }

        OnboardingStep.ABOUT_YOU -> {
            val aboutYou: AboutYouViewModel = viewModel(
                key = "about-you",
                factory = viewModelFactory {
                    initializer {
                        AboutYouViewModel(
                            gateway = dependencies.gateway,
                            progressRepository = dependencies.progressRepository,
                            onNext = coordinator::next
                        )
                    }
                }
            )
            val state by aboutYou.state.collectAsStateWithLifecycle()
            AboutYouScreen(
                state = state,
                onBirthYearChange = aboutYou::onBirthYearChange,
                onSexChange = aboutYou::onSexChange,
                onHeightChange = aboutYou::onHeightChange,
                onWeightChange = aboutYou::onWeightChange,
                onSave = aboutYou::save,
                onSkip = aboutYou::skip,
                onBack = { coordinator.back() }
            )
        }

        OnboardingStep.GOAL -> {
            val goal: GoalViewModel = viewModel(
                key = "goal",
                factory = viewModelFactory {
                    initializer {
                        GoalViewModel(
                            gateway = dependencies.gateway,
                            progressRepository = dependencies.progressRepository,
                            onNext = coordinator::next
                        )
                    }
                }
            )
            val state by goal.state.collectAsStateWithLifecycle()
            GoalScreen(
                state = state,
                onKindChange = goal::onKindChange,
                onTitleChange = goal::onTitleChange,
                onSportChange = goal::onSportChange,
                onTargetDateSelected = goal::onTargetDateSelected,
                onDayToggled = goal::onDayToggled,
                onMinutesChange = goal::onMinutesChange,
                onSubmit = goal::submit,
                onBack = { coordinator.back() }
            )
        }

        OnboardingStep.CONNECT_SOURCES -> {
            val connectSources: ConnectSourcesViewModel = viewModel(
                key = "connect-sources",
                factory = viewModelFactory {
                    initializer {
                        ConnectSourcesViewModel(
                            gateway = dependencies.gateway,
                            healthReader = dependencies.healthReader,
                            onNext = coordinator::next
                        )
                    }
                }
            )
            val state by connectSources.state.collectAsStateWithLifecycle()
            val context = LocalContext.current
            val scope = rememberCoroutineScope()
            val uriHandler = LocalUriHandler.current
            val picker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
                if (uri != null) {
                    scope.launch {
                        val picked = withContext(Dispatchers.IO) { readPickedFile(context, uri) }
                        if (picked != null) {
                            connectSources.importFile(picked.first, picked.second)
                        }
                    }
                }
            }
            LaunchedEffect(state.authorizationUrl) {
                val url = state.authorizationUrl ?: return@LaunchedEffect
                val opened = runCatching { uriHandler.openUri(url) }.isSuccess
                if (opened) {
                    connectSources.onAuthorizationOpened()
                } else {
                    connectSources.onAuthorizationOpenFailed()
                }
            }
            ConnectSourcesScreen(
                state = state,
                onRequestHealthPermission = connectSources::requestHealthPermission,
                onRetryHealth = connectSources::retryHealth,
                onRetryConnections = connectSources::retryConnections,
                onConnectProvider = connectSources::connectProvider,
                onPickFile = { picker.launch(arrayOf("*/*")) },
                onContinue = connectSources::continueToNext,
                onBack = { coordinator.back() }
            )
        }

        OnboardingStep.AI_CONSENT -> {
            val aiConsent: AiConsentViewModel = viewModel(
                key = "ai-consent",
                factory = viewModelFactory {
                    initializer {
                        AiConsentViewModel(
                            gateway = dependencies.gateway,
                            progressRepository = dependencies.progressRepository,
                            onNext = coordinator::next
                        )
                    }
                }
            )
            val state by aiConsent.state.collectAsStateWithLifecycle()
            LaunchedEffect(Unit) {
                aiConsent.refreshOptions()
            }
            AiConsentScreen(
                state = state,
                onToggle = aiConsent::toggle,
                onRetryOptions = aiConsent::retryOptions,
                onEnableAi = aiConsent::enableAi,
                onNotNow = aiConsent::notNow,
                onBack = { coordinator.back() }
            )
        }

        OnboardingStep.AI_KEY -> OnboardingAiKeyStep(
            dependencies = dependencies,
            coordinator = coordinator
        )

        OnboardingStep.FIRST_SYNC -> {
            val firstSync: FirstSyncViewModel = viewModel(
                key = "first-sync",
                factory = viewModelFactory {
                    initializer {
                        FirstSyncViewModel(
                            syncRunner = dependencies.syncRunner,
                            onNext = coordinator::next
                        )
                    }
                }
            )
            val state by firstSync.state.collectAsStateWithLifecycle()
            FirstSyncScreen(
                state = state,
                onRetry = firstSync::retry,
                onSkip = firstSync::skip,
                onContinue = firstSync::continueToNext,
                onBack = { coordinator.back() }
            )
        }

        OnboardingStep.FIRST_PLAN -> {
            val firstPlan: FirstPlanViewModel = viewModel(
                key = "first-plan",
                factory = viewModelFactory {
                    initializer {
                        FirstPlanViewModel(
                            gateway = dependencies.gateway,
                            progressRepository = dependencies.progressRepository,
                            onFinished = coordinator::finish
                        )
                    }
                }
            )
            val state by firstPlan.state.collectAsStateWithLifecycle()
            FirstPlanScreen(
                state = state,
                onGenerate = firstPlan::generate,
                onFinish = firstPlan::finish,
                onBack = { coordinator.back() }
            )
        }
    }
}

@Composable
private fun OnboardingAiKeyStep(dependencies: OnboardingDependencies, coordinator: OnboardingCoordinator) {
    val aiKey: AiKeyViewModel = viewModel(
        key = "ai-key",
        factory = viewModelFactory {
            initializer { AiKeyViewModel(dependencies.gateway) }
        }
    )
    val state by aiKey.state.collectAsStateWithLifecycle()
    val systemActions = rememberSettingsSystemActions()
    val pasteAvailable = rememberAppReturnedToForeground()
    val clipboard = remember(systemActions) {
        AiKeyClipboard { systemActions.readClipboardText() }
    }
    AiKeyScreen(
        state = state,
        actions = AiKeyActions(
            onRetry = aiKey::retry,
            onProviderChange = aiKey::selectProvider,
            onKeyChange = aiKey::onKeyChange,
            onPasteKey = aiKey::pasteKey,
            onCheckAndSave = aiKey::checkAndSave,
            onOpenUrl = { url ->
                if (!systemActions.openCustomTab(url)) aiKey.onBrowserOpenFailed(url)
            },
            onBrowserOpenFailed = aiKey::onBrowserOpenFailed,
            onRequestRemove = aiKey::requestRemove,
            onDismissRemove = aiKey::dismissRemove,
            onConfirmRemove = aiKey::confirmRemove,
            onPrivacy = {
                if (!systemActions.openCustomTab(AI_KEY_PRIVACY_URL)) {
                    aiKey.onBrowserOpenFailed(AI_KEY_PRIVACY_URL)
                }
            },
            onBack = { coordinator.back() },
            onSkip = coordinator::next
        ),
        mode = AiKeyScreenMode.Onboarding,
        pasteAvailable = pasteAvailable,
        clipboard = clipboard
    )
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

private const val READ_BUFFER_BYTES: Int = 8192
