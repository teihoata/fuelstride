@file:Suppress("LongMethod", "LongParameterList")

package nz.fuelstride.app.feature.settings

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import nz.fuelstride.app.feature.goal.GoalRow
import nz.fuelstride.design.Button
import nz.fuelstride.design.ButtonStyle
import nz.fuelstride.design.ErrorState
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.HeroCard
import nz.fuelstride.design.Picker
import nz.fuelstride.design.Role
import nz.fuelstride.design.ScallopBadge
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextField
import nz.fuelstride.design.TextRole

internal val SettingsSexOptions: List<String> = listOf("Female", "Male", "Prefer not to say")

internal data class AccountActions(
    val onBack: () -> Unit = {},
    val onEditProfile: () -> Unit = {},
    val onOpenGoal: () -> Unit = {},
    val onSignOut: () -> Unit = {},
    val onRequestDelete: () -> Unit = {},
    val onDismissDelete: () -> Unit = {},
    val onConfirmDelete: () -> Unit = {},
    val onRetry: () -> Unit = {}
)

@Composable
internal fun AccountScreen(
    state: AccountUiState,
    actions: AccountActions = AccountActions(),
    goalSummary: String = "See or change your goal"
) {
    val shown = state as? AccountUiState.Content
    SettingsSurface(
        notice = joinNotices(
            shown?.notice,
            shown?.takeIf { it.isStale }?.let {
                "Showing saved account details. This updates when you're back online."
            }
        ),
        noticeIsError = shown?.noticeIsError == true
    ) {
        SettingsColumn {
            SettingsHeader(title = "Account", onBack = actions.onBack)
            when (state) {
                AccountUiState.Loading -> SettingsLoadingRows(rows = 3)

                AccountUiState.Offline -> ErrorState(
                    title = "You're offline",
                    message = "Connect to the internet to see and change your account.",
                    onRetry = actions.onRetry
                )

                is AccountUiState.Error -> ErrorState(
                    title = "Couldn't load your account",
                    message = state.message,
                    onRetry = actions.onRetry
                )

                is AccountUiState.Content -> AccountContentContent(state, actions, goalSummary)
            }
        }
        val content = state as? AccountUiState.Content
        SettingsConfirmSheet(
            visible = content?.showDeleteConfirm == true,
            title = "Delete account",
            message = "This erases your account and all your data, including workouts, plans, " +
                "connections and tokens. It can't be undone.",
            confirmLabel = "Delete account",
            busy = content?.deleting == true,
            onDismiss = actions.onDismissDelete,
            onConfirm = actions.onConfirmDelete
        )
    }
}

@Composable
private fun AccountContentContent(content: AccountUiState.Content, actions: AccountActions, goalSummary: String) {
    HeroCard {
        ScallopBadge(
            contentDescription = "",
            value = content.email.take(1).uppercase(),
            filled = true,
            size = 72.dp,
            modifier = Modifier.padding(bottom = 12.dp)
        )
        Text(text = "Signed in as", role = TextRole.LabelMedium, colorRole = Role.OnSurfaceVariant)
        Text(
            text = content.email,
            modifier = Modifier.fillMaxWidth(),
            role = TextRole.TitleMedium,
            colorRole = Role.OnSurface
        )
        if (!content.displayName.isNullOrBlank()) {
            Text(
                text = content.displayName,
                role = TextRole.BodyMedium,
                colorRole = Role.OnSurfaceVariant
            )
        }
    }
    GoalRow(summary = goalSummary, onClick = actions.onOpenGoal)
    val busy = content.signingOut || content.deleting
    Button(
        text = "Edit profile",
        onClick = actions.onEditProfile,
        modifier = Modifier.fillMaxWidth(),
        symbol = FuelstrideSymbols.Edit,
        enabled = !busy
    )
    Button(
        text = if (content.signingOut) "Signing out…" else "Sign out",
        onClick = actions.onSignOut,
        modifier = Modifier.fillMaxWidth(),
        style = ButtonStyle.Outlined,
        enabled = !busy
    )
    Button(
        text = if (content.deleting) "Deleting…" else "Delete account",
        onClick = actions.onRequestDelete,
        modifier = Modifier.fillMaxWidth(),
        style = ButtonStyle.Outlined,
        symbol = FuelstrideSymbols.Delete,
        enabled = !busy,
        role = Role.Error
    )
    SettingsNote("Deleting your account removes everything in Fuelstride. You'll be asked to confirm first.")
}

internal data class EditProfileActions(
    val onBack: () -> Unit = {},
    val onRetry: () -> Unit = {},
    val onDisplayNameChange: (String) -> Unit = {},
    val onBirthYearChange: (String) -> Unit = {},
    val onSexChange: (Int) -> Unit = {},
    val onHeightChange: (String) -> Unit = {},
    val onWeightChange: (String) -> Unit = {},
    val onSave: () -> Unit = {}
)

@Composable
internal fun EditProfileScreen(state: EditProfileUiState, actions: EditProfileActions = EditProfileActions()) {
    val shown = state as? EditProfileUiState.Content
    val saveError = shown?.errorMessage?.let { "Couldn't save your profile. $it" }
    SettingsSurface(
        notice = joinNotices(
            saveError,
            shown?.takeIf { it.isStale }?.let {
                "Showing saved profile details. This updates when you're back online."
            }
        ),
        noticeIsError = saveError != null
    ) {
        SettingsColumn {
            SettingsHeader(title = "Edit profile", onBack = actions.onBack)
            when (state) {
                EditProfileUiState.Loading -> SettingsLoadingRows(rows = 5)

                EditProfileUiState.Offline -> ErrorState(
                    title = "You're offline",
                    message = "Connect to the internet to edit your profile.",
                    onRetry = actions.onRetry
                )

                is EditProfileUiState.Error -> ErrorState(
                    title = "Couldn't load your profile",
                    message = state.message,
                    onRetry = actions.onRetry
                )

                is EditProfileUiState.Content -> EditProfileForm(state, actions)
            }
        }
    }
}

@Composable
private fun EditProfileForm(state: EditProfileUiState.Content, actions: EditProfileActions) {
    TextField(
        value = state.displayName,
        onValueChange = actions.onDisplayNameChange,
        label = "Display name (optional)",
        placeholder = "e.g. Alex",
        enabled = !state.isSaving
    )
    TextField(
        value = state.birthYear,
        onValueChange = actions.onBirthYearChange,
        label = "Birth year (optional)",
        placeholder = "e.g. 1990",
        supportingText = "Used to estimate energy needs and safe training ranges.",
        errorMessage = state.errors.birthYear,
        enabled = !state.isSaving
    )
    Picker(
        options = SettingsSexOptions,
        selectedIndex = state.sexIndex.coerceIn(SettingsSexOptions.indices),
        onSelect = actions.onSexChange,
        label = "Sex (optional)",
        enabled = !state.isSaving
    )
    SettingsNote("Used for energy estimates. Choose prefer not to say if you'd rather not.")
    TextField(
        value = state.heightCm,
        onValueChange = actions.onHeightChange,
        label = "Height in centimetres (optional)",
        placeholder = "e.g. 175",
        supportingText = "Used with weight to estimate training load and energy.",
        errorMessage = state.errors.height,
        enabled = !state.isSaving
    )
    TextField(
        value = state.weightKg,
        onValueChange = actions.onWeightChange,
        label = "Weight in kilograms (optional)",
        placeholder = "e.g. 72.5",
        supportingText = "Used to estimate energy needs for each day type.",
        errorMessage = state.errors.weight,
        enabled = !state.isSaving
    )
    Button(
        text = if (state.isSaving) "Saving…" else "Save changes",
        onClick = actions.onSave,
        modifier = Modifier.fillMaxWidth(),
        enabled = !state.isSaving
    )
}
