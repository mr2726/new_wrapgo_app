import {t} from '../i18n/translate';
import React from 'react';
import {AppState} from 'react-native';
import {supabase} from '../components/service/supabase';
import {isDriverVerificationPending} from '../utils/driverStatus';

const VERIFICATION_POLL_INTERVAL_MS = 15000;

const DriverContext = React.createContext({
  driver: null,
  loading: false,
  loadError: null,
  refresh: null,
  apply: null,
});

export const useDriver = () => React.useContext(DriverContext);

export function DriverProvider({userId, children}) {
  const [state, setState] = React.useState({userId, driver: null, loading: Boolean(userId), loadError: null});
  const requestId = React.useRef(0);
  const retryTimer = React.useRef(null);

  const clearRetry = React.useCallback(() => {
    if (retryTimer.current !== null) {
      clearTimeout(retryTimer.current);
      retryTimer.current = null;
    }
  }, []);

  const apply = React.useCallback((driver) => {
    if (!userId || driver?.userid !== userId) return;
    clearRetry();
    requestId.current += 1;
    setState({userId, driver, loading: false, loadError: null});
  }, [userId, clearRetry]);

  const refresh = React.useCallback(async (keepLoadingOnMissing = false, background = false) => {
    clearRetry();
    const currentRequest = ++requestId.current;

    if (!userId) {
      setState({userId, driver: null, loading: false, loadError: null});
      return null;
    }

    setState((current) => ({
      userId,
      driver: current.userId === userId ? current.driver : null,
      loading: !background || current.userId !== userId || !current.driver,
      loadError: null,
    }));

    try {
      const {data, error} = await supabase.from('drivers').select('*').eq('userid', userId).maybeSingle();
      if (error) throw error;
      if (currentRequest !== requestId.current) return undefined;

      setState({userId, driver: data || null, loading: !data && keepLoadingOnMissing, loadError: null});
      return data || null;
    } catch (err) {
      if (currentRequest !== requestId.current) return undefined;
      console.error('[DriverContext] Refresh failed:', err);
      setState((current) => ({
        userId,
        driver: current.userId === userId ? current.driver : null,
        loading: false,
        loadError: err?.message || t("Failed to load driver data"),
      }));
      return undefined;
    }
  }, [userId, clearRetry]);

  React.useEffect(() => {
    let active = true;
    let retry = 0;
    const retryDelays = [1000, 2000, 4000];

    if (!userId) {
      setState({userId, driver: null, loading: false, loadError: null});
      return undefined;
    }

    const load = async () => {
      const data = await refresh(retry < retryDelays.length);
      if (!active || data !== null || retry >= retryDelays.length) return;

      const delay = retryDelays[retry++];
      retryTimer.current = setTimeout(() => {
        retryTimer.current = null;
        load();
      }, delay);
    };

    setState({userId, driver: null, loading: true, loadError: null});
    const channel = supabase.channel(`driver-${userId}`)
      .on('postgres_changes',
          {event: '*', schema: 'public', table: 'drivers', filter: `userid=eq.${userId}`},
          (payload) => {
            if (!active || !payload.new || payload.new.userid !== userId) return;
            clearRetry();
            requestId.current += 1;
            setState({userId, driver: payload.new, loading: false, loadError: null});
          })
      .subscribe();

    load();

    return () => {
      active = false;
      requestId.current += 1;
      clearRetry();
      supabase.removeChannel(channel);
    };
  }, [userId, refresh, clearRetry]);

  React.useEffect(() => {
    if (!userId) return undefined;

    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') refresh(false, true);
    });

    return () => subscription.remove();
  }, [userId, refresh]);

  const verificationPending = isDriverVerificationPending(
    state.userId === userId ? state.driver?.status : null
  );

  React.useEffect(() => {
    if (!userId || !verificationPending) return undefined;

    const timer = setInterval(() => refresh(false, true), VERIFICATION_POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [userId, verificationPending, refresh]);

  const value = React.useMemo(() => ({
    driver: state.userId === userId ? state.driver : null,
    loading: state.userId === userId ? state.loading : Boolean(userId),
    loadError: state.userId === userId ? state.loadError : null,
    refresh,
    apply,
  }), [state, userId, refresh, apply]);
  return <DriverContext.Provider value={value}>{children}</DriverContext.Provider>;
}
