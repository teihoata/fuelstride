package nz.fuelstride.app

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.PorterDuff
import android.graphics.drawable.AdaptiveIconDrawable
import android.graphics.drawable.Drawable
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import nz.fuelstride.design.GeneratedTokens
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** The launcher icon and splash of docs/DESIGN_LANGUAGE.md §7. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w411dp-h891dp-xxhdpi", application = TestFuelstrideApplication::class)
class LauncherArtTest {
    private val context = ApplicationProvider.getApplicationContext<Context>()

    private fun render(drawable: Drawable, width: Int, height: Int): Bitmap {
        val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        drawable.setBounds(0, 0, width, height)
        drawable.draw(Canvas(bitmap))
        return bitmap
    }

    private fun icon(): AdaptiveIconDrawable = context.getDrawable(R.mipmap.ic_launcher) as AdaptiveIconDrawable

    @Test
    fun dawnColoursMatchTheTokens() {
        val stops = GeneratedTokens.Fields.dawn.light.map { it.toInt() }
        val colours = listOf(R.color.dawn_deep, R.color.dawn_mid, R.color.dawn_vivid, R.color.dawn_highlight)
        assertEquals(stops, colours.map { context.getColor(it) })
    }

    @Test
    fun launcherIcon() {
        render(icon(), ICON_PX, ICON_PX).captureRoboImage("src/test/screenshots/launcher-icon.png")
    }

    @Test
    fun themedIcon() {
        val mark = checkNotNull(icon().monochrome).mutate()
        assertNotNull(mark)
        mark.setTint(Color.BLACK)
        val themed = render(mark, ICON_PX, ICON_PX)
        Canvas(themed).drawColor(Color.WHITE, PorterDuff.Mode.DST_OVER)
        themed.captureRoboImage("src/test/screenshots/launcher-icon-themed.png")
    }

    @Test
    fun splashBelowAndroid12() {
        val splash = checkNotNull(context.getDrawable(R.drawable.splash_background))
        render(splash, SPLASH_WIDTH_PX, SPLASH_HEIGHT_PX)
            .captureRoboImage("src/test/screenshots/splash.png")
    }

    private companion object {
        private const val ICON_PX: Int = 432
        private const val SPLASH_WIDTH_PX: Int = 1233
        private const val SPLASH_HEIGHT_PX: Int = 2673
    }
}
