package nz.fuelstride.app.feature.onboarding

import android.app.Application
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import nz.fuelstride.app.GoogleRedirectActivity
import nz.fuelstride.app.MainActivity
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

private const val LINK: String = "fuelstride://auth/callback?code=abc&state=state-1"

@RunWith(AndroidJUnit4::class)
@Config(sdk = [36], application = Application::class)
class GoogleDeepLinkTest {
    private val context = ApplicationProvider.getApplicationContext<Context>()

    @Test
    fun theCallbackLinkOpensTheRedirectActivity() {
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(LINK)).addCategory(Intent.CATEGORY_BROWSABLE)

        val activities = context.packageManager.queryIntentActivities(intent, 0)

        assertEquals(listOf(GoogleRedirectActivity::class.java.name), activities.map { it.activityInfo.name })
    }

    @Test
    fun theRedirectHandsTheLinkToTheOpenAppOverTheBrowserTab() {
        val redirect = Robolectric.buildActivity(
            GoogleRedirectActivity::class.java,
            Intent(Intent.ACTION_VIEW, Uri.parse(LINK))
        ).create().get()

        val forwarded = shadowOf(redirect).nextStartedActivity
        assertEquals(MainActivity::class.java.name, forwarded.component?.className)
        assertEquals(LINK, forwarded.dataString)
        assertTrue(forwarded.flags and Intent.FLAG_ACTIVITY_CLEAR_TOP != 0)
        assertTrue(forwarded.flags and Intent.FLAG_ACTIVITY_SINGLE_TOP != 0)
        assertTrue(redirect.isFinishing)
    }

    @Test
    fun onlyTheCallbackLinkIsRead() {
        assertEquals(GoogleCallback("abc", null, "state-1"), parseGoogleCallback(LINK))
        assertEquals(
            GoogleCallback(null, "not_allowed", null),
            parseGoogleCallback("fuelstride://auth/callback?error=not_allowed")
        )
        assertNull(parseGoogleCallback("fuelstride://connections/callback?provider=oura"))
        assertNull(parseGoogleCallback("https://auth/callback?code=abc"))
        assertNull(parseGoogleCallback("not a link %"))
    }
}
