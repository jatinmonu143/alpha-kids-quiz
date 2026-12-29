import java.util.Properties

plugins {
    id("com.android.application")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
}

// Local credentials live outside source control. CI can inject all four
// values without writing a properties file.
val upload = Properties()
val signingFile = rootProject.file("key.properties")
if (signingFile.isFile) signingFile.inputStream().use { upload.load(it) }
fun signingValue(key: String, env: String): String? =
    (System.getenv("AKQ_ANDROID_$env") ?: upload.getProperty(key))?.takeIf { it.isNotBlank() }
val signingStore = signingValue("storeFile", "STORE_FILE")?.let { rootProject.file(it) }
val signingAlias = signingValue("keyAlias", "KEY_ALIAS")
val signingStorePass = signingValue("storePassword", "STORE_PASSWORD")
val signingKeyPass = signingValue("keyPassword", "KEY_PASSWORD")
val releaseReady = signingStore?.isFile == true && signingStore.name != "debug.keystore" &&
    !signingAlias.equals("androiddebugkey", ignoreCase = true) && signingAlias != null &&
    signingStorePass != null && signingKeyPass != null

android {
    namespace = "com.alphakidsquiz.mobile"
    compileSdk = flutter.compileSdkVersion
    ndkVersion = flutter.ndkVersion

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    defaultConfig {
        applicationId = "com.alphakidsquiz.mobile"
        // You can update the following values to match your application needs.
        // For more information, see: https://flutter.dev/to/review-gradle-config.
        minSdk = flutter.minSdkVersion
        targetSdk = flutter.targetSdkVersion
        // Uses the version code from pubspec.yaml. When using split APKs, 1000 * ABI_VERSION
        // is added automatically by Flutter. (https://developer.android.com/studio/build/configure-apk-splits#configure-APK-versions)
        // You can force using the value of versionCode by specifying the `-P force-version-code-ignoring-abi=true`
        // flag during build.
        versionCode = flutter.versionCode
        versionName = flutter.versionName
    }

    signingConfigs {
        create("upload") {
            storeFile = signingStore
            keyAlias = signingAlias
            storePassword = signingStorePass
            keyPassword = signingKeyPass
        }
    }
    buildTypes {
        release {
            signingConfig = signingConfigs.getByName("upload")
        }
    }
}

// Check only release tasks, leaving sync, debug and local tests usable.
tasks.matching { it.name == "preReleaseBuild" }.configureEach {
    doFirst {
        check(releaseReady) {
            "Configure a private upload key in android/key.properties or AKQ_ANDROID_* before building a release."
        }
    }
}

kotlin {
    compilerOptions {
        jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17
    }
}

flutter {
    source = "../.."
}
