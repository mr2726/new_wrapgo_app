import {t} from '../../i18n/translate';
import {View, Pressable} from 'react-native';
import {Text} from './LocalizedText';
import React from 'react';
import {Feather} from '@expo/vector-icons';
import {colors, radius, spacing, typography} from '../../styles/theme';


export const StatusBar_ = ({style, title, description, icon, color, onPress, actionIcon = 'x'}) => {
    const Container = onPress ? Pressable : View;

    return (
        <Container
            onPress={onPress}
            accessibilityRole={onPress ? 'button' : undefined}
            style={{width: '100%', backgroundColor: colors.surface, paddingHorizontal: spacing.lg - 1, height: 52, borderRadius: radius.md, display: 'flex', flexDirection: 'row', alignItems: 'center', gap: spacing.md, ...style}}
        >
            <View style={{flex: 1, display: 'flex', flexDirection: 'row', alignItems: 'center', gap: spacing.md}}>
                <Feather name={icon || "info"} size={13} color={color || colors.textSecondary} />
                <View style={{flex: 1}}>
                    <Text style={{color: colors.textPrimary, fontSize: typography.sizeSm, fontFamily: typography.familyMedium}}>{t(title)}</Text>
                    <Text style={{color: colors.textSecondary, fontSize: typography.sizeXs, fontFamily: typography.familyRegular}}>{t(description)}</Text>
                </View>
            </View>
            {onPress ? (
                <Feather name={actionIcon} size={16} color={colors.textSecondary} />
            ) : null}
        </Container>
    );
}