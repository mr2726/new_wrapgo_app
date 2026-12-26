import {t} from '../../i18n/translate';
import {View, Pressable} from 'react-native';
import {Text} from './LocalizedText';
import React from 'react';
import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import {colors, radius, spacing, typography} from '../../styles/theme';

export const SettingsButton = ({title, subtitle, onPress, icon, style}) => {
  return (
    <Pressable
        style={[{
          backgroundColor: colors.surface,
          paddingHorizontal: spacing.lg - 1,
          paddingVertical: spacing.xs,
          borderRadius: radius.pill,
          minHeight: 46,
          width: '100%',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: spacing.sm,
        }, style]}
        onPress={onPress}
    >
      
        <View style={{flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.sm}}>
          {icon === 'car' ? (
            <MaterialCommunityIcons name="car-outline" size={20} color={colors.textSecondary} style={{flexShrink: 0}} />
          ) : (
            <Feather name={icon || "settings"} size={20} color={colors.textSecondary} style={{flexShrink: 0}} />
          )}
            <View style={{flex: 1, minWidth: 0, alignItems: 'flex-start', justifyContent: 'center'}}>
              <Text style={{color: colors.textPrimary, fontSize: typography.sizeLg, fontFamily: typography.familyMedium, lineHeight: 20, textAlign: 'left', maxWidth: '100%'}}>{t(title)}</Text>
              {subtitle ? <Text style={{color: colors.textSecondary, fontSize: typography.sizeSm, fontFamily: typography.familyRegular, lineHeight: 16, textAlign: 'left', maxWidth: '100%'}}>{subtitle}</Text> : null}
            </View>
        </View>
        <Feather name="arrow-right" size={20} color={colors.textSecondary} style={{flexShrink: 0}} />
    </Pressable>
  );
};