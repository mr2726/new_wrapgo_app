import {t} from '../../i18n/translate';
import {View, Pressable} from 'react-native';
import {Text} from './LocalizedText';
import React from 'react';
import {Feather} from '@expo/vector-icons';
import {colors, radius, spacing, typography} from '../../styles/theme';

export const InfoInput_ = ({label, value, style, icon, onPress}) => {
  return (
    <Pressable style={{width: '100%', ...style}} onPress={onPress}>
      <Text style={{marginBottom: 5, color: colors.textSecondary, fontSize: typography.sizeLg, fontFamily: typography.familyRegular}}>{t(label)}</Text>
      <View style={{display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, backgroundColor: colors.surface, paddingHorizontal: spacing.lg - 1, borderRadius: radius.pill, height: 46}}>
        <Text style={{color: colors.textSecondary, fontSize: typography.sizeLg, fontFamily: typography.familyRegular}}>{t(value)}</Text>
        <Feather name={icon || "arrow-right"} size={20} color={colors.textSecondary} />
        </View>
    </Pressable>
  );
}