import {t} from '../../../i18n/translate';
import {View, Linking, StyleSheet, ScrollView, Alert, Modal, ActivityIndicator} from "react-native";
import {Text} from '../../../components/ui/LocalizedText';
import React from 'react';

// COMPONENTS
import { SettingsButton } from "../../../components/ui/settingsButton";
import { TopControl } from "../../../components/ui/topControl";
import LiveTracking from "../../../components/screens/LiveTracking";
// ----------------------------------------------------------------
// SERVICES
import {logout} from "../../../components/service/service";
import {useLanguage} from '../../../i18n';
// ----------------------------------------------------------------

const languageNames = {hy: 'languageHyName', en: 'languageEnName', ru: 'languageRuName'};

export default function Settings ({setPage, setSettingsPage, onLogout, onAccountDeleted}) {
    const {language, changeLanguage} = useLanguage();
    const [isDeleting, setIsDeleting] = React.useState(false);
    const isDeletingRef = React.useRef(false);

    const runDeletion = React.useCallback(async () => {
        if (isDeletingRef.current) return;
        isDeletingRef.current = true;
        setIsDeleting(true);

        try {
            Linking.openURL("https://wrapgo-delete-account.vercel.app/")
        } catch (error) {
            setIsDeleting(false);
            Alert.alert(t("Delete account failed"), error?.message || t("Could not delete account."));
        } finally {
            isDeletingRef.current = false;
        }
    }, [onAccountDeleted]);

    const handleDeleteAccount = React.useCallback(() => {
        if (isDeletingRef.current) return;

        Alert.alert(
            t("Delete account permanently?"),
            t("This cannot be undone. Your account, profile, personal information, selfie, vehicle photos and documents, signed contracts and location history will be permanently deleted. The vehicle assigned to you will be released back to your fleet. You will not be able to sign in again."),
            [
                {text: t("Cancel"), style: 'cancel'},
                {text: t("Delete permanently"), style: 'destructive', onPress: () => Linking.openURL("https://wrapgo-delete-account.vercel.app/")},
            ]
        );
    }, [runDeletion]);

    const handleLogout = React.useCallback(async () => {
        const {error} = await logout();

        if (error) {
            Alert.alert(t("Logout warning"), error.message || t("Session cleanup completed with warning."));
        }

        onLogout?.();
    }, [onLogout]);

    const handleLanguage = () => {
        const select = async (next) => {
            if (next === language) return;
            try {
                await changeLanguage(next);
            } catch (error) {
                Alert.alert(t("Language could not be saved"), t("Please try again."));
            }
        };
        Alert.alert(t("Language"), t("Choose your language"), [
            {text: t("languageHyName"), onPress: () => select('hy')},
            {text: t("languageEnName"), onPress: () => select('en')},
            {text: t("languageRuName"), onPress: () => select('ru')},
            {text: t("Cancel"), style: 'cancel'},
        ]);
    };

    const settingsContent = [
        {
            title: t("Language"),
            subtitle: t(languageNames[language]),
            icon: 'globe',
            onPress: handleLanguage,
        },
        {
            title: t("Personal information"),
            icon : "user",
            onPress: () => setSettingsPage("personalInfo"),
        },
        {
            title: t("Vehicle information"),
            icon : "car",
            onPress: () => setSettingsPage("vehicleInfo"),
        },
        {
            title: t("Fleet Code"),
            icon : "hash",
            onPress: () => setSettingsPage("fleetCode"),
        },
        // {
        //     title: "Preferred Companies",
        //     icon : "info",
        //     onPress: () => alert("Preferred"),
        // },
        // {
        //     title: "Add Carrier",
        //     icon : "user-plus",
        //     onPress: () => alert("Add Carrier"),
        // },
        {
            title: t("Terms of Service"),
            icon : "file-text",
            onPress: () => Linking.openURL("https://new-wrap-go-jyeh.vercel.app/app?view=terms"),
        },
        {
            title: t("Privacy Policy"),
            icon : "shield",
            onPress: () => Linking.openURL("https://new-wrap-go-jyeh.vercel.app/app?view=privacy"),
        },
        {
            title: t("Delete Account"),
            icon : "user-x",
            onPress: handleDeleteAccount,
        },
        {
            title: t("Logout"),
            icon : "log-out",
            onPress: handleLogout,
        },
    ]

    return (
        <ScrollView contentContainerStyle={{paddingBottom: 16}} showsVerticalScrollIndicator={false}>
            <Modal visible={isDeleting} transparent animationType="fade" statusBarTranslucent onRequestClose={() => {}}>
                <View style={styles.overlay}>
                    <ActivityIndicator size="large" color="white" />
                    <Text style={styles.text}>{t("Deleting your account…")}</Text>
                </View>
            </Modal>
            <View style={{marginBottom: 50}}>
                <TopControl title={t("Settings")} setLocalPage={setPage} switchTo="profile"/>
            </View>
            <LiveTracking />
            {
                settingsContent.map ((item, index) => (
                    <SettingsButton key={index} title={t(item.title)} subtitle={item.subtitle} onPress={item.onPress} icon={item.icon} style={{marginTop: 10}} />
                ))
            }
        </ScrollView>
    )
}

const styles = StyleSheet.create({
    text: {
        color: "white",
        marginTop: 16
    },
    overlay: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(0,0,0,0.7)"
    }
})