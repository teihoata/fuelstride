@file:Suppress("MagicNumber", "LongMethod", "TooManyFunctions", "LargeClass")

package nz.fuelstride.app.feature.onboarding

import kotlinx.coroutines.CompletableDeferred
import nz.fuelstride.core.model.Sex
import nz.fuelstride.core.model.UpdateMeBody
import nz.fuelstride.core.network.ApiResult
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

class AboutYouViewModelTest {
    @get:Rule
    val mainDispatcherRule = MainDispatcherRule()

    private val gateway = FakeOnboardingGateway()
    private val testRepo = testRepository()
    private val repository: OnboardingProgressRepository = testRepo.first
    private val store: FakeProgressStore = testRepo.second

    private fun viewModel(onNext: () -> Unit = {}): AboutYouViewModel =
        AboutYouViewModel(gateway, repository, onNext, currentYear = { 2026 })

    @Test
    fun outOfRangeValuesShowFieldErrorsAndDoNotSave() {
        val viewModel = viewModel()

        viewModel.onBirthYearChange("1800")
        viewModel.onHeightChange("50")
        viewModel.onWeightChange("500")
        viewModel.save()

        assertEquals("Enter a birth year between 1900 and 2026.", viewModel.state.value.birthYearError)
        assertEquals("Enter a height in centimetres between 80 and 250.", viewModel.state.value.heightError)
        assertEquals("Enter a weight in kilograms between 25 and 400.", viewModel.state.value.weightError)
        assertTrue(gateway.updateProfileCalls.isEmpty())
    }

    @Test
    fun nonNumericValuesShowFieldErrors() {
        val viewModel = viewModel()

        viewModel.onBirthYearChange("soon")
        viewModel.onHeightChange("tall")
        viewModel.onWeightChange("heavy")
        viewModel.save()

        assertNotNull(viewModel.state.value.birthYearError)
        assertNotNull(viewModel.state.value.heightError)
        assertNotNull(viewModel.state.value.weightError)
    }

    @Test
    fun skipMovesOnWithoutSavingEvenWhenFieldsAreFilled() {
        var next = 0
        val viewModel = viewModel { next += 1 }
        viewModel.onHeightChange("175")

        viewModel.skip()

        assertEquals(1, next)
        assertTrue(gateway.updateProfileCalls.isEmpty())
    }

    @Test
    fun emptyFormContinuesWithoutAnApiCall() {
        var next = 0
        val viewModel = viewModel { next += 1 }

        viewModel.save()

        assertEquals(1, next)
        assertTrue(gateway.updateProfileCalls.isEmpty())
    }

    @Test
    fun validValuesSaveAndMoveOn() {
        var next = 0
        val viewModel = viewModel { next += 1 }
        viewModel.onBirthYearChange("1990")
        viewModel.onSexChange(0)
        viewModel.onHeightChange("175")
        viewModel.onWeightChange("72.5")

        viewModel.save()

        val expected = UpdateMeBody(
            birthYear = 1990,
            sex = Sex.FEMALE,
            heightCm = 175.0,
            weightKg = 72.5
        )
        assertEquals(listOf(expected), gateway.updateProfileCalls)
        assertEquals(1, next)
        assertFalse(viewModel.state.value.isLoading)
    }

    @Test
    fun preferNotToSayLeavesSexOutOfTheRequest() {
        val viewModel = viewModel()
        viewModel.onBirthYearChange("1990")

        viewModel.save()

        assertEquals(UpdateMeBody(birthYear = 1990), gateway.updateProfileCalls.single())
    }

    @Test
    fun savingShowsLoadingUntilTheApiAnswers() {
        val gate = CompletableDeferred<ApiResult<Unit>>()
        gateway.updateProfileHandler = { gate.await() }
        val viewModel = viewModel()
        viewModel.onHeightChange("175")

        viewModel.save()

        assertTrue(viewModel.state.value.isLoading)

        gate.complete(ApiResult.Success(Unit))

        assertFalse(viewModel.state.value.isLoading)
    }

    @Test
    fun offlineSaveShowsMessageAndAllowsRetry() {
        var next = 0
        gateway.updateProfileHandler = { ApiResult.Offline }
        val viewModel = viewModel { next += 1 }
        viewModel.onHeightChange("175")

        viewModel.save()

        assertTrue(viewModel.state.value.errorMessage.orEmpty().contains("offline", ignoreCase = true))
        assertFalse(viewModel.state.value.isLoading)
        assertEquals(0, next)
    }

    @Test
    fun fieldsAreSavedAsDraftsForResuming() {
        val viewModel = viewModel()

        viewModel.onBirthYearChange("1990")
        viewModel.onSexChange(1)
        viewModel.onHeightChange("175")
        viewModel.onWeightChange("72.5")

        assertEquals("1990", store.stored.birthYear)
        assertEquals(1, store.stored.sexIndex)
        assertEquals("175", store.stored.heightCm)
        assertEquals("72.5", store.stored.weightKg)
    }

    @Test
    fun restoresDraftsFromSavedProgress() {
        val (restoredRepository, _) = testRepository(
            OnboardingProgress(birthYear = "1985", sexIndex = 1, heightCm = "180", weightKg = "80")
        )
        val viewModel = AboutYouViewModel(gateway, restoredRepository, {}, currentYear = { 2026 })

        assertEquals("1985", viewModel.state.value.birthYear)
        assertEquals(1, viewModel.state.value.sexIndex)
        assertEquals("180", viewModel.state.value.heightCm)
        assertEquals("80", viewModel.state.value.weightKg)
        assertNull(viewModel.state.value.errorMessage)
    }
}
