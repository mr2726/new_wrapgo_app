import {getLanguage, t} from '../../i18n/translate';
/**
 * Unified DateInput component - hides platform-specific picker logic.
 * Uses PlatformConfig to determine best picker strategy per platform.
 */

import {View, Pressable, Modal, StyleSheet} from 'react-native';
import React from 'react';
import {colors, spacing, radius, components, fontScalingConfig} from '../../styles/theme-unified';
import {Feather} from '@expo/vector-icons';
import DateTimePicker, {DateTimePickerAndroid} from '@react-native-community/datetimepicker';
import Text from './UnifiedText';
import {PlatformConfig} from '../../utils/platformConfig';

const formatDate = (date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}/${month}/${day}`;
};

const parseDate = (value) => {
    if (!value || typeof value !== 'string') {
        return new Date();
    }

    const partsMatch = value.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/);
    if (partsMatch) {
        const [, year, month, day] = partsMatch;
        return new Date(Number(year), Number(month) - 1, Number(day));
    }

    const parsedDate = new Date(value);
    return Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
};

const normalizeDateValue = (value) => {
    if (!value) {
        return '';
    }

    const parsedDate = parseDate(value);
    return Number.isNaN(parsedDate.getTime()) ? value : formatDate(parsedDate);
};

const styles = StyleSheet.create({
    container: {
        width: '100%',
        marginBottom: spacing.lg,
    },
    label: {
        marginBottom: spacing.sm,
        color: colors.textSecondary,
    },
    inputContainer: {
        position: 'relative',
        width: '100%',
    },
    input: {
        width: '100%',
        height: components.input.heightLarge,
        paddingVertical: spacing.lg,
        paddingLeft: components.input.paddingHorizontal * 2 + 20,
        paddingRight: components.input.paddingHorizontal,
        backgroundColor: colors.surface,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: colors.border,
        color: colors.textPrimary,
    },
    iconContainer: {
        position: 'absolute',
        left: 0,
        top: 0,
        height: components.input.heightLarge,
        justifyContent: 'center',
        paddingLeft: components.input.paddingHorizontal,
        zIndex: 1,
    },
    errorText: {
        marginTop: spacing.sm,
        color: colors.error,
        textAlign: 'right',
    },
    pickerModal: {
        flex: 1,
        justifyContent: 'flex-end',
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
    },
    pickerWrapper: {
        backgroundColor: colors.surface,
        paddingBottom: spacing.lg,
        borderTopLeftRadius: radius.lg,
        borderTopRightRadius: radius.lg,
    },
    pickerHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.md,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    buttonRow: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        gap: spacing.md,
        paddingHorizontal: spacing.lg,
        paddingTop: spacing.md,
    },
    buttonPress: {
        paddingVertical: spacing.sm,
        paddingHorizontal: spacing.md,
    },
});

export function DateInput({label, value, onChange, error, style, placeholder, disabled = false}) {
    const [isPickerVisible, setIsPickerVisible] = React.useState(false);
    const [selectedDate, setSelectedDate] = React.useState(() => parseDate(value));
    const displayValue = normalizeDateValue(value);
    const usesNativeAndroidPicker = PlatformConfig.usesNativeDatePicker();

    React.useEffect(() => {
        if (value) {
            setSelectedDate(parseDate(value));
        }
    }, [value]);

    const handleDateChange = (event, date) => {
        // Android native picker behavior
        if (usesNativeAndroidPicker) {
            if (event?.type === 'set' && date) {
                setSelectedDate(date);
                onChange?.(formatDate(date));
            }
            return;
        }

        // iOS custom modal picker behavior
        if (date) {
            setSelectedDate(date);
        }
    };

    const handleOpenPicker = () => {
        if (disabled) return;

        const initialDate = parseDate(value);
        setSelectedDate(initialDate);

        // Platform-specific picker opening
        if (usesNativeAndroidPicker) {
            DateTimePickerAndroid.open({
                value: initialDate,
                mode: 'date',
                display: 'calendar',
                positiveButton: {label: t("Confirm")},
                negativeButton: {label: t("Cancel")},
                onChange: handleDateChange,
            });
        } else {
            setIsPickerVisible(true);
        }
    };

    const handleConfirm = () => {
        onChange?.(formatDate(selectedDate));
        setIsPickerVisible(false);
    };

    const hasError = Boolean(error);
    const errorText = typeof error === 'string' ? error : t("Invalid date");

    return (
        <View style={[styles.container, style]}>
            {label && (
                <Text
                    variant="labelRegular"
                    color={hasError ? 'error' : 'textSecondary'}
                    style={styles.label}>
                    {t(label)}
                </Text>
            )}

            <View style={styles.inputContainer}>
                <View style={styles.iconContainer}>
                    <Feather
                        name="calendar"
                        size={components.icon.sizeMedium}
                        color={colors.accent}
                    />
                </View>

                <Pressable
                    onPress={handleOpenPicker}
                    disabled={disabled}
                    style={[
                        styles.input,
                        hasError && {borderColor: colors.error},
                    ]}>
                    <Text
                        variant="bodyRegular"
                        color={displayValue ? 'textPrimary' : 'textMuted'}
                        {...fontScalingConfig}>
                        {t(displayValue || placeholder || t("Select date"))}
                    </Text>
                </Pressable>
            </View>

            {hasError && (
                <Text
                    variant="labelSmall"
                    color="error"
                    style={styles.errorText}
                    {...fontScalingConfig}>
                    {t(errorText)}
                </Text>
            )}

            {/* iOS Modal Picker - hidden on Android (uses native picker) */}
            {!usesNativeAndroidPicker && (
                <Modal
                    visible={isPickerVisible && !disabled}
                    transparent
                    animationType="slide"
                    onRequestClose={() => setIsPickerVisible(false)}>
                    <View style={styles.pickerModal}>
                        <View style={styles.pickerWrapper}>
                            <View style={styles.pickerHeader}>
                                <Text variant="h3">{t("Select Date")}</Text>
                            </View>

                            <DateTimePicker
                                value={selectedDate}
                                mode="date"
                                display="spinner"
                                locale={getLanguage() === 'hy' ? 'hy-AM' : 'en-US'}
                                onChange={handleDateChange}
                                style={{backgroundColor: colors.surface}}
                            />

                            <View style={styles.buttonRow}>
                                <Pressable
                                    onPress={() => setIsPickerVisible(false)}
                                    style={styles.buttonPress}>
                                    <Text variant="labelRegular" color="accent">
                                        {t("Cancel")}
                                    </Text>
                                </Pressable>
                                <Pressable
                                    onPress={handleConfirm}
                                    style={styles.buttonPress}>
                                    <Text variant="labelRegular" color="accent">
                                        {t("Confirm")}
                                    </Text>
                                </Pressable>
                            </View>
                        </View>
                    </View>
                </Modal>
            )}
        </View>
    );
}

export default DateInput;
