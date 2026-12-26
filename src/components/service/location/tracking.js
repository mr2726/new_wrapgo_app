import {t} from '../../../i18n/translate';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {PermissionsAndroid, Platform} from 'react-native';
import * as Location from 'expo-location';
import * as Network from 'expo-network';
import * as TaskManager from 'expo-task-manager';

import {
    LOCATION_PERMISSION_REQUESTED_KEY,
    LOCATION_TASK_NAME,
    LOCATION_TASK_OPTIONS,
} from './constants';
import {clearLocationQueue, flushLocationQueue, persistLocationBatch, setLocationTrackingDriver} from './sync';
import getAndroidTracking from './native';
import './task';

export {setLocationTrackingDriver};

let snapshot = {trackingStarted: false, location: null, error: null, stoppedByUser: false};
const listeners = new Set();
let nativeSubscription = null;
let draining = Promise.resolve();
let iosWatch = null;

const publish = (changes) => {
    snapshot = {...snapshot, ...changes};
    listeners.forEach((listener) => listener(snapshot));
};

const toLocation = (point) => ({
    coords: {
        latitude: point.latitude, longitude: point.longitude, altitude: point.altitude ?? null,
        accuracy: point.accuracy ?? null, heading: point.heading ?? null, speed: point.speed ?? null,
    },
    timestamp: point.timestamp,
    mocked: point.mocked ?? false,
    source: 'android-foreground-service',
});

const drainAndroidLocations = () => {
    const native = getAndroidTracking();
    if (!native) return Promise.resolve();
    draining = draining.catch(() => {}).then(async () => {
        const points = native.getPendingLocations();
        if (!points.length) return;
        const last = points[points.length - 1];
        if (await persistLocationBatch(points.map(toLocation))) native.acknowledgeLocations(last.id);
    });
    return draining;
};

const syncLocationQueue = async () => {
    await drainAndroidLocations();
    await flushLocationQueue();
};

export const getTrackingSnapshot = () => snapshot;

export const reportTrackingError = (error) => publish({error: error?.message || error || null});

export const subscribeToTracking = (listener) => {
    listeners.add(listener);
    const native = getAndroidTracking();
    if (native && !nativeSubscription) {
        nativeSubscription = native.addListener('onTrackingState', (event) => {
            publish({trackingStarted: event.running, error: event.error || null, stoppedByUser: event.stoppedByUser ?? false});
            if (!event.running) drainAndroidLocations().catch((error) => console.warn('Location queue sync failed:', error));
        });
        const locationSubscription = native.addListener('onTrackingLocation', (point) => {
            publish({location: toLocation(point)});
            drainAndroidLocations().catch((error) => console.warn('Location queue sync failed:', error));
        });
        const stateSubscription = nativeSubscription;
        nativeSubscription = {remove: () => { stateSubscription.remove(); locationSubscription.remove(); }};
        const status = native.getStatus();
        publish({trackingStarted: status.running, error: status.error || null, stoppedByUser: status.stoppedByUser ?? false});
        syncLocationQueue().catch((error) => console.warn('Location queue sync failed:', error));
    } else if (Platform.OS === 'ios') {
        Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME).then((running) => {
            if (running) publish({trackingStarted: true});
        }).catch((error) => console.warn('Could not read iOS location tracking status:', error));
    }
    listener(snapshot);
    return () => {
        listeners.delete(listener);
        if (!listeners.size && nativeSubscription) {
            nativeSubscription.remove();
            nativeSubscription = null;
        }
    };
};

const notificationPermission = async (request = false) => {
    if (Platform.OS !== 'android' || Platform.Version < 33) return {granted: true, canAskAgain: true};
    const permission = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
    if (request) {
        const result = await PermissionsAndroid.request(permission);
        return {granted: result === PermissionsAndroid.RESULTS.GRANTED, canAskAgain: result !== PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN};
    }
    const granted = await PermissionsAndroid.check(permission);
    return {granted, canAskAgain: true};
};

export const hasRequestedLocationPermissionsBefore = async () => {
    const value = await AsyncStorage.getItem(LOCATION_PERMISSION_REQUESTED_KEY);
    return value === 'true';
};

export const requestLocationTrackingPermissions = async () => {
    await AsyncStorage.setItem(LOCATION_PERMISSION_REQUESTED_KEY, 'true');

    const foreground = await Location.requestForegroundPermissionsAsync();
    if (Platform.OS === 'android') {
        const notifications = await notificationPermission(true);
        return {foreground, background: {granted: false}, notifications};
    }
    let background = await Location.getBackgroundPermissionsAsync();

    if (foreground.granted) {
        background = await Location.requestBackgroundPermissionsAsync();

        if (
            Platform.OS === 'ios' &&
            !background.granted &&
            foreground?.ios?.scope === 'whenInUse'
        ) {
            throw new Error(
                t("iOS granted only \"When In Use\" location access. To enable live tracking, open Settings > WrapGo > Location and choose \"Always\".")
            );
        }
    }

    return {
        foreground,
        background,
    };
};

export const getLocationTrackingPrerequisites = async () => {
    if (Platform.OS === 'android') {
        const [foreground, notifications, servicesEnabled] = await Promise.all([
            Location.getForegroundPermissionsAsync(), notificationPermission(), Location.hasServicesEnabledAsync(),
        ]);
        const native = getAndroidTracking();
        const status = native?.getStatus();
        return {
            backgroundLocationAvailable: true, backgroundScope: 'none', canAskBackgroundAgain: false,
            canAskForegroundAgain: foreground.canAskAgain, canAskNotificationsAgain: notifications.canAskAgain,
            foregroundScope: 'none', hasBackgroundPermission: false, hasForegroundPermission: foreground.granted,
            hasNotificationPermission: notifications.granted, servicesEnabled,
            taskManagerAvailable: Boolean(native), trackingStarted: status?.running ?? false,
        };
    }
    const [
        foregroundPermission,
        backgroundPermission,
        servicesEnabled,
        taskManagerAvailable,
        backgroundLocationAvailable,
        trackingStarted,
    ] = await Promise.all([
        Location.getForegroundPermissionsAsync(),
        Location.getBackgroundPermissionsAsync(),
        Location.hasServicesEnabledAsync(),
        TaskManager.isAvailableAsync(),
        Location.isBackgroundLocationAvailableAsync(),
        Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME),
    ]);

    return {
        backgroundLocationAvailable,
        backgroundScope: backgroundPermission?.ios?.scope || 'none',
        canAskBackgroundAgain: backgroundPermission.canAskAgain,
        canAskForegroundAgain: foregroundPermission.canAskAgain,
        foregroundScope: foregroundPermission?.ios?.scope || 'none',
        hasBackgroundPermission: backgroundPermission.granted,
        hasForegroundPermission: foregroundPermission.granted,
        hasNotificationPermission: true,
        servicesEnabled,
        taskManagerAvailable,
        trackingStarted,
    };
};

export const startLocationTrackingIfNeeded = async () => {
    if (Platform.OS === 'android') {
        const native = getAndroidTracking();
        if (!native) throw new Error(t("Live tracking requires a development build or a standalone app, not Expo Go."));
        const status = await getLocationTrackingPrerequisites();
        if (!status.hasForegroundPermission) throw new Error(t("Grant location access to start live tracking."));
        if (!status.hasNotificationPermission) throw new Error(t("Allow notifications so WrapGo can show the tracking controls."));
        if (!status.servicesEnabled) throw new Error(t("Turn on device location services to start live tracking."));
        if (status.trackingStarted) return {alreadyRunning: true, started: false};
        publish({error: null, stoppedByUser: false});
        native.startTracking(
            LOCATION_TASK_OPTIONS.timeInterval,
            t("WrapGo live location tracking"),
            t("Live location tracking is active while you use WrapGo."),
            t("Stop Tracking")
        );
        return {alreadyRunning: false, started: true};
    }
    const taskManagerAvailable = await TaskManager.isAvailableAsync();

    if (!taskManagerAvailable) {
        throw new Error(
            t("Expo TaskManager is unavailable in this build. Background location requires a development build or a standalone app, not Expo Go.")
        );
    }

    const backgroundLocationAvailable = await Location.isBackgroundLocationAvailableAsync();

    if (!backgroundLocationAvailable) {
        throw new Error(
            t("Background location is unavailable in this build. Rebuild the app after applying the expo-location plugin configuration.")
        );
    }

    const trackingStarted = await Location.hasStartedLocationUpdatesAsync(
        LOCATION_TASK_NAME
    );

    if (!trackingStarted) {
        await Location.startLocationUpdatesAsync(
            LOCATION_TASK_NAME,
            {
                ...LOCATION_TASK_OPTIONS,
                foregroundService: {
                    ...LOCATION_TASK_OPTIONS.foregroundService,
                    notificationTitle: t("WrapGo location tracking is active"),
                    notificationBody: t("Driver GPS updates continue while the app is in the background."),
                },
            }
        );
    }
    if (Platform.OS === 'ios' && !iosWatch) {
        try {
            iosWatch = await Location.watchPositionAsync({accuracy: Location.Accuracy.High, timeInterval: 15000}, (location) => {
                publish({location, trackingStarted: true});
                persistLocationBatch([location]).catch((error) => console.warn('Location queue sync failed:', error));
            });
        } catch (error) {
            console.warn('Could not start foreground iOS location updates:', error);
        }
    }
    publish({trackingStarted: true, error: null, stoppedByUser: false});

    return {
        alreadyRunning: trackingStarted,
        started: !trackingStarted,
    };
};

export const refreshLocationTrackingNotification = async () => {
    if (Platform.OS === 'android') {
        const native = getAndroidTracking();
        if (native?.getStatus().running) native.updateNotification(
            t("WrapGo live location tracking"),
            t("Live location tracking is active while you use WrapGo."),
            t("Stop Tracking")
        );
        return;
    }
    if (!await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME)) return;
    await Location.stopLocationUpdatesAsync(LOCATION_TASK_NAME);
    await startLocationTrackingIfNeeded();
};

export const ensureLocationTrackingStarted = async (existingStatus) => {
    const status = existingStatus || await getLocationTrackingPrerequisites();

    if (!status.hasForegroundPermission || (Platform.OS !== 'android' && !status.hasBackgroundPermission) ||
        (Platform.OS === 'android' && !status.hasNotificationPermission)) {
        return {
            ready: false,
            status,
        };
    }

    if (!status.servicesEnabled) {
        return {
            ready: false,
            status,
        };
    }

    try {
        await startLocationTrackingIfNeeded();
    } catch (error) {
        return {
            ready: false,
            status: await getLocationTrackingPrerequisites(),
            error,
        };
    }

    try {
        await flushLocationQueue();
    } catch (error) {
        console.warn('Location queue flush failed after starting tracking:', error);
    }

    return {
        ready: true,
        status: {
            ...(await getLocationTrackingPrerequisites()),
            trackingStarted: true,
        },
    };
};

export const stopLocationTracking = async ({manual = true} = {}) => {
    if (Platform.OS === 'android') {
        const native = getAndroidTracking();
        if (native) native.stopTracking(manual);
        publish({trackingStarted: false, location: null, error: null, stoppedByUser: manual});
        await drainAndroidLocations().catch((error) => console.warn('Location queue sync failed after stopping:', error));
        await flushLocationQueue().catch((error) => console.warn('Location queue sync failed after stopping:', error));
        return;
    }
    const trackingStarted = await Location.hasStartedLocationUpdatesAsync(
        LOCATION_TASK_NAME
    );

    if (trackingStarted) {
        await Location.stopLocationUpdatesAsync(LOCATION_TASK_NAME);
    }

    if (iosWatch) {
        iosWatch.remove();
        iosWatch = null;
    }
    publish({trackingStarted: false, location: null, error: null, stoppedByUser: manual});
    await clearLocationQueue();
};

export const syncAndroidLocationQueue = syncLocationQueue;

export const retireLegacyAndroidTracking = async () => {
    if (Platform.OS !== 'android') return;
    if (await TaskManager.isTaskRegisteredAsync(LOCATION_TASK_NAME)) {
        await TaskManager.unregisterTaskAsync(LOCATION_TASK_NAME);
    }
};

export const subscribeToLocationQueueSync = (onError) => {
    return Network.addNetworkStateListener(async (networkState) => {
        if (!networkState.isConnected || networkState.isInternetReachable === false) {
            return;
        }

        try {
            await syncLocationQueue();
        } catch (error) {
            if (typeof onError === 'function') {
                onError(error);
            }
        }
    });
};