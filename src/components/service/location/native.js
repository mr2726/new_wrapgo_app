import {Platform} from 'react-native';
import {requireOptionalNativeModule} from 'expo-modules-core';

const getAndroidTracking = () => Platform.OS === 'android'
    ? requireOptionalNativeModule('WrapGoLocationForeground')
    : null;

export default getAndroidTracking;
