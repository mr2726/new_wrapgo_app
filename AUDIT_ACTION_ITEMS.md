# 🎯 ACTION ITEMS: WrapGo Audit Follow-up

Этот документ содержит конкретные action items для каждого члена команды.

---

## 📅 TIMELINE OVERVIEW

```
WEEK 1
├─ Mon: Phase 1.1-1.2 (Android Signing + Версии)
├─ Tue: Phase 1.3 (Platform Adapters)
├─ Wed: Phase 1 Testing + Code Review
└─ Thu: Merge Phase 1

WEEK 2
├─ Fri: Phase 2.1-2.4 (Theme System Creation)
├─ Mon: Phase 2.5-2.7 (Update Components)
├─ Tue-Wed: Phase 2 Testing
└─ Thu: Code Review + Merge Phase 2

WEEK 3
├─ Fri: Phase 3.1-3.5 (Inline Styles, Bundle)
├─ Mon-Tue: Phase 3 Testing
├─ Wed: Final QA
└─ Thu: Release
```

---

## 🔴 PHASE 1: CRITICAL (Mon-Thu Week 1)

### TASK 1.1: Android Release Signing
**Assigned:** DevOps / Android Lead  
**Duration:** 2 hours  
**Priority:** 🔴 CRITICAL

**Checklist:**
- [ ] Generate production keystore using keytool
- [ ] Save keystore in `credentials/wrapgo-release.keystore` (DO NOT COMMIT)
- [ ] Add `gradle.properties` to `.gitignore`
- [ ] Create `gradle.properties` locally with signing credentials
- [ ] Update `android/app/build.gradle`:
  - [ ] Add `release` signingConfig
  - [ ] Update `buildTypes.release` to use release signingConfig
  - [ ] Add proguard configuration
  - [ ] Enable shrinkResources and minify
- [ ] Test build: `gradle assembleRelease`
- [ ] Verify APK is signed with production key (using jarsigner or apksigner)
- [ ] Create commit with message: "fix(android): configure production signing for release builds"

**Code Review Checklist:**
- [ ] No hardcoded passwords in git
- [ ] gradle.properties is in .gitignore
- [ ] keystore file is in .gitignore
- [ ] Release signingConfig properly configured
- [ ] ProGuard rules are present

---

### TASK 1.2: Synchronize Versions
**Assigned:** Android Lead  
**Duration:** 30 minutes  
**Priority:** 🔴 CRITICAL

**Checklist:**
- [ ] Update `android/app/build.gradle`:
  ```gradle
  versionCode 5    // ✅ From app.json
  versionName "1.0.3"  // ✅ Matches app.json
  ```
- [ ] Verify `app.json` has version "1.0.3"
- [ ] Test: `npm run build:android`
- [ ] Create commit: "fix(android): synchronize version with app.json"

**Code Review:**
- [ ] Versions match between app.json and build.gradle
- [ ] versionCode is reasonable (not 1 for release)

---

### TASK 1.3: Abstract Platform-specific Code
**Assigned:** React Native Lead (2 developers ideally)  
**Duration:** 4 hours  
**Priority:** 🔴 CRITICAL

**Sub-tasks:**

#### 1.3.1 Create Platform Adapters Utility
- [ ] Create `src/utils/platformAdapters.js`
  - [ ] DatePickerHandler class with methods for iOS/Android
  - [ ] getKeyboardOffset() function
  - [ ] getPickerConfig() function
  - [ ] getLocationScope() function
- [ ] Create `src/hooks/usePlatformDatePicker.js`
  - [ ] Hook wraps DatePickerHandler logic
  - [ ] Handles iOS state management (showIOSPicker)
  - [ ] Handles Android native calls
- [ ] Add JSDoc comments for all functions
- [ ] Test hook with DateInput component

#### 1.3.2 Update DateInput.jsx
- [ ] Import usePlatformDatePicker hook
- [ ] Remove Platform.OS checks (move to hook)
- [ ] Simplify component logic
- [ ] Keep same visual behavior
- [ ] Add both iOS and Android date pickers to JSX

#### 1.3.3 Update layout.jsx
- [ ] Replace `Platform.OS === 'ios'` checks with theme values
- [ ] Extract keyboard handling to usePlatformDatePicker or similar

#### 1.3.4 Update ServiceDateTimePicker.jsx
- [ ] Use platformAdapters.getPickerConfig()
- [ ] Remove Platform.OS checks
- [ ] Test on both iOS and Android

#### 1.3.5 Update tracking.js
- [ ] Use platformAdapters.getLocationScope()
- [ ] Replace inline Platform.OS check
- [ ] Test location tracking on both platforms

**Testing:**
- [ ] Run on Android emulator - date picker works ✓
- [ ] Run on iOS simulator - date picker works ✓
- [ ] Run on physical Android device - date picker works ✓
- [ ] Run on physical iOS device - date picker works ✓

**Code Review:**
- [ ] All Platform.OS checks moved to utils
- [ ] Hooks are properly memoized (useCallback)
- [ ] No regression in functionality
- [ ] All TODOs/debugs removed

---

## 🟠 PHASE 2: SERIOUS (Fri Week 1 - Thu Week 2)

### TASK 2.1-2.4: Create Theme System
**Assigned:** UI/Design Lead (1 developer)  
**Duration:** 4 hours  
**Priority:** 🟠 SERIOUS

**Files to Create:**
- [ ] `src/theme/dimensions.js` - component heights, icon sizes
- [ ] `src/theme/spacing.js` - 8px scale (xs, sm, md, lg, xl, xxl, xxxl)
- [ ] `src/theme/typography.js` - font sizes, weights, line heights
- [ ] `src/theme/colors.js` - color palette
- [ ] `src/theme/borders.js` - border radius scale
- [ ] `src/theme/index.js` - export all themes

**Checklist per file:**
- [ ] Values follow Material Design guidelines
- [ ] JSDoc comments for each export
- [ ] Consistent naming convention
- [ ] Values tested for readability on all screen sizes
- [ ] Exported from index.js

**Code Review:**
- [ ] All values are semantic and meaningful
- [ ] No duplicated values
- [ ] Proper export/import structure
- [ ] JSDoc present

---

### TASK 2.5: Create Responsive Utils
**Assigned:** React Native Lead  
**Duration:** 1.5 hours  
**Priority:** 🟠 SERIOUS

**Checklist:**
- [ ] Create `src/utils/responsive.js`
  - [ ] useResponsive hook
  - [ ] getResponsiveSize function
  - [ ] Breakpoints: <400, <600, <900
- [ ] Add TypeScript types (if using TS)
- [ ] Add JSDoc comments
- [ ] Test on multiple screen sizes
- [ ] Add to exports from utils/index.js

**Testing:**
- [ ] Small phone (375px): isSmallPhone = true ✓
- [ ] Regular phone (414px): isPhone = true ✓
- [ ] Tablet (768px): isTablet = true ✓
- [ ] Large tablet (1024px): isLargeTablet = true ✓

---

### TASK 2.6-2.8: Update Components to Use Theme
**Assigned:** 3-4 UI Developers (Parallel Work)  
**Duration:** 10 hours total (~2.5 hours per developer)  
**Priority:** 🟠 SERIOUS

**Component Groups:**

**GROUP A: Input Components** (Developer 1)
- [ ] `src/components/ui/inputs.jsx`
  - Replace hardcoded heights with DIMENSIONS.input.*
  - Replace hardcoded padding with SPACING tokens
  - Replace hardcoded fontSize with TYPOGRAPHY tokens
- [ ] `src/components/ui/DateInput.jsx`
  - Apply same replacements
- [ ] `src/components/ui/infoInputs.jsx`
  - Apply same replacements
- [ ] Test: All inputs look good on Android and iOS

**GROUP B: Button Components** (Developer 2)
- [ ] `src/components/ui/buttons.jsx`
  - Replace hardcoded heights (55, 50) with DIMENSIONS.button.*
  - Replace hardcoded padding with SPACING
  - Replace hardcoded fontSize with TYPOGRAPHY
  - Replace hardcoded borderRadius with BORDER_RADIUS
- [ ] Test: Buttons properly sized on all devices

**GROUP C: Layout Components** (Developer 3)
- [ ] `src/components/ui/layout.jsx`
  - Replace hardcoded dimensions
  - Apply spacing tokens
  - Add responsive utilities for different screen sizes
- [ ] Test: Layout adapts to screen size

**GROUP D: Other UI** (Developer 4)
- [ ] `src/components/ui/Chart.jsx`
- [ ] `src/components/ui/ContractItem.jsx`
- [ ] `src/components/ui/BottomSheet.jsx`
- [ ] etc.

**Standard Conversion Template:**
```javascript
// BEFORE (❌)
const styles = {
  container: {
    height: 50,
    padding: 15,
    marginBottom: 20,
    borderRadius: 8,
    fontSize: 16,
  },
};

// AFTER (✅)
import { StyleSheet } from 'react-native';
import { DIMENSIONS, SPACING, TYPOGRAPHY, BORDER_RADIUS } from '../../../theme';

const styles = StyleSheet.create({
  container: {
    height: DIMENSIONS.input.default,
    padding: SPACING.lg,
    marginBottom: SPACING.xl,
    borderRadius: BORDER_RADIUS.sm,
  },
  text: TYPOGRAPHY.bodyMedium,
});
```

**Testing per Component:**
- [ ] Component renders without errors
- [ ] Visual appearance matches design
- [ ] Responsive on small phone, regular phone, tablet
- [ ] Touch targets are at least 48dp

**Code Review Criteria:**
- [ ] All hardcoded values replaced
- [ ] Proper use of THEME tokens
- [ ] StyleSheet.create used (no inline styles)
- [ ] No regression in visual appearance

---

### TASK 2.9: Update All Screens
**Assigned:** Screen/Page Developer (or same as component group)  
**Duration:** 5 hours  
**Priority:** 🟠 SERIOUS

**Files to Update:**
- [ ] `src/Pages/Home.js` - margin 20 → SPACING.xl
- [ ] `src/Pages/Profile.js` - padding 15 → SPACING.lg
- [ ] `src/Pages/SignupAndSignin.js` - hardcoded values
- [ ] All other screen files

**Standard Update:**
```javascript
// Replace inline:
// margin: 20 → SPACING.xl
// padding: 15 → SPACING.lg
// fontSize: 14 → TYPOGRAPHY.bodySmall
// fontSize: 16 → TYPOGRAPHY.body
// fontSize: 18 → TYPOGRAPHY.titleMedium
```

**Testing:**
- [ ] All screens render correctly
- [ ] Spacing is consistent
- [ ] Fonts are readable

---

## 🟡 PHASE 3: IMPORTANT (Fri Week 2 - Thu Week 3)

### TASK 3.1: Convert Inline Styles to StyleSheet
**Assigned:** 2-3 Developers (Parallel)  
**Duration:** 8 hours  
**Priority:** 🟡 IMPORTANT

**Process:**
1. Find all files with inline styles: `grep -r "style={{" src/`
2. Create StyleSheet.create block at component end
3. Replace inline styles with named styles
4. Test component functionality

**Example:**
```javascript
// BEFORE
<View style={{ flex: 1, padding: 15 }}>
  <Text style={{ fontSize: 16 }}>Hello</Text>
</View>

// AFTER
const styles = StyleSheet.create({
  container: { flex: 1, padding: SPACING.lg },
  text: TYPOGRAPHY.bodyMedium,
});

<View style={styles.container}>
  <Text style={styles.text}>Hello</Text>
</View>
```

**Files Priority Order:**
1. High-usage components (buttons, inputs)
2. Screen files
3. Card/container components
4. Other UI components

---

### TASK 3.2: Bundle Optimization
**Assigned:** Android Lead  
**Duration:** 2 hours  
**Priority:** 🟡 IMPORTANT

**Checklist:**
- [ ] Add bundle configuration to `android/app/build.gradle`
  ```gradle
  bundle {
    abi { enableSplit = true }
    density { enableSplit = true }
    language { enableSplit = true }
  }
  ```
- [ ] Add minification and resource shrinking
- [ ] Test: `gradlew bundleRelease`
- [ ] Verify bundle size is reasonable
- [ ] Create commit: "optimization(android): enable bundle splits and minification"

**Verification:**
- [ ] Bundle builds without errors
- [ ] Bundle size is smaller than monolithic APK
- [ ] App runs correctly after split

---

### TASK 3.3: Final QA & Testing
**Assigned:** QA Lead + 1 Developer  
**Duration:** 4 hours  
**Priority:** 🟡 IMPORTANT

**Functional Testing:**
- [ ] Android device (actual phone/tablet)
  - [ ] All screens render correctly
  - [ ] All buttons are clickable (48dp minimum)
  - [ ] All inputs work (date picker, text input, etc)
  - [ ] Navigation works
  - [ ] Location tracking works (tracking.js changes)
- [ ] iOS device
  - [ ] Same as Android
  - [ ] Date picker works with iOS UI
- [ ] Tablet (if available)
  - [ ] Layout adapts properly
  - [ ] No broken layouts

**Visual Testing:**
- [ ] Small phone (< 400px): proper spacing, readable text
- [ ] Regular phone (400-600px): intended design
- [ ] Tablet (> 600px): proper responsive layout

**Code Quality:**
- [ ] No console errors/warnings
- [ ] No unused imports
- [ ] All TODOs resolved
- [ ] No debug code left

---

## 🔄 Code Review Process

### For Each Phase:
1. **Developer:** Create feature branch
   ```bash
   git checkout -b feature/audit-phase-{1,2,3}
   git push -u origin feature/audit-phase-{1,2,3}
   ```

2. **Developer:** Create commits with clear messages
   ```bash
   git commit -m "fix(android): configure production signing"
   git commit -m "refactor(platform): abstract ios/android date picker logic"
   git commit -m "refactor(theme): add centralized dimension tokens"
   ```

3. **Code Reviewer:** Review changes
   - [ ] Functionality preserved
   - [ ] No regressions
   - [ ] Code quality maintained
   - [ ] Documentation updated if needed

4. **Merge:** After approval
   ```bash
   git checkout main
   git pull origin main
   git merge --no-ff feature/audit-phase-{1,2,3}
   git push origin main
   ```

---

## 📊 Daily Standup Template

```
STANDUP: [DATE]

PHASE 1 (Mon-Thu):
- Task 1.1 (Signing): [In Progress/Done/Blocked]
- Task 1.2 (Versions): [In Progress/Done/Blocked]
- Task 1.3 (Platform): [In Progress/Done/Blocked]
- Blockers: [None/List]

PHASE 2 (Fri-Thu):
- Task 2.1-2.4 (Theme): [% complete]
- Task 2.5 (Responsive): [% complete]
- Task 2.6-2.8 (Components): [% complete]
- Blockers: [None/List]

PHASE 3 (Fri-Thu):
- Task 3.1 (Inline Styles): [% complete]
- Task 3.2 (Bundle): [% complete]
- Task 3.3 (QA): [% complete]
- Blockers: [None/List]
```

---

## 🚨 Risk & Mitigation

### Risk 1: Breaking Changes During Component Update
**Mitigation:**
- Create separate branch for each component group
- Test frequently during development
- Have backup of original code
- Run automated tests after changes

### Risk 2: Performance Regression
**Mitigation:**
- Monitor bundle size before/after
- Profile app performance
- Compare on actual devices
- Use React DevTools Profiler

### Risk 3: Version Mismatch
**Mitigation:**
- Document version changes
- Double-check before each release
- Use CI/CD to validate versions
- Tag releases in git

---

## ✅ Sign-off Checklist

Before merging each phase:

**Phase 1:**
- [ ] All Android signing issues fixed
- [ ] Versions synchronized
- [ ] Platform-specific code abstracted
- [ ] Builds successfully for release
- [ ] Code review approved
- [ ] No new bugs reported

**Phase 2:**
- [ ] All theme files created
- [ ] All components updated
- [ ] All screens updated
- [ ] Responsive design works
- [ ] Code review approved
- [ ] Visual QA passed
- [ ] No performance regression

**Phase 3:**
- [ ] Inline styles replaced
- [ ] Bundle optimization enabled
- [ ] Final QA passed
- [ ] Code review approved
- [ ] Release notes updated
- [ ] Ready for deployment

---

## 📞 Escalation Path

If blocked:
1. **Tech Lead:** Current task owner
2. **React Native Lead:** Platform/architecture issues
3. **Android Lead:** Android-specific issues
4. **QA Lead:** Test/validation issues
5. **Project Manager:** Timeline/priority issues

---

## 📚 Reference Documents

- AUDIT_REPORT_2026.md - Full audit findings
- AUDIT_IMPLEMENTATION_GUIDE.md - Code examples
- Material Design Guidelines - https://material.io/
- React Native Docs - https://reactnative.dev/
- Expo Docs - https://docs.expo.dev/

