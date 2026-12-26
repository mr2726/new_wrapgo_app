/**
 * Platform abstraction layer - minimize platform-specific code throughout the app.
 * This centralizes all Platform.OS checks and provides clean APIs for platform differences.
 * 
 * Goal: Make platform checks explicit and testable in one place,
 * allowing UI/logic to remain platform-agnostic where possible.
 */

import { Platform, UIManager } from 'react-native';

// ==================== PLATFORM DETECTION ====================
export const IS_ANDROID = Platform.OS === 'android';
export const IS_IOS = Platform.OS === 'ios';
export const IS_WEB = Platform.OS === 'web';

// ==================== KEYBOARD EVENTS ====================
/**
 * Get correct keyboard event names for the current platform.
 * Usage: const { showEvent, hideEvent } = getKeyboardEvents();
 */
export const getKeyboardEvents = () => ({
  showEvent: IS_IOS ? 'keyboardWillShow' : 'keyboardDidShow',
  hideEvent: IS_IOS ? 'keyboardWillHide' : 'keyboardDidHide',
});

// ==================== DATE/TIME PICKER ====================
/**
 * Determine if we should use native date picker on this platform.
 * On Android: use DateTimePickerAndroid directly with native modal
 * On iOS: use custom modal with DateTimePicker component
 */
export const usesNativeDatePicker = () => IS_ANDROID;

/**
 * Get the date picker display mode for this platform.
 * Some platforms have specific display mode requirements.
 */
export const getDatePickerDisplayMode = () => {
  if (IS_IOS) return 'spinner';  // iOS prefers spinner
  if (IS_ANDROID) return 'calendar'; // Android prefers calendar
  return 'default';
};

// ==================== LOCATION PERMISSIONS ====================
/**
 * iOS-specific location scope property name.
 * iOS has 'scope' property in permissions, Android doesn't.
 */
export const getLocationScope = (permissions) => {
  return permissions?.ios?.scope || 'none';
};

/**
 * Check if we should request background location on this platform.
 * Both iOS and Android support it, but with different names.
 */
export const supportsBackgroundLocation = () => true; // Both platforms support it

// ==================== UI ADJUSTMENTS ====================
/**
 * Get safe area config for this platform.
 * Different platforms have different system UI layouts.
 */
export const getSafeAreaConfig = () => ({
  // Both iOS and Android supported by react-native-safe-area-context
  // No special config needed
});

// ==================== NATIVE MODULE FEATURES ====================
/**
 * Check if UIManager has specific capabilities (Android-specific in RN).
 * On iOS this won't exist, but we handle it gracefully.
 */
export const setDefaultProps = (component, props) => {
  if (IS_ANDROID && UIManager.setLayoutAnimationEnabledExperimental) {
    UIManager.setLayoutAnimationEnabledExperimental(true);
  }
};

// ==================== BACK BUTTON HANDLING ====================
/**
 * Android has hardware back button, iOS doesn't.
 * This tells us if we need back button handling.
 */
export const hasHardwareBackButton = () => IS_ANDROID;

// ==================== STATUS BAR ====================
/**
 * Get StatusBar height for padding calculations.
 * Note: Use react-native-safe-area-context for actual safe area insets
 * This is just a fallback for platform-specific behavior.
 */
export const getStatusBarHeight = () => {
  if (IS_ANDROID) return 0; // Android content goes under status bar (we use edge-to-edge)
  return 0; // iOS also uses safe area context
};

// ==================== GESTURE HANDLING ====================
/**
 * Gesture responder configuration - different platforms prefer different touch handling.
 * Android responders work better with stricter settings.
 */
export const getGestureConfig = () => ({
  moveSlop: IS_ANDROID ? 10 : 10,
  delayLongPress: IS_ANDROID ? 500 : 500,
  delayPressIn: IS_ANDROID ? 130 : 130,
  delayPressOut: IS_ANDROID ? 130 : 130,
});

// ==================== TEXT INPUT ====================
/**
 * Text input configuration per platform.
 * Different platforms have different keyboard behaviors.
 */
export const getTextInputConfig = (type = 'default') => {
  const baseConfig = {
    allowFontScaling: false, // Unified: prevent OS font scaling
    maxFontSizeMultiplier: 1.0, // Unified: no scaling multiplier
  };
  
  // Platform-specific keyboards
  if (type === 'phone') {
    return {
      ...baseConfig,
      keyboardType: 'phone-pad',
      textContentType: IS_IOS ? 'telephoneNumber' : 'phone',
    };
  }
  
  if (type === 'email') {
    return {
      ...baseConfig,
      keyboardType: 'email-address',
      textContentType: IS_IOS ? 'emailAddress' : 'email',
      autoCapitalize: 'none',
    };
  }
  
  return baseConfig;
};

// ==================== IMAGE PICKER ====================
/**
 * Image picker options per platform.
 * Different platforms have different camera/library permissions.
 */
export const getImagePickerOptions = () => ({
  mediaType: 'photo',
  allowsEditing: true,
  aspect: [4, 3],
  quality: 0.8, // Both platforms handle this
});

// ==================== PERFORMANCE OPTIMIZATIONS ====================
/**
 * Android often needs more aggressive optimization.
 * But we apply best practices uniformly.
 */
export const getPerformanceConfig = () => ({
  // Both platforms benefit from these
  updateViewConfig: true,
  enableFlexGapSupport: true,
});

// ==================== VERSION CHECKS ====================
/**
 * Get current platform version for conditional logic (use sparingly).
 * Prefer feature detection over version checks.
 */
export const getPlatformVersion = () => {
  return Platform.Version;
};

/**
 * Check if running on specific Android version.
 * Only use for critical bug fixes, not for UI decisions.
 */
export const isAndroidVersion = (minVersion) => {
  if (!IS_ANDROID) return false;
  return Platform.Version >= minVersion;
};

// ==================== LOGGING & DEBUGGING ====================
export const logPlatformInfo = () => {
  if (__DEV__) {
    console.log({
      platform: Platform.OS,
      version: Platform.Version,
      IS_ANDROID,
      IS_IOS,
      IS_WEB,
    });
  }
};

// ==================== EXPORT CONVENIENCE OBJECT ====================
export const PlatformConfig = {
  IS_ANDROID,
  IS_IOS,
  IS_WEB,
  getKeyboardEvents,
  usesNativeDatePicker,
  getDatePickerDisplayMode,
  getLocationScope,
  supportsBackgroundLocation,
  getSafeAreaConfig,
  hasHardwareBackButton,
  getStatusBarHeight,
  getGestureConfig,
  getTextInputConfig,
  getImagePickerOptions,
  getPerformanceConfig,
  getPlatformVersion,
  isAndroidVersion,
  logPlatformInfo,
};

export default PlatformConfig;
