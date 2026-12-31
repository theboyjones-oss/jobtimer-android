plugins {
    id("com.android.application")
}

android {
    namespace = "org.jobtimer.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "org.jobtimer.app"
        minSdk = 24
        targetSdk = 35
        versionCode = 23
        versionName = "3.0.1"
        // phones are ARM: leaving out the emulator-only x86 copies of the job-sheet reader halves the APK
        ndk { abiFilters += listOf("arm64-v8a", "armeabi-v7a") }
    }

    signingConfigs {
        create("release") {
            storeFile = file("jobtimer-release.jks")
            // Password lives only in the KEYSTORE_PASSWORD repository secret
            storePassword = System.getenv("KEYSTORE_PASSWORD") ?: ""
            keyAlias = "jobtimer"
            keyPassword = System.getenv("KEYSTORE_PASSWORD") ?: ""
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("release")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    // Align Kotlin stdlib versions pulled in by AndroidX (avoids duplicate-class errors)
    implementation(platform("org.jetbrains.kotlin:kotlin-bom:1.8.22"))
    implementation("androidx.activity:activity:1.9.3")
    implementation("androidx.core:core:1.13.1")
    implementation("androidx.webkit:webkit:1.12.1")
    // Native Google sign-in (Credential Manager) -> Firebase signInWithCredential
    implementation("androidx.credentials:credentials:1.3.0")
    implementation("androidx.credentials:credentials-play-services-auth:1.3.0")
    implementation("com.google.android.libraries.identity.googleid:googleid:1.1.1")
    // Scan job sheet: on-device (bundled, offline) text + barcode reading
    implementation("com.google.mlkit:text-recognition:16.0.1")
    implementation("com.google.mlkit:barcode-scanning:17.3.0")
    // live barcode scanner
    implementation("androidx.camera:camera-camera2:1.4.1")
    implementation("androidx.camera:camera-lifecycle:1.4.1")
    implementation("androidx.camera:camera-view:1.4.1")
}

// CI code check: show every javac warning (dev branch only, -Pjt.xlint=true)
if (project.hasProperty("jt.xlint")) {
    tasks.withType<JavaCompile>().configureEach {
        options.compilerArgs.addAll(listOf("-Xlint:all", "-Xlint:-options", "-Xlint:-processing", "-Xlint:-classfile"))
    }
}
