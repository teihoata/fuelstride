package nz.fuelstride.app.feature.shop

import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import nz.fuelstride.core.model.ApiError
import nz.fuelstride.core.model.ErrorCode
import nz.fuelstride.core.model.FuelstrideJson
import nz.fuelstride.core.model.Job
import nz.fuelstride.core.model.JobAcceptedResponse
import nz.fuelstride.core.model.JobStatus
import nz.fuelstride.core.model.PriceObservation
import nz.fuelstride.core.model.PriceObservationCreateBody
import nz.fuelstride.core.model.ReceiptMediaType
import nz.fuelstride.core.model.ReceiptScanBody
import nz.fuelstride.core.model.Retailer
import nz.fuelstride.core.model.UnitPriceBasis
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.LoadErrorKind
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class ReceiptViewModelTest {
    @get:Rule
    val mainRule = MainDispatcherRule()

    private fun job(
        id: String = "job-1",
        status: JobStatus,
        result: JsonElement? = null,
        error: ApiError? = null
    ): Job = Job(
        id = id,
        kind = "receipt_reading",
        status = status,
        createdAt = "2026-12-20T03:00:00Z",
        startedAt = "2026-12-20T03:00:02Z",
        finishedAt = "2026-12-20T03:00:12Z",
        error = error,
        result = result
    )

    private fun observationsResult(observations: List<PriceObservation>): JsonElement = buildJsonObject {
        put(
            "observations",
            FuelstrideJson.encodeToJsonElement(ListSerializer(PriceObservation.serializer()), observations)
        )
    }

    private val twoObservations = listOf(
        sampleObservation(),
        sampleObservation(
            id = "01936c8e-1c2a-7000-8000-000000000015",
            name = "Apples",
            retailer = Retailer.PAKNSAVE,
            packSize = 1.0,
            packUnit = "kg",
            priceCents = 399,
            unitPriceCents = 399,
            unitPriceBasis = UnitPriceBasis.KG
        )
    )

    private fun FakeShopGateway.queueJobs(vararg jobs: Job) {
        val remaining = ArrayDeque(jobs.toList())
        jobHandler = { ApiResult.Success(remaining.removeFirst()) }
    }

    @Test
    fun scansPollsUntilSucceededAndShowsLinesForReview() = runTest(mainRule.dispatcher) {
        val gateway = FakeShopGateway()
        var scanBody: ReceiptScanBody? = null
        gateway.scanReceiptHandler = { body ->
            scanBody = body
            ApiResult.Success(JobAcceptedResponse("job-1"))
        }
        gateway.queueJobs(
            job(status = JobStatus.QUEUED),
            job(status = JobStatus.RUNNING),
            job(status = JobStatus.SUCCEEDED, result = observationsResult(twoObservations))
        )
        val viewModel = ReceiptViewModel(gateway, pollIntervalMillis = 10L)
        assertEquals(ReceiptState.Source, viewModel.state.value)

        viewModel.onImageChosen("aGVsbG8=", ReceiptMediaType.PNG)
        assertEquals(ReceiptState.Reading, viewModel.state.value)
        advanceUntilIdle()

        assertEquals("aGVsbG8=", scanBody?.imageBase64)
        assertEquals(ReceiptMediaType.PNG, scanBody?.mediaType)
        val review = viewModel.state.value as ReceiptState.Review
        assertEquals(2, review.lines.size)
        assertEquals("Rolled oats", review.lines[0].name)
        assertEquals(549L, review.lines[0].priceCents)
        assertEquals(Retailer.NEW_WORLD, review.lines[0].retailer)
        assertTrue(review.lines.all { it.included })
        assertNull(review.error)
    }

    @Test
    fun failedJobShowsAnErrorWithRetry() = runTest(mainRule.dispatcher) {
        val gateway = FakeShopGateway()
        gateway.scanReceiptHandler = { ApiResult.Success(JobAcceptedResponse("job-1")) }
        gateway.queueJobs(
            job(
                status = JobStatus.FAILED,
                error = ApiError(ErrorCode.INTERNAL_ERROR, "Couldn't read the receipt.")
            )
        )
        val viewModel = ReceiptViewModel(gateway, pollIntervalMillis = 10L)
        viewModel.onImageChosen("aGVsbG8=", ReceiptMediaType.JPEG)
        advanceUntilIdle()
        val error = viewModel.state.value as ReceiptState.Error
        assertEquals(LoadErrorKind.API, error.kind)
        assertEquals("Couldn't read the receipt.", error.message)
        assertTrue(error.canRetry)
    }

    @Test
    fun featureUnavailableWhileStartingMarksTheErrorAsNeedingAi() = runTest(mainRule.dispatcher) {
        val gateway = FakeShopGateway()
        gateway.scanReceiptHandler = {
            ApiResult.Error(ErrorCode.FEATURE_UNAVAILABLE, "Receipt reading is not available.")
        }
        val viewModel = ReceiptViewModel(gateway, pollIntervalMillis = 10L)
        viewModel.onImageChosen("aGVsbG8=", ReceiptMediaType.JPEG)
        advanceUntilIdle()
        val error = viewModel.state.value as ReceiptState.Error
        assertTrue(error.aiUnavailable)
        assertTrue(error.canRetry)
    }

    @Test
    fun featureUnavailableInAFailedJobMarksTheErrorAsNeedingAi() = runTest(mainRule.dispatcher) {
        val gateway = FakeShopGateway()
        gateway.scanReceiptHandler = { ApiResult.Success(JobAcceptedResponse("job-1")) }
        gateway.queueJobs(
            job(
                status = JobStatus.FAILED,
                error = ApiError(ErrorCode.FEATURE_UNAVAILABLE, "Receipt reading is not available.")
            )
        )
        val viewModel = ReceiptViewModel(gateway, pollIntervalMillis = 10L)
        viewModel.onImageChosen("aGVsbG8=", ReceiptMediaType.JPEG)
        advanceUntilIdle()
        val error = viewModel.state.value as ReceiptState.Error
        assertTrue(error.aiUnavailable)
    }

    @Test
    fun offlineScanShowsOfflineErrorAndRetryUploadsAgain() = runTest(mainRule.dispatcher) {
        val gateway = FakeShopGateway()
        var scans = 0
        gateway.scanReceiptHandler = {
            scans += 1
            if (scans == 1) {
                ApiResult.Offline
            } else {
                ApiResult.Success(JobAcceptedResponse("job-1"))
            }
        }
        gateway.queueJobs(job(status = JobStatus.SUCCEEDED, result = observationsResult(listOf(twoObservations[0]))))
        val viewModel = ReceiptViewModel(gateway, pollIntervalMillis = 10L)
        viewModel.onImageChosen("aGVsbG8=", ReceiptMediaType.JPEG)
        advanceUntilIdle()
        val error = viewModel.state.value as ReceiptState.Error
        assertEquals(LoadErrorKind.OFFLINE, error.kind)
        assertTrue(error.canRetry)

        viewModel.retry()
        advanceUntilIdle()
        assertEquals(2, scans)
        assertTrue(viewModel.state.value is ReceiptState.Review)
    }

    @Test
    fun offlineWhilePollingRetriesTheSameJobWithoutUploadingAgain() = runTest(mainRule.dispatcher) {
        val gateway = FakeShopGateway()
        var scans = 0
        gateway.scanReceiptHandler = {
            scans += 1
            ApiResult.Success(JobAcceptedResponse("job-1"))
        }
        var polls = 0
        gateway.jobHandler = {
            polls += 1
            if (polls == 1) {
                ApiResult.Offline
            } else {
                ApiResult.Success(
                    job(status = JobStatus.SUCCEEDED, result = observationsResult(listOf(twoObservations[0])))
                )
            }
        }
        val viewModel = ReceiptViewModel(gateway, pollIntervalMillis = 10L)
        viewModel.onImageChosen("aGVsbG8=", ReceiptMediaType.JPEG)
        advanceUntilIdle()
        val error = viewModel.state.value as ReceiptState.Error
        assertEquals(LoadErrorKind.OFFLINE, error.kind)

        viewModel.retry()
        advanceUntilIdle()
        assertEquals(1, scans)
        assertEquals(2, polls)
        assertTrue(viewModel.state.value is ReceiptState.Review)
    }

    @Test
    fun succeededJobWithoutLinesShowsAnError() = runTest(mainRule.dispatcher) {
        val gateway = FakeShopGateway()
        gateway.scanReceiptHandler = { ApiResult.Success(JobAcceptedResponse("job-1")) }
        gateway.queueJobs(
            job(status = JobStatus.SUCCEEDED, result = buildJsonObject { put("observations", JsonPrimitive(1)) })
        )
        val viewModel = ReceiptViewModel(gateway, pollIntervalMillis = 10L)
        viewModel.onImageChosen("aGVsbG8=", ReceiptMediaType.PNG)
        advanceUntilIdle()
        val error = viewModel.state.value as ReceiptState.Error
        assertEquals("The receipt was read, but its lines were not returned. Try again.", error.message)
    }

    @Test
    fun emptyReceiptShowsAnError() = runTest(mainRule.dispatcher) {
        val gateway = FakeShopGateway()
        gateway.scanReceiptHandler = { ApiResult.Success(JobAcceptedResponse("job-1")) }
        gateway.queueJobs(job(status = JobStatus.SUCCEEDED, result = observationsResult(emptyList())))
        val viewModel = ReceiptViewModel(gateway, pollIntervalMillis = 10L)
        viewModel.onImageChosen("aGVsbG8=", ReceiptMediaType.PNG)
        advanceUntilIdle()
        val error = viewModel.state.value as ReceiptState.Error
        assertEquals("No grocery lines were read from the receipt. Try another photo.", error.message)
    }

    @Test
    fun invalidImageErrorCannotRetryAndResetsToSource() = runTest(mainRule.dispatcher) {
        val gateway = FakeShopGateway()
        val viewModel = ReceiptViewModel(gateway, pollIntervalMillis = 10L)
        viewModel.onImageInvalid("That photo is too large.")
        val error = viewModel.state.value as ReceiptState.Error
        assertEquals(false, error.canRetry)
        assertEquals("That photo is too large.", error.message)
        viewModel.retry()
        assertEquals(ReceiptState.Source, viewModel.state.value)
    }

    @Test
    fun editsAndTogglesALineBeforeSaving() = runTest(mainRule.dispatcher) {
        val gateway = FakeShopGateway()
        gateway.scanReceiptHandler = { ApiResult.Success(JobAcceptedResponse("job-1")) }
        gateway.queueJobs(job(status = JobStatus.SUCCEEDED, result = observationsResult(listOf(twoObservations[0]))))
        val viewModel = ReceiptViewModel(gateway, pollIntervalMillis = 10L)
        viewModel.onImageChosen("aGVsbG8=", ReceiptMediaType.PNG)
        advanceUntilIdle()
        val line = (viewModel.state.value as ReceiptState.Review).lines.single()

        viewModel.openEditor(line.id)
        val editor = viewModel.editor.value ?: error("editor should open")
        assertEquals("5.49", editor.price)
        assertEquals("1000", editor.packSize)
        viewModel.updateEditorName(" ")
        viewModel.saveEditor()
        assertEquals("Enter a name for the line.", viewModel.editor.value?.error)

        viewModel.updateEditorName("Oats")
        viewModel.updateEditorPrice("6.00")
        viewModel.updateEditorPackSize("2")
        viewModel.updateEditorPackUnit("kg")
        viewModel.saveEditor()
        assertNull(viewModel.editor.value)
        val edited = (viewModel.state.value as ReceiptState.Review).lines.single()
        assertEquals("Oats", edited.name)
        assertEquals(600L, edited.priceCents)
        assertEquals(2.0, edited.packSize, 0.001)
        assertEquals("kg", edited.packUnit)
        assertEquals(300L, edited.unitPriceCents)
        assertEquals(UnitPriceBasis.KG, edited.unitPriceBasis)

        viewModel.toggleLine(line.id)
        assertTrue((viewModel.state.value as ReceiptState.Review).lines.none { it.included })
        viewModel.save()
        val review = viewModel.state.value as ReceiptState.Review
        assertEquals("Choose at least one line to save.", review.error)
    }

    @Test
    fun savesIncludedLinesAndShowsSavedCount() = runTest(mainRule.dispatcher) {
        val gateway = FakeShopGateway()
        gateway.scanReceiptHandler = { ApiResult.Success(JobAcceptedResponse("job-1")) }
        gateway.queueJobs(job(status = JobStatus.SUCCEEDED, result = observationsResult(twoObservations)))
        val bodies = mutableListOf<PriceObservationCreateBody>()
        gateway.createPriceHandler = { body ->
            bodies += body
            ApiResult.Success(sampleObservation(name = body.name))
        }
        val viewModel = ReceiptViewModel(gateway, pollIntervalMillis = 10L)
        viewModel.onImageChosen("aGVsbG8=", ReceiptMediaType.PNG)
        advanceUntilIdle()

        viewModel.save()
        assertTrue((viewModel.state.value as ReceiptState.Review).isSaving)
        advanceUntilIdle()
        val saved = viewModel.state.value as ReceiptState.Saved
        assertEquals(2, saved.count)
        assertEquals(listOf("Rolled oats", "Apples"), bodies.map { it.name })
        assertEquals(399L, bodies[1].priceCents)
        assertEquals(Retailer.PAKNSAVE, bodies[1].retailer)
    }

    @Test
    fun savesOnlyIncludedLines() = runTest(mainRule.dispatcher) {
        val gateway = FakeShopGateway()
        gateway.scanReceiptHandler = { ApiResult.Success(JobAcceptedResponse("job-1")) }
        gateway.queueJobs(job(status = JobStatus.SUCCEEDED, result = observationsResult(twoObservations)))
        val bodies = mutableListOf<PriceObservationCreateBody>()
        gateway.createPriceHandler = { body ->
            bodies += body
            ApiResult.Success(sampleObservation(name = body.name))
        }
        val viewModel = ReceiptViewModel(gateway, pollIntervalMillis = 10L)
        viewModel.onImageChosen("aGVsbG8=", ReceiptMediaType.PNG)
        advanceUntilIdle()
        val first = (viewModel.state.value as ReceiptState.Review).lines.first()
        viewModel.toggleLine(first.id)
        viewModel.save()
        advanceUntilIdle()
        assertEquals(listOf("Apples"), bodies.map { it.name })
        assertEquals(1, (viewModel.state.value as ReceiptState.Saved).count)
    }

    @Test
    fun partialApiFailureKeepsUnsavedLinesInReview() = runTest(mainRule.dispatcher) {
        val gateway = FakeShopGateway()
        gateway.scanReceiptHandler = { ApiResult.Success(JobAcceptedResponse("job-1")) }
        gateway.queueJobs(job(status = JobStatus.SUCCEEDED, result = observationsResult(twoObservations)))
        var calls = 0
        gateway.createPriceHandler = {
            calls += 1
            if (calls == 1) {
                ApiResult.Success(sampleObservation())
            } else {
                ApiResult.Error(ErrorCode.VALIDATION_ERROR, "Line is invalid.")
            }
        }
        val viewModel = ReceiptViewModel(gateway, pollIntervalMillis = 10L)
        viewModel.onImageChosen("aGVsbG8=", ReceiptMediaType.PNG)
        advanceUntilIdle()
        viewModel.save()
        advanceUntilIdle()
        val review = viewModel.state.value as ReceiptState.Review
        assertEquals(1, review.lines.size)
        assertEquals("Apples", review.lines.single().name)
        assertEquals(false, review.isSaving)
        assertEquals("Line is invalid. 1 of 2 lines were saved.", review.error)
    }

    @Test
    fun offlineDuringSaveReportsHowManyWereSaved() = runTest(mainRule.dispatcher) {
        val gateway = FakeShopGateway()
        gateway.scanReceiptHandler = { ApiResult.Success(JobAcceptedResponse("job-1")) }
        gateway.queueJobs(job(status = JobStatus.SUCCEEDED, result = observationsResult(twoObservations)))
        var calls = 0
        gateway.createPriceHandler = {
            calls += 1
            if (calls == 1) {
                ApiResult.Success(sampleObservation())
            } else {
                ApiResult.Offline
            }
        }
        val viewModel = ReceiptViewModel(gateway, pollIntervalMillis = 10L)
        viewModel.onImageChosen("aGVsbG8=", ReceiptMediaType.PNG)
        advanceUntilIdle()
        viewModel.save()
        advanceUntilIdle()
        val review = viewModel.state.value as ReceiptState.Review
        assertEquals(1, review.lines.size)
        assertEquals(
            "You're offline. 1 of 2 lines were saved. Connect to save the rest.",
            review.error
        )
    }

    @Test
    fun resetReturnsToSource() = runTest(mainRule.dispatcher) {
        val gateway = FakeShopGateway()
        gateway.scanReceiptHandler = { ApiResult.Success(JobAcceptedResponse("job-1")) }
        gateway.queueJobs(job(status = JobStatus.SUCCEEDED, result = observationsResult(listOf(twoObservations[0]))))
        val viewModel = ReceiptViewModel(gateway, pollIntervalMillis = 10L)
        viewModel.onImageChosen("aGVsbG8=", ReceiptMediaType.PNG)
        advanceUntilIdle()
        assertTrue(viewModel.state.value is ReceiptState.Review)
        viewModel.openEditor((viewModel.state.value as ReceiptState.Review).lines.single().id)
        viewModel.reset()
        assertEquals(ReceiptState.Source, viewModel.state.value)
        assertNull(viewModel.editor.value)
    }
}
