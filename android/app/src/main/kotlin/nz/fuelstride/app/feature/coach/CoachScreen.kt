@file:Suppress("LongMethod", "MagicNumber")

package nz.fuelstride.app.feature.coach

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.isTraversalGroup
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.traversalIndex
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavGraphBuilder
import androidx.navigation.NavHostController
import androidx.navigation.compose.composable
import kotlinx.coroutines.launch
import nz.fuelstride.app.FuelstrideApplication
import nz.fuelstride.app.feature.settings.SettingsRoutes
import nz.fuelstride.app.navigation.HeroUnderTopBar
import nz.fuelstride.app.navigation.TopLevelDestination
import nz.fuelstride.app.navigation.heroTopInset
import nz.fuelstride.design.Button
import nz.fuelstride.design.ButtonStyle
import nz.fuelstride.design.Chip
import nz.fuelstride.design.EmptyState
import nz.fuelstride.design.Energy
import nz.fuelstride.design.EnergyField
import nz.fuelstride.design.ErrorState
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.LocalEnergy
import nz.fuelstride.design.Role
import nz.fuelstride.design.Screen
import nz.fuelstride.design.StateShape
import nz.fuelstride.design.Statement
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextRole
import nz.fuelstride.design.Toast
import nz.fuelstride.design.chromeInsets
import nz.fuelstride.design.fieldScrim

fun NavGraphBuilder.coachGraph(navController: NavHostController) {
    composable(TopLevelDestination.Coach.route) {
        CoachRoute(
            onConnectAi = {
                navController.navigate(SettingsRoutes.AI) { launchSingleTop = true }
            }
        )
    }
}

@Composable
internal fun CoachRoute(onConnectAi: () -> Unit = {}) {
    val context = LocalContext.current
    val application = context.applicationContext as FuelstrideApplication
    val container = application.container
    val viewModel: CoachViewModel = viewModel(
        factory = object : ViewModelProvider.Factory {
            @Suppress("UNCHECKED_CAST")
            override fun <T : ViewModel> create(modelClass: Class<T>): T = CoachViewModel(container.coachService) as T
        }
    )
    LaunchedEffect(viewModel) { viewModel.start() }
    val draft by CoachSignals.draft.collectAsStateWithLifecycle()
    LaunchedEffect(draft) {
        draft?.let(viewModel::onInputChange)
        CoachSignals.draft.value = null
    }
    val state by viewModel.state.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    CoachContent(
        state = state,
        onInputChange = viewModel::onInputChange,
        onSend = { scope.launch { viewModel.send() } },
        onRetry = { id -> scope.launch { viewModel.retry(id) } },
        onAccept = { id -> scope.launch { viewModel.acceptProposal(id) } },
        onReject = { id -> scope.launch { viewModel.rejectProposal(id) } },
        onRefresh = { scope.launch { viewModel.refresh() } },
        onConnectAi = onConnectAi
    )
}

/** The Coach screen states: loading, AI off, load error, empty and conversation. */
@Suppress("LongParameterList")
@Composable
internal fun CoachContent(
    state: CoachUiState,
    onInputChange: (String) -> Unit,
    onSend: () -> Unit,
    onRetry: (String) -> Unit,
    onAccept: (String) -> Unit,
    onReject: (String) -> Unit,
    onRefresh: () -> Unit,
    onConnectAi: () -> Unit = {},
    modifier: Modifier = Modifier
) {
    CompositionLocalProvider(LocalEnergy provides Energy.Dusk) {
        when (val screen = state.screen) {
            CoachScreenState.Loading -> CoachStatePage(modifier = modifier) {
                CoachLoadingView(modifier = Modifier.padding(horizontal = 20.dp, vertical = 12.dp))
            }

            CoachScreenState.NoConsent -> CoachStatePage(modifier = modifier) {
                EmptyState(
                    title = CoachCopy.AI_OFF_TITLE,
                    message = CoachCopy.AI_OFF_MESSAGE,
                    actionLabel = CoachCopy.AI_OFF_ACTION,
                    onAction = onRefresh,
                    shape = StateShape.Scallop
                )
            }

            CoachScreenState.ServerUnavailable -> CoachStatePage(modifier = modifier) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    EmptyState(
                        title = CoachCopy.SERVER_OFF_TITLE,
                        message = CoachCopy.SERVER_OFF_MESSAGE,
                        actionLabel = CoachCopy.CONNECT_AI_ACTION,
                        onAction = onConnectAi,
                        shape = StateShape.Chevron
                    )
                    Button(
                        text = CoachCopy.SERVER_OFF_ACTION,
                        onClick = onRefresh,
                        style = ButtonStyle.Text,
                        role = Role.Secondary
                    )
                }
            }

            is CoachScreenState.Error -> CoachStatePage(modifier = modifier) {
                ErrorState(
                    title = CoachCopy.LOAD_ERROR_TITLE,
                    message = when (val error = screen.error) {
                        CoachLoadError.Offline -> CoachCopy.LOAD_ERROR_OFFLINE
                        is CoachLoadError.Message -> error.message
                    },
                    onRetry = onRefresh
                )
            }

            CoachScreenState.Empty, CoachScreenState.Content -> CoachConversation(
                state = state,
                onInputChange = onInputChange,
                onSend = onSend,
                onRetry = onRetry,
                onAccept = onAccept,
                onReject = onReject,
                modifier = modifier
            )
        }
    }
}

/** A state with no composer: its content centred and scrollable, the disclaimer at the foot. */
@Composable
private fun CoachStatePage(modifier: Modifier = Modifier, content: @Composable () -> Unit) {
    val chrome = chromeInsets()
    Screen(modifier = modifier) {
        BoxWithConstraints(
            modifier = Modifier
                .fillMaxSize()
                .padding(top = chrome.top, bottom = chrome.bottom)
        ) {
            val height = maxHeight
            Column(
                modifier = Modifier
                    .verticalScroll(rememberScrollState())
                    .fillMaxWidth()
                    .heightIn(min = height),
                verticalArrangement = Arrangement.SpaceBetween
            ) {
                // Space between three items centres the content and still lets a tall one scroll.
                Spacer(modifier = Modifier)
                content()
                CoachDisclaimer(modifier = Modifier.padding(horizontal = 24.dp, vertical = 12.dp))
            }
        }
    }
}

@Composable
private fun CoachConversation(
    state: CoachUiState,
    onInputChange: (String) -> Unit,
    onSend: () -> Unit,
    onRetry: (String) -> Unit,
    onAccept: (String) -> Unit,
    onReject: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    val chrome = chromeInsets()
    val imeBottom = WindowInsets.ime.asPaddingValues().calculateBottomPadding()
    val bottomOffset = maxOf(chrome.bottom, imeBottom)
    var bottomBarHeightPx by remember { mutableIntStateOf(0) }
    var toastHeightPx by remember { mutableIntStateOf(0) }
    val density = LocalDensity.current
    val bottomInset = bottomOffset + with(density) { bottomBarHeightPx.toDp() }
    val toastInset = if (state.isStale) with(density) { toastHeightPx.toDp() } else 0.dp
    // At large text the disclaimer would fill the screen from the pinned bar, so it scrolls instead.
    val disclaimerInBar = density.fontScale <= DISCLAIMER_PINNED_MAX_FONT_SCALE
    val listState = rememberLazyListState()
    val lastMessage = state.messages.lastOrNull()
    LaunchedEffect(
        state.messages.size,
        lastMessage?.text?.length,
        lastMessage?.proposals?.size,
        state.isReconnecting
    ) {
        if (state.messages.isNotEmpty()) {
            listState.animateScrollToItem(state.messages.lastIndex)
        }
    }
    // The empty thread's hero runs under the shell's top bar; a conversation starts below it.
    val heroInset = heroTopInset()
    val toastTop = if (state.messages.isEmpty()) heroInset else chrome.top
    Screen(
        modifier = modifier,
        chrome = {
            CoachBottomBar(
                state = state,
                onInputChange = onInputChange,
                onSend = onSend,
                showDisclaimer = disclaimerInBar,
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .padding(bottom = bottomOffset)
                    .onSizeChanged { bottomBarHeightPx = it.height }
            )
            if (state.isStale) {
                Toast(
                    message = "${CoachCopy.STALE_TITLE}. ${CoachCopy.STALE_MESSAGE}",
                    symbol = FuelstrideSymbols.CloudOff,
                    modifier = Modifier
                        .align(Alignment.TopCenter)
                        .padding(top = toastTop)
                        .padding(horizontal = 16.dp, vertical = 8.dp)
                        .onSizeChanged { toastHeightPx = it.height }
                )
            }
        }
    ) {
        if (state.messages.isEmpty()) {
            CoachEmptyThread(
                topInset = heroInset + toastInset,
                bottomInset = bottomInset,
                showDisclaimer = !disclaimerInBar,
                enabled = !state.isSending,
                onSuggestion = onInputChange
            )
        } else {
            LazyColumn(
                state = listState,
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(
                    start = 16.dp,
                    end = 16.dp,
                    top = chrome.top + toastInset + 12.dp,
                    bottom = bottomInset + 12.dp
                ),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                items(state.messages, key = { it.id }) { message ->
                    CoachMessageBubble(
                        message = message,
                        isReconnecting = state.isReconnecting && message.isStreaming,
                        onRetry = onRetry,
                        onAccept = onAccept,
                        onReject = onReject
                    )
                }
                if (!disclaimerInBar) {
                    item(key = "disclaimer") { CoachDisclaimer() }
                }
            }
        }
    }
}

/** The empty thread: the statement on the Dusk field, then three suggestions to start from. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun CoachEmptyThread(
    topInset: Dp,
    bottomInset: Dp,
    showDisclaimer: Boolean,
    enabled: Boolean,
    onSuggestion: (String) -> Unit
) {
    BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
        val heroHeight = maxHeight * HERO_FRACTION
        val scrollState = rememberScrollState()
        HeroUnderTopBar(scrolled = scrollState.canScrollBackward)
        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(scrollState)
                .padding(bottom = bottomInset)
        ) {
            EnergyField(
                energy = Energy.Dusk,
                shape = RoundedCornerShape(bottomStart = 40.dp, bottomEnd = 40.dp),
                modifier = Modifier.fillMaxWidth().testTag(COACH_HERO_TAG)
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = heroHeight)
                        .fieldScrim()
                        .padding(top = topInset + 16.dp, bottom = 32.dp)
                        .padding(horizontal = 20.dp),
                    verticalArrangement = Arrangement.Bottom
                ) {
                    Statement(
                        text = CoachCopy.EMPTY_TITLE,
                        colorRole = Role.OnField,
                        modifier = Modifier.semantics {
                            heading()
                            isTraversalGroup = true
                            traversalIndex = -1f
                        }
                    )
                }
            }
            Text(
                text = CoachCopy.EMPTY_MESSAGE,
                modifier = Modifier.padding(horizontal = 20.dp).padding(top = 16.dp),
                role = TextRole.BodyLarge,
                colorRole = Role.OnSurfaceVariant
            )
            FlowRow(
                modifier = Modifier.padding(horizontal = 20.dp, vertical = 16.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                CoachCopy.SUGGESTIONS.forEach { suggestion ->
                    Chip(label = suggestion, onClick = { onSuggestion(suggestion) }, enabled = enabled)
                }
            }
            if (showDisclaimer) {
                CoachDisclaimer(modifier = Modifier.padding(horizontal = 20.dp, vertical = 8.dp))
            }
        }
    }
}

internal const val COACH_HERO_TAG: String = "coach-hero"
private const val HERO_FRACTION: Float = 0.55f
private const val DISCLAIMER_PINNED_MAX_FONT_SCALE: Float = 1.3f
