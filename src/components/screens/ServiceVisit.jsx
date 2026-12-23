import {getLanguage, t} from '../../i18n/translate';
import {View, StyleSheet, Image, Alert} from "react-native";
import {Text} from '../ui/LocalizedText';
import React, {useEffect} from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {colors} from "../../styles/theme";

import {MapMark} from '../Icons';
import {Button_} from "../ui/buttons";
import {ServiceDateTimePicker} from "../ui/ServiceDateTimePicker";
import {Selector_} from "../ui/selectors";

import {getServiceLocation, sendServiceVisit, getRegisteredServiceVisit} from "../service/service";
import {buildCoordinate, openServiceNavigation} from "../../utils/serviceNavigation";
import {isFutureVisit, nextVisitMinute} from "../../utils/serviceVisitTime";

const pendingDraftWrites = new Map();

const formatDateTime = (value) => {
    const safeValue = value instanceof Date ? value : new Date();

    const day = String(safeValue.getDate()).padStart(2, '0');
    const month = String(safeValue.getMonth() + 1).padStart(2, '0');
    const year = safeValue.getFullYear();

    const formattedTime = safeValue.toLocaleTimeString(getLanguage() === 'hy' ? 'hy-AM' : 'en-US', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
    });

    return `${day}/${month}/${year} ${formattedTime}`;
};

const pickValue = (...values) => {
    for (const value of values) {
        if (value == null) {
            continue;
        }

        const normalized = String(value).trim();

        if (normalized) {
            return normalized;
        }
    }

    return t("Not specified");
};

const normalizeServiceOptions = (services) => (Array.isArray(services) ? services : [])
    .map((service, index) => ({
        value: String(service?.id ?? service?.service_id ?? service?.name ?? index),
        label: String(service?.name ?? service?.title ?? service?.city ?? t("Service {number}", {number: index + 1})),
        coordinate: buildCoordinate(service),
        raw: service,
    }));

export const ServiceVisit = ({contract, contractId, userId}) => {
    const [serviceLocation, setServiceLocation] = React.useState([]);
    const [selectedService, setSelectedService] = React.useState(null);
    const [visitDateTime, setVisitDateTime] = React.useState(nextVisitMinute);
    const [serviceLocationError, setServiceLocationError] = React.useState(null);
    const [isServiceLocationLoading, setIsServiceLocationLoading] = React.useState(true);
    const [isSubmitting, setIsSubmitting] = React.useState(false);
    const [isRegistered, setIsRegistered] = React.useState(false);
    const [isVisitLoading, setIsVisitLoading] = React.useState(true);
    const [visitError, setVisitError] = React.useState(null);
    const [expiredDraft, setExpiredDraft] = React.useState(false);
    const draftKey = userId && contractId != null ? `service-visit-date:${userId}:${contractId}` : null;

    const serviceOptions = React.useMemo(() => normalizeServiceOptions(serviceLocation), [serviceLocation, getLanguage()]);
    const selectedServiceOption = React.useMemo(
        () => serviceOptions.find((option) => option.raw === selectedService) || serviceOptions[0] || null,
        [selectedService, serviceOptions]
    );

    useEffect(() => {
        let isMounted = true;

        const fetchServiceLocation = async () => {
            try {
                const location = await getServiceLocation();

                if (!isMounted) {
                    return;
                }

                const normalizedLocation = Array.isArray(location)
                    ? location
                    : Array.isArray(location?.data)
                        ? location.data
                        : location
                            ? [location]
                            : [];

                setServiceLocation(normalizedLocation);
                setSelectedService((currentService) => currentService || normalizedLocation[0] || null);
                setServiceLocationError(null);
            } catch (error) {
                if (!isMounted) {
                    return;
                }

                console.warn('Failed to load wrap_services:', error);
                setServiceLocation([]);
                setServiceLocationError(error?.message || t("Failed to load services."));
            } finally {
                if (isMounted) {
                    setIsServiceLocationLoading(false);
                }
            }
        };

        fetchServiceLocation();

        return () => {
            isMounted = false;
        };
    }, [contract]);

    useEffect(() => {
        let isMounted = true;

        setIsVisitLoading(true);
        setVisitError(null);
        setExpiredDraft(false);
        setIsRegistered(false);

        if (!contract || !draftKey) {
            if (contract) {
                setVisitError(t("Could not identify your contract or account. Please reopen this page."));
                setIsVisitLoading(false);
            }
            return undefined;
        }

        const loadVisit = async () => {
            try {
                await pendingDraftWrites.get(draftKey);
                const [visit, draft] = await Promise.all([
                    getRegisteredServiceVisit({contractId}),
                    AsyncStorage.getItem(draftKey),
                ]);
                if (!isMounted) return;

                if (visit) {
                    setIsRegistered(true);
                    setVisitDateTime(new Date(visit.visit_at));
                    const registeredService = serviceLocation.find((s) => String(s.id) === String(visit.service_id));
                    setSelectedService(registeredService || null);
                } else {
                    const savedDate = draft ? new Date(draft) : null;
                    setExpiredDraft(!!draft && !isFutureVisit(savedDate));
                    setVisitDateTime(isFutureVisit(savedDate) ? savedDate : nextVisitMinute());
                }
            } catch (error) {
                console.warn('Failed to load service visit:', error);
                if (isMounted) setVisitError(t("Could not load your service visit. Please reopen this page and try again."));
            } finally {
                if (isMounted) setIsVisitLoading(false);
            }
        };
        loadVisit();

        return () => {
            isMounted = false;
        };
    }, [contract, contractId, draftKey, serviceLocation]);

    const handleDateChange = (date) => {
        setVisitDateTime(date);
        setExpiredDraft(false);
        const write = (pendingDraftWrites.get(draftKey) || Promise.resolve())
            .then(() => AsyncStorage.setItem(draftKey, date.toISOString()))
            .catch((error) => {
                console.warn('Failed to save service visit date:', error);
                Alert.alert(t("Could not save date"), t("Your selected date may not be restored. Please try again."));
            })
            .finally(() => {
                if (pendingDraftWrites.get(draftKey) === write) pendingDraftWrites.delete(draftKey);
            });
        pendingDraftWrites.set(draftKey, write);
    };

    const handleOpenMap = React.useCallback(async () => {
        try {
            await openServiceNavigation(selectedService);
        } catch (error) {
            Alert.alert(t("Map unavailable"), error?.message || t("Could not open the map."));
        }
    }, [selectedService]);

    const handleSendServiceVisit = React.useCallback(async () => {
        if (isSubmitting) {
            return;
        }

        const targetService = selectedService || serviceLocation[0] || null;

        if (!targetService) {
            Alert.alert(t("Service not selected"), t("Please select a service first."));
            return;
        }
        if (!isFutureVisit(visitDateTime)) {
            Alert.alert(t("Invalid visit time"), t("Please select a date and time in the future."));
            return;
        }

        setIsSubmitting(true);

        try {
            await sendServiceVisit({
                serviceId: targetService.id,
                contractId,
                visitAt: visitDateTime,
            });

            setIsRegistered(true);
            Alert.alert(t("Success"), t("Service visit details sent successfully."));
        } catch (error) {
            console.warn('Failed to send service visit details:', error);
            Alert.alert(t("Send failed"), error?.message || t("Could not send service visit details."));
        } finally {
            setIsSubmitting(false);
        }
    }, [contractId, isSubmitting, selectedService, serviceLocation, visitDateTime]);

    if (!contract) {
        return (
            <View style={styles.container}>
                <Text style={styles.title}>{t("Service Visit Contracts")}</Text>
                <Text style={styles.secondaryText}>{t("No service visit contract found yet.")}</Text>
            </View>
        );
    }

    return (
        <View style={styles.container}>
            <View style={styles.scrollContent}>
            <View style={{flexDirection: 'row', alignItems: 'center', gap: 10}}>
                <Image source={{uri: contract.document}} style={styles.image} />
                <View>
                    <Text style={styles.title}>{t(contract.name)}</Text>
                    <Text style={styles.secondaryText}>{t(contract.city)}</Text>
                </View>
            </View>
            <View style={{flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 10}}>
                <MapMark style={{marginTop: 10}} width={20} height={20} fill={colors.primary} />
                <Text style={styles.secondaryText}>{t("Service Center Location")}</Text>
            </View>
            {isRegistered ? (
                <Text style={styles.secondaryText}>{t(selectedService?.name || t("Service location unavailable"))}</Text>
            ) : (
                <Selector_
                    label={t("Select service")}
                    options={serviceOptions}
                    value={selectedServiceOption}
                    onValueChange={(option) => setSelectedService(option.raw)}
                />
            )}
            {isServiceLocationLoading ? (
                <Text style={styles.secondaryText}>{t("Loading services...")}</Text>
            ) : null}
            {serviceLocationError ? (
                <Text style={styles.errorText}>{t(serviceLocationError)}</Text>
            ) : null}
            {visitError ? <Text style={styles.errorText}>{t(visitError)}</Text> : null}
            {expiredDraft ? <Text style={styles.errorText}>{t("Your saved date has passed. Please choose a new date and time.")}</Text> : null}

            {isVisitLoading ? (
                <Text style={styles.secondaryText}>{t("Loading service visit...")}</Text>
            ) : isRegistered ? (
                <Text style={styles.secondaryText}>{t("Visit:")} {t(formatDateTime(visitDateTime))}</Text>
            ) : !visitError ? (
                <ServiceDateTimePicker
                    label={t("Date and time")}
                    value={visitDateTime}
                    onChange={handleDateChange}
                    minimumDate={new Date()}
                />
            ) : null}

            {!isVisitLoading && isRegistered ? (
                <Button_
                    title={t("Open Map")}
                    onPress={handleOpenMap}
                    disabled={!selectedService}
                    style={styles.submitButton}
                />
            ) : !isVisitLoading ? (
                <Button_
                    title={isSubmitting ? t("Sending...") : t("Send to service")}
                    onPress={handleSendServiceVisit}
                    disabled={!!visitError || isSubmitting || isServiceLocationLoading || serviceLocation.length === 0}
                    style={styles.submitButton}
                />
            ) : null}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    image: {
        width: 50,
        height: 50,
        borderRadius: 25,
    },
    container: {
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        backgroundColor: colors.surface,
        borderRadius: 8,
        // marginBottom: 80,
        overflow: 'hidden',
    },
    scrollContent: {
        paddingHorizontal: 15,
        paddingBottom: 16,
        paddingTop: 0,
    },
    title: {
        fontSize: 16,
        fontWeight: 'bold',
        color: colors.textPrimary,
    },
    secondaryText: {
        fontSize: 14,
        color: colors.textSecondary,
    },
    errorText: {
        marginTop: 8,
        fontSize: 12,
        color: '#ff7a7a',
    },
    submitButton: {
        marginTop: 16,
        marginBottom: 6,
    },
});