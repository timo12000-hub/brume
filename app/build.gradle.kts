plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "fr.brume.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "fr.brume.app"
        minSdk = 24
        targetSdk = 34
        versionCode = 1
        versionName = "1.0"
        // inspection du WebView : uniquement pour les tests sur téléphone virtuel (gradle -PbrumeDevtools), jamais dans l'APK publié
        resValue("bool", "devtools", if (project.hasProperty("brumeDevtools")) "true" else "false")
    }
    // Signature : clé fournie par la CI (secrets GitHub), jamais stockée dans le dépôt
    val ks = System.getenv("BRUME_KEYSTORE_FILE")
    signingConfigs {
        if (ks != null && File(ks).exists()) {
            create("brume") {
                storeFile = File(ks)
                storePassword = System.getenv("BRUME_KEY_PASSWORD")
                keyAlias = "brume"
                keyPassword = System.getenv("BRUME_KEY_PASSWORD")
            }
        }
    }
    buildTypes {
        release {
            isMinifyEnabled = false
            isDebuggable = false
            signingConfigs.findByName("brume")?.let { signingConfig = it }
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation("androidx.webkit:webkit:1.12.1")
}
