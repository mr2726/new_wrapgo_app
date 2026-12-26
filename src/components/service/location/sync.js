import {t} from '../../../i18n/translate';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Network from 'expo-network';

import {
    LOCATION_DRIVER_STORAGE_KEY,
    LOCATION_QUEUE_STORAGE_KEY,
    MAX_QUEUED_LOCATION_UPDATES,
} from './constants';
import {uploadDriverLocationUpdatesV3} from '../service';
import {supabase} from '../supabase';

let queueLock = Promise.resolve();

const withQueueLock = (operation) => {
    const result = queueLock.then(operation);
    queueLock = result.catch(() => {});
    return result;
};

const readQueuedLocationUpdates = async () => {
    const rawValue = await AsyncStorage.getItem(LOCATION_QUEUE_STORAGE_KEY);

    if (!rawValue) {
        return [];
    }

    try {
        const parsedValue = JSON.parse(rawValue);
        return Array.isArray(parsedValue) ? parsedValue : [];
    } catch (error) {
        throw new Error(`Cannot read queued location updates: ${error.message}`);
    }
};

const writeQueuedLocationUpdates = async (updates) => {
    await AsyncStorage.setItem(
        LOCATION_QUEUE_STORAGE_KEY,
        JSON.stringify(updates)
    );
};

const normalizeLocationUpdate = (location) => {
    const coords = location?.coords || {};

    if (!Number.isFinite(coords.latitude) || !Number.isFinite(coords.longitude) ||
        Math.abs(coords.latitude) > 90 || Math.abs(coords.longitude) > 180) {
        return null;
    }

    const timestamp = Number(location?.timestamp);
    return {
        latitude: coords.latitude,
        longitude: coords.longitude,
        altitude: coords.altitude ?? null,
        accuracy: coords.accuracy ?? null,
        heading: coords.heading ?? null,
        speed: coords.speed ?? null,
        timestamp: Number.isFinite(timestamp) && timestamp > 0 ? timestamp : Date.now(),
        mocked: location?.mocked ?? false,
        source: location?.source || 'expo-location-task',
    };
};

const getDriverId = async () => {
    const {data, error} = await supabase.auth.getSession();
    if (error) throw error;
    const sessionUser = data?.session?.user;
    if (sessionUser?.is_anonymous) return null;
    return sessionUser?.id || null;
};

export const setLocationTrackingDriver = async (driverId) => {
    if (driverId) {
        await AsyncStorage.setItem(LOCATION_DRIVER_STORAGE_KEY, driverId);
    } else {
        await AsyncStorage.removeItem(LOCATION_DRIVER_STORAGE_KEY);
    }
};

export const clearLocationQueue = () => withQueueLock(async () => {
    await AsyncStorage.removeItem(LOCATION_QUEUE_STORAGE_KEY);
    await setLocationTrackingDriver(null);
});

export const enqueueLocationUpdates = async (updates) => {
    if (!Array.isArray(updates) || updates.length === 0) {
        return true;
    }

    const driverId = await getDriverId().catch(async (error) => {
        const storedDriverId = await AsyncStorage.getItem(LOCATION_DRIVER_STORAGE_KEY);
        if (!storedDriverId) throw error;
        return storedDriverId;
    }) || await AsyncStorage.getItem(LOCATION_DRIVER_STORAGE_KEY);
    if (!driverId) {
        console.warn('Location update not queued: no authenticated tracking owner is available.');
        return false;
    }

    return withQueueLock(async () => {
        const queuedUpdates = await readQueuedLocationUpdates();
        const stampedUpdates = updates.map((update) => ({...update, driver_id: driverId}));
        const unique = new Map();
        for (const update of [...queuedUpdates, ...stampedUpdates]) {
            const key = JSON.stringify([update.driver_id, update.timestamp]);
            unique.delete(key);
            unique.set(key, update);
        }
        const nextQueue = [...unique.values()].slice(-MAX_QUEUED_LOCATION_UPDATES);

        await writeQueuedLocationUpdates(nextQueue);
        return true;
    });
};

export const flushLocationQueue = () => withQueueLock(async () => {
    const queuedUpdates = await readQueuedLocationUpdates();
    if (queuedUpdates.length === 0) return true;

    const networkState = await Network.getNetworkStateAsync();
    if (!networkState.isConnected || networkState.isInternetReachable === false) return false;

    const driverId = await getDriverId();
    if (!driverId) {
        throw new Error(t("Cannot sync location updates without an authenticated driver session."));
    }

    const ownUpdates = queuedUpdates.filter((update) => !update.driver_id || update.driver_id === driverId);
    if (ownUpdates.length === 0) {
        throw new Error(t("Queued location updates belong to a different driver."));
    }

    let remaining = queuedUpdates;
    const chunkSize = 25;
    for (let index = 0; index < ownUpdates.length; index += chunkSize) {
        const chunk = ownUpdates.slice(index, index + chunkSize);
        await uploadDriverLocationUpdatesV3(chunk);
        const uploaded = new Set(chunk);
        remaining = remaining.filter((update) => !uploaded.has(update));
        await writeQueuedLocationUpdates(remaining);
    }

    if (remaining.length > 0) {
        throw new Error(t("Queued location updates belong to a different driver."));
    }
    return true;
});

export const persistLocationBatch = async (locations) => {
    const normalizedUpdates = (Array.isArray(locations) ? locations : [])
        .map(normalizeLocationUpdate)
        .filter(Boolean);

    if (normalizedUpdates.length === 0) {
        return true;
    }

    const enqueued = await enqueueLocationUpdates(normalizedUpdates);
    if (!enqueued) return false;

    try {
        await flushLocationQueue();
    } catch (error) {
        console.warn('Location queue flush failed, updates remain queued:', error);
    }
    return true;
};