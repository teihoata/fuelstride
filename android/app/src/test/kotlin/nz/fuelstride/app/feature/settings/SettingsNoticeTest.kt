package nz.fuelstride.app.feature.settings

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class SettingsNoticeTest {
    @Test
    fun everyApplicableNoticeIsKept() {
        assertEquals("Saved. Showing saved data.", joinNotices("Saved.", null, "Showing saved data."))
        assertNull(joinNotices(null, null))
    }
}
