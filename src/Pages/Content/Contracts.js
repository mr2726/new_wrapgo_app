import {t} from '../../i18n/translate';
import {AppState, View, StyleSheet, ScrollView, Pressable} from "react-native";
import {Text} from '../../components/ui/LocalizedText';
import React, {useCallback, useEffect, useMemo, useState} from "react";
import {colors} from "../../styles/theme";
import AsyncStorage from '@react-native-async-storage/async-storage';
import {useDriver} from "../../state/DriverContext";
import {useContractVehicle} from "../../utils/useContractVehicle";

// COMPONENTS
import {SegmentedControl_} from "../../components/ui/segmentedControl";
import {TopControl} from "../../components/ui/topControl";
import {ContractItem} from "../../components/ui/ContractItem";
import {ActiveContract} from "../../components/ui/ActiveContract";
import {ServiceVisit} from "../../components/screens/ServiceVisit";
// --------------------------------------------------------------

// Services
import {getCampaignById, getSignedContracts} from "../../components/service/service";
// --------------------------------------------------------------

const STATUS_IN_PROGRESS = 'in progress';
const STATUS_UNDER_REVIEW = 'under review';
const STATUS_REJECTED = 'rejected';
const STATUS_ACTIVE = 'active';

const normalizeStatus = (status) => String(status || '').trim().toLowerCase();

export default function Contracts({setLocalPage}) {
    const [selectedTab, setSelectedTab] = useState("active");
    const [loading, setLoading] = useState(true);
    const [errorMessage, setErrorMessage] = useState('');
    const [signedContracts, setSignedContracts] = useState([]);
    const [campaignData, setCampaignData] = useState(null);
    const {driver: userData} = useDriver();
    const vehicle = useContractVehicle(userData);

    const loadDriverContracts = useCallback(async (options = {}) => {
        if (!options.silent) setLoading(true);
        setErrorMessage('');

        try {
            if (!userData?.email) {
                setSignedContracts([]);
                return;
            }

            const rows = await getSignedContracts({email: userData.email});
            setSignedContracts(Array.isArray(rows) ? rows : []);
        } catch (error) {
            console.error("Error fetching signed contracts:", error);
            setErrorMessage(error?.message || t("Could not load contracts"));
        } finally {
            if (!options.silent) setLoading(false);
        }
    }, [userData?.email]);

    useEffect(() => {
        loadDriverContracts();
    }, [loadDriverContracts, vehicle?.wraped, vehicle?.wraped_at]);

    useEffect(() => {
        if (selectedTab !== 'upcoming') return undefined;
        loadDriverContracts({silent: true});
        const subscription = AppState.addEventListener('change', (state) => {
            if (state === 'active') loadDriverContracts({silent: true});
        });
        return () => subscription.remove();
    }, [selectedTab, loadDriverContracts]);

    const selectedSignedContract = useMemo(() => {
        if (!Array.isArray(signedContracts) || signedContracts.length === 0) {
            return null;
        }

        if (selectedTab === 'active') {
            return signedContracts.find((row) => normalizeStatus(row?.status) === STATUS_ACTIVE) || null;
        }

        if (selectedTab === 'upcoming') {
            return (
                signedContracts.find((row) => {
                    const status = normalizeStatus(row?.status);
                    return status === STATUS_IN_PROGRESS || status === STATUS_UNDER_REVIEW || status === STATUS_REJECTED;
                }) || null
            );
        }

        return null;
    }, [selectedTab, signedContracts]);

    const serviceVisitSignedContract = useMemo(() => {
        if (!Array.isArray(signedContracts) || signedContracts.length === 0) {
            return null;
        }

        return (
            signedContracts.find((row) => {
                const status = normalizeStatus(row?.status);
                return status === STATUS_IN_PROGRESS;
            }) || null
        );
    }, [signedContracts]);

    useEffect(() => {
        const fetchCampaignData = async () => {
            const contractId = selectedTab === 'service_visit'
                ? serviceVisitSignedContract?.contract_id
                : selectedSignedContract?.contract_id;

            if (contractId == null) {
                setCampaignData(null);
                return;
            }

            try {
                const campaign = await getCampaignById(contractId);
                setCampaignData(campaign);
            } catch (error) {
                console.error("Error fetching campaign data:", error);
                setCampaignData(null);
            }
        };

        fetchCampaignData();
    }, [selectedTab, selectedSignedContract?.contract_id, serviceVisitSignedContract?.contract_id]);

    const handleSegmentChange = (value) => {
        setSelectedTab(value);
    };

    return (
        <ScrollView contentContainerStyle={{paddingBottom: 16}} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            <View style={{marginBottom: 70}}>
                <TopControl setLocalPage={setLocalPage} title={t("Contracts")} switchTo="home"/>
            </View>
            <SegmentedControl_
                options={[
                    {label: t("Active"), value: 'active'},
                    {label: t("Upcoming"), value: 'upcoming'},
                    {label: t("Service visit"), value: 'service_visit'},
                ]}
                value={selectedTab}
                onValueChange={handleSegmentChange}
            />
            <View style={{marginTop: 20}}>
                {!!errorMessage && (
                    <Text style={{fontSize: 14, color: colors.textSecondary, marginBottom: 10}}>{t(errorMessage)}</Text>
                )}

                {selectedTab === "upcoming" && (
                    <View>
                        <View style={styles.upcomingGuide}>
                            <Text style={styles.upcomingGuideTitle}>{t("How to work")}</Text>
                            <Text style={styles.upcomingGuideText}>
                                {t("1. Register your service visit in the Service visit tab.")}
                            </Text>
                            <Text style={styles.upcomingGuideText}>
                                {t("2. After the service wrap your vehicle take the photo of both sides.")}
                            </Text>
                            <Pressable onPress={() => loadDriverContracts({silent: true})} accessibilityRole="button">
                                <Text style={styles.upcomingGuideText}>{t("Refresh status")}</Text>
                            </Pressable>
                        </View>
                        {(!loading && selectedSignedContract && campaignData && String(campaignData.id) === String(selectedSignedContract.contract_id))  ? (
                            <ContractItem
                                data={campaignData}
                                status={selectedSignedContract.status}
                                signedAt={selectedSignedContract.signed_at}
                                contractId={selectedSignedContract.contract_id}
                                onStatusUpdated={() => loadDriverContracts()}
                                setSelectedTab={setSelectedTab}
                                userData={userData}
                            />
                        ) : (
                            <Text style={{fontSize: 14, color: colors.textSecondary}}>
                                {t(loading ? t("Loading upcoming contract...") : t("No upcoming contract found"))}
                            </Text>
                        )}
                    </View>
                )}
                {selectedTab === "active" && (
                    <View>
                        {(!loading && selectedSignedContract && campaignData && String(campaignData.id) === String(selectedSignedContract.contract_id)) ? (
                            <ActiveContract
                                data={campaignData}
                                status={selectedSignedContract.status}
                                signedAt={selectedSignedContract.signed_at}
                                wrapedAt={selectedSignedContract.wraped_at}
                                contractId={selectedSignedContract.contract_id}
                                userData={userData}
                                vehicle={vehicle}
                            />
                        ) : (
                            <Text style={{fontSize: 14, color: colors.textSecondary}}>
                                {t(loading ? t("Loading active contract...") : t("No active contract found"))}
                            </Text>
                        )}
                    </View>
                )
                }
                {selectedTab === "service_visit" && (
                    <View>
                        <ServiceVisit
                            contract={campaignData && String(campaignData.id) === String(serviceVisitSignedContract?.contract_id) ? campaignData : null}
                            contractId={serviceVisitSignedContract?.contract_id}
                            userId={userData?.userid}
                        />
                    </View>
                )}
            </View>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    upcomingGuide: {
        backgroundColor: colors.surface,
        borderColor: colors.borderLight,
        borderRadius: 12,
        borderWidth: 1,
        marginBottom: 16,
        padding: 16,
    },
    upcomingGuideTitle: {
        color: colors.accent,
        fontFamily: 'LufgaSemiBold',
        fontSize: 16,
        marginBottom: 8,
    },
    upcomingGuideText: {
        color: colors.textSecondary,
        fontSize: 14,
        lineHeight: 21,
        marginTop: 4,
    },
});