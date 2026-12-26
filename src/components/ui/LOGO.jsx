import {t} from '../../i18n/translate';
import {View} from 'react-native';
import {Text} from './LocalizedText';
import React from 'react';
import {colors, typography} from '../../styles/theme';

export const LOGO = () => {
    return (
        <View>
            <Text style={{color: colors.textPrimary, fontSize: typography.size2xl, fontFamily: typography.familyBold}}>
                <Text style={{color: colors.textPrimary, fontFamily: typography.familyBold}}>{t("Wrap")}</Text>
                <Text style={{color: colors.accent, fontFamily: typography.familyBold}}>{t("Go")}</Text>
            </Text>
        </View>
    );
}