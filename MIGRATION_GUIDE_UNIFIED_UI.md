# React Native UI Unification - Quick Migration Guide

This guide helps migrate components from hardcoded values to the unified design system.

## 1. Import Changes

### Before (Old Pattern)
```javascript
import {colors, radius, spacing, typography} from '../../styles/theme';
import { Text } from 'react-native';
```

### After (New Pattern)
```javascript
import { colors, radius, spacing, components, timing, fontScalingConfig } from '../../styles/theme-unified';
import Text from './UnifiedText';
import { scale, scaleClamped, fontScale } from '../../styles/scaling';
```

---

## 2. Component Height/Size Replacement

### Input Heights

| Hardcoded | Replacement | Notes |
|-----------|-------------|-------|
| `height: 55` | `height: components.input.heightLarge` | Standard input height |
| `height: 50` | `height: components.input.heightSmall` | Compact input |
| `height: 44` | `height: components.button.minTouchTarget` | Accessibility minimum |

### Button Heights

| Hardcoded | Replacement |
|-----------|-------------|
| `height: 55` | `height: components.button.heightLarge` |
| `height: 50` | `height: components.button.heightRegular` |
| `height: 44` | `height: components.button.heightSmall` |

### Utility Sizes

| Hardcoded | Replacement | Scaling |
|-----------|-------------|---------|
| `size: 16` (icon) | `size: components.icon.sizeMedium` | Scales with device |
| `size: 24` (icon) | `size: components.icon.sizeLarge` | Scales with device |
| `height: 52` | `height: components.statusBar.height` | Scales with device |

---

## 3. Spacing Replacement

### Padding Values

| Hardcoded | Replacement | Context |
|-----------|-------------|---------|
| `padding: 15` | `padding: spacing.lg` or `padding: components.input.paddingHorizontal` | Standard padding |
| `padding: 20` | `padding: spacing.xl` | Relaxed spacing |
| `padding: 24` | `padding: spacing.xxl` | Large spacing |
| `padding: 8` | `padding: spacing.sm` | Compact spacing |

### Margin Values

| Hardcoded | Replacement |
|-----------|-------------|
| `marginBottom: 20` | `marginBottom: spacing.xl` |
| `marginTop: 20` | `marginTop: spacing.section` |
| `marginVertical: 10` | `marginVertical: spacing.md` |

### Mixed Padding

```javascript
// Before
paddingLeft: renderedIcon ? 45 : 15,
paddingRight: isPassword ? 45 : 15,

// After
paddingLeft: renderedIcon ? (components.input.paddingHorizontal * 2 + components.input.iconSize) : components.input.paddingHorizontal,
paddingRight: isPassword ? (components.input.paddingHorizontal * 2 + components.input.iconSize) : components.input.paddingHorizontal,

// Or use predefined:
const leftPadding = renderedIcon ? scale(45) : spacing.lg;
```

---

## 4. Border Radius Replacement

| Hardcoded | Replacement |
|-----------|-------------|
| `borderRadius: 55` | `borderRadius: radius.pill` |
| `borderRadius: 12` | `borderRadius: radius.lg` |
| `borderRadius: 8` | `borderRadius: radius.md` |
| `borderRadius: 6` | `borderRadius: radius.sm` |

---

## 5. Font Size Replacement

### Typography Tokens

| Hardcoded | Replacement | Use Case |
|-----------|-------------|----------|
| `fontSize: 10` | `fontSize: typography.sizeXxs` | Very small labels |
| `fontSize: 12` | `fontSize: typography.sizeXs` | Small body/captions |
| `fontSize: 14` | `fontSize: typography.sizeMd` | Standard body text |
| `fontSize: 16` | `fontSize: typography.sizeLg` | Large text, labels |
| `fontSize: 18` | `fontSize: typography.sizeXl` | Headers |
| `fontSize: 24` | `fontSize: typography.size2xl` | Main headers |

### Text Styles (Recommended)

Instead of building text manually:

```javascript
// Before
<Text style={{fontSize: 16, fontFamily: 'LufgaMedium', color: '#fff'}}>
  Hello
</Text>

// After
<Text variant="labelLarge" color="textPrimary">
  Hello
</Text>

// Available variants:
// h1, h2, h3                  → Headers
// bodyLarge, bodyRegular, bodySmall  → Body text
// labelLarge, labelRegular, labelSmall → Labels
// buttonLarge, buttonRegular, buttonSmall → Buttons
```

---

## 6. Platform-Specific Code

### Keyboard Events

```javascript
// Before
const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

// After
import { PlatformConfig } from '../../utils/platformConfig';
const { showEvent, hideEvent } = PlatformConfig.getKeyboardEvents();
```

### Date Picker

```javascript
// Before
if (Platform.OS === 'android') {
  DateTimePickerAndroid.open({ ... });
} else {
  setIsPickerVisible(true);
}

// After
import { PlatformConfig } from '../../utils/platformConfig';
if (PlatformConfig.usesNativeDatePicker()) {
  DateTimePickerAndroid.open({ ... });
} else {
  setIsPickerVisible(true);
}
```

### Location Scope (iOS-specific)

```javascript
// Before
const scope = permissions?.ios?.scope || 'none';

// After
import { PlatformConfig } from '../../utils/platformConfig';
const scope = PlatformConfig.getLocationScope(permissions);
```

---

## 7. Text Input Configuration

```javascript
// Before
<TextInput
  keyboardType={type === 'phone-pad' ? 'phone-pad' : 'default'}
  // No font scaling config
/>

// After
import { PlatformConfig, fontScalingConfig } from '../../styles/theme-unified';
<TextInput
  {...PlatformConfig.getTextInputConfig(type)}
  {...fontScalingConfig}
/>
```

---

## 8. Responsive Design Patterns

### Conditional Sizing (Avoid if Possible)

```javascript
// ⚠️ AVOID - creates branching logic
const buttonHeight = isSmallScreen() ? 44 : 55;

// ✅ PREFER - scaling handles it automatically
const buttonHeight = components.button.heightLarge;
// Will be ~44px on 320px screen, ~55px on 390px screen via scaling.js
```

### Using Scaling for Custom Values

```javascript
// For custom dimensions not in theme
import { scale, scaleClamped } from '../../styles/scaling';

// Simple scaling
const myCustomSize = scale(100);  // Scales proportionally

// Scaled with limits (never too big/small)
const myCustomSize = scaleClamped(100, 80, 120);
// Minimum: scale(80)
// Target: scale(100)
// Maximum: scale(120)

// Font sizes (special clamping to avoid extremes)
const myFontSize = fontScale(16);
// Scales but stays readable (clamped between ~13.6px and ~20.8px)
```

---

## 9. StyleSheet Pattern

### Before
```javascript
const styles = StyleSheet.create({
  container: {
    padding: 15,
    marginBottom: 20,
  },
  text: {
    fontSize: 14,
    color: '#fff',
    fontFamily: 'LufgaRegular',
  },
  button: {
    height: 55,
    borderRadius: 55,
    backgroundColor: '#39FF14',
  },
});
```

### After
```javascript
import { colors, spacing, radius, components, fontScalingConfig } from '../../styles/theme-unified';

const styles = StyleSheet.create({
  container: {
    padding: spacing.lg,
    marginBottom: spacing.xl,
  },
  text: {
    fontSize: typography.sizeMd,
    color: colors.textPrimary,
    fontFamily: typography.familyRegular,
    ...fontScalingConfig,
  },
  button: {
    height: components.button.heightLarge,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
  },
});
```

---

## 10. Common Patterns

### Input Field

```javascript
// ✅ Unified Input Pattern
<TextInput
  style={[
    {
      height: components.input.heightLarge,
      paddingHorizontal: components.input.paddingHorizontal,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      color: colors.textPrimary,
      fontSize: typography.sizeMd,
    },
    icon && { paddingLeft: components.input.paddingHorizontal * 2 + components.input.iconSize },
    error && { borderColor: colors.error },
  ]}
  {...fontScalingConfig}
  {...PlatformConfig.getTextInputConfig('email')}
/>
```

### Button

```javascript
// ✅ Unified Button Pattern
<Pressable
  style={[
    {
      height: components.button.heightLarge,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.accent,
    },
    pressed && { backgroundColor: colors.accentPressed },
    disabled && { backgroundColor: colors.accentDisabled, opacity: 0.6 },
  ]}>
  <Text variant="buttonLarge" color="textOnAccent">
    Click Me
  </Text>
</Pressable>
```

### Text

```javascript
// ✅ Always use UnifiedText
<Text variant="bodyLarge" color="textPrimary">
  Regular body text
</Text>

<Text variant="labelRegular" color="textSecondary">
  Form label
</Text>

<Text variant="h2" color="textPrimary">
  Section heading
</Text>
```

---

## 11. Migration Checklist

For each component file:

- [ ] Import from `theme-unified` instead of `theme`
- [ ] Import `Text` from `UnifiedText` instead of `react-native`
- [ ] Replace all hardcoded sizes with token values
- [ ] Replace all Platform.OS checks with `PlatformConfig`
- [ ] Add `fontScalingConfig` to TextInput components
- [ ] Use text variants instead of custom fontSize/fontFamily
- [ ] Test on 320px and 480px devices
- [ ] Verify no visual changes (intentional refactor, same output)

---

## 12. Validation Script

Run this to find remaining hardcoded values:

```bash
# Find hardcoded padding/margin/height
grep -rn "padding.*: *[0-9]" src/components src/Pages | grep -v "theme\|scaling"
grep -rn "margin.*: *[0-9]" src/components src/Pages | grep -v "theme\|spacing"
grep -rn "height.*: *[0-9]" src/components src/Pages | grep -v "theme\|components"

# Find Platform.OS outside platformConfig
grep -rn "Platform\.OS" src/ | grep -v platformConfig.js

# Find bare Text imports
grep -rn "from 'react-native'" src/components src/Pages | grep Text

# Find hardcoded font sizes
grep -rn "fontSize.*: *[0-9]" src/ | grep -v "theme\|typography" | head -20
```

---

## 13. Testing After Migration

```javascript
// Test that scaling works
import { scale } from '../../styles/scaling';
console.log(scale(55));  // Should be ~55 on 390px, ~45 on 320px, ~65 on 480px

// Test that UnifiedText disables scaling
import Text from './UnifiedText';
// <Text>Hello</Text> should stay same size even with OS font size at 150%

// Test platform config
import { PlatformConfig } from '../../utils/platformConfig';
console.log(PlatformConfig.IS_ANDROID);  // true or false
console.log(PlatformConfig.getKeyboardEvents());  // { showEvent, hideEvent }
```

---

## 14. Build & Deploy

After migration:

```bash
# Install dependencies (if any new ones added)
npm install

# Build local APK to verify sizing
eas build --platform android --local

# Or using Gradle directly
cd android && ./gradlew assembleRelease

# Test on real devices of different sizes
# Verify no layout breaks, text readable, buttons touchable

# Deploy to Play Store
eas build --platform android --message "UI Unification"
```

---

**Questions?** Refer to:
- `AUDIT_REPORT_UNIFIED_UI.md` - Full audit with details
- `src/styles/theme-unified.js` - All available tokens
- `src/styles/scaling.js` - Scaling function documentation
- `src/utils/platformConfig.js` - Platform-specific APIs
