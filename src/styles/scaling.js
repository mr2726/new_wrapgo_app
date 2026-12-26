/**
 * Adaptive scaling helpers for consistent UI across all Android devices.
 * Prevents hardcoded pixel values and ensures predictable proportions on different screen sizes.
 */

import { Dimensions, useWindowDimensions } from 'react-native';

// Get current screen dimensions
const SCREEN_WIDTH = Dimensions.get('window').width;
const SCREEN_HEIGHT = Dimensions.get('window').height;

// Design reference: 390px width is common for modern phones
const DESIGN_WIDTH = 390;
const DESIGN_HEIGHT = 844;

/**
 * Scale a pixel value based on screen width.
 * For a design made at 390px, this scales proportionally to any device width.
 * 
 * Example: scale(55) on 390px screens = 55px, on 320px screens ≈ 45px
 */
export const scale = (size) => {
  return (SCREEN_WIDTH / DESIGN_WIDTH) * size;
};

/**
 * Scale based on screen height (for vertical dimensions).
 */
export const verticalScale = (size) => {
  return (SCREEN_HEIGHT / DESIGN_HEIGHT) * size;
};

/**
 * Scale with limits to prevent extreme growth/shrinking on very large/small devices.
 * min/max are in design units; they're scaled the same way.
 * 
 * Example: scaleClamped(16, 12, 20) = min 12px scaled, max 20px scaled, 16px target
 */
export const scaleClamped = (size, min = size * 0.75, max = size * 1.5) => {
  const scaled = scale(size);
  return Math.max(scale(min), Math.min(scaled, scale(max)));
};

/**
 * For font sizes - clamp aggressive scaling to avoid unreadable text
 * Typical usage: fontSize: fontScale(16) will scale but stay reasonable
 */
export const fontScale = (size) => {
  return scaleClamped(size, Math.max(size * 0.85, 10), size * 1.3);
};

/**
 * Aspect ratio aware scaling - for components that need to maintain proportions
 */
export const aspectScale = (baseSize, aspectRatio = 1) => {
  const scaledWidth = scale(baseSize);
  return {
    width: scaledWidth,
    height: scaledWidth / aspectRatio,
  };
};

/**
 * Check if screen is considered "small" (compact devices)
 */
export const isSmallScreen = () => SCREEN_WIDTH < 350;

/**
 * Check if screen is "large" (tablets or big phones)
 */
export const isLargeScreen = () => SCREEN_WIDTH > 450;

/**
 * Hook for reactive scaling (use in components that need to respond to orientation)
 */
export const useScaling = () => {
  const { width, height } = useWindowDimensions();
  
  return {
    scale: (size) => (width / DESIGN_WIDTH) * size,
    verticalScale: (size) => (height / DESIGN_HEIGHT) * size,
    scaleClamped: (size, min = size * 0.75, max = size * 1.5) => {
      const scaled = (width / DESIGN_WIDTH) * size;
      return Math.max((width / DESIGN_WIDTH) * min, Math.min(scaled, (width / DESIGN_WIDTH) * max));
    },
    isSmall: width < 350,
    isLarge: width > 450,
    screenWidth: width,
    screenHeight: height,
  };
};

// Pre-scaled common values for convenience
export const scaledSizes = {
  // Button/input heights
  buttonHeight: scale(55),
  inputHeight: scale(55),
  smallInputHeight: scale(50),
  touchTargetMinSize: scale(44), // accessibility minimum
  
  // Icon sizes
  iconSmall: scale(16),
  iconMedium: scale(24),
  iconLarge: scale(32),
  
  // Common paddings (complementary to theme.spacing)
  paddingTight: scale(8),
  paddingStandard: scale(16),
  paddingRelaxed: scale(20),
  paddingLarge: scale(24),
  
  // Status bar and control heights
  statusBarHeight: scale(52),
  topControlHeight: scale(40),
  bottomSheetGrabberHeight: scale(5),
};

export default {
  scale,
  verticalScale,
  scaleClamped,
  fontScale,
  aspectScale,
  isSmallScreen,
  isLargeScreen,
  useScaling,
  scaledSizes,
};
