import {t} from '../../i18n/translate';
import {View, StyleSheet, ScrollView} from 'react-native';
import {Text} from '../../components/ui/LocalizedText';
import React from 'react';
import {colors} from '../../styles/theme';

// COMPONENTS
import {Menu} from '../../components/ui/menu';
import {useKeyboardVisible} from '../../components/ui/layout';
// ----------------------------------------------------------

// SCREENS
import Home from './Home';
import Profile from './Profile';
import SettingsContent from './SettingsScreens/SettingsContent';
import Contracts from './Contracts';
import Payment from './Payment';
import RejectedVehicleDocuments from '../Verefiacation/RejectedVehicleDocuments';
// ----------------------------------------------------------

export default function ContentPage({onLogout, onAccountDeleted}) {
    const [localPage, setLocalPage] = React.useState("home"); // home | howitswork | faq | contactus | profile
    const keyboardVisible = useKeyboardVisible();
    return (
        <View style={styles.screen}>
            <View style={styles.body}>
                {localPage === "home" && <Home setLocalPage={setLocalPage} onSessionExpired={onLogout} />}
                {localPage === "profile" && <Profile setLocalPage={setLocalPage}/>}
                {localPage === "settings" && (
                    <SettingsContent
                        setPage={setLocalPage}
                        onLogout={onLogout}
                        onAccountDeleted={onAccountDeleted}
                    />
                )}
                {localPage === "contracts" && <Contracts setLocalPage={setLocalPage} />}
                {localPage === "wallet" && <Payment setLocalPage={setLocalPage} />}
                {localPage === "verification-documents" && <RejectedVehicleDocuments setLocalPage={setLocalPage} />}
            </View>

            {!keyboardVisible && localPage !== 'verification-documents' && (
                <Menu
                    items={[
                        { title: t("Home"), img: 'Home', target: "home" },
                        { title: t("Contract"), img: 'Settings', target: "contracts" },
                        { title: t("Wallet"), img: 'Info', target: "wallet" },
                        { title: t("Profile"), img: 'User', target: "profile" },
                    ]}
                    onSelect={(item) => setLocalPage(item.target)}
                    current = {localPage}
                />
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    screen: {
        flex: 1,
        backgroundColor: colors.background,
        marginTop: 25,
    },
    body: {
        flex: 1,
        minHeight: 0,
    },
});