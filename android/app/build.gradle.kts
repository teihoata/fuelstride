import java.util.Properties

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.detekt)
    alias(libs.plugins.ktlint)
    alias(libs.plugins.roborazzi)
}

val apiUrl: String = providers.gradleProperty("fuelstride.apiUrl").getOrElse("http://10.0.2.2:8787")
val releaseApiUrl: String = providers.gradleProperty("fuelstride.releaseApiUrl").orNull
    ?: providers.gradleProperty("fuelstride.apiUrl").orNull
    ?: "https://fuelstride.marcusball.nz"

val versionFromGit: Pair<String, Int> = runCatching {
    val script = rootProject.file("scripts/version.sh")
    val process = ProcessBuilder("sh", script.absolutePath)
        .directory(rootProject.projectDir)
        .redirectErrorStream(true)
        .start()
    val output = process.inputStream.bufferedReader().readText().trim()
    check(process.waitFor() == 0) { "version.sh failed: $output" }
    val parts = output.split(" ").filter { it.isNotBlank() }
    check(parts.size == 2) { "version.sh returned: $output" }
    parts[0] to parts[1].toInt()
}.getOrElse { "0.4.0" to 1 }

val releaseSigningProperties = Properties().apply {
    providers.environmentVariable("FUELSTRIDE_KEYSTORE_FILE").orNull?.let { setProperty("storeFile", it) }
    providers.environmentVariable("FUELSTRIDE_KEYSTORE_PASSWORD").orNull?.let { setProperty("storePassword", it) }
    providers.environmentVariable("FUELSTRIDE_KEY_ALIAS").orNull?.let { setProperty("keyAlias", it) }
    providers.environmentVariable("FUELSTRIDE_KEY_PASSWORD").orNull?.let { setProperty("keyPassword", it) }
}
val releaseSigningConfigured = listOf("storeFile", "storePassword", "keyAlias", "keyPassword")
    .all { !releaseSigningProperties.getProperty(it).isNullOrBlank() }

android {
    namespace = "nz.fuelstride.app"
    compileSdk = 36

    defaultConfig {
        applicationId = "nz.fuelstride.app"
        minSdk = 28
        targetSdk = 36
        versionCode = versionFromGit.second
        versionName = versionFromGit.first
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }

    signingConfigs {
        if (releaseSigningConfigured) {
            create("release") {
                storeFile = file(releaseSigningProperties.getProperty("storeFile"))
                storePassword = releaseSigningProperties.getProperty("storePassword")
                keyAlias = releaseSigningProperties.getProperty("keyAlias")
                keyPassword = releaseSigningProperties.getProperty("keyPassword")
            }
        }
    }

    buildFeatures {
        buildConfig = true
        compose = true
    }

    buildTypes {
        debug {
            buildConfigField("String", "API_BASE_URL", "\"$apiUrl\"")
        }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            signingConfig = signingConfigs.findByName("release")
            buildConfigField("String", "API_BASE_URL", "\"$releaseApiUrl\"")
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    testOptions {
        unitTests {
            isIncludeAndroidResources = true
            all { it.maxHeapSize = "1g" }
        }
    }

    lint {
        abortOnError = true
        // The brief pins compile and target SDK 36, while the newest AndroidX releases need 37.
        disable += setOf("OldTargetApi", "GradleDependency")
    }
}

kotlin {
    compilerOptions {
        allWarningsAsErrors = true
    }
}

detekt {
    config.setFrom(rootProject.file("config/detekt/detekt.yml"))
    buildUponDefaultConfig = true
}

ktlint {
    version.set(libs.versions.ktlint.get())
}

dependencies {
    implementation(project(":core"))
    implementation(project(":design"))
    implementation(libs.androidx.work.runtime.ktx)

    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.browser)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.navigation.compose)
    implementation(libs.kotlinx.serialization.json)

    implementation(platform(libs.compose.bom))
    implementation(libs.compose.ui)
    implementation(libs.compose.ui.graphics)
    implementation(libs.compose.ui.tooling.preview)
    implementation(libs.compose.material3)
    implementation(libs.compose.material.icons.core)
    implementation(libs.kotlinx.coroutines.core)

    debugImplementation(libs.compose.ui.tooling)
    debugImplementation(libs.compose.ui.test.manifest)

    testImplementation(libs.junit)
    // To run the real gateway against a scripted server.
    testImplementation(libs.ktor.client.core)
    testImplementation(libs.ktor.client.mock)
    testImplementation(libs.kotlinx.coroutines.test)
    testImplementation(libs.kotlinx.serialization.json)
    testImplementation(libs.kotlinx.coroutines.test)
    testImplementation(libs.turbine)
    testImplementation(libs.robolectric)
    testImplementation(libs.androidx.test.core)
    testImplementation(libs.androidx.test.ext.junit)
    testImplementation(platform(libs.compose.bom))
    testImplementation(libs.compose.ui.test.junit4)
    testImplementation(libs.roborazzi)
    testImplementation(libs.roborazzi.compose)
    testImplementation(libs.roborazzi.junit.rule)
}

tasks.named("check") {
    dependsOn("verifyRoborazziDebug")
}
