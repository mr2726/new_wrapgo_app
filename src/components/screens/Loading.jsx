import {t} from '../../i18n/translate';
import {View, StyleSheet} from 'react-native';
import {Text} from '../ui/LocalizedText';

export default function Loading() {
    return (
        <View style={styles.screen}>
            <Text style={styles.text}>{t("Loading...")}</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    screen: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    text: {
        fontSize: 16,
        color: '#fff',
        fontFamily: 'LufgaRegular',
    },
});