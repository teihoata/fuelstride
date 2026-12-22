@file:Suppress("LongMethod", "MagicNumber")

package nz.fuelstride.app.feature.coach

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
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
import nz.fuelstride.app.navigation.TopLevelDestination
import nz.fuelstride.design.Banner
import nz.fuelstride.design.Button
import nz.fuelstride.design.ButtonStyle
import nz.fuelstride.design.EmptyState
import nz.fuelstride.design.ErrorState
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.Role
import nz.fuelstride.design.Screen
import nz.fuelstride.design.chromeInsets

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
    when (val screen = state.screen) {
        CoachScreenState.Loading -> Screen(modifier = modifier) {
            val chrome = chromeInsets()
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(top = chrome.top, bottom = chrome.bottom)
                    .padding(16.dp)
            ) {
                CoachLoadingView()
                Box(modifier = Modifier.weight(1f))
                CoachDisclaimer()
            }
        }

        CoachScreenState.NoConsent -> CoachGateScreen(
            title = CoachCopy.AI_OFF_TITLE,
            message = CoachCopy.AI_OFF_MESSAGE,
            actionLabel = CoachCopy.AI_OFF_ACTION,
            onAction = onRefresh,
            symbol = FuelstrideSymbols.Info,
            modifier = modifier
        )

        CoachScreenState.ServerUnavailable -> CoachGateScreen(
            title = CoachCopy.SERVER_OFF_TITLE,
            message = CoachCopy.SERVER_OFF_MESSAGE,
            actionLabel = CoachCopy.CONNECT_AI_ACTION,
            onAction = onConnectAi,
            secondaryActionLabel = CoachCopy.SERVER_OFF_ACTION,
            onSecondaryAction = onRefresh,
            symbol = FuelstrideSymbols.SmartToy,
            modifier = modifier
        )

        is CoachScreenState.Error -> CoachErrorScreen(
            error = screen.error,
            onRetry = onRefresh,
            modifier = modifier
        )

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

@Suppress("LongParameterList")
@Composable
private fun CoachGateScreen(
    title: String,
    message: String,
    actionLabel: String,
    onAction: () -> Unit,
    symbol: ImageVector,
    modifier: Modifier = Modifier,
    secondaryActionLabel: String? = null,
    onSecondaryAction: (() -> Unit)? = null
) {
    val chrome = chromeInsets()
    Screen(modifier = modifier) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(top = chrome.top, bottom = chrome.bottom)
        ) {
            Box(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth(),
                contentAlignment = Alignment.Center
            ) {
                EmptyState(
                    title = title,
                    message = message,
                    symbol = symbol,
                    actionLabel = actionLabel,
                    onAction = onAction
                )
            }
            if (secondaryActionLabel != null && onSecondaryAction != null) {
                Button(
                    text = secondaryActionLabel,
                    onClick = onSecondaryAction,
                    modifier = Modifier.align(Alignment.CenterHorizontally),
                    style = ButtonStyle.Text,
                    role = Role.Secondary
                )
            }
            CoachDisclaimer(modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp))
        }
    }
}

@Composable
private fun CoachErrorScreen(error: CoachLoadError, onRetry: () -> Unit, modifier: Modifier = Modifier) {
    val chrome = chromeInsets()
    val message = when (error) {
        CoachLoadError.Offline -> CoachCopy.LOAD_ERROR_OFFLINE
        is CoachLoadError.Message -> error.message
    }
    Screen(modifier = modifier) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(top = chrome.top, bottom = chrome.bottom)
        ) {
            Box(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth(),
                contentAlignment = Alignment.Center
            ) {
                ErrorState(
                    title = CoachCopy.LOAD_ERROR_TITLE,
                    message = message,
                    onRetry = onRetry
                )
            }
            CoachDisclaimer(modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp))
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
    val density = LocalDensity.current
    val bottomBarHeight = with(density) { bottomBarHeightPx.toDp() }
    val bottomInset = bottomOffset + bottomBarHeight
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
    Screen(
        modifier = modifier,
        chrome = {
            CoachBottomBar(
                state = state,
                onInputChange = onInputChange,
                onSend = onSend,
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .fillMaxWidth()
                    .padding(bottom = bottomOffset)
                    .onSizeChanged { bottomBarHeightPx = it.height }
            )
        }
    ) {
        if (state.messages.isEmpty()) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(top = chrome.top, bottom = bottomInset)
            ) {
                EmptyState(
                    title = CoachCopy.EMPTY_TITLE,
                    message = CoachCopy.EMPTY_MESSAGE,
                    symbol = FuelstrideSymbols.SmartToy
                )
            }
        } else {
            LazyColumn(
                state = listState,
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(
                    start = 16.dp,
                    end = 16.dp,
                    top = chrome.top + 12.dp,
                    bottom = bottomInset + 12.dp
                ),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                if (state.isStale) {
                    item(key = "stale") {
                        Banner(
                            title = CoachCopy.STALE_TITLE,
                            message = CoachCopy.STALE_MESSAGE,
                            symbol = FuelstrideSymbols.CloudOff
                        )
                    }
                }
                items(state.messages, key = { it.id }) { message ->
                    CoachMessageBubble(
                        message = message,
                        isReconnecting = state.isReconnecting && message.isStreaming,
                        onRetry = onRetry,
                        onAccept = onAccept,
                        onReject = onReject
                    )
                }
            }
        }
    }
}
