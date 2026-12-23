import {t} from '../../i18n/translate';
import {View,StyleSheet, ScrollView} from 'react-native';
import {Text} from '../ui/LocalizedText';
import React from 'react';
import {colors} from '../../styles/theme';
import AsyncStorage from '@react-native-async-storage/async-storage';

// COMPONENTS
import BottomSheet from '../ui/BottomSheet';
import {Button_} from '../ui/buttons';
// ----------------------------------------------------------

// ICONS
import {Wraping, Join, Task, Earn, Payment, Progress} from '../Icons';
// ----------------------------------------------------------

export default function HowItWorks() {
    const [state, setState] = React.useState(0) // 0 = first step, 1 = second step, 2 = third step ...

    const stepContent = [
        {
            "setp" : 0,
            "title" : t("Get your car wrapped"),
            "description" : t("After you apply, we install branded advertising on your car completely free."),
            "image" : <Wraping width={139} height={139} color={colors.icons}/>,
            "imageDescription" : t("No upfront costs. The wrap is safe for your vehicle. Once wrapped, you are ready to earn in Yerevan. Weekly photo verification required."),
            buttonTitle: t("Next")
        },
        {
            "setp" : 1,
            "title" : t("Join campaigns"),
            "description" : t("Brands launch campaigns through WrapGo. You have 4 hours to accept an offer before it expires."),
            "image" : <Join width={139} height={139} color={colors.icons}/>,
            "imageDescription" : t("Review brand campaigns and accept the ones that work for you. Active drivers get access to the best campaigns first."),
            buttonTitle: t("Next")
        },
        {
            "setp" : 2,
            "title" : t("Complete tasks"),
            "description" : t("Stay active in target areas (Active Zones) to boost your earnings."),
            "image" : <Task width={139} height={139} color={colors.icons}/>,
            "imageDescription" : t("Tasks fit your normal routine — no extra effort required. Just drive in the required Yerevan zones during specific times."),
            buttonTitle: t("Next")
        },
        {
            "setp" : 3,
            "title" : t("How you earn"),
            "description" : t("You get a stable fixed income plus extra rewards for your activity."),
            "image" : <Earn width={139} height={139} color={colors.icons}/>,
            "imageDescription" : t("2-door wrap: up to 50,000 AMD / month · 4-door: up to 79,000 AMD / month Example: 10,000 AMD (Fix) + 40,000 AMD (8 bonuses) = 50,000 AMD."),
            buttonTitle: t("Next")
        },
        {
            "setp" : 4,
            "title" : t("Weekly Payments"),
            "description" : t("No manual requests needed. All earnings are tracked in real-time."),
            "image" : <Payment width={139} height={139} color={colors.icons}/>,
            "imageDescription" : t("Payments are processed automatically and sent to your wallet every week."),
            buttonTitle: t("Next")
        },
        {
            "setp" : 5,
            "title" : t("Track Your Progress"),
            "description" : t("Score Breakdown to stay eligible for the  campaigns."),
            "image" : <Progress width={139} height={139} color={colors.icons}/>,
            "imageDescription" : t("Top-rated drivers get exclusive early access to the contracts before anyone else"),
            buttonTitle: t("Start")
        },
    ];
    
    const [showSheet, setShowSheet] = React.useState(true);

    const handleClick = async () => {
        if(state < stepContent.length - 1){
            setState(state + 1)
        }else{
            await AsyncStorage.setItem('howItWorksCompleted', 'true');
            setShowSheet(false)
        }
    }
    return (
        <View style={styles.screen}>
            <BottomSheet
                visible={showSheet}
                onClose={() => setShowSheet(false)}
            >
                <View style={{ padding: 20 , flex: 1, alignItems: 'center'}}>
                    <ScrollView
                        style={{width: '100%'}}
                        contentContainerStyle={{flexGrow: 1, justifyContent: 'space-between', alignItems: 'center'}}
                        showsVerticalScrollIndicator={false}
                    >
                        <View>
                            <Text style={styles.title}>{t(stepContent[state].title)}</Text>
                            <Text style={styles.description}>{t(stepContent[state].description)}</Text>
                        </View>
                        <View style={styles.imageContainer}>
                            {stepContent[state].image}
                            <Text style={styles.imageDescription}>{t(stepContent[state].imageDescription)}</Text>
                        </View>
                    </ScrollView>

                    <Button_ title={t(stepContent[state].buttonTitle)} onPress={handleClick} style={{marginTop: 12}}/>
                </View>
            </BottomSheet>
        </View>
    )
}

const styles = StyleSheet.create({
    screen: {
        flex: 1,
        backgroundColor: colors.background,
    },
    title: {
        fontSize: 20,
        fontFamily: 'LufgaMedium',
        color: colors.textPrimary,
        marginBottom: 10,
        textAlign: 'center',
    },
    description: {
        fontSize: 12,
        fontFamily: 'LufgaRegular',
        color: colors.accent,
        textAlign: 'center',
    },

    imageDescription: {
        fontSize: 12,
        fontFamily: 'LufgaRegular',
        color: colors.textSecondary,
        marginTop: 10,
        textAlign: 'center',
    },
    imageContainer:{
        marginHorizontal: 'auto',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
    }
})