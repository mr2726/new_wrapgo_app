# 📍 AUDIT TRACEABILITY MATRIX - WrapGo

Этот документ связывает каждую найденную проблему с конкретными файлами, рекомендациями и action items.

---

## 🔴 CRITICAL ISSUES

### ISSUE #1: Release Build Uses Debug Keystore

**Severity:** 🔴 CRITICAL  
**Category:** Android Configuration - Security  
**Status:** ❌ NOT FIXED

| Field | Value |
|-------|-------|
| **Identifier** | AUDIT-001 |
| **Title** | Release builds using debug keystore instead of production keystore |
| **Impact** | Cannot publish to Google Play Store; Major security risk |
| **Root Cause** | build.gradle line 52: `signingConfig signingConfigs.debug` in release block |
| **Affected Files** | `android/app/build.gradle` |
| **Affected Platforms** | Android (Play Store) |
| **User Visible** | Yes (can't update app) |

**Current Code:**
```gradle
buildTypes {
    release {
        signingConfig signingConfigs.debug  // ❌ WRONG
    }
}
```

**Recommended Fix:**
```gradle
signingConfigs {
    release {
        keystore = file(project.properties.get("KEYSTORE_PATH"))
        storePassword = project.properties.get("KEYSTORE_PASSWORD")
        keyAlias = project.properties.get("KEY_ALIAS")
        keyPassword = project.properties.get("KEY_PASSWORD")
    }
}
buildTypes {
    release {
        signingConfig signingConfigs.release  // ✅ CORRECT
    }
}
```

**Implementation Reference:** AUDIT_IMPLEMENTATION_GUIDE.md § 2.1  
**Action Items:** AUDIT_ACTION_ITEMS.md § TASK 1.1  
**Code Review Checklist:** AUDIT_ACTION_ITEMS.md § Code Review Process  

**Testing Required:**
- [ ] `gradle assembleRelease` succeeds
- [ ] APK signed with production key (verify with jarsigner)
- [ ] Google Play Store accepts APK
- [ ] No warnings in build output

**Merge Criteria:**
- [ ] Code review approved
- [ ] Release build passes on Android 8+
- [ ] Security requirements met

**Documentation:** AUDIT_REPORT_2026.md § 1.1  

---

### ISSUE #2: Android Version Mismatch

**Severity:** 🔴 CRITICAL  
**Category:** Version Management  
**Status:** ❌ NOT FIXED

| Field | Value |
|-------|-------|
| **Identifier** | AUDIT-002 |
| **Title** | Version mismatch between app.json (1.0.3) and build.gradle (1.0.2) |
| **Impact** | Update conflicts; Users won't receive new versions |
| **Root Cause** | Manual version management; no synchronization |
| **Affected Files** | `app.json`, `android/app/build.gradle` |
| **Current Values** | app.json: 1.0.3; build.gradle: versionCode=1, versionName=1.0.2 |
| **Expected Values** | Synchronized versions; versionCode computed from version string |

**Current Code:**
```json
// app.json
"version": "1.0.3"
```
```gradle
// android/app/build.gradle
versionCode 1              // ❌ Should be 10003
versionName "1.0.2"        // ❌ Should be 1.0.3
```

**Recommended Fix:**
```gradle
def versionString = "1.0.3"  // From app.json
def (major, minor, patch) = versionString.split(/\./).collect { it.toInteger() }
def versionCode = major * 10000 + minor * 100 + patch  // 10003

android {
    defaultConfig {
        versionCode versionCode    // ✅ 10003
        versionName versionString  // ✅ 1.0.3
    }
}
```

**Implementation Reference:** AUDIT_IMPLEMENTATION_GUIDE.md § 2.2  
**Action Items:** AUDIT_ACTION_ITEMS.md § TASK 1.2  

**Verification Steps:**
- [ ] app.json version = build.gradle version
- [ ] versionCode is reasonable (not 1)
- [ ] `gradle assembleDebug` builds successfully
- [ ] APK versionCode matches expected value (use aapt dump badging)

**Testing:** Manual on Android device

**Documentation:** AUDIT_REPORT_2026.md § 1.2

---

### ISSUE #3: Platform-specific Code Without Abstraction

**Severity:** 🔴 CRITICAL  
**Category:** Code Architecture - Maintainability  
**Status:** ❌ NOT FIXED

| Field | Value |
|-------|-------|
| **Identifier** | AUDIT-003 |
| **Title** | Platform.OS checks scattered across components instead of centralized |
| **Impact** | Unmaintainable; Prevents adding Web support; Duplicated logic |
| **Root Cause** | Inline Platform checks; No abstraction layer |
| **Affected Files** | 4 files (see below) |
| **Number of Issues** | 5+ locations with `Platform.OS ===` checks |

**Affected Files:**

1. **`src/components/ui/DateInput.jsx`**
   - Lines: ~50, 72
   - Checks: `Platform.OS === 'android'`
   - Logic: Android DateTimePickerAndroid vs iOS modal
   - Issue: Duplication with other date pickers

2. **`src/components/ui/layout.jsx`**
   - Lines: ~28-29
   - Checks: `Platform.OS === 'ios'`
   - Logic: Keyboard offset handling
   - Issue: Hardcoded offset values

3. **`src/components/ui/ServiceDateTimePicker.jsx`**
   - Lines: ~88
   - Checks: `Platform.OS === 'ios'`
   - Logic: Picker display mode (spinner vs default)
   - Issue: Duplicates DateInput logic

4. **`src/components/service/location/tracking.js`**
   - Lines: ~24
   - Checks: `Platform.OS === 'ios'`
   - Logic: Location scope (whenInUse vs foregroundService)
   - Issue: Hardcoded scope management

**Current Code Example:**
```javascript
// ❌ Scattered checks
if (Platform.OS === 'android') {
    DateTimePickerAndroid.open({ ... });
    return;
}
// ... more platform checks in other files
```

**Recommended Fix:**
```javascript
// ✅ Centralized utils
// src/utils/platformAdapters.js
export const platformAdapters = {
    getLocationScope: () => Platform.OS === 'ios' ? 'whenInUse' : 'foregroundService',
    getPickerConfig: (mode) => ({
        mode,
        display: Platform.OS === 'ios' ? 'spinner' : 'default',
    }),
    getKeyboardOffset: () => Platform.OS === 'ios' ? 20 : 0,
};

// Usage in components
const scope = platformAdapters.getLocationScope();
```

**Implementation Reference:** AUDIT_IMPLEMENTATION_GUIDE.md § 1.3  
**Action Items:** AUDIT_ACTION_ITEMS.md § TASK 1.3  

**Files to Create:**
- [ ] `src/utils/platformAdapters.js`
- [ ] `src/hooks/usePlatformDatePicker.js`

**Files to Update:**
- [ ] `src/components/ui/DateInput.jsx`
- [ ] `src/components/ui/layout.jsx`
- [ ] `src/components/ui/ServiceDateTimePicker.jsx`
- [ ] `src/components/service/location/tracking.js`

**Testing Required:**
- [ ] iOS Simulator: Date picker works ✓
- [ ] Android Emulator: Date picker works ✓
- [ ] iOS Device: Date picker works ✓
- [ ] Android Device: Date picker works ✓
- [ ] Location tracking works on both platforms ✓

**Code Quality Checks:**
- [ ] No `Platform.OS` checks remain in components
- [ ] All logic in utils/hooks
- [ ] JSDoc documented
- [ ] No unused imports

**Documentation:** AUDIT_REPORT_2026.md § 1.3

---

## 🟠 SERIOUS ISSUES

### ISSUE #4-7: Hardcoded Component Dimensions

**Severity:** 🟠 SERIOUS  
**Category:** UI/UX - Styling  
**Status:** ❌ NOT FIXED

| Field | Value |
|-------|-------|
| **Identifier** | AUDIT-004 |
| **Title** | Hardcoded component heights (50px, 55px, 46px, 52px, 40px) |
| **Impact** | Broken UI on tablets; Accessibility violation (< 48dp touch target) |
| **Affected Files** | 10+ components (buttons, inputs, bars) |
| **Example Values** | button=55, input=50, infoInput=46, statusBar=52, topControl=40 |

**Problematic Locations:**
```
✗ buttons.jsx:        height: 55
✗ inputs.jsx:         height: 50  
✗ infoInputs.jsx:     height: 46
✗ layout.jsx:         statusBar: 52, topControl: 40
✗ ServiceDateTimePicker: Mixed sizes
```

**Recommended Solution:**
Create `src/theme/dimensions.js`:
```javascript
export const DIMENSIONS = {
    button: { small: 40, medium: 48, large: 56 },  // 48dp = Material Design minimum
    input: { compact: 40, default: 48, spacious: 56 },
    statusBar: 52,
    topControl: 48,
};
```

**Implementation Reference:** AUDIT_IMPLEMENTATION_GUIDE.md § 2.1-2.2  
**Action Items:** AUDIT_ACTION_ITEMS.md § TASK 2.1-2.4  

**Migration Checklist:**
- [ ] Create dimensions.js
- [ ] Update buttons.jsx to use DIMENSIONS.button
- [ ] Update inputs.jsx to use DIMENSIONS.input
- [ ] Update all components to use tokens
- [ ] Test on 375px (small phone), 414px (regular), 768px (tablet)

**Accessibility Requirements:**
- [ ] All buttons ≥ 48dp tall
- [ ] All inputs ≥ 48dp tall
- [ ] Touch targets meet WCAG 2.1 AA

**Testing:** Manual on 3+ different device sizes

**Documentation:** AUDIT_REPORT_2026.md § 2.1

---

### ISSUE #8-10: Hardcoded Padding & Margin

**Severity:** 🟠 SERIOUS  
**Category:** UI/UX - Styling  
**Status:** ❌ NOT FIXED

| Field | Value |
|-------|-------|
| **Identifier** | AUDIT-005 |
| **Title** | Hardcoded padding (15px, 20px) and margin (20px) everywhere |
| **Impact** | Inconsistent spacing; Difficult to change design; Hard to maintain |
| **Affected Files** | 15+ screen and component files |
| **Example Locations** | Home.js, Profile.js, SignupAndSignin, Card components |
| **Values Found** | padding: 15, padding: 20, margin: 20, margin: 10 |
| **Problem** | No consistent spacing scale |

**Recommended Solution:**
Create `src/theme/spacing.js`:
```javascript
export const SPACING = {
    xs: 4,      // 0.5× base
    sm: 8,      // 1× base (8px grid)
    md: 12,     // 1.5× base
    lg: 16,     // 2× base
    xl: 20,     // 2.5× base
    xxl: 24,    // 3× base
    xxxl: 32,   // 4× base
};
```

**Implementation Reference:** AUDIT_IMPLEMENTATION_GUIDE.md § 2.3  
**Action Items:** AUDIT_ACTION_ITEMS.md § TASK 2.5-2.9  

**Migration Path:**
1. Create spacing.js with 8px scale
2. Import SPACING in all screen/component files
3. Replace hardcoded values:
   - `padding: 15` → `SPACING.lg`
   - `padding: 20` → `SPACING.xl`
   - `margin: 20` → `SPACING.xl`
4. Test visual consistency

**Files Requiring Update:**
- [ ] Home.js
- [ ] Profile.js
- [ ] SignupAndSignin.js
- [ ] All Card components
- [ ] All screen files

**Quality Metrics:**
- [ ] All padding uses SPACING tokens
- [ ] All margin uses SPACING tokens
- [ ] Visual consistency across app

**Testing:** Manual review for consistent spacing

**Documentation:** AUDIT_REPORT_2026.md § 2.2

---

### ISSUE #11: Hardcoded Font Sizes

**Severity:** 🟠 SERIOUS  
**Category:** UI/UX - Typography  
**Status:** ❌ NOT FIXED

| Field | Value |
|-------|-------|
| **Identifier** | AUDIT-006 |
| **Title** | Hardcoded fontSize values (14, 16, 18, 20, 24, 32) without hierarchy |
| **Impact** | No typography hierarchy; Unreadable on small screens; Inconsistent design |
| **Affected Files** | 30+ component files |
| **Values Found** | fontSize: 14, 16, 18, 20, 24, 32 |
| **Problem** | Random font sizes; no semantic meaning |

**Recommended Solution:**
Create `src/theme/typography.js` with Material Design scale:
```javascript
export const TYPOGRAPHY = {
    displayLarge: { fontSize: 57, fontWeight: '400', lineHeight: 64 },
    headlineLarge: { fontSize: 32, fontWeight: '700', lineHeight: 40 },
    titleLarge: { fontSize: 22, fontWeight: '500', lineHeight: 28 },
    titleMedium: { fontSize: 16, fontWeight: '500', lineHeight: 24 },
    bodyLarge: { fontSize: 16, fontWeight: '400', lineHeight: 24 },
    bodyMedium: { fontSize: 14, fontWeight: '400', lineHeight: 20 },
    labelMedium: { fontSize: 12, fontWeight: '500', lineHeight: 16 },
};
```

**Implementation Reference:** AUDIT_IMPLEMENTATION_GUIDE.md § 2.4  

**Migration:**
- [ ] Create typography.js
- [ ] Replace hardcoded fontSize with TYPOGRAPHY tokens
- [ ] Test readability on small and large screens
- [ ] Verify hierarchy is clear

**Documentation:** AUDIT_REPORT_2026.md § 2.3

---

### ISSUE #12: Border Radius Not Themeable

**Severity:** 🟠 SERIOUS  
**Category:** UI/UX - Styling  
**Status:** ❌ NOT FIXED

| Field | Value |
|-------|-------|
| **Identifier** | AUDIT-007 |
| **Title** | Border radius values hardcoded (8, 12, 16) without theme token |
| **Impact** | Inconsistent rounded corners; Difficult to rebrand |
| **Affected Files** | buttons.jsx, inputs.jsx, cards, modals |
| **Values Found** | borderRadius: 8, 12, 16 |

**Recommended Solution:**
```javascript
// src/theme/borders.js
export const BORDER_RADIUS = {
    xs: 4,      // Small elements
    sm: 8,      // Inputs
    md: 12,     // Cards
    lg: 16,     // Dialogs
    xl: 20,
    full: 999,  // Circles
};
```

**Implementation Reference:** AUDIT_IMPLEMENTATION_GUIDE.md § 2.5  
**Testing:** Visual consistency check

**Documentation:** AUDIT_REPORT_2026.md § 2.4

---

### ISSUE #13: No Responsive Design

**Severity:** 🟠 SERIOUS  
**Category:** UI/UX - Responsive  
**Status:** ❌ NOT FIXED

| Field | Value |
|-------|-------|
| **Identifier** | AUDIT-008 |
| **Title** | UI not responsive to screen size (tablets, foldables, landscape) |
| **Impact** | Broken layouts on large screens; Poor experience on tablets; Not tested for foldables |
| **Affected Files** | All screen components |
| **Screen Sizes Not Supported** | 600px+ (tablets), 1000px+ (large tablets), landscape orientation |

**Recommended Solution:**
```javascript
// src/utils/responsive.js
export const useResponsive = () => {
    const { width, height } = useWindowDimensions();
    return {
        isPhone: width < 600,
        isTablet: width >= 600,
        isSmallPhone: width < 400,
        isLandscape: width > height,
        getMaxWidth: () => width < 600 ? width - 32 : 600,
    };
};
```

**Implementation Reference:** AUDIT_IMPLEMENTATION_GUIDE.md § 2.6  
**Action Items:** AUDIT_ACTION_ITEMS.md § TASK 2.5  

**Testing Required:**
- [ ] 375px width (small phone)
- [ ] 414px width (regular phone)
- [ ] 768px width (tablet portrait)
- [ ] 1024px width (tablet landscape)
- [ ] Landscape orientation
- [ ] No broken layouts

**Documentation:** AUDIT_REPORT_2026.md § 2.5

---

## 🟡 IMPORTANT ISSUES

### ISSUE #14: No Centralized Theme

**Severity:** 🟡 IMPORTANT  
**Category:** Code Architecture  
**Status:** ❌ NOT FIXED

| Field | Value |
|-------|-------|
| **Identifier** | AUDIT-009 |
| **Title** | No centralized theme configuration; theme values scattered everywhere |
| **Impact** | Difficult to change design; Hard to add dark mode; Scaling issues |
| **Affected Files** | No central file; values in every component |

**Solution:**
```javascript
// src/theme/index.js - Centralized export
export const THEME = {
    colors: { /* ... */ },
    dimensions: { /* ... */ },
    spacing: { /* ... */ },
    typography: { /* ... */ },
    borderRadius: { /* ... */ },
};
```

**Implementation Reference:** AUDIT_IMPLEMENTATION_GUIDE.md § 2.7  
**Action Items:** AUDIT_ACTION_ITEMS.md § TASK 3.1  

---

### ISSUE #15: Inline Styles Instead of StyleSheet

**Severity:** 🟡 IMPORTANT  
**Category:** Code Quality - Performance  
**Status:** ❌ NOT FIXED

| Field | Value |
|-------|-------|
| **Identifier** | AUDIT-010 |
| **Title** | Inline style objects in JSX (style={{ ... }}) instead of StyleSheet.create() |
| **Impact** | Performance degradation (new objects on every render); Hard to debug; Violates RN best practices |
| **Affected Files** | 30+ component files |
| **Example** | `<View style={{ flex: 1, padding: 15 }} />` |

**Recommended Pattern:**
```javascript
// ✅ Correct
const styles = StyleSheet.create({
    container: { flex: 1, padding: SPACING.lg },
});
<View style={styles.container} />

// ❌ Wrong  
<View style={{ flex: 1, padding: 15 }} />
```

**Implementation Reference:** AUDIT_IMPLEMENTATION_GUIDE.md § 3.1  
**Action Items:** AUDIT_ACTION_ITEMS.md § TASK 3.2  

**Migration Process:**
1. Find all inline styles: `grep -r "style={{" src/`
2. Create StyleSheet.create block
3. Replace inline with named styles
4. Test component renders correctly

---

### ISSUE #16: Version Code Always = 1

**Severity:** 🟡 IMPORTANT  
**Category:** Android Configuration - Build  
**Status:** ❌ NOT FIXED

| Field | Value |
|-------|-------|
| **Identifier** | AUDIT-011 |
| **Title** | versionCode hardcoded to 1 instead of computed from version string |
| **Impact** | Cannot automate builds; Difficult CI/CD setup; Needs manual updates |
| **Current Value** | versionCode = 1 |
| **Expected** | versionCode = 10003 (computed from version 1.0.3) |

**Recommended Fix:**
See AUDIT-002 fix above

**Implementation Reference:** AUDIT_IMPLEMENTATION_GUIDE.md § 3.2  

---

### ISSUE #17: No Bundle Splits Configured

**Severity:** 🟡 IMPORTANT  
**Category:** Android Optimization  
**Status:** ❌ NOT FIXED

| Field | Value |
|-------|-------|
| **Identifier** | AUDIT-012 |
| **Title** | APK includes all ABIs, densities, languages; no split configuration |
| **Impact** | Larger APK download; Slower installation; Users download unnecessary code |
| **Affected File** | `android/app/build.gradle` |
| **Missing Config** | bundle { abi { enableSplit = true } } |

**Recommended Fix:**
```gradle
android {
    bundle {
        abi { enableSplit = true }
        density { enableSplit = true }
        language { enableSplit = true }
    }
}
```

**Implementation Reference:** AUDIT_IMPLEMENTATION_GUIDE.md § 3.3  
**Impact:** Reduces APK size by 30-50%

**Testing:**
- [ ] `gradle bundleRelease` succeeds
- [ ] Bundle size is smaller than monolithic APK
- [ ] App runs correctly on each ABI

---

## 📋 ISSUE SUMMARY TABLE

| ID | Title | Severity | Status | Effort | Phase |
|----|-------|----------|--------|--------|-------|
| 001 | Release keystore | 🔴 CRITICAL | ❌ | 2h | 1 |
| 002 | Version mismatch | 🔴 CRITICAL | ❌ | 0.5h | 1 |
| 003 | Platform code scattered | 🔴 CRITICAL | ❌ | 4h | 1 |
| 004 | Hardcoded dimensions | 🟠 SERIOUS | ❌ | 3h | 2 |
| 005 | Hardcoded spacing | 🟠 SERIOUS | ❌ | 5h | 2 |
| 006 | Hardcoded fonts | 🟠 SERIOUS | ❌ | 6h | 2 |
| 007 | Border radius | 🟠 SERIOUS | ❌ | 2h | 2 |
| 008 | Responsive design | 🟠 SERIOUS | ❌ | 4h | 2 |
| 009 | No theme system | 🟡 IMPORTANT | ❌ | 3h | 3 |
| 010 | Inline styles | 🟡 IMPORTANT | ❌ | 8h | 3 |
| 011 | versionCode = 1 | 🟡 IMPORTANT | ❌ | 1h | 3 |
| 012 | No bundle splits | 🟡 IMPORTANT | ❌ | 2h | 3 |

---

## 🗺️ DEPENDENCY MAP

```
Phase 1 (Must Complete First):
├─ AUDIT-001: Release Keystore
├─ AUDIT-002: Version Sync
└─ AUDIT-003: Platform Code
  
Phase 2 (Requires Phase 1):
├─ AUDIT-004: Dimensions
├─ AUDIT-005: Spacing
├─ AUDIT-006: Typography  
├─ AUDIT-007: Borders
└─ AUDIT-008: Responsive

Phase 3 (Optional After Phase 1):
├─ AUDIT-009: Theme System
├─ AUDIT-010: Inline Styles
├─ AUDIT-011: versionCode
└─ AUDIT-012: Bundle Splits
```

---

## 📌 HOW TO USE THIS DOCUMENT

1. **For Developers:** Use AUDIT-XXX identifier to track work
2. **For Project Managers:** Use Severity and Effort columns for planning
3. **For QA:** Use Testing Required section for test cases
4. **For Code Review:** Use Code Review Checklist section

---

**Last Updated:** 2026-12-20  
**Document Version:** 1.0  
**Status:** Ready for Implementation

