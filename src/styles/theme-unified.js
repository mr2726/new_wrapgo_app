/**
 * Unified design tokens for consistent UI across all Android devices.
 * Single source of truth for colors, spacing, typography, and interactions.
 */

import { scale, fontScale } from './scaling';

// ==================== COLORS ====================
export const colors = {
  // Background & Surface
  background: '#040404',
  surface: '#151515',
  surfaceMuted: '#202020',
  surfaceHover: '#1A1A1A',
  
  // Borders
  border: '#151515',
  borderLight: '#444444',
  
  // Text
  textPrimary: '#F5F5F5',
  textSecondary: '#939393',
  textMuted: '#727272',
  textOnAccent: '#101010',
  
  // Icons
  icons: '#626262',
  iconBG: '#131313',
  
  // Accent
  accent: '#39FF14',
  accentPressed: '#1F8C0B',
  accentActive: '#24FF3D',
  accentDisabled: '#37D41B',
  
  // Semantic
  error: '#E53935',
  success: '#39FF14',
  warning: '#FFA500',
  info: '#3399FF',
  
  // Utilities
  black: '#000000',
  white: '#FFFFFF',
  loaderBG: '#323232',
  
  // Overlay
  overlay: 'rgba(0, 0, 0, 0.5)',
  overlayDark: 'rgba(0, 0, 0, 0.8)',
};

// ==================== SPACING ====================
// Unified spacing scale - used consistently across the app
// No hardcoded pixel values in components, only references to this scale
export const spacing = {
  xs: scale(4),      // 4px @ 390w
  sm: scale(8),      // 8px @ 390w
  md: scale(12),     // 12px @ 390w (default spacing)
  lg: scale(16),     // 16px @ 390w (most common)
  xl: scale(20),     // 20px @ 390w
  xxl: scale(24),    // 24px @ 390w
  
  // Semantic spacings
  gutter: scale(16),      // horizontal content padding
  section: scale(24),     // between major sections
  compact: scale(8),      // tight spacing
  comfortable: scale(16), // default comfortable spacing
  relaxed: scale(20),     // loose spacing for emphasis
};

// ==================== BORDER RADIUS ====================
export const radius = {
  sm: scale(6),     // small radius for subtle elements
  md: scale(8),     // medium radius - most common
  lg: scale(12),    // large radius for major components
  pill: scale(55),  // fully rounded pills for buttons
  full: scale(100), // maximum rounding
};

// ==================== TYPOGRAPHY ====================
// Font sizes scaled to device width, with reasonable min/max clamping
export const typography = {
  // Font sizes (scaled and clamped)
  sizeXxs: fontScale(10),  // very small labels
  sizeXs: fontScale(12),   // small labels, fine print
  sizeSm: fontScale(13),   // small body text
  sizeMd: fontScale(14),   // standard body text
  sizeLg: fontScale(16),   // large body, input labels
  sizeXl: fontScale(18),   // section headers
  size2xl: fontScale(24),  // main headers
  size3xl: fontScale(32),  // large headers (rarely used)
  
  // Font families (unchanged - assuming Lufga fonts are properly installed)
  familyThin: 'LufgaThin',
  familyLight: 'LufgaLight',
  familyRegular: 'LufgaRegular',
  familyMedium: 'LufgaMedium',
  familySemiBold: 'LufgaSemiBold',
  familyBold: 'LufgaBold',
  familyBlack: 'LufgaBlack',
  
  // Font weights
  weightThin: '100',
  weightLight: '300',
  weightRegular: '400',
  weightMedium: '500',
  weightSemiBold: '600',
  weightBold: '700',
  weightBlack: '900',
  
  // Line heights (relative to size, unitless multipliers)
  lineHeightTight: 1.2,
  lineHeightNormal: 1.5,
  lineHeightRelaxed: 1.75,
  
  // Unified text styles for consistency
  textStyles: {
    // Headers
    h1: {
      fontSize: fontScale(32),
      fontFamily: 'LufgaBold',
      fontWeight: '700',
      lineHeight: fontScale(32) * 1.2,
      letterSpacing: 0,
    },
    h2: {
      fontSize: fontScale(24),
      fontFamily: 'LufgaBold',
      fontWeight: '700',
      lineHeight: fontScale(24) * 1.3,
      letterSpacing: 0,
    },
    h3: {
      fontSize: fontScale(18),
      fontFamily: 'LufgaSemiBold',
      fontWeight: '600',
      lineHeight: fontScale(18) * 1.3,
      letterSpacing: 0,
    },
    
    // Body text
    bodyLarge: {
      fontSize: fontScale(16),
      fontFamily: 'LufgaRegular',
      fontWeight: '400',
      lineHeight: fontScale(16) * 1.5,
      letterSpacing: 0,
    },
    bodyRegular: {
      fontSize: fontScale(14),
      fontFamily: 'LufgaRegular',
      fontWeight: '400',
      lineHeight: fontScale(14) * 1.5,
      letterSpacing: 0,
    },
    bodySmall: {
      fontSize: fontScale(12),
      fontFamily: 'LufgaRegular',
      fontWeight: '400',
      lineHeight: fontScale(12) * 1.5,
      letterSpacing: 0,
    },
    
    // Labels & UI
    labelLarge: {
      fontSize: fontScale(16),
      fontFamily: 'LufgaMedium',
      fontWeight: '500',
      lineHeight: fontScale(16) * 1.4,
      letterSpacing: 0,
    },
    labelRegular: {
      fontSize: fontScale(14),
      fontFamily: 'LufgaMedium',
      fontWeight: '500',
      lineHeight: fontScale(14) * 1.4,
      letterSpacing: 0,
    },
    labelSmall: {
      fontSize: fontScale(12),
      fontFamily: 'LufgaMedium',
      fontWeight: '500',
      lineHeight: fontScale(12) * 1.4,
      letterSpacing: 0,
    },
    
    // Button text
    buttonLarge: {
      fontSize: fontScale(16),
      fontFamily: 'LufgaMedium',
      fontWeight: '500',
      lineHeight: fontScale(16) * 1.3,
      letterSpacing: 0.5,
    },
    buttonRegular: {
      fontSize: fontScale(14),
      fontFamily: 'LufgaMedium',
      fontWeight: '500',
      lineHeight: fontScale(14) * 1.3,
      letterSpacing: 0.5,
    },
    buttonSmall: {
      fontSize: fontScale(12),
      fontFamily: 'LufgaMedium',
      fontWeight: '500',
      lineHeight: fontScale(12) * 1.3,
      letterSpacing: 0.5,
    },
  },
};

// ==================== SHADOWS & ELEVATION ====================
export const elevation = {
  none: {
    elevation: 0,
    shadowColor: 'transparent',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
  },
  low: {
    elevation: 2,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: scale(4),
  },
  medium: {
    elevation: 4,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: scale(8),
  },
  high: {
    elevation: 8,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: scale(12),
  },
};

// ==================== COMPONENT DIMENSIONS ====================
// Pre-computed dimensions for consistent component sizing
export const components = {
  // Buttons
  button: {
    heightLarge: scale(55),
    heightRegular: scale(50),
    heightSmall: scale(44),
    minTouchTarget: scale(44), // accessibility minimum
  },
  
  // Inputs
  input: {
    heightLarge: scale(55),
    heightRegular: scale(50),
    heightSmall: scale(44),
    iconSize: scale(20),
    paddingHorizontal: scale(16),
  },
  
  // Icons
  icon: {
    sizeSmall: scale(16),
    sizeMedium: scale(24),
    sizeLarge: scale(32),
    sizeXl: scale(40),
  },
  
  // Status bars & headers
  statusBar: {
    height: scale(52),
    paddingHorizontal: scale(16),
  },
  
  topControl: {
    height: scale(40),
  },
  
  // List items
  listItem: {
    height: scale(56),
    minHeight: scale(44),
  },
  
  // Modals & sheets
  bottomSheet: {
    grabberHeight: scale(5),
    grabberWidth: scale(40),
    cornerRadius: scale(20),
  },
};

// ==================== ANIMATION TIMING ====================
export const timing = {
  instant: 0,
  fast: 150,
  normal: 300,
  slow: 500,
  verySlow: 800,
};

// ==================== FONT SCALING SETTINGS ====================
// Unified font scaling behavior - should be applied to all Text components
export const fontScalingConfig = {
  // Disable OS font scaling to maintain consistent design
  allowFontScaling: false,
  // Even if allowFontScaling is true, cap the multiplier
  maxFontSizeMultiplier: 1.0, // 1.0 = no scaling, 1.3 = up to 130%
};

// Export all as default for convenience
export default {
  colors,
  spacing,
  radius,
  typography,
  elevation,
  components,
  timing,
  fontScalingConfig,
};
