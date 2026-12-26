/**
 * Unified Text component - enforces consistent font scaling behavior across all devices.
 * Wrapper around RN Text with centralized font scaling policy.
 * Usage: import Text from '@components/ui/UnifiedText'
 */

import React from 'react';
import {Text as RNText} from './LocalizedText';

/**
 * Text wrapper component that enforces consistent font scaling
 * @param {boolean} allowFontScaling - Override (false by default)
 * @param {number} maxFontSizeMultiplier - Multiplier limit (1.0 by default)
 * @param {...any} props - Other Text props
 */
export const Text = ({
  allowFontScaling = false,
  maxFontSizeMultiplier = 1.0,
  ...props
}) => {
  return (
    <RNText
      allowFontScaling={allowFontScaling}
      maxFontSizeMultiplier={maxFontSizeMultiplier}
      {...props}
    />
  );
};

export default Text;

