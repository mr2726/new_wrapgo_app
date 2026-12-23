import {getLanguage, t} from '../../i18n/translate';
import {View, StyleSheet, Image} from "react-native";
import {Text} from './LocalizedText';
import React from "react";
import {colors, typography} from "../../styles/theme";
import {contractPeriod} from "../../utils/campaign";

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

export function ActiveContract({data, status, signedAt, wrapedAt, contractId, userData, vehicle}) {
    const {start, end} = React.useMemo(
        () => contractPeriod(data?.duration, userData, contractId ?? data?.id, {wraped_at: wrapedAt, status}, vehicle),
        [data?.duration, data?.id, contractId, wrapedAt, status, userData?.active_contract_id, vehicle?.wraped, vehicle?.wraped_at]
    );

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
                <Text style={styles.description}>{t("Contract starts: ")}{t(start ? formatDateTimeLabel(start) : t("Waiting for wrap"))}</Text>
                <Text style={styles.description}>{t("Contract ends: ")}{t(end ? formatDateTimeLabel(end) : '-')}</Text>
                {!!signedAt && <Text style={styles.description}>{t("Signed at: ")}{t(formatDateTimeLabel(signedAt))}</Text>}
            </View>
        </View>
    );
}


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