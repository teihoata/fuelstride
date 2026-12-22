@file:Suppress("LongMethod", "TooManyFunctions", "LongParameterList", "MagicNumber")

package nz.fuelstride.app.feature.settings

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text as M3Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.password
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import nz.fuelstride.core.ai.aiKeyStatusDetail
import nz.fuelstride.core.ai.aiKeyStatusLine
import nz.fuelstride.core.ai.aiProviderKeyPageUrl
import nz.fuelstride.core.ai.aiProviderStepOneAction
import nz.fuelstride.core.ai.aiProviderStepOneTitle
import nz.fuelstride.core.model.AiKeySource
import nz.fuelstride.core.model.AiProvider
import nz.fuelstride.design.Banner
import nz.fuelstride.design.Button
import nz.fuelstride.design.ButtonStyle
import nz.fuelstride.design.Card
import nz.fuelstride.design.Divider
import nz.fuelstride.design.Energy
import nz.fuelstride.design.EnergyField
import nz.fuelstride.design.ErrorState
import nz.fuelstride.design.FieldName
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.FuelstrideTokens
import nz.fuelstride.design.IconButton
import nz.fuelstride.design.LocalEnergy
import nz.fuelstride.design.Role
import nz.fuelstride.design.ScallopBadge
import nz.fuelstride.design.SegmentedControl
import nz.fuelstride.design.Skeleton
import nz.fuelstride.design.Statement
import nz.fuelstride.design.SurfaceLevel
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextRole
import nz.fuelstride.design.accentRole
import nz.fuelstride.design.containerRole
import nz.fuelstride.design.fieldScrim

/** Which surface hosts the AI key screen: Settings, or the skippable onboarding step. */
internal enum class AiKeyScreenMode {
    Settings,
    Onboarding
}

/** Reads the clipboard only when the person taps Paste key. */
internal fun interface AiKeyClipboard {
    fun readText(): String?
}

internal data class AiKeyActions(
    val onRetry: () -> Unit = {},
    val onProviderChange: (AiProvider) -> Unit = {},
    val onKeyChange: (String) -> Unit = {},
    val onPasteKey: (String?) -> Unit = {},
    val onCheckAndSave: () -> Unit = {},
    val onOpenUrl: (String) -> Unit = {},
    val onBrowserOpenFailed: (String) -> Unit = {},
    val onRequestRemove: () -> Unit = {},
    val onDismissRemove: () -> Unit = {},
    val onConfirmRemove: () -> Unit = {},
    val onPrivacy: () -> Unit = {},
    val onBack: () -> Unit = {},
    val onSkip: () -> Unit = {}
)

/** True once the app has come back to the foreground on this screen, so Paste key is offered. */
@Composable
internal fun rememberAppReturnedToForeground(): Boolean {
    var returned by remember { mutableStateOf(false) }
    val lifecycleOwner = LocalLifecycleOwner.current
    DisposableEffect(lifecycleOwner) {
        var hasResumedOnce = lifecycleOwner.lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED)
        var pausedSinceResume = false
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_PAUSE -> pausedSinceResume = true

                Lifecycle.Event.ON_RESUME -> {
                    if (hasResumedOnce && pausedSinceResume) returned = true
                    hasResumedOnce = true
                    pausedSinceResume = false
                }

                else -> Unit
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }
    return returned
}

/** The AI key screen, shared by Settings and the onboarding step after AI consent. */
@Composable
internal fun AiKeyScreen(
    state: AiKeyUiState,
    actions: AiKeyActions = AiKeyActions(),
    modifier: Modifier = Modifier,
    mode: AiKeyScreenMode = AiKeyScreenMode.Settings,
    pasteAvailable: Boolean = false,
    clipboard: AiKeyClipboard = AiKeyClipboard { null }
) {
    CompositionLocalProvider(LocalEnergy provides Energy.Dusk) {
        Box(
            modifier = modifier
                .fillMaxSize()
                .background(MaterialTheme.colorScheme.surface)
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
                    .windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Horizontal))
            ) {
                AiKeyHero(state = state, mode = mode, onBack = actions.onBack)
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .navigationBarsPadding()
                        .padding(horizontal = 20.dp)
                        .padding(top = 16.dp, bottom = 32.dp),
                    verticalArrangement = Arrangement.spacedBy(16.dp)
                ) {
                    when (val load = state.load) {
                        AiKeyLoadState.Loading -> AiKeyLoading()

                        AiKeyLoadState.Offline -> ErrorState(
                            title = "You're offline",
                            message = "Connect to the internet to see and change your AI key.",
                            onRetry = actions.onRetry,
                            energy = Energy.Dusk
                        )

                        is AiKeyLoadState.Error -> ErrorState(
                            title = "Couldn't load your AI settings",
                            message = load.message,
                            onRetry = actions.onRetry,
                            energy = Energy.Dusk
                        )

                        is AiKeyLoadState.Content -> AiKeyContentColumn(
                            load = load,
                            state = state,
                            actions = actions,
                            mode = mode,
                            pasteAvailable = pasteAvailable,
                            clipboard = clipboard
                        )
                    }
                }
            }
            if (state.showRemoveConfirm) {
                SettingsConfirmSheet(
                    visible = true,
                    title = "Remove your key?",
                    message = "Fuelstride will delete your saved key. AI features will use this " +
                        "server's AI if it has one, or be switched off.",
                    confirmLabel = "Remove my key",
                    busy = state.removing,
                    error = state.removeError,
                    onDismiss = actions.onDismissRemove,
                    onConfirm = actions.onConfirmRemove
                )
            }
        }
    }
}

@Composable
private fun AiKeyHero(state: AiKeyUiState, mode: AiKeyScreenMode, onBack: () -> Unit) {
    val field = if (mode == AiKeyScreenMode.Onboarding) FieldName.Dawn else FieldName.Dusk
    val settings = state.settings
    val title = if (settings != null) aiKeyStatusLine(settings) else "Use your own AI key"
    val detail = if (settings != null) {
        aiKeyStatusDetail(settings)
    } else {
        "Gemini or Claude, checked and saved encrypted on your Fuelstride server."
    }
    Box(modifier = Modifier.fillMaxWidth()) {
        EnergyField(field = field, modifier = Modifier.matchParentSize())
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .fieldScrim()
                .statusBarsPadding()
                .padding(horizontal = 20.dp)
                .padding(top = 8.dp, bottom = 24.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                IconButton(
                    symbol = FuelstrideSymbols.ArrowBack,
                    contentDescription = "Back",
                    onClick = onBack,
                    role = Role.OnField
                )
                Text(
                    text = if (mode == AiKeyScreenMode.Onboarding) {
                        "Step ${OnboardingStepIndex.AI_KEY} of ${OnboardingStepIndex.TOTAL}"
                    } else {
                        "AI"
                    },
                    modifier = Modifier.weight(1f),
                    role = TextRole.Eyebrow,
                    colorRole = Role.OnField
                )
            }
            if (mode == AiKeyScreenMode.Onboarding) {
                Row(
                    modifier = Modifier.padding(top = 4.dp),
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    repeat(OnboardingStepIndex.TOTAL) { index ->
                        ScallopBadge(
                            contentDescription = "Step ${index + 1} of ${OnboardingStepIndex.TOTAL}",
                            size = 14.dp,
                            filled = index < OnboardingStepIndex.AI_KEY,
                            energy = Energy.Dusk
                        )
                    }
                }
            }
            Statement(
                text = title,
                modifier = Modifier
                    .padding(top = 16.dp)
                    .semantics { heading() },
                colorRole = Role.OnField
            )
            Text(
                text = detail,
                modifier = Modifier.padding(top = 8.dp),
                role = TextRole.BodyMedium,
                colorRole = Role.OnField
            )
        }
    }
}

@Composable
private fun AiKeyLoading() {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Skeleton(
            modifier = Modifier.fillMaxWidth().padding(top = 8.dp).height(24.dp),
            contentDescription = "Loading AI"
        )
        Skeleton(modifier = Modifier.fillMaxWidth().height(48.dp), contentDescription = "Loading AI")
        Skeleton(modifier = Modifier.fillMaxWidth().height(160.dp), contentDescription = "Loading AI")
    }
}

@Composable
private fun AiKeyContentColumn(
    load: AiKeyLoadState.Content,
    state: AiKeyUiState,
    actions: AiKeyActions,
    mode: AiKeyScreenMode,
    pasteAvailable: Boolean,
    clipboard: AiKeyClipboard
) {
    if (load.isStale) {
        Banner(
            title = "Showing saved AI settings",
            message = "This updates when you're back online.",
            symbol = FuelstrideSymbols.CloudOff,
            role = Role.SurfaceContainerHigh
        )
    }
    ConnectSteps(
        state = state,
        actions = actions,
        pasteAvailable = pasteAvailable,
        clipboard = clipboard
    )
    if (load.settings.source == AiKeySource.PERSONAL) {
        Button(
            text = if (state.removing) "Removing…" else "Remove my key",
            onClick = actions.onRequestRemove,
            modifier = Modifier.fillMaxWidth(),
            style = ButtonStyle.Outlined,
            role = Role.Error,
            enabled = !state.removing && !state.checking
        )
    }
    PrivacyNote(actions.onPrivacy)
    if (mode == AiKeyScreenMode.Onboarding) {
        val connected = state.successMessage != null || load.settings.keySet
        Button(
            text = if (connected) "Continue" else "Skip for now",
            onClick = actions.onSkip,
            modifier = Modifier.fillMaxWidth(),
            style = if (connected) ButtonStyle.Filled else ButtonStyle.Outlined,
            role = if (connected) Energy.Dusk.containerRole() else Energy.Dusk.accentRole()
        )
    }
}

@Composable
private fun ConnectSteps(
    state: AiKeyUiState,
    actions: AiKeyActions,
    pasteAvailable: Boolean,
    clipboard: AiKeyClipboard
) {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(
            text = "Connect a key",
            modifier = Modifier.semantics { heading() },
            role = TextRole.HeadlineSmall,
            colorRole = Role.OnSurface
        )
        Text(
            text = "Three steps. Your key is checked before it is saved.",
            role = TextRole.BodyMedium,
            colorRole = Role.OnSurfaceVariant
        )
    }
    SegmentedControl(
        options = listOf("Gemini", "Claude"),
        selectedIndex = if (state.provider == AiProvider.GEMINI) 0 else 1,
        onSelect = { index ->
            actions.onProviderChange(if (index == 0) AiProvider.GEMINI else AiProvider.ANTHROPIC)
        },
        label = "Provider"
    )
    Card(tonalLevel = SurfaceLevel.Low) {
        Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
            StepOne(state, actions)
            Divider()
            StepTwo(state, actions, pasteAvailable, clipboard)
            Divider()
            StepThree(state, actions)
        }
    }
}

@Composable
private fun StepOne(state: AiKeyUiState, actions: AiKeyActions) {
    val provider = state.provider
    val url = aiProviderKeyPageUrl(provider)
    StepRow(number = "1") {
        Text(
            text = aiProviderStepOneTitle(provider),
            role = TextRole.TitleMedium,
            colorRole = Role.OnSurface
        )
        Text(
            text = if (provider == AiProvider.GEMINI) {
                "Google AI Studio creates a free API key for your Google account."
            } else {
                "The Claude Console creates an API key for your Anthropic account."
            },
            role = TextRole.BodySmall,
            colorRole = Role.OnSurfaceVariant
        )
        Button(
            text = aiProviderStepOneAction(provider),
            onClick = {
                actions.onOpenUrl(url)
            },
            modifier = Modifier.fillMaxWidth(),
            role = Energy.Dusk.containerRole(),
            enabled = !state.checking && !state.removing
        )
        if (state.browserError != null) {
            Banner(
                title = "Couldn't open your browser",
                message = state.browserError,
                symbol = FuelstrideSymbols.Warning,
                role = Role.ErrorContainer
            )
        }
    }
}

@Composable
private fun StepTwo(state: AiKeyUiState, actions: AiKeyActions, pasteAvailable: Boolean, clipboard: AiKeyClipboard) {
    StepRow(number = "2") {
        Text(
            text = "Copy the key there, then come back",
            role = TextRole.TitleMedium,
            colorRole = Role.OnSurface
        )
        Text(
            text = "Copy the key in the browser, then return here. Fuelstride reads your " +
                "clipboard only when you tap Paste key.",
            role = TextRole.BodySmall,
            colorRole = Role.OnSurfaceVariant
        )
        if (pasteAvailable) {
            Button(
                text = "Paste key",
                onClick = { actions.onPasteKey(clipboard.readText()) },
                modifier = Modifier.fillMaxWidth(),
                role = Energy.Dusk.containerRole(),
                enabled = !state.checking && !state.removing
            )
        }
    }
}

@Composable
private fun StepThree(state: AiKeyUiState, actions: AiKeyActions) {
    StepRow(number = "3") {
        Text(
            text = "Check and save",
            role = TextRole.TitleMedium,
            colorRole = Role.OnSurface
        )
        Text(
            text = "Fuelstride sends the key to your server to check it, then saves it encrypted. " +
                "You won't see it again after saving.",
            role = TextRole.BodySmall,
            colorRole = Role.OnSurfaceVariant
        )
        SecureKeyField(
            value = state.keyInput,
            onValueChange = actions.onKeyChange,
            label = "API key",
            enabled = !state.checking && !state.removing
        )
        Button(
            text = if (state.checking) "Checking…" else "Check and save",
            onClick = actions.onCheckAndSave,
            modifier = Modifier.fillMaxWidth(),
            role = Energy.Dusk.containerRole(),
            enabled = state.canSubmit
        )
        if (state.checking) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                CircularProgressIndicator(
                    modifier = Modifier.size(20.dp),
                    strokeWidth = 2.dp,
                    color = MaterialTheme.colorScheme.secondary
                )
                Text(
                    text = "Checking your key with the provider…",
                    role = TextRole.BodySmall,
                    colorRole = Role.OnSurfaceVariant
                )
            }
        }
        if (state.errorMessage != null) {
            Banner(
                title = "Couldn't save your key",
                message = state.errorMessage,
                symbol = FuelstrideSymbols.Warning,
                role = Role.ErrorContainer
            )
        }
        if (state.successMessage != null) {
            Banner(
                title = state.successMessage,
                message = "Your key is saved encrypted on this Fuelstride server.",
                symbol = FuelstrideSymbols.CheckCircle,
                role = Energy.Dusk.containerRole()
            )
        }
    }
}

@Composable
private fun StepRow(number: String, content: @Composable () -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.Top
    ) {
        ScallopBadge(
            contentDescription = "Step $number",
            value = number,
            filled = true,
            energy = Energy.Dusk,
            size = 44.dp
        )
        Column(
            modifier = Modifier.weight(1f),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            content()
        }
    }
}

@Composable
private fun SecureKeyField(value: String, onValueChange: (String) -> Unit, label: String, enabled: Boolean) {
    OutlinedTextField(
        value = value,
        onValueChange = onValueChange,
        modifier = Modifier
            .fillMaxWidth()
            .semantics { password() },
        enabled = enabled,
        label = { M3Text(label) },
        placeholder = { M3Text("Paste or type your API key") },
        singleLine = true,
        visualTransformation = PasswordVisualTransformation(),
        keyboardOptions = KeyboardOptions(
            keyboardType = KeyboardType.Password,
            imeAction = ImeAction.Done
        ),
        shape = FuelstrideTokens.fieldShape,
        colors = OutlinedTextFieldDefaults.colors()
    )
}

@Composable
private fun PrivacyNote(onPrivacy: () -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(
            text = "Your key stays on the Fuelstride server you use, encrypted. Your data is sent " +
                "to the provider you choose under your own account and its terms.",
            role = TextRole.BodySmall,
            colorRole = Role.OnSurfaceVariant
        )
        Button(
            text = "Read the privacy policy",
            onClick = onPrivacy,
            modifier = Modifier.fillMaxWidth(),
            style = ButtonStyle.Text,
            role = Energy.Dusk.accentRole()
        )
    }
}

/** Step numbers for the onboarding progress line, without coupling the design layer to onboarding. */
internal object OnboardingStepIndex {
    const val AI_KEY: Int = 7
    const val TOTAL: Int = 9
}
