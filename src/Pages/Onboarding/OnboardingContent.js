import {t} from '../../i18n/translate';
import {StyleSheet, View} from 'react-native';
import React from 'react';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
// COMPONENTS
import {TopSlide} from '../../components/ui/topSlide';
import {Button_} from '../../components/ui/buttons';
import {colors, spacing} from '../../styles/theme';
// ------------------------------------------------------------------------
// Pages
import Page1 from './Page1';
import Page2 from './Page2';
import Page3 from './Page3';
// ------------------------------------------------------------------------
const OnboardingContent = ({ setPage }) => {
    const [slidePage, setSlidePage] = React.useState(0);
    const insets = useSafeAreaInsets();
    const buttonHandler = () => {
        if (slidePage === 2) {
            setPage("signupandsignin");
        }
        setSlidePage((prev) => (prev + 1) % 3);
    };
    const progress = <TopSlide slidePage={slidePage} />;
    const button = <Button_ title={slidePage === 2 ? t("Done") : t("Next")} onPress={buttonHandler} disabled={false} />;

    return (
        <View style={[styles.screen, slidePage !== 0 && {
            paddingTop: insets.top + spacing.lg,
            paddingLeft: insets.left + spacing.lg,
            paddingRight: insets.right + spacing.lg,
        }]}>
            {slidePage === 0 ? <Page1 header={progress} footer={button} /> : (
                <>
                    {progress}
                    {slidePage === 1 && <Page2 />}
                    {slidePage === 2 && <Page3 />}
                    {button}
                </>
            )}
        </View>
    );
}

export default OnboardingContent;

const styles = StyleSheet.create({
    screen: {
        flex: 1,
        backgroundColor: colors.background,
        marginBottom: spacing.lg,
    },
});