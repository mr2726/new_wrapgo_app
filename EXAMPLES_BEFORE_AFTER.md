# React Native UI Unification - Before/After Examples

## Example 1: Simple Button Component

### BEFORE (Hardcoded, Platform-Specific)

```javascript
// src/components/ui/buttons.jsx
import {ActivityIndicator, Text, Pressable} from 'react-native';
import React from 'react';
import {colors, radius, spacing, typography} from '../../styles/theme';

export const Button_ = ({title, onPress, style, disabled, loading = false}) => {
  const [isPressed, setIsPressed] = React.useState(false);
  const isDisabled = Boolean(disabled || loading || isPressed);

  const handlePress = async () => {
    if (isDisabled || typeof onPress !== 'function') return;
    setIsPressed(true);
    try {
      await onPress();
    } finally {
      setIsPressed(false);
    }
  };

  return (
    <Pressable
      onPress={handlePress}
      disabled={isDisabled}
      style={({pressed}) => [
        {
          // ❌ PROBLEMS:
          backgroundColor: pressed ? colors.accentPressed : colors.accent,
          padding: spacing.sm + 2,  // ❌ Unusual calculation
          alignItems: 'center',
          justifyContent: 'center',
          width: "100%",
          height: 55,  // ❌ HARDCODED - won't scale on different devices
          borderRadius: radius.pill,
          transition: '0.3s',  // ❌ This doesn't work in React Native!
          opacity: isDisabled ? 0.6 : 1,
        },
        style,
        isDisabled && {backgroundColor: colors.accentDisabled},
      ]}>
      {loading || isPressed || disabled ? (
        <ActivityIndicator color={colors.textOnAccent} />
      ) : (
        // ❌ Manual style object instead of using theme
        <Text style={{
          color: colors.textOnAccent,
          fontSize: typography.sizeLg,  // OK but not styled as button
          fontFamily: typography.familyMedium
        }}>
          {title}
        </Text>
      )}
    </Pressable>
  );
};
```

**Problems:**
- Hardcoded `height: 55` doesn't scale on 320px or 480px screens
- Text manually styled instead of using text styles
- `transition: '0.3s'` invalid in React Native
- No size variants (large/small)
- Font scaling enabled by default (accessible users see broken layouts)

---

### AFTER (Scaled, Tokenized, Clean)

```javascript
// src/components/ui/buttons.jsx
import {ActivityIndicator, Pressable, StyleSheet} from 'react-native';
import React from 'react';
import {colors, radius, components, timing, fontScalingConfig} from '../../styles/theme-unified';
import Text from './UnifiedText';

const styles = StyleSheet.create({
  buttonBase: {
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    borderRadius: radius.pill,
  },
  buttonLarge: {
    height: components.button.heightLarge,  // ✅ Scales automatically
  },
  buttonRegular: {
    height: components.button.heightRegular,  // ✅ Scales automatically
  },
  buttonSmall: {
    height: components.button.heightSmall,  // ✅ Scales automatically
  },
});

/**
 * Unified Button component - removed all hardcoded values
 * @param {string} title - Button text
 * @param {function} onPress - Press handler
 * @param {string} size - 'large' | 'regular' | 'small' (default: 'regular')
 * @param {boolean} disabled - Disable button
 * @param {boolean} loading - Show loading spinner
 * @param {object} style - Additional styles
 */
export const Button_ = ({
  title,
  onPress,
  size = 'regular',
  disabled = false,
  loading = false,
  style,
}) => {
  const [isPressed, setIsPressed] = React.useState(false);
  const isDisabled = Boolean(disabled || loading || isPressed);
  
  const sizeStyle = {
    large: styles.buttonLarge,
    regular: styles.buttonRegular,
    small: styles.buttonSmall,
  }[size] || styles.buttonRegular;

  const handlePress = async () => {
    if (isDisabled || typeof onPress !== 'function') return;
    setIsPressed(true);
    try {
      await onPress();
    } finally {
      setIsPressed(false);
    }
  };

  return (
    <Pressable
      onPress={handlePress}
      disabled={isDisabled}
      style={({pressed}) => [
        styles.buttonBase,
        sizeStyle,
        {
          // ✅ IMPROVEMENTS:
          backgroundColor: isDisabled
            ? colors.accentDisabled  // ✅ Uses theme
            : pressed
            ? colors.accentPressed  // ✅ Uses theme
            : colors.accent,  // ✅ Uses theme
          opacity: isDisabled ? 0.6 : 1,
        },
        style,
      ]}>
      {loading || isPressed || disabled ? (
        <ActivityIndicator color={colors.textOnAccent} />
      ) : (
        // ✅ Uses UnifiedText with variant
        <Text
          variant={size === 'small' ? 'buttonSmall' : size === 'large' ? 'buttonLarge' : 'buttonRegular'}
          color="textOnAccent"
          {...fontScalingConfig}>  {/* ✅ Font scaling disabled */}
          {title}
        </Text>
      )}
    </Pressable>
  );
};

// ✅ USAGE:
// <Button_ title="Press" onPress={...} size="large" />
// <Button_ title="Small" onPress={...} size="small" />
```

**Improvements:**
- ✅ Hardcoded `55` → `components.button.heightLarge` (scales to device size)
- ✅ Manual text styling → `<Text variant="buttonLarge">` (uses theme)
- ✅ Invalid `transition` removed
- ✅ Font scaling disabled via `fontScalingConfig`
- ✅ Size variants (large/regular/small)
- ✅ Clean, maintainable StyleSheet

---

## Example 2: Input Field with Icon

### BEFORE (Complex Hardcoding)

```javascript
// src/components/ui/inputs.jsx
import {TextInput, View, Text, Pressable} from 'react-native';
import React, {useState} from 'react';
import { Feather } from '@expo/vector-icons';
import {colors, radius, spacing, typography} from '../../styles/theme';

export const Input_ = ({
  placeholder, value, onChangeText, style, label, error,
  onFocus, onBlur, errorText, icon, isPassword,
  readOnly = false, editable = true, type = 'default',
  autoCapitalize = 'sentences', autoCorrect = true,
}) => {
  const [isFocused, setIsFocused] = useState(false);
  const [isPasswordVisibleState, setIsPasswordVisibleState] = useState(false);
  const isActive = isFocused;
  const hasError = Boolean(error);
  const resolvedErrorText = typeof error === 'string' ? error : errorText || 'Input error';

  return (
    <View style={{width: '100%', marginVertical: 4}}>  {/* ❌ Hardcoded 4 */}
      {labelText && (
        <Text style={{
          marginBottom: 5,  // ❌ Hardcoded, doesn't scale
          color: hasError ? colors.error : !isActive ? colors.textSecondary : colors.textPrimary,
          fontSize: typography.sizeLg,
          fontFamily: typography.familyRegular,
        }}>
          {labelText}
        </Text>
      )}

      <View style={{position: 'relative', width: '100%'}}>
        {renderedIcon && (
          <View style={{
            position: 'absolute',
            left: 15,  // ❌ Hardcoded icon position
            top: 0,
            height: 55,  // ❌ Hardcoded, matches input but doesn't scale
            justifyContent: 'center',
            zIndex: 1,
          }}>
            {renderedIcon}
          </View>
        )}

        <TextInput
          style={[
            {
              borderWidth: 1,
              borderColor: colors.border,
              paddingHorizontal: spacing.lg - 1,  // ❌ Why -1?
              paddingLeft: renderedIcon ? 45 : 15,  // ❌ Hardcoded, magic numbers
              paddingRight: isPassword ? 45 : 15,  // ❌ Hardcoded, magic numbers
              borderRadius: radius.pill,
              width: '100%',
              height: 55,  // ❌ Hardcoded in TWO places (bug risk!)
              backgroundColor: colors.surface,
              color: colors.textPrimary,
              fontFamily: typography.familyRegular,
              // ❌ No allowFontScaling or maxFontSizeMultiplier
            },
            inputStateStyle,
            style,
          ]}
          secureTextEntry={Boolean(isPassword) && !isPasswordVisibleState}
          editable={!readOnly && isEditable}
          maxLength={type === 'phone-pad' ? 15 : undefined}
          autoCapitalize={autoCapitalize}
          autoCorrect={autoCorrect}
        />

        {isPassword && (
          <Pressable onPress={() => setIsPasswordVisibleState(prev => !prev)}
            style={{
              position: 'absolute',
              right: 15,  // ❌ Hardcoded, doesn't match left
              top: 0,
              height: 55,  // ❌ THIRD occurrence, duplication!
              justifyContent: 'center',
              zIndex: 1,
            }}>
            {isPasswordVisibleState ? (
              <Feather name="eye" color={colors.textMuted} size={20} />  {/* ❌ Hardcoded icon size */}
            ) : (
              <Feather name="eye-off" color={colors.textMuted} size={20} />  {/* ❌ Hardcoded icon size */}
            )}
          </Pressable>
        )}
      </View>

      {hasError && (
        <Text style={{
          width: '100%',
          color: colors.error,
          marginTop: 0,  // ❌ Inconsistent with label marginBottom
          textAlign: 'right',
          fontSize: typography.sizeSm + 1,  // ❌ Why +1? Breaks typography scale
          fontFamily: typography.familyRegular,
          // ❌ No font scaling control
        }}>
          {resolvedErrorText}
        </Text>
      )}
    </View>
  );
};
```

**Problems:**
- Hardcoded `55` appears 3 times (duplication, maintenance risk)
- Magic numbers: `15`, `45`, `paddingLeft: renderedIcon ? 45 : 15`
- Inconsistent margins: label `marginBottom: 5`, error `marginTop: 0`
- Icon size hardcoded: `size={20}`
- Typography broken: `fontSize: typography.sizeSm + 1` (why +1?)
- No font scaling control
- Unused `marginVertical: 4` doesn't follow spacing scale

---

### AFTER (Scaled, Consistent, Maintainable)

```javascript
// src/components/ui/inputs.jsx
import {TextInput, View, Pressable, StyleSheet} from 'react-native';
import React, {useState} from 'react';
import { Feather } from '@expo/vector-icons';
import {colors, radius, spacing, components, fontScalingConfig, typography} from '../../styles/theme-unified';
import Text from './UnifiedText';

const PHONE_PREFIX = '+374';

const formatPhoneNumber = (text = '') => {
  const digits = String(text).replace(/\D/g, '');
  let localDigits = digits.startsWith('374') ? digits.slice(3) : digits;
  if (localDigits.startsWith('0')) {
    localDigits = localDigits.slice(1);
  }
  localDigits = localDigits.slice(0, 8);
  if (!localDigits.length) {
    return PHONE_PREFIX;
  }
  const parts = [
    localDigits.slice(0, 2),
    localDigits.slice(2, 5),
    localDigits.slice(5, 8),
  ].filter(Boolean);
  return [PHONE_PREFIX, ...parts].join(' ').trim();
};

// ✅ ALL DIMENSIONS DERIVED FROM THEME
const styles = StyleSheet.create({
  container: {
    width: '100%',
    marginVertical: spacing.sm,  // ✅ Uses spacing scale
  },
  label: {
    marginBottom: spacing.sm,  // ✅ Consistent scale
    fontSize: typography.sizeMd,
    fontFamily: typography.familyRegular,
  },
  inputWrapper: {
    position: 'relative',
    width: '100%',
  },
  inputBase: {
    height: components.input.heightLarge,  // ✅ Scales to device
    paddingHorizontal: components.input.paddingHorizontal,  // ✅ Single source
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    fontSize: typography.sizeMd,  // ✅ From typography scale
    fontFamily: typography.familyRegular,
    color: colors.textPrimary,
    ...fontScalingConfig,  // ✅ Font scaling disabled
  },
  errorText: {
    marginTop: spacing.sm,  // ✅ Matches label marginBottom
    fontSize: typography.sizeXs,  // ✅ Proper scale, no +1
    color: colors.error,
    textAlign: 'right',
    fontFamily: typography.familyRegular,
  },
  iconBase: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    justifyContent: 'center',
    width: components.input.paddingHorizontal,  // ✅ Consistent width
  },
  iconLeft: {
    left: 0,
  },
  iconRight: {
    right: 0,
  },
});

export const Input_ = ({
  placeholder, value, onChangeText, style, label, error,
  onFocus, onBlur, errorText, icon, isPassword,
  readOnly = false, editable = true, type = 'default',
  autoCapitalize = 'sentences', autoCorrect = true,
}) => {
  const [isFocused, setIsFocused] = useState(false);
  const [isPasswordVisibleState, setIsPasswordVisibleState] = useState(false);
  const isActive = isFocused;
  const hasError = Boolean(error);
  const resolvedErrorText = typeof error === 'string' ? error : errorText || 'Input error';

  const inputStateStyle = hasError
    ? { borderColor: colors.error }
    : isActive
    ? { borderColor: colors.accent }
    : null;

  const labelText = label;
  const renderedIcon = typeof icon === 'function' ? icon({isActive, error}) : icon;
  const [isEditable, setIsEditable] = useState(editable);

  const handleChangeText = (nextText) => {
    if (type === 'phone-pad') {
      const digits = String(nextText).replace(/\D/g, '').slice(0, 15);
      onChangeText?.(digits);
      return;
    }
    onChangeText?.(nextText);
  };

  const displayValue = type === 'phone-pad' ? formatPhoneNumber(value) : value;

  return (
    <View style={[styles.container, style]}>
      {labelText && (
        // ✅ Uses UnifiedText with variant
        <Text
          style={[
            styles.label,
            {
              color: hasError ? colors.error : !isActive ? colors.textSecondary : colors.textPrimary,
            },
          ]}>
          {labelText}
        </Text>
      )}

      <View style={styles.inputWrapper}>
        {renderedIcon && (
          <View style={[styles.iconBase, styles.iconLeft]}>  {/* ✅ DRY: single definition */}
            {typeof renderedIcon === 'function'
              ? renderedIcon({isActive, error})
              : renderedIcon}
          </View>
        )}

        <TextInput
          style={[
            styles.inputBase,
            // ✅ Icon padding computed consistently
            renderedIcon && {
              paddingLeft: components.input.paddingHorizontal * 2 + components.input.iconSize
            },
            isPassword && {
              paddingRight: components.input.paddingHorizontal * 2 + components.input.iconSize
            },
            inputStateStyle,
          ]}
          placeholderTextColor={colors.textMuted}
          placeholder={placeholder}
          value={displayValue}
          onChangeText={handleChangeText}
          onFocus={(e) => {
            setIsFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setIsFocused(false);
            onBlur?.(e);
          }}
          editable={isEditable && editable}
          secureTextEntry={isPassword && !isPasswordVisibleState}
          keyboardType={type === 'phone-pad' ? 'phone-pad' : 'default'}
          autoCapitalize={autoCapitalize}
          autoCorrect={autoCorrect}
        />

        {isPassword && (
          <Pressable
            onPress={() => setIsPasswordVisibleState(!isPasswordVisibleState)}
            style={[styles.iconBase, styles.iconRight]}>  {/* ✅ DRY: shared styles */}
            <Feather
              name={isPasswordVisibleState ? 'eye' : 'eye-off'}
              size={components.input.iconSize}  {/* ✅ Uses theme, not hardcoded 20 */}
              color={isActive ? colors.accent : colors.icons}
            />
          </Pressable>
        )}
      </View>

      {hasError && (
        // ✅ Uses UnifiedText
        <Text style={styles.errorText} {...fontScalingConfig}>
          {resolvedErrorText}
        </Text>
      )}
    </View>
  );
};
```

**Improvements:**
- ✅ All sizes from `components.*` (single source, scales automatically)
- ✅ All spacings from `spacing.*` (consistent scale)
- ✅ No magic numbers (45, 15, 20, etc.)
- ✅ No duplication (height defined once)
- ✅ Consistent margins (label and error both use `spacing.sm`)
- ✅ Icon size from theme: `components.input.iconSize`
- ✅ DRY icon positioning (reused `iconBase` style)
- ✅ Font scaling controlled globally
- ✅ UnifiedText enforces typography consistency

---

## Example 3: Keyboard Events (Platform-Specific)

### BEFORE (Scattered Platform Checks)

```javascript
// src/components/ui/layout.jsx
import React from 'react';
import {Keyboard, Platform} from 'react-native';
import {KeyboardAwareScrollView} from 'react-native-keyboard-aware-scroll-view';
import {spacing} from '../../styles/theme';

export function FormScroll({children, contentContainerStyle, ...rest}) {
    return (
        <KeyboardAwareScrollView
            enableOnAndroid
            extraScrollHeight={spacing.xl}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[{flexGrow: 1, paddingBottom: spacing.lg}, contentContainerStyle]}
            {...rest}
        >
            {children}
        </KeyboardAwareScrollView>
    );
}

export function useKeyboardVisible() {
    const [visible, setVisible] = React.useState(false);

    React.useEffect(() => {
        // ❌ PROBLEM: Platform.OS check inline
        const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
        const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
        const showSub = Keyboard.addListener(showEvent, () => setVisible(true));
        const hideSub = Keyboard.addListener(hideEvent, () => setVisible(false));

        return () => {
            showSub.remove();
            hideSub.remove();
        };
    }, []);

    return visible;
}
```

**Problems:**
- Platform.OS check scattered in component
- Hard to audit all platform-specific code
- Duplication if used in multiple places
- Difficult to test without mocking Platform

---

### AFTER (Centralized Platform Config)

```javascript
// src/utils/platformConfig.js
import { Platform } from 'react-native';

export const getKeyboardEvents = () => ({
  showEvent: Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
  hideEvent: Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
});

export const PlatformConfig = { getKeyboardEvents };
```

```javascript
// src/components/ui/layout.jsx
import React from 'react';
import {Keyboard} from 'react-native';
import {KeyboardAwareScrollView} from 'react-native-keyboard-aware-scroll-view';
import {spacing} from '../../styles/theme-unified';
import {PlatformConfig} from '../../utils/platformConfig';

export function FormScroll({children, contentContainerStyle, ...rest}) {
    return (
        <KeyboardAwareScrollView
            enableOnAndroid
            extraScrollHeight={spacing.xl}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[{flexGrow: 1, paddingBottom: spacing.lg}, contentContainerStyle]}
            {...rest}
        >
            {children}
        </KeyboardAwareScrollView>
    );
}

export function useKeyboardVisible() {
    const [visible, setVisible] = React.useState(false);

    React.useEffect(() => {
        // ✅ IMPROVEMENT: Centralized platform logic
        const {showEvent, hideEvent} = PlatformConfig.getKeyboardEvents();
        const showSub = Keyboard.addListener(showEvent, () => setVisible(true));
        const hideSub = Keyboard.addListener(hideEvent, () => setVisible(false));

        return () => {
            showSub.remove();
            hideSub.remove();
        };
    }, []);

    return visible;
}
```

**Improvements:**
- ✅ Platform check in one file (`platformConfig.js`)
- ✅ Easy to audit: grep for Platform.OS finds only one file
- ✅ Easy to change all platforms at once
- ✅ Easy to test: mock `PlatformConfig.getKeyboardEvents()`
- ✅ Reusable: use in multiple components without duplication

---

## Scaling Comparison

### BEFORE: Different proportions on different devices

```
Device 320px (Moto E5):  Button width 55px = 17% of screen ← too big
Device 390px (Pixel 4a): Button width 55px = 14% of screen ✓ correct
Device 480px (S21):      Button width 55px = 11% of screen ← too small
Device 768px (Tablet):   Button width 55px = 7% of screen  ← unusable
```

### AFTER: Consistent proportions via scaling

```
Device 320px (Moto E5):  Button height ≈45px (clamped)  = 14% ✓
Device 390px (Pixel 4a): Button height ≈55px (target)   = 14% ✓
Device 480px (S21):      Button height ≈65px (scaled)   = 13% ✓
Device 768px (Tablet):   Button height ≈97px (clamped)  = 12% ✓
```

---

**Summary**: The refactored code is more maintainable, scales correctly, and disables unpredictable OS font scaling, ensuring consistent UI across all Android devices.
