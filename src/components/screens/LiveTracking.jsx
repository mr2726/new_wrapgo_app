import React from 'react';
import {AppState, Platform, StyleSheet} from 'react-native';
import {t} from '../../i18n/translate';
import {Text} from '../ui/LocalizedText';
import {SettingsButton} from '../ui/settingsButton';
import {colors, spacing} from '../../styles/theme';
import {
    ensureLocationTrackingStarted, getLocationTrackingPrerequisites, getTrackingSnapshot,
    requestLocationTrackingPermissions, stopLocationTracking, subscribeToTracking,
} from '../service/location/tracking';

export default function LiveTracking() {
    const [tracking, setTracking] = React.useState(getTrackingSnapshot);
    const [busy, setBusy] = React.useState(false);
    const [error, setError] = React.useState('');
    const busyRef = React.useRef(false);

    React.useEffect(() => subscribeToTracking(setTracking), []);

    React.useEffect(() => {
        const subscription = AppState.addEventListener('change', (state) => {
            if (state === 'active') {
                getLocationTrackingPrerequisites().then((status) => {
                    if (Platform.OS !== 'android') return;
                    if (status.trackingStarted !== getTrackingSnapshot().trackingStarted) {
                        setTracking((current) => ({...current, trackingStarted: status.trackingStarted}));
                    }
                }).catch((error) => setError(error.message));
            }
        });
        return () => subscription.remove();
    }, []);

    const start = async () => {
        if (busyRef.current) return;
        busyRef.current = true;
        setBusy(true);
        setError('');
        try {
            let status = await getLocationTrackingPrerequisites();
            if (!status.taskManagerAvailable) {
                if (Platform.OS === 'android') throw new Error(t("Live tracking requires a development build or a standalone app, not Expo Go."));
            }
            if (!status.hasForegroundPermission || (Platform.OS === 'android' && !status.hasNotificationPermission) ||
                (Platform.OS === 'ios' && !status.hasBackgroundPermission)) {
                const permissions = await requestLocationTrackingPermissions();
                if (!permissions.foreground.granted) {
                    throw new Error(t("Grant location access to start live tracking."));
                }
                if (Platform.OS === 'android' && !permissions.notifications.granted) {
                    throw new Error(t("Allow notifications so WrapGo can show the tracking controls."));
                }
                status = await getLocationTrackingPrerequisites();
            }
            if (!status.servicesEnabled) {
                throw new Error(t("Turn on device location services to start live tracking."));
            }
            const result = await ensureLocationTrackingStarted(status);
            if (!result.ready) throw result.error || new Error(t("Live tracking could not start. Check your permissions and try again."));
            setTracking((current) => ({...current, stoppedByUser: false}));
        } catch (error) {
            setError(error.message);
        } finally {
            busyRef.current = false;
            setBusy(false);
        }
    };

    const stop = async () => {
        if (busyRef.current) return;
        busyRef.current = true;
        setBusy(true);
        setError('');
        try {
            await stopLocationTracking();
            setTracking((current) => ({...current, trackingStarted: false, location: null}));
        } catch (error) {
            setError(error.message);
        } finally {
            busyRef.current = false;
            setBusy(false);
        }
    };

    return (
        <>
            <SettingsButton
                title={t(tracking.trackingStarted ? "Stop Live Tracking" : "Start Live Tracking")}
                onPress={tracking.trackingStarted ? stop : start}
                icon="map-pin"
                style={{marginTop: 10, opacity: busy ? 0.6 : 1}}
            />
            {!!(error || tracking.error) && <Text style={styles.error}>{t(error || tracking.error)}</Text>}
        </>
    );
}

const styles = StyleSheet.create({
    error: {color: colors.textSecondary, fontFamily: 'LufgaRegular', marginTop: spacing.sm},
});
