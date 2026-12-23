import React from 'react';
import {StyleSheet, Text as NativeText, TextInput as NativeTextInput} from 'react-native';
import {getLanguage} from '../../i18n/translate';

const fontMap = {
    LufgaThin: 'NotoSansArmenian_400Regular',
    LufgaExtraLight: 'NotoSansArmenian_400Regular',
    LufgaLight: 'NotoSansArmenian_400Regular',
    LufgaRegular: 'NotoSansArmenian_400Regular',
    LufgaMedium: 'NotoSansArmenian_500Medium',
    LufgaSemiBold: 'NotoSansArmenian_600SemiBold',
    LufgaBold: 'NotoSansArmenian_700Bold',
    LufgaExtraBold: 'NotoSansArmenian_700Bold',
    LufgaBlack: 'NotoSansArmenian_700Bold',
};

const localizedStyle = (style) => {
    if (getLanguage() !== 'hy') return style;
    const fontFamily = StyleSheet.flatten(style)?.fontFamily;
    return fontMap[fontFamily] ? [style, {fontFamily: fontMap[fontFamily]}] : style;
};

export const Text = React.forwardRef(({style, ...props}, ref) => (
    <NativeText {...props} ref={ref} style={localizedStyle(style)} />
));

export const TextInput = React.forwardRef(({style, ...props}, ref) => (
    <NativeTextInput {...props} ref={ref} style={localizedStyle(style)} />
));

export default Text;
