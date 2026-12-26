import {t} from '../../i18n/translate';
import {Image, ScrollView, StyleSheet} from 'react-native';
import {Text} from '../../components/ui/LocalizedText';
import React from 'react';
import * as ImagePicker from 'expo-image-picker';
import {colors, spacing, typography} from '../../styles/theme';

// COMPONENTS
import {UploadDocuments} from '../../components/ui/upload';
// ------------------------------------------------------------------------

// SERVICE
import {signedUrl, uploadImageToStorage} from '../../components/service/service';
import {requestPhotoPermission} from '../../components/service/photoPermissions';
import {supabase} from '../../components/service/supabase';
// ------------------------------------------------------------------------

const STORAGE_BUCKET = 'documents';

const getFileExtension = (uri = '') => {
    const cleaned = uri.split('?')[0];
    const parts = cleaned.split('.');
    return parts.length > 1 ? parts[parts.length - 1].toLowerCase() : 'jpg';
};

export default function VehicleDocuments({collectedData, setCollectedData, validationErrors = {}, useSignedPreview = false}) {
    const [documents, setDocuments] = React.useState(() => ({
        frontView: collectedData.vehicleRegistrationDoc?.frontView ?? null,
        backView: collectedData.vehicleRegistrationDoc?.backView ?? null,
    }));
    const [uploading, setUploading] = React.useState({
        front: false,
        back: false,
    });
    const [error, setError] = React.useState('');

    const onPressPhoto = async (side) => {
        setError('');
        setUploading((prev) => ({...prev, [side]: true}));

        try {
            const hasPermission = await requestPhotoPermission('camera');
            if (!hasPermission) {
                setError(t("Camera permission is required to take document photos."));
                return;
            }

            const pickerResult = await ImagePicker.launchCameraAsync({
                mediaTypes: ['images'],
                allowsEditing: false,
                quality: 0.9,
            });

            if (pickerResult.canceled || !pickerResult.assets?.length) {
                return;
            }

            const asset = pickerResult.assets[0];
            const extension = getFileExtension(asset.uri);
            const {data: {user}, error: authError} = await supabase.auth.getUser();
            if (authError) throw authError;
            if (!user?.id) throw new Error(t("Please sign in again to upload your documents."));
            const timestamp = Date.now();
            const storagePath = `vehicle-documents/${user.id}/${side}-${timestamp}.${extension}`;

            const uploaded = await uploadImageToStorage({
                uri: asset.uri,
                storagePath,
                bucket: STORAGE_BUCKET,
                contentType: asset.mimeType || `image/${extension}`,
            });

            const key = side === 'front' ? 'frontView' : 'backView';
            if (!uploaded.publicUrl) throw new Error(t("Could not get the public link for your document."));
            let preview = uploaded.publicUrl;
            if (useSignedPreview) {
                try {
                    preview = await signedUrl(uploaded.path);
                    if (!preview) throw new Error(t("No preview URL was returned."));
                } catch (previewError) {
                    console.warn('[VehicleDocuments] Signed preview unavailable; using public link:', previewError);
                    preview = uploaded.publicUrl;
                }
            }
            setDocuments((prev) => ({...prev, [key]: preview}));
            setCollectedData((prev) => ({
                ...prev,
                vehicleRegistrationDoc: {...prev.vehicleRegistrationDoc, [key]: uploaded.publicUrl},
            }));
        } catch (uploadError) {
            setError(uploadError?.message || t("Failed to save document photo. Please try again."));
        } finally {
            setUploading((prev) => ({...prev, [side]: false}));
        }
    };

    return (
        <ScrollView
            style={styles.screen}
            contentContainerStyle={styles.content}
            showsVerticalScrollIndicator={false}
        >
            <UploadDocuments
                insideText={uploading.front ? t("Saving front photo...") : t("Take a photo of the front of your\nvehicle registration")}
                onPress={() => onPressPhoto('front')}
                disabled={uploading.front || uploading.back}
                loading={uploading.front}
                icon="camera"
            />
            {documents.frontView ? (
                <Image source={{uri: documents.frontView}} style={styles.preview} resizeMode="cover" />
            ) : null}

            <UploadDocuments
                insideText={uploading.back ? t("Saving back photo...") : t("Take a photo of the back of your\nvehicle registration")}
                onPress={() => onPressPhoto('back')}
                disabled={uploading.front || uploading.back}
                loading={uploading.back}
                icon="camera"
                style={{marginTop: spacing.lg}}
            />
            {documents.backView ? (
                <Image source={{uri: documents.backView}} style={styles.preview} resizeMode="cover" />
            ) : null}

            {validationErrors.vehicleRegistrationDoc ? (
                <Text style={styles.errorText}>{t(validationErrors.vehicleRegistrationDoc)}</Text>
            ) : null}
            {error ? <Text style={styles.errorText}>{t(error)}</Text> : null}
        </ScrollView>
        
    );

}

const styles = StyleSheet.create({
    screen: {
        flex: 1,
        padding: spacing.lg,
        backgroundColor: colors.background,
        width: '100%',
    },
    content: {
        paddingBottom: 100,
    },
    errorText: {
        color: colors.error,
        marginTop: spacing.sm,
        textAlign: 'right',
        fontSize: typography.sizeSm + 1,
        fontFamily: typography.familyRegular,
    },
    preview: {
        width: '100%',
        height: 190,
        marginTop: spacing.sm,
        borderRadius: 12,
    },
});
