import {t} from '../../i18n/translate';
import {View, Pressable} from 'react-native';
import {Text} from './LocalizedText';
import React from 'react';
import { Feather } from "@expo/vector-icons";
import {colors, radius, spacing, typography} from '../../styles/theme';

export const SettingsButton = ({title, subtitle, onPress, icon, style}) => {
  return (
    <Pressable
        style={[{
          backgroundColor: colors.surface,
          paddingHorizontal: spacing.lg - 1,
          borderRadius: radius.pill,
          height: 46,
          width: '100%',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }, style]}
        onPress={onPress}
    >
      
        <View style={{flexDirection: 'row', alignItems: 'center', gap: spacing.sm}}>
          <Feather name={icon || "settings"} size={20} color={colors.textSecondary} />
            <View>
              <Text style={{color: colors.textPrimary, fontSize: typography.sizeLg, fontFamily: typography.familyMedium}}>{t(title)}</Text>
              {subtitle ? <Text style={{color: colors.textSecondary, fontSize: typography.sizeSm, fontFamily: typography.familyRegular}}>{subtitle}</Text> : null}
            </View>
        </View>
        <Feather name="arrow-right" size={20} color={colors.textSecondary} />
    </Pressable>
  );
};