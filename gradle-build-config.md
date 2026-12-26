# Android Build Configuration Unification Guide

## Current Issues Found

### 1. Version Code Mismatch
- **android/app/build.gradle**: `versionCode 1` (hardcoded, non-incrementing)
- **app.json**: `versionCode: 5` (conflicts with Gradle config)
- **app.json**: `version: "1.0.3"`
- **android/app/build.gradle**: `versionName: "1.0.2"` (mismatched)

### 2. Build Configuration Inconsistencies
- No explicit density/language bundle splits defined
- Architecture splits: armeabi-v7a, arm64-v8a, x86, x86_64 (all included, adds ~20-30MB per split)
- Signing config uses debug keystore for release builds (CRITICAL ISSUE)

## Recommendations

### 1. Unified Version Management Strategy

**Option A: EAS-driven versioning (Recommended for Expo)**
```gradle
// android/app/build.gradle
android {
    defaultConfig {
        applicationId 'com.wrapgo.app'
        minSdkVersion rootProject.ext.minSdkVersion
        targetSdkVersion rootProject.ext.targetSdkVersion
        
        // Version is managed by EAS/app.json
        // Extract from gradle.properties if needed
        versionCode getVersionCode()
        versionName getVersionName()
    }
}

def getVersionCode() {
    return (project.findProperty('VERSION_CODE') as Integer) ?: 5
}

def getVersionName() {
    return project.findProperty('VERSION_NAME') ?: "1.0.3"
}
```

**Option B: app.json as single source (Preferred for Expo)**
- Keep all versioning in `app.json`
- Let Expo/EAS CLI sync versions to Gradle automatically
- Current `app.json` shows `version: "1.0.3"`, `android.versionCode: 5`

### 2. Bundle Split Strategy
```gradle
// android/app/build.gradle
android {
    bundle {
        density {
            enableSplit = true  // Split by screen density (saves ~10% size)
        }
        language {
            enableSplit = true  // Split by language (saves ~5% if EN-only)
        }
        abi {
            enableSplit = false // Keep all ABIs in one app (simpler distribution)
                                // OR: enableSplit = true for staged rollout
        }
    }
}
```

### 3. Release Signing Configuration
```gradle
// NEVER use debug.keystore in release!
// Generate or use production keystore

signingConfigs {
    release {
        def keystoreFile = System.getenv('KEYSTORE_FILE')
        def keystorePassword = System.getenv('KEYSTORE_PASSWORD')
        def keyAlias = System.getenv('KEY_ALIAS')
        def keyPassword = System.getenv('KEY_PASSWORD')
        
        if (keystoreFile) {
            storeFile file(keystoreFile)
            storePassword keystorePassword
            keyAlias keyAlias
            keyPassword keyPassword
        }
    }
}

buildTypes {
    release {
        signingConfig signingConfigs.release
        minifyEnabled true
        shrinkResources true
        proguardFiles getDefaultProguardFile("proguard-android.txt"), "proguard-rules.pro"
    }
}
```

### 4. Unified Minimum SDK Version
```gradle
// android/gradle.properties
minSdkVersion=24         // Min SDK 24 (Android 7.0, 2016+)
targetSdkVersion=35      // Target latest available
compileSdkVersion=35
ndkVersion=27.0.12158955
buildToolsVersion=35.0.0
```

## Implementation Steps

1. **Update app.json** - consolidate version info
   ```json
   {
     "version": "1.0.3",
     "android": {
       "versionCode": 5,
       "package": "com.wrapgo.app"
     }
   }
   ```

2. **Update android/app/build.gradle**
   - Remove hardcoded versionCode/versionName OR sync from app.json
   - Fix release signing config
   - Add bundle split strategy

3. **Environment Setup**
   - Store keystore securely (CI/CD secrets or local .env)
   - Document version bump process
   - Automate via EAS build system

4. **Testing**
   - Build release APK locally: `eas build --platform android --local`
   - Verify versionCode/versionName in built APK
   - Test on devices with different screen densities

## What Cannot Be Fixed in Code

These are Google Play distribution controls (outside code):
- **Staged Rollout**: percentage of users getting update
- **Regional Targeting**: which countries see which version
- **Device Compatibility**: Play Store compatibility rules (minSdk, features)
- **Caching**: Play Store cached version downloads
- **Account Device List**: which devices linked to test account see the app

## Verification Checklist

- [ ] Version in app.json matches Google Play Console
- [ ] versionCode always increases for each release
- [ ] Release builds use production keystore (not debug)
- [ ] Bundle splits match distribution strategy
- [ ] Minimum SDK >= 24 for broad compatibility
- [ ] no hardcoded "flavor" or "buildType" logic affecting UI/endpoints
