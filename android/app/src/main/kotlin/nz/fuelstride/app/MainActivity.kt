package nz.fuelstride.app

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import nz.fuelstride.app.feature.onboarding.parseGoogleCallback
import nz.fuelstride.app.feature.settings.SettingsStoreProvider
import nz.fuelstride.app.feature.settings.parseConnectionCallback
import nz.fuelstride.app.navigation.FuelstrideApp
import nz.fuelstride.design.FuelstrideTheme

class MainActivity : ComponentActivity() {
    private val deepLinkUri = mutableStateOf<String?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        if (savedInstanceState == null) {
            val uri = intent?.dataString
            if (uri != null && parseConnectionCallback(uri) != null) {
                deepLinkUri.value = uri
            }
        }
        super.onCreate(savedInstanceState)
        if (savedInstanceState == null) deliverGoogleCallback(intent)
        setContent {
            val store = remember { SettingsStoreProvider.get(applicationContext) }
            val themeSettings by store.themeSettings.collectAsStateWithLifecycle()
            FuelstrideTheme(settings = themeSettings) {
                FuelstrideApp(
                    deepLinkUri = deepLinkUri.value,
                    onDeepLinkHandled = { deepLinkUri.value = null }
                )
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        deliverGoogleCallback(intent)
        val uri = intent.dataString
        if (uri != null && parseConnectionCallback(uri) != null) {
            deepLinkUri.value = uri
        }
    }

    private fun deliverGoogleCallback(intent: Intent?) {
        val callback = intent?.dataString?.let(::parseGoogleCallback) ?: return
        val container = (application as? FuelstrideApplication)?.container ?: return
        container.onboardingDependencies.googleSignIn.deliver(callback)
    }
}
