import React from 'react';
import {AppState, Platform} from 'react-native';
import {useDriver} from '../../../state/DriverContext';
import {getSignedContracts} from '../service';
import {
    ensureLocationTrackingStarted, getLocationTrackingPrerequisites, getTrackingSnapshot,
    reportTrackingError, requestLocationTrackingPermissions, stopLocationTracking, subscribeToTracking,
} from './tracking';

const CONTRACT_REFRESH_INTERVAL = 30000;

export const hasActiveTrackingContract = (driver, rows) => {
    if (!Array.isArray(rows)) return false;
    const assigned = driver?.active_contract_id;
    return rows.some((row) => String(row?.status || '').trim().toLowerCase() === 'active' &&
        (assigned == null || (row?.contract_id != null && String(row.contract_id) === String(assigned))));
};

export default function ContractTracking() {
    const {driver} = useDriver();
    const email = driver?.email;
    const contractId = driver?.active_contract_id;
    const userId = driver?.userid;
    const previous = React.useRef({key: null, active: false});
    const attempted = React.useRef(null);
    const manualStopKey = React.useRef(null);
    const lastStopped = React.useRef(false);
    const checking = React.useRef(false);
    const driverRef = React.useRef(driver);
    const [contractState, setContractState] = React.useState({key: null, active: null});
    const key = `${userId || email || ''}:${contractId ?? ''}`;
    const active = contractState.key === key ? contractState.active : null;
    driverRef.current = driver;

    React.useEffect(() => {
        if (!email) return undefined;
        let mounted = true;
        let request = 0;
        const refresh = async () => {
            const current = ++request;
            try {
                const rows = await getSignedContracts({email});
                if (mounted && current === request) {
                    setContractState({key, active: hasActiveTrackingContract(driverRef.current, rows)});
                }
            } catch (error) {
                if (mounted && current === request) console.warn('[ContractTracking] Could not refresh active contracts:', error);
            }
        };
        refresh();
        const timer = setInterval(refresh, CONTRACT_REFRESH_INTERVAL);
        const subscription = AppState.addEventListener('change', (state) => {
            if (state === 'active') refresh();
        });
        return () => {
            mounted = false;
            clearInterval(timer);
            subscription.remove();
        };
    }, [email, userId, contractId, key]);

    React.useEffect(() => {
        const key = userId || email;
        if (!key) return undefined;
        if (previous.current.key !== key) {
            previous.current = {key, active: false};
            attempted.current = null;
        }
        return undefined;
    }, [email, userId]);

    React.useEffect(() => {
        if (!email || active === null) return undefined;
        if (!active) {
            if (previous.current.active) {
                previous.current.active = false;
                attempted.current = null;
                if (getTrackingSnapshot().trackingStarted) {
                    stopLocationTracking({manual: false}).catch(reportTrackingError);
                }
            }
            return undefined;
        }
        previous.current.active = true;
        const attempt = async () => {
            if (checking.current || getTrackingSnapshot().trackingStarted || (getTrackingSnapshot().stoppedByUser &&
                (manualStopKey.current == null || manualStopKey.current === key))) return;
            checking.current = true;
            try {
                let status = await getLocationTrackingPrerequisites();
                if (!status.taskManagerAvailable) return;
                if (status.trackingStarted) return;
                const needsPermissions = !status.hasForegroundPermission ||
                    !status.hasNotificationPermission || (Platform.OS === 'ios' && !status.hasBackgroundPermission);
                if (needsPermissions) {
                    if (attempted.current === key) return;
                    attempted.current = key;
                    if (status.canAskForegroundAgain === false || status.canAskNotificationsAgain === false) {
                        reportTrackingError('Grant location and notification access to start live tracking.');
                        return;
                    }
                    await requestLocationTrackingPermissions();
                    status = await getLocationTrackingPrerequisites();
                }
                if (!status.hasForegroundPermission || !status.hasNotificationPermission || !status.servicesEnabled) return;
                if (Platform.OS === 'ios' && !status.hasBackgroundPermission) return;
                const result = await ensureLocationTrackingStarted(status);
                if (!result.ready && result.error) reportTrackingError(result.error);
            } catch (error) {
                reportTrackingError(error);
            } finally {
                checking.current = false;
            }
        };
        attempt();
        const subscription = AppState.addEventListener('change', (state) => {
            if (state === 'active') attempt();
        });
        return () => subscription.remove();
    }, [active, email, contractId, key]);

    React.useEffect(() => subscribeToTracking((state) => {
        if (state.stoppedByUser && !lastStopped.current) manualStopKey.current = key;
        lastStopped.current = Boolean(state.stoppedByUser);
    }), [key]);

    return null;
}
