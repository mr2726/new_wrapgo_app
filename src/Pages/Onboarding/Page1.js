import {t} from '../../i18n/translate';
import {View, Image, StyleSheet} from 'react-native';
import {Text} from '../../components/ui/LocalizedText';
import React from 'react';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {colors, spacing, typography} from '../../styles/theme';

export default function Page1({header, footer}) {
    const insets = useSafeAreaInsets();

    return (
        <View style={styles.screen}>
            <Image
                source={require('../../components/ui/imgs/W.png')}
                style={styles.image}
                resizeMode="contain"
                pointerEvents="none"
            />
            <View style={[styles.screenContent, {
                paddingTop: insets.top + spacing.lg,
                paddingLeft: insets.left + spacing.lg,
                paddingRight: insets.right + spacing.lg,
            }]}>
                <View style={styles.controls}>{header}</View>
                <View style={styles.content}>
                    <View style={styles.TextContainer}>
                        <Text style={styles.title}>{t("Turn your Car Into\nIncome")}</Text>
                        <Text style={styles.description}>{t("Drive as usual, earn while you move. No extra effort, just passive income.")}</Text>
                    </View>
                </View>
                <View style={styles.controls}>{footer}</View>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    screen: {
        flex: 1,
    },
    screenContent: {
        flex: 1,
    },
    title: {
        fontSize: typography.size2xl,
        fontFamily: typography.familyMedium,
        color: colors.textPrimary,
    },
    image: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        width: '100%',
        aspectRatio: 393 / 334,
    },
    controls: {
        zIndex: 1,
    },
    content: {
        flex: 1,
        minHeight: 0,
        justifyContent: 'flex-end',
        marginBottom: 50,
    },
    TextContainer: {
        zIndex: 1,
        backgroundColor: colors.background,
        paddingTop: spacing.md,
        paddingBottom: spacing.xl,
    },
    description: {
        fontSize: typography.sizeLg,
        color: colors.textSecondary,
        fontFamily: typography.familyRegular,
        textAlign: 'left',
        // marginTop: 8,
    },
});