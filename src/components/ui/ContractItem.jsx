import {getLanguage, t} from '../../i18n/translate';
import React from "react";
import {View, Image, StyleSheet, Pressable, Alert} from "react-native";
import {Text} from './LocalizedText';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import {colors, typography} from "../../styles/theme";
import {Camera} from "../Icons";
import {supabase} from "../service/supabase";
import {contractDuration} from "../../utils/campaign";

// COMPONENTS
import {Button_} from "../ui/buttons";
import {
    getRegisteredServiceVisit,
    getServiceLocation,
    getVehicleWrapPhotos,
    uploadImageToStorage,
    updateVehicleWrapPhotos,
} from "../service/service";
import {openServiceNavigation} from "../../utils/serviceNavigation";
import {requestPhotoPermission} from "../service/photoPermissions";
// --------------------------------------------------------------

const normalizeStatus = (value) => String(value || '').trim().toLowerCase();

const photoPath = (value) => {
    if (typeof value !== 'string' || !value) return null;
    const marker = '/object/public/documents/';
    const index = value.indexOf(marker);
    return index === -1 ? value : value.slice(index + marker.length);
};

const existingPhoto = (cached, stored) =>
    photoPath(cached) && photoPath(cached) === photoPath(stored) ? cached : null;

const formatDateTimeLabel = (value) => {
    if (!value) {
        return '-';
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return '-';
    }

    return new Intl.DateTimeFormat(getLanguage() === 'hy' ? 'hy-AM' : 'en-US', {
        weekday: 'short',
        month: 'short',
        day: '2-digit',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
        timeZone: 'UTC',
    }).format(date);
};

export const ContractItem = ({data, status, signedAt, contractId, onStatusUpdated, setSelectedTab, userData}) => {
    const [leftSidePhoto, setLeftSidePhoto] = React.useState(null);
    const [rightSidePhoto, setRightSidePhoto] = React.useState(null);
    const [isUploading, setIsUploading] = React.useState(false);
    const [isServiceVisitRegistered, setIsServiceVisitRegistered] = React.useState(false);
    const [userId, setUserId] = React.useState(null);
    const [visitServiceId, setVisitServiceId] = React.useState(null);
    const [isPhotoStateLoading, setIsPhotoStateLoading] = React.useState(true);
    const [photoStateError, setPhotoStateError] = React.useState(null);

    const handleOpenMap = async () => {
        try {
            const services = await getServiceLocation();
            const service = services.find((s) => String(s.id) === String(visitServiceId)) || services[0];
            await openServiceNavigation(service);
        } catch (error) {
            Alert.alert(t("Map unavailable"), error?.message || t("Could not open the map."));
        }
    };

    const normalizedStatus = React.useMemo(() => normalizeStatus(status), [status]);
    const effectiveContractId = contractId ?? userData?.contractid ?? null;
    const isUnderReview = normalizedStatus === 'under review';
    const photoKey = userId && effectiveContractId != null
        ? `wrap-photos:${userId}:${effectiveContractId}:${userData?.carid || ''}`
        : null;

    React.useEffect(() => {
        const getUserId = async () => {
            const {data: {user}, error} = await supabase.auth.getUser();
            if (error || !user) {
                console.warn('[ContractItem] failed to authenticate for photos:', error?.message || t("User not found"));
                setPhotoStateError(t("Please sign in again to upload photos."));
                setIsPhotoStateLoading(false);
                return;
            }
            if (user) {
                setUserId(user.id);
            }
        };
        getUserId();
    }, []);

    React.useEffect(() => {
        let isMounted = true;
        setLeftSidePhoto(null);
        setRightSidePhoto(null);
        setPhotoStateError(null);
        setIsPhotoStateLoading(true);
        if (!photoKey) {
            if (userId) {
                setPhotoStateError(t("Contract ID is missing. Please reopen this page and try again."));
                setIsPhotoStateLoading(false);
            }
            return () => { isMounted = false; };
        }

        Promise.all([AsyncStorage.getItem(photoKey), getVehicleWrapPhotos(userData?.carid)]).then(async ([value, vehicle]) => {
            if (!isMounted) return;
            const photos = value ? JSON.parse(value) : {};
            const left = existingPhoto(photos.left, vehicle.left_img);
            const right = existingPhoto(photos.right, vehicle.right_img);
            if (value && (left !== (photos.left || null) || right !== (photos.right || null))) {
                await AsyncStorage.setItem(photoKey, JSON.stringify({left, right}));
            }
            if (!isMounted) return;
            setLeftSidePhoto(left);
            setRightSidePhoto(right);
        }).catch((error) => {
            console.warn('[ContractItem] failed to load photo progress:', error);
            if (isMounted) setPhotoStateError(t("Could not load photo progress. Please reopen this page and try again."));
        }).finally(() => {
            if (isMounted) setIsPhotoStateLoading(false);
        });
        return () => { isMounted = false; };
    }, [photoKey, userData?.carid]);

    React.useEffect(() => {
        let isMounted = true;

        const checkServiceVisitRegistration = async () => {
            if (!userData?.email || !effectiveContractId) {
                setIsServiceVisitRegistered(false);
                return;
            }

            try {
                const visit = await getRegisteredServiceVisit({
                    contractId: effectiveContractId,
                });
                if (isMounted) {
                    setIsServiceVisitRegistered(!!visit);
                    setVisitServiceId(visit?.service_id ?? null);
                }
            } catch (error) {
                console.warn('[ContractItem] failed to check service visit registration:', error?.message || error);
                if (isMounted) {
                    setIsServiceVisitRegistered(false);
                }
            }
        };

        checkServiceVisitRegistration();

        return () => {
            isMounted = false;
        };
    }, [userData?.email, effectiveContractId]);

    const openCameraAndUpload = async (side) => {
        if (!userId) {
            Alert.alert(t("User not authenticated"), t("Please sign in to upload wrap photos."));
            return;
        }

        try {
            setIsUploading(true);

            if (!await requestPhotoPermission('camera')) {
                return;
            }

            const cameraResult = await ImagePicker.launchCameraAsync({
                mediaTypes: ['images'],
                cameraType: ImagePicker.CameraType.back,
                allowsEditing: false,
                quality: 0.9,
            });

            if (cameraResult.canceled || !cameraResult.assets?.[0]?.uri) {
                return;
            }

            const timestamp = Date.now();
            const storagePath = `vehicle-documents/${userId}/wrap-${side}-${timestamp}.jpg`;

            const uploadResult = await uploadImageToStorage({
                uri: cameraResult.assets[0].uri,
                storagePath,
            });

            const uploadedUrl = uploadResult.publicUrl;
            const vehicle = await getVehicleWrapPhotos(userData?.carid);
            const nextLeftUrl = side === 'left' ? uploadedUrl : existingPhoto(leftSidePhoto, vehicle.left_img);
            const nextRightUrl = side === 'right' ? uploadedUrl : existingPhoto(rightSidePhoto, vehicle.right_img);

            const updateResult = await updateVehicleWrapPhotos({
                inviteCode: userData?.carid,
                leftImageUrl: nextLeftUrl,
                rightImageUrl: nextRightUrl,
                driverEmail: userData?.email,
                contractId: effectiveContractId,
            });

            setLeftSidePhoto(nextLeftUrl);
            setRightSidePhoto(nextRightUrl);
            try {
                await AsyncStorage.setItem(photoKey, JSON.stringify({left: nextLeftUrl, right: nextRightUrl}));
            } catch (error) {
                console.warn('[ContractItem] failed to save photo progress:', error);
                Alert.alert(t("Could not save photo progress"), t("The photo was uploaded, but its status may not be restored on this device."));
            }

            if (nextLeftUrl && nextRightUrl) {
                Alert.alert(t("Success"), t("Both photos uploaded. Contract status is now under review."));

                if (typeof onStatusUpdated === 'function') {
                    await onStatusUpdated(updateResult?.signedContract || null);
                }
            }
        } catch (error) {
            Alert.alert(t("Upload failed"), error?.message || t("Could not upload photo. Please try again."));
        } finally {
            setIsUploading(false);
        }
    };

    return (
        <View style={styles.container}>
            <View style={styles.headerRow}>
                <View style={styles.contractMeta}>
                    <Image source={{uri: data.document}} style={styles.image} />
                    <View style={styles.contractTextBlock}>
                        <Text style={styles.title} numberOfLines={1} ellipsizeMode="tail">{t(data.name)}</Text>
                        <Text style={styles.description} numberOfLines={1} ellipsizeMode="tail">{t(data.city)}</Text>
                    </View>
                </View>
                <View style={styles.status}>
                    <Text style={styles.statusText}>{t(status)}</Text>
                </View>
            </View>
            <View>
                <Text style={styles.title}>{t(status === "under review" ? t("The photos under review") : t("Go to wrapping"))}</Text>
                <Text style={styles.description}>{t("Contract duration: ")}{t(contractDuration(data?.duration))}</Text>
                {!!signedAt && <Text style={styles.description}>{t("Signed at: ")}{t(formatDateTimeLabel(signedAt))}</Text>}
            </View>

            {!isUnderReview && (
                <>
                    {photoStateError ? <Text style={styles.description}>{t(photoStateError)}</Text> : null}
                    <View style={[styles.photoButtons, {display: 'flex', flexDirection: 'row', justifyContent: 'space-between', marginTop: 10, marginBottom: 10}]}>
                        <Pressable style={styles.sidePick} onPress={() => openCameraAndUpload('left')} disabled={isUploading || isPhotoStateLoading || !!photoStateError || !!leftSidePhoto}>
                            <Camera width={30} height={30} />
                            <Text style={styles.sideText}>{t(leftSidePhoto ? t("Left photo uploaded") : t("Left Side"))}</Text>
                        </Pressable>
                        <Pressable style={styles.sidePick} onPress={() => openCameraAndUpload('right')} disabled={isUploading || isPhotoStateLoading || !!photoStateError || !!rightSidePhoto}>
                            <Camera width={30} height={30} />
                            <Text style={styles.sideText}>{t(rightSidePhoto ? t("Right photo uploaded") : t("Right Side"))}</Text>
                        </Pressable>
                    </View>

                    {isServiceVisitRegistered ? (
                        <Button_
                            title={t("Open Map")}
                            onPress={handleOpenMap}
                            style={{marginTop: 10}}
                            disabled={isUploading}
                        />
                    ) : (
                        <Button_
                            title={t("Register service visit")}
                            onPress={() => setSelectedTab("service_visit")}
                            style={{marginTop: 10}}
                            disabled={isUploading}
                        />
                    )}
                </>
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        padding: 15,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        backgroundColor: colors.surface,
        borderRadius: 8,
        marginBottom: 10,
    },
    headerRow: {
        display: 'flex',
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 10,
    },
    contractMeta: {
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        flex: 1,
        minWidth: 0,
    },
    contractTextBlock: {
        flex: 1,
        minWidth: 0,
    },
    title: {
        fontSize: 16,
        fontWeight: 'bold',
        color: colors.textPrimary,
    },
    image: {
        width: 50,
        height: 50,
        borderRadius: 25,
    },
    description: {
        fontSize: 14,
        color: colors.textSecondary,
    },
    status: {
        marginTop: 10,
        borderStyle: 'solid',
        borderWidth: 1,
        borderColor: "#FFC107",
        padding: 5,
        paddingHorizontal: 10,
        borderRadius: 100,
        alignItems: 'center',
        marginLeft: 10,
        flexShrink: 0,
    },
    statusText: {
        fontSize: 12,
        color: colors.textPrimary,
        fontFamily: typography.familyRegular,
    },
    sidePick: {
        flex: 1,
        width: 100,
        height: 100,
        padding: 10,
        borderWidth: 1,
        borderColor: colors.borderLight,
        borderRadius: 8,
        alignItems: 'center',
        marginRight: 10,
        display: 'flex',
        justifyContent: 'center',
        alignContent: 'center',
    },
    sideText: {
        color: colors.textPrimary,
        fontFamily: typography.familyRegular,
    }
});