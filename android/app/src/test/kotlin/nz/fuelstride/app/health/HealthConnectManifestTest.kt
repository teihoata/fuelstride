package nz.fuelstride.app.health

import android.app.Application
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import nz.fuelstride.core.health.HealthConnectPermissions
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(sdk = [36], application = Application::class)
class HealthConnectManifestTest {
    @Test
    @Suppress("DEPRECATION")
    fun declaresEveryHealthPermissionAndBothRationaleEntryPoints() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        val info = context.packageManager.getPackageInfo(context.packageName, PackageManager.GET_PERMISSIONS)
        val requested = info.requestedPermissions?.toSet().orEmpty()
        val healthPermissions = requested.filter { it.startsWith("android.permission.health.") }.toSet()
        assertEquals(HealthConnectPermissions.permissions, healthPermissions)

        val legacy = context.packageManager.queryIntentActivities(
            Intent("androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE"),
            0
        )
        assertTrue(legacy.any { it.activityInfo.name.endsWith("PermissionsRationaleActivity") })

        val android14 = context.packageManager.queryIntentActivities(
            Intent("android.intent.action.VIEW_PERMISSION_USAGE")
                .addCategory("android.intent.category.HEALTH_PERMISSIONS"),
            0
        )
        assertTrue(
            android14.any {
                it.activityInfo.name.endsWith("PermissionsRationaleActivity") ||
                    it.activityInfo.name.endsWith("ViewPermissionUsageActivity")
            }
        )
    }
}
