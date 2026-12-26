import {t} from '../../../i18n/translate';
import {View, ScrollView} from "react-native";
import {Text} from '../../../components/ui/LocalizedText';
import React from "react";
import {colors} from "../../../styles/theme";
// COMPONENTS
import { TopControl } from "../../../components/ui/topControl";
import { NonEditableInfo } from "../../../components/ui/NonEdditableInfo";
// ----------------------------------------------------------------
// SERVICES 
import {getMyVehicle} from "../../../components/service/service";
// ----------------------------------------------------------------

export default function VehicleInformation ({setPage, setSettingsPage}) {
    const [vehicleData, setVehicleData] = React.useState(null);
    const [loading, setLoading] = React.useState(true);
    const [errorMessage, setErrorMessage] = React.useState('');
    React.useEffect(() => {
        let isMounted = true;
        const fetchVehicleData = async () => {
            try {
                const data = await getMyVehicle();
                if (isMounted) setVehicleData(data);
            } catch (error) {
                console.error("Error fetching vehicle data:", error);
                if (isMounted) setErrorMessage(error?.message || t("Could not load vehicle information."));
            } finally {
                if (isMounted) setLoading(false);
            }
        };

        fetchVehicleData();
        return () => { isMounted = false; };
    }, []);

    return (
        <ScrollView contentContainerStyle={{paddingBottom: 16}} showsVerticalScrollIndicator={false}>
            <View style={{marginBottom: 50}}>
                <TopControl title={t("Vehicle Information")} setLocalPage={() => {setSettingsPage("settings")}} switchTo="settings"/>
            </View>
            <View>
                {loading ? <Text style={{color: colors.textSecondary}}>{t("Loading vehicle information...")}</Text> : null}
                {errorMessage ? <Text style={{color: colors.textSecondary}}>{t(errorMessage)}</Text> : null}
                {!loading && !errorMessage && !vehicleData ? (
                    <Text style={{color: colors.textSecondary}}>{t("No vehicle is linked to your account.")}</Text>
                ) : null}
                {vehicleData && (
                    <>
                        <NonEditableInfo label={t("Vehicle Make")} value={vehicleData.mark} />
                        <NonEditableInfo label={t("Vehicle Model")} value={vehicleData.model} />
                        <NonEditableInfo label={t("Year")} value={vehicleData.year} />
                        <NonEditableInfo label={t("License Plate")} value={vehicleData.plate} />
                    </>
                )}
            </View>
        </ScrollView>
    )
}