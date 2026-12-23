import {t} from '../../i18n/translate';
import {StyleSheet, View} from 'react-native';
import {Text} from '../../components/ui/LocalizedText';
import React from 'react';
import {colors, spacing, typography} from '../../styles/theme';
import {TopControl} from '../../components/ui/topControl';
import {Button_} from '../../components/ui/buttons';
import Success from '../../components/screens/Success';
import {resubmitDriverDocuments} from '../../components/service/service';
import {useDriver} from '../../state/DriverContext';
import VehicleDocuments from './VehicleDocuments';

export default function RejectedVehicleDocuments({setLocalPage}) {
    const [data, setData] = React.useState({vehicleRegistrationDoc: {frontView: null, backView: null}});
    const [submitted, setSubmitted] = React.useState(false);
    const [submitting, setSubmitting] = React.useState(false);
    const [error, setError] = React.useState('');
    const attempt = React.useRef(null);
    const inFlight = React.useRef(false);
    const {apply, refresh} = useDriver();
    const front = data.vehicleRegistrationDoc.frontView;
    const back = data.vehicleRegistrationDoc.backView;

    const submit = React.useCallback(async (frontView, backView) => {
        if (inFlight.current) return;
        inFlight.current = true;
        setSubmitting(true);
        setError('');
        try {
            const driver = await resubmitDriverDocuments({frontView, backView});
            if (typeof apply === 'function') apply(driver);
            else if (typeof refresh === 'function') await refresh();
            setSubmitted(true);
        } catch (submissionError) {
            setError(submissionError?.message || t("Could not submit your documents. Please try again."));
        } finally {
            inFlight.current = false;
            setSubmitting(false);
        }
    }, [apply, refresh]);

    React.useEffect(() => {
        if (!front || !back) return;
        const key = JSON.stringify([front, back]);
        if (attempt.current === key) return;
        attempt.current = key;
        submit(front, back);
    }, [front, back, submit]);

    return (
        <View style={styles.screen}>
            <View style={styles.header}>
                <TopControl title={t("Vehicle Documentation")} setLocalPage={() => {
                    if (!submitting) setLocalPage('home');
                }} />
            </View>
            {submitted ? (
                <Success title={t("Documents Submitted")} description={t("Your documents are under review again.")} />
            ) : (
                <>
                    <Text style={styles.instructions}>{t("Your verification was rejected. Please take new photos of both sides of your vehicle registration.")}</Text>
                    <VehicleDocuments collectedData={data} setCollectedData={setData} useSignedPreview />
                </>
            )}
            {error ? <Text style={styles.error}>{t(error)}</Text> : null}
            {submitted ? (
                <Button_ title={t("Go to Home")} onPress={() => setLocalPage('home')} />
            ) : error && front && back ? (
                <Button_ title={t("Retry submission")} onPress={() => submit(front, back)} loading={submitting} />
            ) : front && back ? (
                <Button_ title={t("Go to Home")} disabled onPress={() => setLocalPage('home')} />
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    screen: {
        flex: 1,
        paddingBottom: spacing.lg,
    },
    header: {
        position: 'relative',
        height: 50,
        marginBottom: spacing.lg,
    },
    instructions: {
        color: colors.textSecondary,
        fontSize: typography.sizeMd,
        fontFamily: typography.familyRegular,
        marginBottom: spacing.md,
    },
    error: {
        color: colors.error,
        fontSize: typography.sizeSm,
        fontFamily: typography.familyRegular,
        marginBottom: spacing.md,
    },
});
