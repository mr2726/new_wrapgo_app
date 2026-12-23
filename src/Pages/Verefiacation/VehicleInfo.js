import {t} from '../../i18n/translate';
import {View, StyleSheet} from 'react-native';
import {Text} from '../../components/ui/LocalizedText';
import React from 'react';
import {colors, spacing, typography} from '../../styles/theme';

// COMPONENTS
import {Input_} from '../../components/ui/inputs';
// ------------------------------------------------------------------------

export default function VehicleInfo({collectedData, setCollectedData, validationErrors = {}}) {
    const readOnly = collectedData.vehicleType === 'other' || collectedData.otherVehicle;

    return (
        <View style={styles.screen}>
            <Input_
                label={t("Vehicle Make")}
                value={collectedData.vehicleMake}
                onChangeText={(text) => {
                    setCollectedData({...collectedData, vehicleMake: text});
                }}
                style={{marginBottom: spacing.lg}}
                editable={!readOnly}
                readOnly={readOnly}
                error={validationErrors.vehicleMake}
                errorText={t(validationErrors.vehicleMake)}
            />
            <Input_
                label={t("Vehicle Model")}
                value={collectedData.vehicleModel}
                onChangeText={(text) => {
                    setCollectedData({...collectedData, vehicleModel: text});
                }}
                style={{marginBottom: spacing.lg}}
                editable={!readOnly}
                readOnly={readOnly}
                error={validationErrors.vehicleModel}
                errorText={t(validationErrors.vehicleModel)}
            />
            <Input_
                label={t("Vehicle Year")}
                value={collectedData.vehicleYear == null ? '' : String(collectedData.vehicleYear)}
                onChangeText={(text) => {
                    setCollectedData({...collectedData, vehicleYear: text});
                }}
                style={{marginBottom: spacing.lg}}
                editable={!readOnly}
                readOnly={readOnly}
                error={validationErrors.vehicleYear}
                errorText={t(validationErrors.vehicleYear)}
            />  
        </View>
    );
}

const styles = StyleSheet.create({
    screen: {
        flex: 1,
        padding: spacing.lg,
        backgroundColor: colors.background,
    },
});