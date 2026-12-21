@file:Suppress("MagicNumber")

package nz.fuelstride.app.feature.settings

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runTest
import nz.fuelstride.core.model.ErrorCode
import nz.fuelstride.core.model.Sex
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.core.repository.Loadable
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class AccountViewModelTest {
    @get:Rule
    val mainRule = SettingsMainDispatcherRule()

    @Test
    fun accountShowsLoadingThenContent() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        gateway.meFlow.value = Loadable.Loading
        val viewModel = AccountViewModel(gateway)
        assertEquals(AccountUiState.Loading, viewModel.state.value)

        gateway.meFlow.value = Loadable.Content(sampleMe(), isStale = false)
        advanceUntilIdle()
        val content = viewModel.state.value as AccountUiState.Content
        assertEquals("alex.tane@example.test", content.email)
        assertEquals("Alex Tane", content.displayName)
        assertFalse(content.isStale)
        assertFalse(content.showDeleteConfirm)
    }

    @Test
    fun accountShowsStaleCachedContentAndOfflineAndApiErrors() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        gateway.meFlow.value = Loadable.Content(sampleMe(), isStale = true)
        val stale = AccountViewModel(gateway)
        advanceUntilIdle()
        assertTrue((stale.state.value as AccountUiState.Content).isStale)

        gateway.meFlow.value = Loadable.Error(LoadErrorKind.OFFLINE)
        val offline = AccountViewModel(gateway)
        advanceUntilIdle()
        assertEquals(AccountUiState.Offline, offline.state.value)

        gateway.meFlow.value = Loadable.Error(LoadErrorKind.API, ErrorCode.INTERNAL_ERROR, "Server unavailable")
        val error = AccountViewModel(gateway)
        advanceUntilIdle()
        assertEquals(AccountUiState.Error("Server unavailable"), error.state.value)

        gateway.meFlow.value = Loadable.Error(LoadErrorKind.API)
        val fallback = AccountViewModel(gateway)
        advanceUntilIdle()
        assertEquals(AccountUiState.Error("Could not load your account. Try again."), fallback.state.value)
    }

    @Test
    fun accountRetryReloadsTheAccount() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        gateway.meFlow.value = Loadable.Error(LoadErrorKind.OFFLINE)
        val viewModel = AccountViewModel(gateway)
        advanceUntilIdle()
        assertEquals(AccountUiState.Offline, viewModel.state.value)
        val callsBefore = gateway.meCalls

        gateway.meFlow.value = Loadable.Content(sampleMe(), isStale = false)
        viewModel.retry()
        advanceUntilIdle()
        assertTrue(gateway.meCalls > callsBefore)
        assertEquals("alex.tane@example.test", (viewModel.state.value as AccountUiState.Content).email)
    }

    @Test
    fun accountDeleteNeedsConfirmationAndSignsOut() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        val gate = CompletableDeferred<nz.fuelstride.core.network.ApiResult<Unit>>()
        gateway.deleteAccountHandler = { gate.await() }
        var deleted = 0
        val viewModel = AccountViewModel(gateway, onAccountDeleted = { deleted += 1 })
        advanceUntilIdle()

        viewModel.requestDelete()
        assertTrue((viewModel.state.value as AccountUiState.Content).showDeleteConfirm)
        viewModel.dismissDelete()
        assertFalse((viewModel.state.value as AccountUiState.Content).showDeleteConfirm)
        assertFalse(viewModel.state.value.let { it is AccountUiState.Content && it.deleting })

        viewModel.requestDelete()
        viewModel.confirmDelete()
        val deleting = viewModel.state.value as AccountUiState.Content
        assertFalse(deleting.showDeleteConfirm)
        assertTrue(deleting.deleting)
        advanceUntilIdle()
        assertEquals(1, gateway.deleteAccountCalls)
        assertTrue((viewModel.state.value as AccountUiState.Content).deleting)

        gate.complete(nz.fuelstride.core.network.ApiResult.Success(Unit))
        advanceUntilIdle()
        assertEquals(1, deleted)
    }

    @Test
    fun accountDeleteFailureShowsAnError() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        gateway.deleteAccountHandler = {
            nz.fuelstride.core.network.ApiResult.Error(ErrorCode.FORBIDDEN, "no")
        }
        val viewModel = AccountViewModel(gateway)
        advanceUntilIdle()
        viewModel.requestDelete()
        viewModel.confirmDelete()
        advanceUntilIdle()
        val content = viewModel.state.value as AccountUiState.Content
        assertFalse(content.deleting)
        assertEquals("You don't have access to that.", content.notice)
        assertTrue(content.noticeIsError)
    }

    @Test
    fun accountSignOutCallsTheGateway() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        var signedOut = 0
        val viewModel = AccountViewModel(gateway, onSignedOut = { signedOut += 1 })
        advanceUntilIdle()
        viewModel.signOut()
        advanceUntilIdle()
        assertEquals(1, gateway.signOutCalls)
        assertEquals(1, signedOut)
        assertFalse((viewModel.state.value as AccountUiState.Content).signingOut)
    }

    @Test
    fun editProfileLoadsProfileIntoTheForm() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        gateway.meFlow.value = Loadable.Loading
        val viewModel = EditProfileViewModel(gateway)
        assertEquals(EditProfileUiState.Loading, viewModel.state.value)
        gateway.meFlow.value = Loadable.Content(sampleMe(), isStale = true)
        advanceUntilIdle()
        val content = viewModel.state.value as EditProfileUiState.Content
        assertEquals("Alex Tane", content.displayName)
        assertEquals("1990", content.birthYear)
        assertEquals(SEX_UNSPECIFIED_INDEX, content.sexIndex)
        assertEquals("175", content.heightCm)
        assertEquals("72.5", content.weightKg)
        assertTrue(content.isStale)
    }

    @Test
    fun editProfileShowsOfflineAndErrorStatesAndRetries() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        gateway.meFlow.value = Loadable.Error(LoadErrorKind.OFFLINE)
        val viewModel = EditProfileViewModel(gateway)
        advanceUntilIdle()
        assertEquals(EditProfileUiState.Offline, viewModel.state.value)

        gateway.meFlow.value = Loadable.Error(LoadErrorKind.API, ErrorCode.INTERNAL_ERROR, "Nope")
        viewModel.retry()
        advanceUntilIdle()
        assertEquals(EditProfileUiState.Error("Nope"), viewModel.state.value)

        gateway.meFlow.value = Loadable.Content(sampleMe(), isStale = false)
        viewModel.retry()
        advanceUntilIdle()
        assertTrue(viewModel.state.value is EditProfileUiState.Content)
    }

    @Test
    fun editProfileValidatesInputBeforeSaving() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        val viewModel = EditProfileViewModel(gateway, currentYear = { 2026 })
        advanceUntilIdle()
        viewModel.updateBirthYear("1800")
        viewModel.updateHeightCm("999")
        viewModel.updateWeightKg("2")
        viewModel.save()
        val content = viewModel.state.value as EditProfileUiState.Content
        assertNotNull(content.errors.birthYear)
        assertNotNull(content.errors.height)
        assertNotNull(content.errors.weight)
        assertTrue(gateway.updateProfileCalls.isEmpty())
    }

    @Test
    fun editProfileSavesValidChanges() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        var saved = 0
        val viewModel = EditProfileViewModel(gateway, onSaved = { saved += 1 }, currentYear = { 2026 })
        advanceUntilIdle()
        viewModel.updateDisplayName(" Sam ")
        viewModel.updateBirthYear("1985")
        viewModel.updateSex(0)
        viewModel.updateHeightCm("180")
        viewModel.updateWeightKg("80.5")
        viewModel.save()
        advanceUntilIdle()

        val body = gateway.updateProfileCalls.single()
        assertEquals("Sam", body.displayName)
        assertEquals(1985, body.birthYear)
        assertEquals(Sex.FEMALE, body.sex)
        assertEquals(180.0, body.heightCm ?: 0.0, 0.0001)
        assertEquals(80.5, body.weightKg ?: 0.0, 0.0001)
        assertEquals(1, saved)
        assertFalse((viewModel.state.value as EditProfileUiState.Content).isSaving)
    }

    @Test
    fun editProfileShowsSaveErrorAndOfflineMessage() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        gateway.updateProfileHandler = {
            nz.fuelstride.core.network.ApiResult.Error(ErrorCode.VALIDATION_ERROR, "bad")
        }
        val viewModel = EditProfileViewModel(gateway)
        advanceUntilIdle()
        viewModel.save()
        advanceUntilIdle()
        assertEquals(
            "Check the details and try again.",
            (viewModel.state.value as EditProfileUiState.Content).errorMessage
        )

        gateway.updateProfileHandler = { nz.fuelstride.core.network.ApiResult.Offline }
        viewModel.save()
        advanceUntilIdle()
        val offline = viewModel.state.value as EditProfileUiState.Content
        assertTrue(offline.errorMessage.orEmpty().contains("offline", ignoreCase = true))
        assertFalse(offline.isSaving)
        assertNull(offline.errors.birthYear)
    }
}
