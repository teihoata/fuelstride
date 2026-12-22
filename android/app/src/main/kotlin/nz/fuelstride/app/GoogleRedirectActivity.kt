package nz.fuelstride.app

import android.app.Activity
import android.content.Intent
import android.os.Bundle

/**
 * Receives `fuelstride://auth/callback`. The browser tab sits on top of [MainActivity], so this
 * brings the existing one back to the front, which closes the tab, and hands it the link.
 */
class GoogleRedirectActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        startActivity(
            Intent(this, MainActivity::class.java)
                .setData(intent?.data)
                .addFlags(
                    Intent.FLAG_ACTIVITY_NEW_TASK or
                        Intent.FLAG_ACTIVITY_CLEAR_TOP or
                        Intent.FLAG_ACTIVITY_SINGLE_TOP
                )
        )
        finish()
    }
}
