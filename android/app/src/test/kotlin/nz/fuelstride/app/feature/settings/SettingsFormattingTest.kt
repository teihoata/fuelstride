package nz.fuelstride.app.feature.settings

import java.time.Instant
import nz.fuelstride.core.model.AccessTokenScope
import nz.fuelstride.core.model.ErrorCode
import nz.fuelstride.core.model.ImportFormat
import nz.fuelstride.core.model.SourceId
import nz.fuelstride.core.network.ApiResult
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SettingsFormattingTest {
    @Test
    fun labelsAndPoliciesCoverEverySource() {
        SourceId.entries.forEach { source ->
            assertTrue(settingsSourceLabel(source).isNotBlank())
            assertTrue(settingsSourcePolicyNote(source).isNotBlank())
            assertEquals(source, sourceFromWire(sourceWire(source)))
        }
        assertEquals("Strava", settingsSourceLabel(SourceId.STRAVA))
        assertEquals("Google Health", settingsSourceLabel(SourceId.GOOGLE_HEALTH))
        assertNull(sourceFromWire("unknown_source"))

        val stravaNote = settingsSourcePolicyNote(SourceId.STRAVA).lowercase()
        assertTrue(stravaNote.contains("shown to you only"))
        assertTrue(stravaNote.contains("never used by ai"))
        assertTrue(stravaNote.contains("7 days"))

        val garminNote = settingsSourcePolicyNote(SourceId.GARMIN).lowercase()
        assertTrue(garminNote.contains("never shared with other ai agents"))
    }

    @Test
    fun parsesTheConnectionCallbackDeepLink() {
        val success = parseConnectionCallback(
            "fuelstride://connections/callback?provider=oura&status=connected"
        )
        assertNotNull(success)
        assertEquals(SourceId.OURA, success?.provider)
        assertEquals("oura", success?.providerWire)
        assertTrue(success?.success == true)

        val encoded = parseConnectionCallback(
            "fuelstride://connections/callback?provider=google_health&status=connected&state=a%20b"
        )
        assertEquals(SourceId.GOOGLE_HEALTH, encoded?.provider)
        assertTrue(encoded?.success == true)

        val failure = parseConnectionCallback(
            "fuelstride://connections/callback?provider=whoop&status=error"
        )
        assertEquals(SourceId.WHOOP, failure?.provider)
        assertFalse(failure?.success == true)

        val withError = parseConnectionCallback(
            "fuelstride://connections/callback?provider=whoop&status=connected&error=denied"
        )
        assertFalse(withError?.success == true)

        listOf("success", "ok", "true", "CONNECTED", "").forEach { status ->
            val other = parseConnectionCallback("fuelstride://connections/callback?provider=oura&status=$status")
            assertFalse(status, other?.success == true)
        }

        val unknown = parseConnectionCallback(
            "fuelstride://connections/callback?provider=mystery&status=connected"
        )
        assertNull(unknown?.provider)
        assertEquals("mystery", unknown?.providerWire)

        val missingProvider = parseConnectionCallback("fuelstride://connections/callback?status=connected")
        assertNull(missingProvider?.provider)
    }

    @Test
    fun ignoresLinksThatAreNotConnectionCallbacks() {
        assertNull(parseConnectionCallback(null))
        assertNull(parseConnectionCallback(""))
        assertNull(parseConnectionCallback("https://example.test/connections/callback?provider=oura&status=connected"))
        assertNull(parseConnectionCallback("fuelstride://other/callback?provider=oura&status=connected"))
        assertNull(parseConnectionCallback("fuelstride://connections/other?provider=oura&status=connected"))
        assertNull(parseConnectionCallback("::not a uri::"))
    }

    @Test
    fun validatesImportFiles() {
        assertEquals(ImportFormat.FIT, validateImport("RUN.FIT", byteArrayOf(1)).format)
        assertEquals(ImportFormat.GPX, validateImport("run.gpx", byteArrayOf(1)).format)
        assertEquals(ImportFormat.TCX, validateImport("run.tcx", byteArrayOf(1)).format)
        assertEquals("Choose a FIT, GPX or TCX file.", validateImport("notes.txt", byteArrayOf(1)).error)
        assertEquals("That file is empty.", validateImport("run.gpx", ByteArray(0)).error)
        assertEquals(
            "Files must be 25 MB or smaller.",
            validateImport("huge.fit", ByteArray(MAX_IMPORT_BYTES + 1)).error
        )
        assertNull(validateImport("run.fit", ByteArray(MAX_IMPORT_BYTES)).error)
    }

    @Test
    fun formatsSyncAndTokenTimesInNewZealandTime() {
        assertEquals("Last synced 21/12/2026 18:00", formatLastSync("2026-12-21T05:00:00Z"))
        assertEquals("Not synced yet", formatLastSync(null as String?))
        assertEquals("Not synced yet", formatLastSync("not-a-date"))
        assertEquals(
            "Last synced 21/12/2026 18:00",
            formatLastSync(Instant.parse("2026-12-21T05:00:00Z").toEpochMilli())
        )
        assertEquals("Not synced yet", formatLastSync(null as Long?))
        assertEquals("10/12/2026", formatTokenDate("2026-12-10T04:00:00Z"))
        assertEquals("Never used", formatTokenLastUsed(null))
        assertEquals("Last used 21/12/2026", formatTokenLastUsed("2026-12-20T21:00:00Z"))
    }

    @Test
    fun mapsApiFailuresToPlainMessages() {
        assertEquals(
            "You're offline. Check your connection and try again.",
            settingsFailureMessage(ApiResult.Offline)
        )
        assertEquals(
            "Check the details and try again.",
            settingsFailureMessage(ApiResult.Error(ErrorCode.VALIDATION_ERROR, "bad"))
        )
        assertEquals(
            "Too many tries. Wait a minute, then try again.",
            settingsFailureMessage(ApiResult.Error(ErrorCode.RATE_LIMITED, "slow"))
        )
        assertEquals(
            "Couldn't finish it.",
            settingsFailureMessage(ApiResult.Error(ErrorCode.INTERNAL_ERROR, "boom"), "Couldn't finish it.")
        )
        assertEquals("", settingsFailureMessage(ApiResult.Success(Unit)))
    }

    @Test
    fun labelsScopesAndSeeds() {
        AccessTokenScope.entries.forEach { scope ->
            assertTrue(scopeTitle(scope).isNotBlank())
            assertTrue(scopeLabel(scope).isNotBlank())
        }
        assertEquals("Training (read:training)", scopeTitle(AccessTokenScope.READ_TRAINING))
        assertEquals("Groceries", scopeLabel(AccessTokenScope.READ_GROCERY))
        assertEquals(
            listOf(AccessTokenScope.READ_TRAINING, AccessTokenScope.READ_RECOVERY),
            accessTokenScopesOrdered(
                setOf(AccessTokenScope.READ_RECOVERY, AccessTokenScope.READ_TRAINING)
            )
        )
        assertEquals(6, nz.fuelstride.design.GeneratedTokens.Seed.entries.size)
        nz.fuelstride.design.GeneratedTokens.Seed.entries.forEach { seed ->
            assertTrue(seed.label().isNotBlank())
        }
    }
}
