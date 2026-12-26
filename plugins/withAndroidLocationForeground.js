const {AndroidConfig, withAndroidManifest} = require('expo/config-plugins');

const withAndroidLocationForeground = (config) => withAndroidManifest(config, (config) => {
    const manifest = config.modResults;
    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(manifest);
    manifest.manifest['uses-permission'] = (manifest.manifest['uses-permission'] || []).filter(
        (permission) => permission.$['android:name'] !== 'android.permission.ACCESS_BACKGROUND_LOCATION'
    );
    if (!application.service) application.service = [];
    const name = 'expo.modules.locationforeground.LocationForegroundService';
    const service = application.service.find((service) => service.$['android:name'] === name);
    const attributes = {
        'android:name': name,
        'android:exported': 'false',
        'android:foregroundServiceType': 'location',
        'tools:node': 'replace',
    };
    if (service) Object.assign(service.$, attributes);
    else application.service.push({$: attributes});
    return config;
});

module.exports = withAndroidLocationForeground;
