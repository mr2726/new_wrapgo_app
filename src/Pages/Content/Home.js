import {getLanguage, getLocale, t} from '../../i18n/translate';
import {View, ScrollView, Image, StyleSheet} from 'react-native';
import {Text} from '../../components/ui/LocalizedText';
import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {supabase} from '../../components/service/supabase';
import {Feather} from '@expo/vector-icons';
import {colors} from '../../styles/theme';
import {contractPeriod, isDriverWrapped} from '../../utils/campaign';
import {useContractVehicle} from '../../utils/useContractVehicle';
import {normalizeWeeklyStat} from '../../utils/weeklyStat';
import {isDriverVerificationPending, isDriverVerificationRejected} from '../../utils/driverStatus';
import {useDriver} from '../../state/DriverContext';

// COMPONENTS
import {Week} from '../../components/ui/Week';
import HowItWorks from '../../components/screens/HowItWorks';
import {StatusBar_} from '../../components/ui/statusBar';
import { StatsInfo } from '../../components/ui/StatsInfo';
// ----------------------------------------------------------

// SCREENS
import Loading from '../../components/screens/Loading';
// ----------------------------------------------------------

// UI
import {Button_} from '../../components/ui/buttons';
// ----------------------------------------------------------

// SERVICES
import {getTasks, getCampaignById, getSignedContracts} from '../../components/service/service';
// ----------------------------------------------------------

const MS_PER_DAY = 1000 * 60 * 60 * 24;

const formatTaskMetric = (value, fieldName) => {
    const numericValue = Number(value) || 0;
    const normalizedFieldName = String(fieldName || '').toLowerCase();

    if (normalizedFieldName.includes('distance') || normalizedFieldName.includes('km')) {
        return `${numericValue.toFixed(1)} km`;
    }

    if (normalizedFieldName.includes('hourse') || normalizedFieldName.includes('hours')) {
        return `${numericValue.toFixed(1)} h`;
    }

    return String(numericValue.toFixed(1));
};

const formatDateLabel = (dateValue) => {
    if (!(dateValue instanceof Date) || Number.isNaN(dateValue.getTime())) {
        return '-';
    }

    return new Intl.DateTimeFormat(getLanguage() === 'en' ? 'en-GB' : getLocale(), {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
    }).format(dateValue);
};

const buildContractTaskProgress = (campaign, driver, signedContract, vehicle) => {
    const {start: startDate, end: endDate} = contractPeriod(campaign?.duration, driver, campaign?.id, signedContract, vehicle);

    if (!startDate) {
        return {
            value: 0,
            description: t("Starts when your vehicle is wrapped; start date not recorded yet"),
            rightText: '0%',
        };
    }

    if (!endDate || Number.isNaN(endDate.getTime())) {
        return {
            value: 0,
            description: t("Campaign duration is not available"),
            rightText: '0%',
        };
    }

    const nowTime = Date.now();
    const startTime = startDate.getTime();
    const endTime = endDate.getTime();
    const totalMs = Math.max(1, endTime - startTime);
    const elapsedMs = Math.max(0, nowTime - startTime);
    const progressPercent = Math.max(0, Math.min(100, (elapsedMs / totalMs) * 100));
    const daysLeft = Math.max(0, Math.ceil((endTime - nowTime) / MS_PER_DAY));

    return {
        value: progressPercent,
        description: `${formatDateLabel(startDate)} - ${formatDateLabel(endDate)}`,
        rightText: nowTime >= endTime ? t("Completed") : t("{days}d left", {days: daysLeft}),
    };
};

export default function Home({setLocalPage, onSessionExpired}) {
    const [showHowItWorks, setShowHowItWorks] = React.useState(false);
    const [tasks, setTasks] = React.useState(null);
    const [campaign, setCampaign] = React.useState(null);
    const [signedContract, setSignedContract] = React.useState(null);
    const {driver: userData, refresh: refreshDriver, loading: driverLoading, loadError: driverLoadError} = useDriver();
    const vehicle = useContractVehicle(userData);
    const verificationPending = isDriverVerificationPending(userData?.status);
    const verificationRejected = isDriverVerificationRejected(userData?.status);
    const verificationBlocked = verificationPending || verificationRejected;

    const mapCoordinate = React.useMemo(() => {
        const latitude = Number(userData?.lat);
        const longitude = Number(userData?.lan);

        if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
            return null;
        }

        return {
            latitude,
            longitude,
        };
    }, [userData?.lat, userData?.lan]);

    const resolvedTasks = React.useMemo(() => {
        if (!Array.isArray(tasks) || !userData) {
            return [];
        }

        return tasks.map((task) => {
            const targetColumnFromTaskTarget = String(task?.task_target || '').trim();
            const targetColumnFromLegacyField = String(task?.task_value_column_name || '').trim();

            let valueColumnName = targetColumnFromTaskTarget;

            if (!valueColumnName || !(valueColumnName in userData)) {
                valueColumnName = targetColumnFromLegacyField;
            }

            const currentValue = Number(userData?.[valueColumnName]) || 0;
            const numericTarget = Number(task?.task_target);
            const hasNumericTarget = Number.isFinite(numericTarget) && numericTarget > 0;
            const progressPercent = hasNumericTarget
                ? (currentValue / numericTarget) * 100
                : Math.max(0, Math.min(100, currentValue));

            return {
                ...task,
                valueColumnName,
                currentValue,
                taskTarget: hasNumericTarget ? numericTarget : null,
                progressPercent: Math.max(0, Math.min(100, progressPercent)),
                leftLabel: hasNumericTarget
                    ? `${formatTaskMetric(currentValue, valueColumnName)} / ${formatTaskMetric(numericTarget, valueColumnName)}`
                    : formatTaskMetric(currentValue, valueColumnName),
                rightText: hasNumericTarget
                    ? `${Math.max(0, Math.min(100, progressPercent)).toFixed(0)}%`
                    : formatTaskMetric(currentValue, valueColumnName),
            };
        });
    }, [tasks, userData]);

    const contractTaskProgress = React.useMemo(() => {
        if (!campaign) {
            return {
                value: 0,
                description: t("Campaign is not assigned"),
                rightText: '0%',
            };
        }

        const matchingContract = signedContract?.contract_id == null || String(signedContract.contract_id) === String(campaign.id)
            ? signedContract : null;
        return buildContractTaskProgress(campaign, userData, matchingContract, vehicle);
    }, [campaign, userData?.active_contract_id, signedContract, vehicle?.wraped, vehicle?.wraped_at, getLanguage()]);

    const normalizedSignedContractStatus = React.useMemo(
        () => String(signedContract?.status || '').trim().toLowerCase(),
        [signedContract?.status]
    );

    const hasAnySignedContract = normalizedSignedContractStatus !== '';

    const hasActiveSignedContract =
        userData?.active_contract_id != null && (normalizedSignedContractStatus === 'active' || isDriverWrapped(vehicle));

    React.useEffect(() => {
        let active = true;
        const loadActiveCampaign = async () => {
            if (!hasActiveSignedContract) {
                setCampaign(null);
                return;
            }

            setCampaign(null);
            try {
                const campaignData = await getCampaignById(userData?.active_contract_id);
                if (active) setCampaign(campaignData);
            } catch (campaignError) {
                console.log('[Campaign] fetch failed:', campaignError?.message || campaignError);
                if (active) setCampaign(null);
            }
        };

        loadActiveCampaign();
        return () => { active = false; };
    }, [hasActiveSignedContract, userData?.active_contract_id]);

    React.useEffect(() => {
        const loadPreferences = async () => {
            try {
                const completed = await AsyncStorage.getItem(
                    'howItWorksCompleted'
                );
                setShowHowItWorks(completed !== 'true');
            } catch (error) {
                console.log('[Home] Could not load onboarding preference:', error?.message || error);
            }
        };

        const loadTasks = async () => {
            try {
                const tasks = await getTasks();
                setTasks(tasks);
                if (tasks.length === 0) {
                    console.log(
                        '[Tasks] empty result. Check Supabase RLS and task assignment fields (user_id/userid/driver_email/email/fleet/carid).'
                    );
                }
            } catch (tasksError) {
                console.log('[Tasks] fetch failed:', tasksError?.message || tasksError);
            }
        };

        const checkSession = async () => {
            try {
                const {data, error} = await supabase.auth.getUser();
                if (error) {
                    if (error.name === 'AuthSessionMissingError' || error.status === 401) {
                        onSessionExpired?.();
                    } else {
                        console.log('[Home] Could not verify session:', error.message || error);
                    }
                } else if (!data?.user) {
                    onSessionExpired?.();
                }
            } catch (error) {
                console.log('[Home] Could not verify session:', error?.message || error);
            }
        };

        loadPreferences();
        loadTasks();
        checkSession();
    }, [onSessionExpired]);

    // Load signed contracts when userData becomes available
    React.useEffect(() => {
        if (!userData?.email) return;
        
        let active = true;
        setSignedContract(null);
        const loadContracts = async () => {
            try {
                const signedContracts = await getSignedContracts({email: userData?.email});
                const rows = signedContracts || [];
                const current = rows.find((row) => userData?.active_contract_id != null
                    && String(row?.contract_id) === String(userData.active_contract_id))
                    || rows.find((row) => String(row?.status || '').trim().toLowerCase() === 'active')
                    || rows[0] || null;
                if (active) setSignedContract(current);
            } catch (signedContractError) {
                console.log('[Signed contracts] fetch failed:', signedContractError?.message || signedContractError);
                if (active) setSignedContract(null);
            }
        };
        
        loadContracts();
        return () => { active = false; };
    }, [userData?.email, userData?.active_contract_id, vehicle?.wraped, vehicle?.wraped_at]);

    if (!userData && (driverLoadError || !driverLoading)) {
        const hasDriverSession = typeof refreshDriver === 'function';
        return (
            <View style={styles.errorScreen}>
                <Text style={styles.errorText}>{t(driverLoadError || (hasDriverSession
                    ? t("Your driver profile is not available yet. Please retry.")
                    : t("Please sign in again to load your driver profile.")))}</Text>
                <Button_
                    title={hasDriverSession ? t("Retry") : t("Sign In")}
                    onPress={hasDriverSession ? refreshDriver : onSessionExpired}
                />
            </View>
        );
    }

    if (!userData && driverLoading) {
        return <Loading />;
    }
    const text = t("Your Profile in Review, Please wait\nfor the verification process to complete.");
    return (
        <ScrollView contentContainerStyle={{paddingBottom: 16}} showsVerticalScrollIndicator={false}>
            <View style={styles.header}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    {userData?.selfie ? (
                        <Image source={{uri: userData.selfie}} style={styles.selfie} />
                    ) : (
                        <View style={styles.selfiePlaceholder}>
                            <Feather name="user" size={20} color={colors.textSecondary} />
                        </View>
                    )}
                    <Text style={[styles.text, { marginLeft: 8 }]}>{t("Welcome,")} {t(userData?.name || t("Driver"))}</Text>
                </View>
            </View>
            <Week />
            {driverLoadError && (
                <View style={{alignItems: 'center', marginTop: 20, gap: 12}}>
                    <Text style={styles.infoText}>{t(driverLoadError)}</Text>
                    {!verificationPending && typeof refreshDriver === 'function' && (
                        <Button_ title={t("Retry")} onPress={refreshDriver} />
                    )}
                </View>
            )}
            {
                verificationPending && (
                    <StatusBar_ 
                        style={{ marginTop: 25 }}
                        title={t("Verification Needed")}
                        description={t(text)}
                        icon="alert-triangle"
                        color="#DC362E"
                        onPress={() => alert(text)}
                    />
                )
            }
            {verificationRejected && (
                <StatusBar_
                    style={{marginTop: 25, height: 70}}
                    title={t("Verification Rejected")}
                    description={t("Your verification was rejected. Tap to retake your document photos.")}
                    icon="alert-triangle"
                    actionIcon="chevron-right"
                    color="#DC362E"
                    onPress={() => setLocalPage('verification-documents')}
                />
            )}

            {(!verificationBlocked && hasActiveSignedContract) && (
                <>
                    {/* <Map coordinate={mapCoordinate} /> */}

                    <View>
                        <Text style={styles.sectionTitle}>{t("Contract Forecast")}</Text>
                        <StatsInfo 
                            title={t("Contract Task")}
                            value={contractTaskProgress.value}
                            description={t(contractTaskProgress.description)}
                            rightText={contractTaskProgress.rightText}
                        />
                    </View>
                    {resolvedTasks.length > 0 && (
                        <View>
                            <Text style={styles.sectionTitle}>{t("Bonus Tasks")}</Text>
                            {resolvedTasks.map((task) => (
                                <StatsInfo 
                                    key={task.id}
                                    title={t(task.task_name)}
                                    value={task.progressPercent}
                                    description={`${task.leftLabel}`}
                                    rightText={task.rightText}
                                />
                            ))}
                        </View>
                    )}
                </>
            )}

            {verificationPending && (
                <View style={{alignItems: 'center', marginTop: 20, gap: 12}}>
                    <Text style={styles.infoText}>{t("Your Profile under Verification. It can take up to 48 hours.")}</Text>
                    {typeof refreshDriver === 'function' && (
                        <Button_ title={t("Refresh status")} onPress={refreshDriver} loading={driverLoading} />
                    )}
                </View>
            )}

            {!verificationBlocked && hasAnySignedContract && !hasActiveSignedContract && !isDriverWrapped(vehicle) && (
                <View style={{alignItems: 'center', marginTop: 20, gap: 12}}>
                    <Text style={styles.infoText}>{t("Your contract is waiting for the wrap. Book a service visit to continue.")}</Text>
                    <Button_ title={t("Open Contracts")} onPress={() => setLocalPage('contracts')} />
                </View>
            )}

            {!verificationRejected && !hasAnySignedContract && (
                <View style={{display: 'flex', alignItems: 'center', marginTop: 20}}>
                    <Text style={styles.infoText}>{t("You don't have a contract yet. Please contact your fleet manager.")}</Text>
                </View>
            )}






            {showHowItWorks && (
                <HowItWorks
                    onComplete={async () => {
                        await AsyncStorage.setItem(
                            'howItWorksCompleted',
                            'true'
                        );

                        setShowHowItWorks(false);
                    }}
                />
            )}
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    text: {
        fontSize: 16,
        color: '#fff',
        fontFamily: 'LufgaRegular',
    },

    errorScreen: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 24,
        gap: 16,
    },

    errorText: {
        fontSize: 15,
        color: '#fff',
        fontFamily: 'LufgaRegular',
        textAlign: 'center',
    },

    infoText: {
        fontSize: 14,
        color: '#fff',
        fontFamily: 'LufgaRegular',
        textAlign: 'center',
    },

    header: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 16,
    },
    selfie: {
        width: 50,
        height: 50,
        borderRadius: 25,
    },
    selfiePlaceholder: {
        width: 50,
        height: 50,
        borderRadius: 25,
        backgroundColor: '#202020',
        borderWidth: 1,
        borderColor: '#151515',
        justifyContent: 'center',
        alignItems: 'center',
    },
    sectionTitle: {
        fontSize: 18,
        fontFamily: 'LufgaMedium',
        color: '#fff',
        marginTop: 20,
    },
});