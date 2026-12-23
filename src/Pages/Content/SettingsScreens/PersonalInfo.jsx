import {t} from '../../../i18n/translate';
import {View} from "react-native";
import {Text} from '../../../components/ui/LocalizedText';
import React from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {useDriver} from "../../../state/DriverContext";
// COMPONENTS
import { Input_ } from "../../../components/ui/inputs";
import { DateInput } from "../../../components/ui/DateInput";
import { TopControl } from "../../../components/ui/topControl";
import { Button_ } from "../../../components/ui/buttons";
import { FormScroll } from "../../../components/ui/layout";
// ----------------------------------------------------------------
// SERVICES
import {updatePersonalInfo, syncDriverEmailWithAuth} from "../../../components/service/service";
// ----------------------------------------------------------------

const formatPhoneDisplay = (value) => {
    const digits = String(value || '').replace(/\D/g, '');

    let localDigits = digits.startsWith('374') ? digits.slice(3, 11) : digits;

    if (localDigits.length === 8) {
        localDigits = `0${localDigits}`;
    } else if (localDigits.length > 9) {
        localDigits = localDigits.slice(-9);
    }

    if (localDigits.length !== 9) {
        return value || '';
    }

    return `(${localDigits.slice(0, 3)}) ${localDigits.slice(3, 6)}-${localDigits.slice(6, 9)}`;
};

export default function PersonalInfo({setPage, setSettingsPage}) {
    const defaultUserData = {
        fullName: "",
        email: "",
        phone: "",
        memberSince: "",
        dateOfBirth: "",
    };

    const [userData, setUserData] = React.useState(defaultUserData);
    const [initialUserData, setInitialUserData] = React.useState(defaultUserData);
    const [status, setStatus] = React.useState({type: '', message: ''});
    const [saving, setSaving] = React.useState(false);
    const {driver} = useDriver();

    const hasChanges = React.useMemo(() => {
        return JSON.stringify(userData) !== JSON.stringify(initialUserData);
    }, [userData, initialUserData]);

    const handleFieldChange = (key, value) => {
        setUserData(prev => ({
            ...prev,
            [key]: value,
        }));
    };

    const handleSave = async () => {
        if (saving) return;
        setSaving(true);
        try {
            const payload = {
                ...userData,
                PhoneNumber: userData.phone,
                birthDate: userData.dateOfBirth,
            };

            setStatus({type: '', message: ''});
            const result = await updatePersonalInfo(payload);

            const savedData = {
                ...userData,
                email: driver?.email || userData.email,
            };
            if (result.emailChangePending) {
                savedData.email = driver?.email || initialUserData.email;
                setStatus({
                    type: 'info',
                    message: t("Check {email} (and your current email) to confirm the email change. Your email will update after confirmation.", {email: result.pendingEmail}),
                });
            } else {
                setStatus({type: 'success', message: t("Personal information updated.")});
            }
            setUserData(savedData);
            setInitialUserData(savedData);
        } catch (error) {
            console.error('Error updating personal info:', error);
            setStatus({type: 'error', message: error?.message || t("Failed to update personal information.")});
        } finally {
            setSaving(false);
        }
    };

    React.useEffect(() => {
        const loadUserData = async () => {
            try {
                await syncDriverEmailWithAuth().catch(() => null);
                if (driver) {
                    const normalizedUserData = {
                        fullName: driver.fullName || driver.name || "",
                        email: driver.email || "",
                        phone: driver.phone || driver.PhoneNumber || "",
                        memberSince: driver.memberSince || driver.created_at || "",
                        dateOfBirth: driver.dateOfBirth || driver.dateofbirsday || driver.birthDate || "",
                    };

                    setUserData(normalizedUserData);
                    setInitialUserData(normalizedUserData);
                }
            } catch (error) {
                console.error('Error loading user data:', error);
            }
        };
        loadUserData();
    }, [driver]);
    return (
        <FormScroll>
            <View style={{marginBottom: 50}}>
                <TopControl title={t("Personal Information")} setLocalPage={() => {setSettingsPage("settings")}} switchTo="settings"/>
            </View>
            <View>
                <Input_ label={t("Full Name")} editable={true} value={userData.fullName} onChangeText={(value) => handleFieldChange('fullName', value)} />
                <Input_ label={t("Email")} editable={true} autoCapitalize="none" type="email-address" value={userData.email} onChangeText={(value) => handleFieldChange('email', value)} />
                <Input_ label={t("Phone")} editable={true} value={formatPhoneDisplay(userData.phone)} onChangeText={(value) => handleFieldChange('phone', value)} />
                <DateInput label={t("Member Since")} disabled={true} value={userData.memberSince} />
                <DateInput label={t("Date of Birthday")} value={userData.dateOfBirth} onChange={(value) => handleFieldChange('dateOfBirth', value)} />

                {!!status.message && (
                    <Text style={{color: status.type === 'error' ? '#D32F2F' : status.type === 'success' ? '#2E7D32' : '#555', marginBottom: 12}}>
                        {t(status.message)}
                    </Text>
                )}
                {hasChanges && <Button_ title={saving ? t("Saving...") : t("Save")} onPress={handleSave} disabled={saving} />}
            </View>
        </FormScroll>
    )
}