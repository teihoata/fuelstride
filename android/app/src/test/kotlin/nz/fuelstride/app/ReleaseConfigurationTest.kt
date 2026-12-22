package nz.fuelstride.app

import java.io.File
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Test

/** The release-readiness settings that are easy to undo by accident. */
class ReleaseConfigurationTest {
    private val appDir: File = locateAppDir()
    private val rootDir: File = checkNotNull(appDir.parentFile)

    private fun text(file: File): String = file.readText()

    @Test
    fun manifestDisablesCleartextEnablesPredictiveBackAndDeclaresLocales() {
        val manifest = text(File(appDir, "src/main/AndroidManifest.xml"))
        assertTrue(manifest.contains("""android:usesCleartextTraffic="false""""))
        assertTrue(manifest.contains("""android:enableOnBackInvokedCallback="true""""))
        assertTrue(manifest.contains("""android:localeConfig="@xml/locales_config""""))
        assertTrue(manifest.contains("""android:icon="@mipmap/ic_launcher""""))
        assertTrue(manifest.contains("""android:roundIcon="@mipmap/ic_launcher""""))
    }

    @Test
    fun debugAllowsCleartextForLocalDevelopmentOnly() {
        val config = text(File(appDir, "src/debug/res/xml/network_security_config.xml"))
        assertTrue(config.contains("""<base-config cleartextTrafficPermitted="false" />"""))
        assertTrue(config.contains(">10.0.2.2<"))
        assertTrue(config.contains(">localhost<"))
        assertTrue(config.contains(">127.0.0.1<"))
        assertFalse(config.contains("""<base-config cleartextTrafficPermitted="true""""))
        val debugManifest = text(File(appDir, "src/debug/AndroidManifest.xml"))
        assertTrue(debugManifest.contains("""android:networkSecurityConfig="@xml/network_security_config""""))
    }

    @Test
    fun localeConfigOffersNewZealandEnglish() {
        val locales = text(File(appDir, "src/main/res/xml/locales_config.xml"))
        assertTrue(locales.contains("""android:name="en-NZ""""))
        assertTrue(locales.contains("""android:name="en""""))
    }

    @Test
    fun releaseBuildShrinksSignsFromEnvironmentAndReadsVersionFromTags() {
        val gradle = text(File(appDir, "build.gradle.kts"))
        assertTrue(gradle.contains("isMinifyEnabled = true"))
        assertTrue(gradle.contains("isShrinkResources = true"))
        assertTrue(gradle.contains("proguard-rules.pro"))
        assertTrue(gradle.contains("FUELSTRIDE_KEYSTORE_FILE"))
        assertTrue(gradle.contains("FUELSTRIDE_KEYSTORE_PASSWORD"))
        assertTrue(gradle.contains("FUELSTRIDE_KEY_ALIAS"))
        assertTrue(gradle.contains("FUELSTRIDE_KEY_PASSWORD"))
        assertTrue(gradle.contains("https://fuelstride.marcusball.nz"))
        assertTrue(gradle.contains("scripts/version.sh"))
        assertTrue(File(rootDir, "scripts/version.sh").isFile)
        assertFalse(
            "No credential is hard-coded",
            gradle.contains("storePassword = \"") || gradle.contains("keyPassword = \"")
        )
    }

    @Test
    fun keepRulesCoverSerializersRoomWorkManagerAndHealthConnect() {
        val rules = text(File(appDir, "proguard-rules.pro"))
        listOf(
            "nz.fuelstride.**\$\$serializer",
            "kotlinx.serialization.KSerializer serializer(...)",
            "androidx.room.RoomDatabase",
            "androidx.work.ListenableWorker",
            "androidx.health.connect.client.records.**",
            "HealthSyncWorker",
            "-keepattributes *Annotation*, InnerClasses, Signature"
        ).forEach { rule ->
            assertTrue("Missing keep rule: $rule", rules.contains(rule))
        }
    }

    @Test
    fun splashUsesTheDawnFieldAndMarkOnAndroid12AndLater() {
        listOf("src/main/res/values-v31/themes.xml", "src/main/res/values-night-v31/themes.xml").forEach { path ->
            val theme = text(File(appDir, path))
            assertTrue(theme.contains("windowSplashScreenBackground"))
            assertTrue(theme.contains("@color/dawn_deep"))
            assertTrue(theme.contains("windowSplashScreenAnimatedIcon"))
            assertTrue(theme.contains("@mipmap/ic_launcher"))
        }
        val icon = text(File(appDir, "src/main/res/mipmap-anydpi/ic_launcher.xml"))
        assertTrue(icon.contains("<background"))
        assertTrue(icon.contains("<foreground"))
        assertTrue(icon.contains("<monochrome"))
    }

    @Test
    fun workflowBuildsAndUploadsTheReleaseBundleOnMainWithAThrowawayKey() {
        val repoDir: File = checkNotNull(rootDir.parentFile)
        val workflowFile = File(repoDir, ".github/workflows/android.yml")
        // fs-gradle copies only android/, contracts/ and design/ to the Mac builder; CI has the file.
        assumeTrue("Workflow file only in a full checkout", workflowFile.isFile)
        val workflow = text(workflowFile)
        assertTrue(workflow.contains("fetch-depth: 0"))
        assertTrue(workflow.contains("keytool -genkeypair"))
        assertTrue(workflow.contains("FUELSTRIDE_KEYSTORE_FILE"))
        assertTrue(workflow.contains("./gradlew check assembleDebug bundleRelease"))
        assertTrue(workflow.contains("outputs/bundle/release"))
        assertTrue(workflow.contains("refs/heads/main"))
    }

    private fun locateAppDir(): File {
        val start = System.getProperty("user.dir") ?: "."
        var current: File? = File(start).absoluteFile
        while (current != null) {
            val candidate = File(current, "app/src/main/AndroidManifest.xml")
            if (candidate.isFile) return File(current, "app")
            current = current.parentFile
        }
        error("Could not find android/app from $start")
    }
}
