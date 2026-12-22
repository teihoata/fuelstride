package nz.fuelstride.app.feature.settings

import android.app.Application
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(sdk = [36], application = Application::class)
class SettingsDeepLinkTest {
    @Test
    fun theConnectionCallbackDeepLinkOpensMainActivity() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        val intent = Intent(
            Intent.ACTION_VIEW,
            Uri.parse("fuelstride://connections/callback?provider=oura&status=connected")
        ).addCategory(Intent.CATEGORY_BROWSABLE)
        val activities = context.packageManager.queryIntentActivities(intent, 0)
        assertTrue(activities.any { it.activityInfo.name.endsWith("MainActivity") })
    }
}
