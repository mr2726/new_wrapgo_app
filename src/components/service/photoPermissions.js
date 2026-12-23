import {t} from '../../i18n/translate';
import {Alert, Linking} from 'react-native';
import * as ImagePicker from 'expo-image-picker';

export const showPhotoPermissionDenied = (permission, kind) => {
    const isCamera = kind === 'camera';
    const name = isCamera ? t("Camera") : t("Photo library");
    const purpose = isCamera ? t("take photos") : t("choose photos");

    if (permission.canAskAgain === false) {
        Alert.alert(
            t("{name} permission blocked", {name}),
            t("Open app settings and allow {name} access to {purpose}.", {name: t(name.toLowerCase()), purpose}),
            [
                {text: t("Cancel"), style: 'cancel'},
                {
                    text: t("Open settings"),
                    onPress: () => {
                        Linking.openSettings().catch((error) => {
                            Alert.alert(t("Could not open settings"), error?.message || t("Please open app settings manually."));
                        });
                    },
                },
            ]
        );
        return;
    }

    Alert.alert(t("Permission required"), t("Allow {name} access to {purpose}.", {name: t(name.toLowerCase()), purpose}));
};

export const requestPhotoPermission = async (kind) => {
    const permission = kind === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permission.granted) {
        showPhotoPermissionDenied(permission, kind);
    }

    return permission.granted;
};
