import {t} from '../../../i18n/translate';
import * as Location from 'expo-location';

export const LOCATION_TASK_NAME = 'wrapgo-background-location-task';
export const LOCATION_QUEUE_STORAGE_KEY = 'wrapgo-location-update-queue';
export const LOCATION_PERMISSION_REQUESTED_KEY = 'wrapgo-location-permission-requested';
export const LOCATION_DRIVER_STORAGE_KEY = 'wrapgo-location-driver';
export const MAX_QUEUED_LOCATION_UPDATES = 10000;

export const LOCATION_TASK_OPTIONS = {
    accuracy: Location.Accuracy.High,
    activityType: Location.ActivityType.AutomotiveNavigation,
    deferredUpdatesDistance: 0,
    deferredUpdatesInterval: 0,
    deferredUpdatesTimeout: 0,
    distanceInterval: 0,
    mayShowUserSettingsDialog: true,
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: true,
    timeInterval: 15000,
    foregroundService: {
        killServiceOnDestroy: false,
        notificationTitle: t("WrapGo location tracking is active"),
        notificationBody: t("Driver GPS updates continue while the app is in the background."),
        notificationColor: '#39FF14',
    },
};