import { StatusBar } from 'expo-status-bar';
import { AppState, StyleSheet, View } from 'react-native';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { supabase } from './src/components/service/supabase';
import { useRecovering } from './src/components/service/authFlow';
import { DriverProvider } from './src/state/DriverContext';
import Content from './src/Pages/Content';
import { ErrorBoundary } from './src/components/ErrorBoundary';
import ContractTracking from './src/components/service/location/ContractTracking';
import { LanguageProvider } from './src/i18n';
import { NotoSansArmenian_400Regular } from '@expo-google-fonts/noto-sans-armenian/400Regular';
import { NotoSansArmenian_500Medium } from '@expo-google-fonts/noto-sans-armenian/500Medium';
import { NotoSansArmenian_600SemiBold } from '@expo-google-fonts/noto-sans-armenian/600SemiBold';
import { NotoSansArmenian_700Bold } from '@expo-google-fonts/noto-sans-armenian/700Bold';
import { NotoSans_400Regular } from '@expo-google-fonts/noto-sans/400Regular';
import { NotoSans_500Medium } from '@expo-google-fonts/noto-sans/500Medium';
import { NotoSans_600SemiBold } from '@expo-google-fonts/noto-sans/600SemiBold';
import { NotoSans_700Bold } from '@expo-google-fonts/noto-sans/700Bold';
import {
  refreshLocationTrackingNotification,
  setLocationTrackingDriver,
  subscribeToLocationQueueSync,
  subscribeToTracking,
  stopLocationTracking,
  syncAndroidLocationQueue,
  retireLegacyAndroidTracking,
} from './src/components/service/location/tracking';

const isExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

SplashScreen.preventAutoHideAsync();

function AppContent({language}) {
  const [fontsLoaded, fontError] = useFonts({
    LufgaThin: require('./src/styles/lufga/LufgaThin.ttf'),
    LufgaExtraLight: require('./src/styles/lufga/LufgaExtraLight.ttf'),
    LufgaLight: require('./src/styles/lufga/LufgaLight.ttf'),
    LufgaRegular: require('./src/styles/lufga/LufgaRegular.ttf'),
    LufgaMedium: require('./src/styles/lufga/LufgaMedium.ttf'),
    LufgaSemiBold: require('./src/styles/lufga/LufgaSemiBold.ttf'),
    LufgaBold: require('./src/styles/lufga/LufgaBold.ttf'),
    LufgaExtraBold: require('./src/styles/lufga/LufgaExtraBold.ttf'),
    LufgaBlack: require('./src/styles/lufga/LufgaBlack.ttf'),
    NotoSansArmenian_400Regular,
    NotoSansArmenian_500Medium,
    NotoSansArmenian_600SemiBold,
    NotoSansArmenian_700Bold,
    NotoSans_400Regular,
    NotoSans_500Medium,
    NotoSans_600SemiBold,
    NotoSans_700Bold,
  });

  if (fontError) {
    console.error('[App] Font loading error:', fontError);
  }

  console.log('[App] AppContent mounted. Fonts loaded:', fontsLoaded, 'Font error:', !!fontError);

  const [session, setSession] = React.useState(undefined);
  const recovering = useRecovering();

  const queueSyncSubscriptionRef = React.useRef(null);
  const previousLanguage = React.useRef(language);
  const previousUser = React.useRef(null);

  React.useEffect(() => {
    supabase.auth.getSession().then(({data}) => setSession(data.session ?? null));
    const {data: sub} = supabase.auth.onAuthStateChange((_event, next) => setSession(next ?? null));
    return () => sub.subscription.unsubscribe();
  }, []);

  React.useEffect(() => {
    if (!isExpoGo) {
      retireLegacyAndroidTracking().catch((error) => console.warn('Could not retire legacy location tracking:', error));
    }
  }, []);

  const isLogined = session === undefined
    ? null
    : Boolean(session && !session.user.is_anonymous && !recovering);

  React.useEffect(() => {
    if (previousLanguage.current === language) return;
    previousLanguage.current = language;
    if (!isExpoGo && isLogined) {
      refreshLocationTrackingNotification().catch((error) => {
        console.warn('[App] Could not update the tracking notification language:', error);
      });
    }
  }, [language, isLogined]);

  const ready = (fontsLoaded || fontError) && isLogined !== null;

  console.log('[App] State - session:', !!session, 'isLogined:', isLogined, 'ready:', ready, 'isExpoGo:', isExpoGo);

  React.useEffect(() => {
    if (ready) {
      SplashScreen.hideAsync();
    }
  }, [ready]);

  React.useEffect(() => {
    if (previousUser.current && !isLogined) {
      stopLocationTracking({manual: false}).catch((error) => console.warn('Could not stop location tracking after sign-out:', error));
    }
    previousUser.current = isLogined ? session?.user?.id : null;
    if (isExpoGo || !isLogined) return undefined;

    setLocationTrackingDriver(session.user.id)
      .then(() => syncAndroidLocationQueue())
      .catch((error) => {
        console.warn('Could not initialize or sync location tracking:', error);
      });
    const unsubscribe = subscribeToTracking(() => {});
    queueSyncSubscriptionRef.current = subscribeToLocationQueueSync((error) => {
      console.warn('Location queue sync failed:', error);
    });

    return () => {
      unsubscribe();
      if (queueSyncSubscriptionRef.current) {
        queueSyncSubscriptionRef.current.remove();
        queueSyncSubscriptionRef.current = null;
      }
    };
  }, [isLogined, session?.user?.id]);

  // Add Supabase token refresh handlers
  React.useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        supabase.auth.startAutoRefresh();
        syncAndroidLocationQueue().catch((error) => console.warn('Location queue sync failed:', error));
      }
      else supabase.auth.stopAutoRefresh();
    });
    return () => subscription.remove();
  }, []);

  if (!ready) {
    return null;
  }

  return (
    <View style={styles.screen}>
      {isLogined && session?.user?.id ? (
        <DriverProvider userId={session.user.id}>
          <ContractTracking />
          <Content isLogined={isLogined} />
        </DriverProvider>
      ) : (
        <Content isLogined={isLogined} />
      )}
      <StatusBar style="light" />
    </View>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SafeAreaProvider>
        <LanguageProvider>
          <AppContent />
        </LanguageProvider>
      </SafeAreaProvider>
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#040404',
  },
});