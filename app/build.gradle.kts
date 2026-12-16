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
        // numéro croissant à chaque compilation (GitHub) : Android installe la nouvelle version par-dessus, données gardées
        versionCode = (System.getenv("BRUME_VERSION_CODE") ?: "1").toIntOrNull() ?: 1
        versionName = "1." + (System.getenv("BRUME_VERSION_CODE") ?: "0")
        // inspection du WebView : uniquement pour les tests sur téléphone virtuel (gradle -PbrumeDevtools), jamais dans l'APK publié
        resValue("bool", "devtools", if (project.hasProperty("brumeDevtools")) "true" else "false")
    }
    // Signature : toujours la même clé (app/brume.keystore, comme Carbubu), pour que chaque nouvelle APK
    // s'installe par-dessus l'ancienne en gardant les données.
    signingConfigs {
        create("brume") {
            storeFile = file("brume.keystore")
            storePassword = "kWJ-AlBKLKJjp3DQDIzgiC5o-o_CyGcv"
            keyAlias = "brume"
            keyPassword = "kWJ-AlBKLKJjp3DQDIzgiC5o-o_CyGcv"
        }
    }
    buildTypes {
        release {
            isMinifyEnabled = false
            isDebuggable = false
            signingConfig = signingConfigs.getByName("brume")
        }
        debug { signingConfig = signingConfigs.getByName("brume") }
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
